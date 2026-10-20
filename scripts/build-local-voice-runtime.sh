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

# Compact English streaming ASR for the first production pilot. Other languages
# remain replaceable behind the TrillionAI recognition-provider interface.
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

# Kitten Nano is a compact Apache-2.0 English TTS model intended for CPU/mobile
# use and is supported directly by sherpa-onnx v1.13.8.
pushd "${WORK}/wasm/tts/assets" >/dev/null
TTS_ARCHIVE="kitten-nano-en-v0_1-fp16.tar.bz2"
wget -q "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_ARCHIVE}"
tar xf "${TTS_ARCHIVE}"
TTS_DIR="${TTS_ARCHIVE%.tar.bz2}"
mv "${TTS_DIR}/model.fp16.onnx" model.onnx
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
  "ttsModel": "kitten-nano-en-v0_1-fp16",
  "ttsModelLicense": "Apache-2.0",
  "ttsLanguage": "en",
  "asr": "/vendor/sherpa-onnx/${SHERPA_VERSION}/asr/",
  "tts": "/vendor/sherpa-onnx/${SHERPA_VERSION}/tts/",
  "selfHosted": true
}
JSON

echo "Built self-hosted TrillionAI voice runtime at ${OUT}"
