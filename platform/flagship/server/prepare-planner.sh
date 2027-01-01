#!/usr/bin/env bash
# Stage public, pinned model assets only in a fresh private directory.
set -euo pipefail
umask 077
: "${FLAGSHIP_LOCAL_MODEL:?Choose a new path outside the web root}"
mkdir -- "$FLAGSHIP_LOCAL_MODEL"
cd "$FLAGSHIP_LOCAL_MODEL"
mkdir onnx
source_url='https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/resolve/a91318be21aeaf0879874faa161dcb40c68847e9'
for file in config.json generation_config.json tokenizer.json tokenizer_config.json onnx/model_quantized.onnx; do
  curl -q --proto '=https' --proto-redir '=https' --fail --location --silent --show-error \
    --retry 2 --max-time 150 --max-filesize 150000000 "$source_url/$file" -o "$file"
done
echo 'ecc1a19eece6494e2963cf74f78ace35916e8d0b803168ddd41db00979f18e39  onnx/model_quantized.onnx' | sha256sum --check
