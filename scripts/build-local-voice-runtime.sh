#!/usr/bin/env bash
set -euo pipefail

SHERPA_VERSION="${SHERPA_VERSION:-v1.13.8}"
SHERPA_COMMIT="${TRILLIONAI_SHERPA_COMMIT:-11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf}"
ASR_REPO="${TRILLIONAI_ASR_REPO:-csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17}"
ASR_REVISION="${TRILLIONAI_ASR_REVISION:-d42f2d9f7ca24806fb667456a18a9f1b60f70d16}"
TTS_REPO="${TRILLIONAI_TTS_REPO:-csukuangfj/kitten-nano-en-v0_1-fp16}"
TTS_REVISION="${TRILLIONAI_TTS_REVISION:-bd40e754cc2296745e9234cb6b9a7017186acdb3}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${ROOT}/.build/sherpa-onnx"
MODEL_WORK="${ROOT}/.build/voice-models"
OUT="${ROOT}/vendor/sherpa-onnx/${SHERPA_VERSION}"
PROVENANCE="${OUT}/provenance.json"

command -v git >/dev/null
command -v python3 >/dev/null
command -v emcc >/dev/null || { echo "Emscripten (emcc) is required" >&2; exit 1; }

for pair in "TRILLIONAI_SHERPA_COMMIT:${SHERPA_COMMIT}" "TRILLIONAI_ASR_REVISION:${ASR_REVISION}" "TRILLIONAI_TTS_REVISION:${TTS_REVISION}"; do
  name="${pair%%:*}"; value="${pair#*:}"
  [[ "${value}" =~ ^[0-9a-fA-F]{40}$ ]] || { echo "${name} must be an immutable 40-character revision" >&2; exit 1; }
done

python3 - <<'PY'
try:
    import huggingface_hub  # noqa: F401
except Exception as exc:
    raise SystemExit('huggingface_hub is required for immutable voice model snapshots: ' + str(exc))
PY

rm -rf "${WORK}" "${MODEL_WORK}" "${OUT}"
mkdir -p "$(dirname "${WORK}")" "${MODEL_WORK}" "${OUT}/asr" "${OUT}/tts"

git clone --filter=blob:none --no-checkout https://github.com/k2-fsa/sherpa-onnx.git "${WORK}"
pushd "${WORK}" >/dev/null
git fetch --depth 1 origin "${SHERPA_COMMIT}"
git checkout --detach "${SHERPA_COMMIT}"
ACTUAL_SHERPA_COMMIT="$(git rev-parse HEAD)"
[[ "${ACTUAL_SHERPA_COMMIT}" == "${SHERPA_COMMIT}" ]] || { echo "Sherpa checkout revision mismatch" >&2; exit 1; }
popd >/dev/null

python3 - "${ASR_REPO}" "${ASR_REVISION}" "${MODEL_WORK}/asr" "${TTS_REPO}" "${TTS_REVISION}" "${MODEL_WORK}/tts" <<'PY'
import os, sys
from huggingface_hub import HfApi, snapshot_download

asr_repo, asr_revision, asr_dir, tts_repo, tts_revision, tts_dir = sys.argv[1:]
api = HfApi()
for repo, revision, dest, label in (
    (asr_repo, asr_revision, asr_dir, 'ASR'),
    (tts_repo, tts_revision, tts_dir, 'TTS'),
):
    resolved = api.model_info(repo, revision=revision).sha
    if resolved != revision:
        raise SystemExit(f'{label} revision mismatch: expected {revision}, resolved {resolved}')
    snapshot_download(repo_id=repo, revision=revision, local_dir=dest)
    for removable in ('.cache', '.git', '.huggingface'):
        path = os.path.join(dest, removable)
        if os.path.isdir(path):
            import shutil
            shutil.rmtree(path)
PY

ASR_SRC="${MODEL_WORK}/asr"
for required in encoder-epoch-99-avg-1.int8.onnx decoder-epoch-99-avg-1.onnx joiner-epoch-99-avg-1.int8.onnx tokens.txt README.md; do
  test -s "${ASR_SRC}/${required}" || { echo "Pinned ASR snapshot missing ${required}" >&2; exit 1; }
done
grep -qi 'apache-2.0' "${ASR_SRC}/README.md" || { echo "Pinned ASR snapshot lacks Apache-2.0 licence metadata" >&2; exit 1; }

cp "${ASR_SRC}/encoder-epoch-99-avg-1.int8.onnx" "${WORK}/wasm/asr/assets/encoder.onnx"
cp "${ASR_SRC}/decoder-epoch-99-avg-1.onnx" "${WORK}/wasm/asr/assets/decoder.onnx"
cp "${ASR_SRC}/joiner-epoch-99-avg-1.int8.onnx" "${WORK}/wasm/asr/assets/joiner.onnx"
cp "${ASR_SRC}/tokens.txt" "${WORK}/wasm/asr/assets/tokens.txt"
cp "${ASR_SRC}/README.md" "${OUT}/asr/MODEL-README.md"

pushd "${WORK}" >/dev/null
./build-wasm-simd-asr.sh
cp -R build-wasm-simd-asr/install/bin/wasm/asr/. "${OUT}/asr/"
popd >/dev/null

TTS_SRC="${MODEL_WORK}/tts/kitten-nano-en-v0_1-fp16"
if ! test -d "${TTS_SRC}"; then TTS_SRC="${MODEL_WORK}/tts"; fi
for required in model.fp16.onnx voices.bin tokens.txt LICENSE README.md; do
  test -s "${TTS_SRC}/${required}" || { echo "Pinned TTS snapshot missing ${required}" >&2; exit 1; }
done
test -d "${TTS_SRC}/espeak-ng-data" || { echo "Pinned TTS snapshot missing espeak-ng-data" >&2; exit 1; }
grep -qi 'Apache License' "${TTS_SRC}/LICENSE" || { echo "Pinned TTS snapshot licence is not Apache" >&2; exit 1; }

cp "${TTS_SRC}/model.fp16.onnx" "${WORK}/wasm/tts/assets/model.onnx"
cp "${TTS_SRC}/voices.bin" "${WORK}/wasm/tts/assets/voices.bin"
cp "${TTS_SRC}/tokens.txt" "${WORK}/wasm/tts/assets/tokens.txt"
rm -rf "${WORK}/wasm/tts/assets/espeak-ng-data"
cp -R "${TTS_SRC}/espeak-ng-data" "${WORK}/wasm/tts/assets/espeak-ng-data"
cp "${TTS_SRC}/LICENSE" "${OUT}/tts/MODEL-LICENSE.txt"
cp "${TTS_SRC}/README.md" "${OUT}/tts/MODEL-README.md"

pushd "${WORK}" >/dev/null
./build-wasm-simd-tts.sh
cp -R build-wasm-simd-tts/install/bin/wasm/tts/. "${OUT}/tts/"
popd >/dev/null

for required in \
  "${OUT}/asr/sherpa-onnx-wasm-main-asr.js" \
  "${OUT}/asr/sherpa-onnx-wasm-main-asr.wasm" \
  "${OUT}/asr/sherpa-onnx-wasm-main-asr.data" \
  "${OUT}/tts/sherpa-onnx-wasm-main-tts.js" \
  "${OUT}/tts/sherpa-onnx-wasm-main-tts.wasm" \
  "${OUT}/tts/sherpa-onnx-wasm-main-tts.data" \
  "${OUT}/tts/MODEL-LICENSE.txt"; do
  test -s "${required}" || { echo "Voice runtime output missing ${required}" >&2; exit 1; }
done

cat > "${PROVENANCE}" <<JSON
{
  "engineRepository": "k2-fsa/sherpa-onnx",
  "engineTag": "${SHERPA_VERSION}",
  "engineCommit": "${SHERPA_COMMIT}",
  "engineLicense": "Apache-2.0",
  "asr": {
    "repository": "${ASR_REPO}",
    "revision": "${ASR_REVISION}",
    "license": "Apache-2.0",
    "licenseEvidence": "asr/MODEL-README.md"
  },
  "tts": {
    "repository": "${TTS_REPO}",
    "revision": "${TTS_REVISION}",
    "license": "Apache-2.0",
    "licenseFile": "tts/MODEL-LICENSE.txt"
  }
}
JSON

cat > "${OUT}/manifest.json" <<JSON
{
  "engine": "sherpa-onnx",
  "version": "${SHERPA_VERSION}",
  "engineCommit": "${SHERPA_COMMIT}",
  "engineLicense": "Apache-2.0",
  "asrModel": "sherpa-onnx-streaming-zipformer-en-20M-2023-02-17",
  "asrModelRepository": "${ASR_REPO}",
  "asrModelRevision": "${ASR_REVISION}",
  "asrModelLicense": "Apache-2.0",
  "asrLanguage": "en",
  "ttsModel": "kitten-nano-en-v0_1-fp16",
  "ttsModelRepository": "${TTS_REPO}",
  "ttsModelRevision": "${TTS_REVISION}",
  "ttsModelLicense": "Apache-2.0",
  "ttsLanguage": "en",
  "asr": "/vendor/sherpa-onnx/${SHERPA_VERSION}/asr/",
  "tts": "/vendor/sherpa-onnx/${SHERPA_VERSION}/tts/",
  "provenance": "/vendor/sherpa-onnx/${SHERPA_VERSION}/provenance.json",
  "selfHosted": true
}
JSON

echo "Built self-hosted TrillionAI voice runtime at ${OUT}; Sherpa ${SHERPA_COMMIT}; ASR ${ASR_REVISION}; TTS ${TTS_REVISION}."
