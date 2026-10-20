#!/usr/bin/env bash
set -euo pipefail

WEBLLM_VERSION="${WEBLLM_VERSION:-0.2.86}"
MODEL_ID="${TRILLIONAI_WEBLLM_MODEL_ID:-SmolLM2-135M-Instruct-q0f16-MLC}"
MODEL_REPO="${TRILLIONAI_WEBLLM_MODEL_REPO:-mlc-ai/${MODEL_ID}}"
MODEL_REVISION_REQUESTED="${TRILLIONAI_WEBLLM_MODEL_REVISION:-}"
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

echo "Resolving and snapshotting ${MODEL_REPO} into TrillionAI vendor storage..."
MODEL_REVISION_RESOLVED="$(python3 - "${MODEL_REPO}" "${MODEL_REVISION_REQUESTED}" "${MODEL_DIR}" "${PROVENANCE}" <<'PY'
import json, sys
from huggingface_hub import HfApi, snapshot_download
repo_id, requested, local_dir, provenance = sys.argv[1:]
api=HfApi()
info=api.model_info(repo_id, revision=requested or None)
revision=info.sha
if not revision:
    raise SystemExit('Could not resolve immutable model revision')
snapshot_download(repo_id=repo_id, revision=revision, local_dir=local_dir)
card=getattr(info,'cardData',None)
license_name=None
if isinstance(card,dict):
    license_name=card.get('license')
elif card is not None:
    try:
        license_name=card.get('license')
    except Exception:
        try:
            license_name=card.to_dict().get('license')
        except Exception:
            pass
record={
    'repository':repo_id,
    'revision':revision,
    'requestedRevision':requested or None,
    'license':license_name,
}
with open(provenance,'w',encoding='utf-8') as f:
    json.dump(record,f,indent=2,sort_keys=True)
    f.write('\n')
print(revision)
PY
)"

test -n "${MODEL_REVISION_RESOLVED}"
test -s "${PROVENANCE}"

# snapshot_download may leave its own local cache metadata next to runtime files.
# It is build machinery, not part of the learner runtime, so never publish it.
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

MODEL_LICENSE="$(python3 - "${PROVENANCE}" <<'PY'
import json,sys
try:
    value=json.load(open(sys.argv[1],encoding='utf-8')).get('license')
except Exception:
    value=None
print(value or 'unknown')
PY
)"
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
  "modelRepository": "${MODEL_REPO}",
  "modelRevision": "${MODEL_REVISION_RESOLVED}",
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

echo "Built self-hosted TrillionAI AI runtime at ${OUT} (${TOTAL_BYTES} bytes, model revision ${MODEL_REVISION_RESOLVED}, licence ${MODEL_LICENSE})."
