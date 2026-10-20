#!/usr/bin/env bash
set -euo pipefail

SHERPA_VERSION="${SHERPA_VERSION:-v1.13.8}"
SHERPA_COMMIT="${TRILLIONAI_SHERPA_COMMIT:-11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf}"
ASR_ARCHIVE="sherpa-onnx-streaming-zipformer-en-20M-2023-02-17.tar.bz2"
TTS_ARCHIVE="kitten-nano-en-v0_1-fp16.tar.bz2"
ASR_SHA256="${TRILLIONAI_ASR_ARCHIVE_SHA256:-}"
TTS_SHA256="${TRILLIONAI_TTS_ARCHIVE_SHA256:-}"
ASR_SOURCE_REPO="desh2608/icefall-asr-librispeech-pruned-transducer-stateless7-streaming-small"
TTS_SOURCE_REPO="csukuangfj/kitten-nano-en-v0_1-fp16"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${ROOT}/.build/sherpa-onnx"
OUT="${ROOT}/vendor/sherpa-onnx/${SHERPA_VERSION}"
PROVENANCE="${OUT}/provenance.json"

command -v git >/dev/null
command -v wget >/dev/null
command -v tar >/dev/null
command -v sha256sum >/dev/null
command -v python3 >/dev/null
command -v emcc >/dev/null || { echo "Emscripten (emcc) is required" >&2; exit 1; }

for pair in "TRILLIONAI_ASR_ARCHIVE_SHA256:${ASR_SHA256}" "TRILLIONAI_TTS_ARCHIVE_SHA256:${TTS_SHA256}"; do
  name="${pair%%:*}"; value="${pair#*:}"
  [[ "${value}" =~ ^[0-9a-fA-F]{64}$ ]] || { echo "${name} must be the trusted 64-character SHA-256 of the exact release archive" >&2; exit 1; }
done
[[ "${SHERPA_COMMIT}" =~ ^[0-9a-fA-F]{40}$ ]] || { echo "TRILLIONAI_SHERPA_COMMIT must be an immutable 40-character commit SHA" >&2; exit 1; }

rm -rf "${WORK}" "${OUT}"
mkdir -p "$(dirname "${WORK}")" "${OUT}/asr" "${OUT}/tts"
git clone --filter=blob:none --no-checkout https://github.com/k2-fsa/sherpa-onnx.git "${WORK}"
pushd "${WORK}" >/dev/null
git fetch --depth 1 origin "${SHERPA_COMMIT}"
git checkout --detach "${SHERPA_COMMIT}"
ACTUAL_SHERPA_COMMIT="$(git rev-parse HEAD)"
[[ "${ACTUAL_SHERPA_COMMIT}" == "${SHERPA_COMMIT}" ]] || { echo "Sherpa checkout revision mismatch" >&2; exit 1; }
popd >/dev/null

verify_archive(){
  local file="$1" expected="$2"
  local actual
  actual="$(sha256sum "${file}" | awk '{print $1}')"
  [[ "${actual}" == "${expected,,}" ]] || { echo "Archive SHA-256 mismatch for ${file}: expected ${expected,,}, got ${actual}" >&2; exit 1; }
}

# Compact English streaming ASR for the first production pilot.
pushd "${WORK}/wasm/asr/assets" >/dev/null
wget -q "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${ASR_ARCHIVE}"
verify_archive "${ASR_ARCHIVE}" "${ASR_SHA256}"
tar xf "${ASR_ARCHIVE}"
ASR_DIR="${ASR_ARCHIVE%.tar.bz2}"
for required in encoder-epoch-99-avg-1.int8.onnx decoder-epoch-99-avg-1.onnx joiner-epoch-99-avg-1.int8.onnx tokens.txt; do
  test -s "${ASR_DIR}/${required}" || { echo "ASR archive missing ${required}" >&2; exit 1; }
done
mv "${ASR_DIR}/encoder-epoch-99-avg-1.int8.onnx" encoder.onnx
mv "${ASR_DIR}/decoder-epoch-99-avg-1.onnx" decoder.onnx
mv "${ASR_DIR}/joiner-epoch-99-avg-1.int8.onnx" joiner.onnx
mv "${ASR_DIR}/tokens.txt" ./tokens.txt
rm -rf "${ASR_DIR}" "${ASR_ARCHIVE}"
popd >/dev/null

pushd "${WORK}" >/dev/null
./build-wasm-simd-asr.sh
cp -R build-wasm-simd-asr/install/bin/wasm/asr/. "${OUT}/asr/"
popd >/dev/null

# Kitten Nano TTS. The converted package must carry its actual licence file.
pushd "${WORK}/wasm/tts/assets" >/dev/null
wget -q "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_ARCHIVE}"
verify_archive "${TTS_ARCHIVE}" "${TTS_SHA256}"
tar xf "${TTS_ARCHIVE}"
TTS_DIR="${TTS_ARCHIVE%.tar.bz2}"
for required in model.fp16.onnx voices.bin tokens.txt LICENSE; do
  test -s "${TTS_DIR}/${required}" || { echo "TTS archive missing ${required}" >&2; exit 1; }
done
test -d "${TTS_DIR}/espeak-ng-data" || { echo "TTS archive missing espeak-ng-data" >&2; exit 1; }
grep -qi 'Apache License' "${TTS_DIR}/LICENSE" || { echo "TTS archive licence is not the expected Apache licence" >&2; exit 1; }
mv "${TTS_DIR}/model.fp16.onnx" model.onnx
mv "${TTS_DIR}/voices.bin" ./voices.bin
mv "${TTS_DIR}/tokens.txt" ./tokens.txt
mv "${TTS_DIR}/espeak-ng-data" ./espeak-ng-data
cp "${TTS_DIR}/LICENSE" "${OUT}/tts/MODEL-LICENSE.txt"
if test -s "${TTS_DIR}/README.md"; then cp "${TTS_DIR}/README.md" "${OUT}/tts/MODEL-README.md"; fi
rm -rf "${TTS_DIR}" "${TTS_ARCHIVE}"
popd >/dev/null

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
    "archive": "${ASR_ARCHIVE}",
    "archiveSha256": "${ASR_SHA256,,}",
    "releaseUrl": "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${ASR_ARCHIVE}",
    "sourceRepository": "${ASR_SOURCE_REPO}",
    "license": "Apache-2.0",
    "licenseEvidence": "https://huggingface.co/${ASR_SOURCE_REPO}"
  },
  "tts": {
    "archive": "${TTS_ARCHIVE}",
    "archiveSha256": "${TTS_SHA256,,}",
    "releaseUrl": "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_ARCHIVE}",
    "sourceRepository": "${TTS_SOURCE_REPO}",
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
  "asrModelLicense": "Apache-2.0",
  "asrArchiveSha256": "${ASR_SHA256,,}",
  "asrLanguage": "en",
  "ttsModel": "kitten-nano-en-v0_1-fp16",
  "ttsModelLicense": "Apache-2.0",
  "ttsArchiveSha256": "${TTS_SHA256,,}",
  "ttsLanguage": "en",
  "asr": "/vendor/sherpa-onnx/${SHERPA_VERSION}/asr/",
  "tts": "/vendor/sherpa-onnx/${SHERPA_VERSION}/tts/",
  "provenance": "/vendor/sherpa-onnx/${SHERPA_VERSION}/provenance.json",
  "selfHosted": true
}
JSON

echo "Built self-hosted TrillionAI voice runtime at ${OUT}; Sherpa ${SHERPA_COMMIT}; model archives verified by SHA-256."
