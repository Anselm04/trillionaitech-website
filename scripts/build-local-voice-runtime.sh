#!/usr/bin/env bash
set -euo pipefail

SHERPA_VERSION="${SHERPA_VERSION:-v1.13.8}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${ROOT}/.build/sherpa-onnx"
OUT="${ROOT}/vendor/sherpa-onnx/${SHERPA_VERSION}"

command -v git >/dev/null
command -v wget >/dev/null
command -v tar >/dev/null
command -v emcc >/dev/null || { echo "Emscripten (emcc) is required" >&2; exit 1; }

rm -rf "${WORK}"
mkdir -p "$(dirname "${WORK}")" "${OUT}/asr" "${OUT}/tts"
git clone --depth 1 --branch "${SHERPA_VERSION}" https://github.com/k2-fsa/sherpa-onnx.git "${WORK}"

# Launch with the compact English streaming model. Language-specific models stay
# replaceable behind the TrillionAI speech provider interface.
pushd "${WORK}/wasm/asr/assets" >/dev/null
ASR_ARCHIVE="sherpa-onnx-streaming-zipformer-en-20M-2023-02-17.tar.bz2"
wget -q "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${ASR_ARCHIVE}"
tar xf "${ASR_ARCHIVE}"
ASR_DIR="${ASR_ARCHIVE%.tar.bz2}"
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

# Kokoro's upstream weights are Apache-2.0. We use the int8 English export for a
# substantially smaller browser payload than the full-precision model.
pushd "${WORK}/wasm/tts/assets" >/dev/null
TTS_ARCHIVE="kokoro-int8-en-v0_19.tar.bz2"
wget -q "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_ARCHIVE}"
tar xf "${TTS_ARCHIVE}"
TTS_DIR="${TTS_ARCHIVE%.tar.bz2}"
mv "${TTS_DIR}/model.int8.onnx" model.onnx
mv "${TTS_DIR}/voices.bin" ./voices.bin
mv "${TTS_DIR}/tokens.txt" ./tokens.txt
mv "${TTS_DIR}/espeak-ng-data" ./espeak-ng-data
cp "${TTS_DIR}/LICENSE" "${OUT}/tts/MODEL-LICENSE" 2>/dev/null || true
cp "${TTS_DIR}/README.md" "${OUT}/tts/MODEL-README.md" 2>/dev/null || true
rm -rf "${TTS_DIR}" "${TTS_ARCHIVE}"
popd >/dev/null

pushd "${WORK}" >/dev/null
./build-wasm-simd-tts.sh
cp -R build-wasm-simd-tts/install/bin/wasm/tts/. "${OUT}/tts/"
popd >/dev/null

cat > "${OUT}/manifest.json" <<JSON
{
  "engine": "sherpa-onnx",
  "version": "${SHERPA_VERSION}",
  "engineLicense": "Apache-2.0",
  "asrModel": "sherpa-onnx-streaming-zipformer-en-20M-2023-02-17",
  "asrModelLicense": "Apache-2.0",
  "asrLanguage": "en",
  "ttsModel": "kokoro-int8-en-v0_19",
  "ttsModelLicense": "Apache-2.0",
  "asr": "/vendor/sherpa-onnx/${SHERPA_VERSION}/asr/",
  "tts": "/vendor/sherpa-onnx/${SHERPA_VERSION}/tts/",
  "selfHosted": true
}
JSON

echo "Built self-hosted TrillionAI voice runtime at ${OUT}"
