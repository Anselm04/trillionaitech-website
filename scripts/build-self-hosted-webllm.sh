#!/usr/bin/env bash
set -euo pipefail

WEBLLM_VERSION="${WEBLLM_VERSION:-0.2.86}"
MODEL_ID="${TRILLIONAI_WEBLLM_MODEL_ID:-SmolLM2-135M-Instruct-q0f16-MLC}"
MODEL_REPO="${TRILLIONAI_WEBLLM_MODEL_REPO:-mlc-ai/${MODEL_ID}}"
MODEL_REVISION_REQUESTED="${TRILLIONAI_WEBLLM_MODEL_REVISION:-38f1bf9c80b1c005775c9308303530a6aaa87f09}"
EXPECTED_MODEL_LICENSE="${TRILLIONAI_WEBLLM_EXPECTED_LICENSE:-apache-2.0}"
MAX_BYTES="${TRILLIONAI_MAX_AI_RUNTIME_BYTES:-450000000}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${ROOT}/vendor/webllm/${WEBLLM_VERSION}"
MODEL_DIR="${OUT}/models/${MODEL_ID}"
LIB_DIR="${OUT}/model-libs"
PROVENANCE="${OUT}/provenance.json"

command -v node >/dev/null
command -v npm >/dev/null
command -v npx >/dev/null
command -v python3 >/dev/null
command -v curl >/dev/null

node -e "require.resolve('@mlc-ai/web-llm')" >/dev/null
python3 - <<'PY'
try:
    import huggingface_hub  # noqa: F401
except Exception as exc:
    raise SystemExit('huggingface_hub is required to snapshot the self-hosted model: ' + str(exc))
PY

rm -rf "${OUT}"
mkdir -p "${MODEL_DIR}" "${LIB_DIR}"

ENTRY="$(node -e "process.stdout.write(require.resolve('@mlc-ai/web-llm'))")"
npx --yes esbuild@0.25.0 "${ENTRY}" \
  --bundle \
  --format=esm \
  --platform=browser \
  --target=es2022 \
  --outfile="${OUT}/webllm.js"

echo "Resolving and snapshotting ${MODEL_REPO}@${MODEL_REVISION_REQUESTED} into TrillionAI vendor storage..."
MODEL_REVISION_RESOLVED="$(python3 - "${MODEL_REPO}" "${MODEL_REVISION_REQUESTED}" "${MODEL_DIR}" "${PROVENANCE}" <<'PY'
import json, os, shutil, sys
from huggingface_hub import HfApi, hf_hub_download, snapshot_download

repo_id, requested, local_dir, provenance = sys.argv[1:]
api = HfApi()

def card_dict(info):
    card = getattr(info, 'card_data', None)
    if card is None:
        card = getattr(info, 'cardData', None)
    if isinstance(card, dict):
        return card
    if card is not None:
        try:
            return card.to_dict()
        except Exception:
            try:
                return dict(card)
            except Exception:
                pass
    return {}

def first_base_model(value):
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        for item in value:
            if isinstance(item, str):
                return item
            if isinstance(item, dict) and isinstance(item.get('repo'), str):
                return item['repo']
    if isinstance(value, dict):
        for key in ('repo', 'id', 'name'):
            if isinstance(value.get(key), str):
                return value[key]
    return None

if not requested:
    raise SystemExit('An immutable TRILLIONAI_WEBLLM_MODEL_REVISION is required')
info = api.model_info(repo_id, revision=requested)
revision = info.sha
if not revision:
    raise SystemExit('Could not resolve immutable model revision')
if revision != requested:
    raise SystemExit(f'Requested model revision {requested} resolved to unexpected revision {revision}')

repo_card = card_dict(info)
repo_license = repo_card.get('license')
base_repo = first_base_model(repo_card.get('base_model'))
base_revision = None
base_license = None
license_source_repository = repo_id
license_source_revision = revision
license_source = 'model-card'

if not repo_license:
    if not base_repo:
        raise SystemExit('Model repository has no licence metadata and declares no base_model; refusing to infer licence')
    base_info = api.model_info(base_repo)
    base_revision = base_info.sha
    if not base_revision:
        raise SystemExit('Could not resolve immutable base-model revision for licence provenance')
    base_card = card_dict(base_info)
    base_license = base_card.get('license')
    if not base_license:
        raise SystemExit('Base model has no licence metadata; refusing to package')
    license_source_repository = base_repo
    license_source_revision = base_revision
    license_source = 'base-model-card'

license_name = repo_license or base_license
license_file = None
for candidate_repo, candidate_revision in ((repo_id, revision), (base_repo, base_revision)):
    if not candidate_repo or not candidate_revision:
        continue
    try:
        license_file = hf_hub_download(repo_id=candidate_repo, filename='LICENSE', revision=candidate_revision)
        break
    except Exception:
        continue
if not license_file:
    raise SystemExit('Could not retrieve a LICENSE file from the model or declared base model; refusing to package')

snapshot_download(repo_id=repo_id, revision=revision, local_dir=local_dir)
out_dir = os.path.dirname(provenance)
shutil.copyfile(license_file, os.path.join(out_dir, 'MODEL-LICENSE.txt'))
record = {
    'repository': repo_id,
    'revision': revision,
    'requestedRevision': requested,
    'license': license_name,
    'licenseSource': license_source,
    'licenseSourceRepository': license_source_repository,
    'licenseSourceRevision': license_source_revision,
    'baseModelRepository': base_repo,
    'baseModelRevision': base_revision,
}
with open(provenance, 'w', encoding='utf-8') as f:
    json.dump(record, f, indent=2, sort_keys=True)
    f.write('\n')
print(revision)
PY
)"

test -n "${MODEL_REVISION_RESOLVED}"
test -s "${PROVENANCE}"
test -s "${OUT}/MODEL-LICENSE.txt"

rm -rf "${MODEL_DIR}/.cache" "${MODEL_DIR}/.git" "${MODEL_DIR}/.huggingface"
find "${MODEL_DIR}" -type f \( -name '*.lock' -o -name '*.tmp' -o -name '*.incomplete' \) -delete

MODEL_LIB_URL="$(MODEL_ID="${MODEL_ID}" node --input-type=module <<'NODE'
import { prebuiltAppConfig } from '@mlc-ai/web-llm';
const record = prebuiltAppConfig.model_list.find(item => item.model_id === process.env.MODEL_ID);
if (!record?.model_lib) process.exit(2);
process.stdout.write(record.model_lib);
NODE
)"
MODEL_LIB_FILE="$(basename "${MODEL_LIB_URL%%\?*}")"
curl -fL --retry 3 "${MODEL_LIB_URL}" -o "${LIB_DIR}/${MODEL_LIB_FILE}"

for required in mlc-chat-config.json ndarray-cache.json tokenizer.json tokenizer_config.json; do
  test -s "${MODEL_DIR}/${required}" || { echo "Missing model asset: ${required}" >&2; exit 1; }
done
test -s "${OUT}/webllm.js"
test -s "${LIB_DIR}/${MODEL_LIB_FILE}"

readarray -t LICENSE_FIELDS < <(python3 - "${PROVENANCE}" <<'PY'
import json,sys
try:
    record=json.load(open(sys.argv[1],encoding='utf-8'))
except Exception:
    record={}
print(record.get('license') or 'unknown')
print(record.get('licenseSource') or 'unknown')
print(record.get('licenseSourceRepository') or 'unknown')
print(record.get('licenseSourceRevision') or 'unknown')
print(record.get('baseModelRepository') or '')
print(record.get('baseModelRevision') or '')
PY
)
MODEL_LICENSE="${LICENSE_FIELDS[0]}"
MODEL_LICENSE_SOURCE="${LICENSE_FIELDS[1]}"
MODEL_LICENSE_REPOSITORY="${LICENSE_FIELDS[2]}"
MODEL_LICENSE_REVISION="${LICENSE_FIELDS[3]}"
BASE_MODEL_REPOSITORY="${LICENSE_FIELDS[4]}"
BASE_MODEL_REVISION="${LICENSE_FIELDS[5]}"

if [ "$(printf '%s' "${MODEL_LICENSE}" | tr '[:upper:]' '[:lower:]')" != "$(printf '%s' "${EXPECTED_MODEL_LICENSE}" | tr '[:upper:]' '[:lower:]')" ]; then
  echo "Model licence '${MODEL_LICENSE}' does not match required commercial-use policy '${EXPECTED_MODEL_LICENSE}'. Refusing to package." >&2
  exit 1
fi

TOTAL_BYTES="$(python3 - "${OUT}" <<'PY'
import os, sys
root=sys.argv[1]
print(sum(os.path.getsize(os.path.join(base,name)) for base,_,files in os.walk(root) for name in files))
PY
)"
if [ "${TOTAL_BYTES}" -gt "${MAX_BYTES}" ]; then
  echo "Self-hosted AI runtime is ${TOTAL_BYTES} bytes, above configured budget ${MAX_BYTES}; refusing to package." >&2
  exit 1
fi

cat > "${OUT}/manifest.json" <<JSON
{
  "selfHosted": true,
  "engine": "webllm",
  "version": "${WEBLLM_VERSION}",
  "runtimeLicense": "Apache-2.0",
  "modelLicense": "${MODEL_LICENSE}",
  "modelLicenseSource": "${MODEL_LICENSE_SOURCE}",
  "modelLicenseRepository": "${MODEL_LICENSE_REPOSITORY}",
  "modelLicenseRevision": "${MODEL_LICENSE_REVISION}",
  "modelRepository": "${MODEL_REPO}",
  "modelRevision": "${MODEL_REVISION_RESOLVED}",
  "baseModelRepository": "${BASE_MODEL_REPOSITORY}",
  "baseModelRevision": "${BASE_MODEL_REVISION}",
  "packageBytes": ${TOTAL_BYTES},
  "model": {
    "id": "${MODEL_ID}",
    "baseUrl": "/vendor/webllm/${WEBLLM_VERSION}/models/${MODEL_ID}",
    "modelLibUrl": "/vendor/webllm/${WEBLLM_VERSION}/model-libs/${MODEL_LIB_FILE}",
    "vramRequiredMB": 359.69,
    "lowResource": true,
    "requiredFeatures": ["shader-f16"],
    "overrides": { "context_window_size": 4096 }
  }
}
JSON

echo "Built self-hosted TrillionAI AI runtime at ${OUT} (${TOTAL_BYTES} bytes, model revision ${MODEL_REVISION_RESOLVED}, licence ${MODEL_LICENSE} from ${MODEL_LICENSE_SOURCE})."
