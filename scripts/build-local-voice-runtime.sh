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

pushd "${WORK}/wasm/asr/assets" >/dev/null
ASR_ARCHIVE="sherpa-onnx-streaming-zipformer-bilingual-zh-en-2023-02-20.tar.bz2"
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

pushd "${WORK}/wasm/tts/assets" >/dev/null
TTS_ARCHIVE="vits-piper-en_US-libritts_r-medium.tar.bz2"
wget -q "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_ARCHIVE}"
tar xf "${TTS_ARCHIVE}"
TTS_DIR="${TTS_ARCHIVE%.tar.bz2}"
mv "${TTS_DIR}/en_US-libritts_r-medium.onnx" model.onnx
mv "${TTS_DIR}/tokens.txt" ./tokens.txt
mv "${TTS_DIR}/espeak-ng-data" ./espeak-ng-data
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
  "license": "Apache-2.0",
  "asr": "/vendor/sherpa-onnx/${SHERPA_VERSION}/asr/",
  "tts": "/vendor/sherpa-onnx/${SHERPA_VERSION}/tts/",
  "selfHosted": true
}
JSON

echo "Built self-hosted TrillionAI voice runtime at ${OUT}"
