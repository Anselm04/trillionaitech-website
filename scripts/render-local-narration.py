#!/usr/bin/env python3
import argparse
import json
import pathlib

import sherpa_onnx
import soundfile as sf


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model-dir', required=True)
    parser.add_argument('--input-json', required=True)
    parser.add_argument('--output-dir', required=True)
    parser.add_argument('--speaker-id', type=int, default=0)
    parser.add_argument('--speed', type=float, default=1.0)
    return parser.parse_args()


def main():
    args = parse_args()
    model_dir = pathlib.Path(args.model_dir)
    output_dir = pathlib.Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    required = ['model.fp16.onnx', 'voices.bin', 'tokens.txt', 'espeak-ng-data']
    missing = [name for name in required if not (model_dir / name).exists()]
    if missing:
        raise RuntimeError(f'Missing Kitten model assets: {missing}')

    with open(args.input_json, 'r', encoding='utf-8') as handle:
        items = json.load(handle)
    if not isinstance(items, list) or not items:
        raise RuntimeError('Narration input must be a non-empty JSON array')

    config = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            kitten=sherpa_onnx.OfflineTtsKittenModelConfig(
                model=str(model_dir / 'model.fp16.onnx'),
                voices=str(model_dir / 'voices.bin'),
                tokens=str(model_dir / 'tokens.txt'),
                data_dir=str(model_dir / 'espeak-ng-data'),
            ),
            provider='cpu',
            debug=False,
            num_threads=2,
        ),
        max_num_sentences=1,
    )
    if not config.validate():
        raise RuntimeError('Kitten TTS configuration is invalid')

    tts = sherpa_onnx.OfflineTts(config)
    generation = sherpa_onnx.GenerationConfig()
    generation.sid = args.speaker_id
    generation.speed = args.speed
    generation.silence_scale = 0.2

    manifest = []
    for index, item in enumerate(items, start=1):
        text = str(item.get('text', '')).strip()
        if not text:
            raise RuntimeError(f'Narration text is empty at item {index}')
        audio = tts.generate(text, generation)
        if len(audio.samples) == 0:
            raise RuntimeError(f'Kitten generated empty narration at item {index}')
        filename = f'scene-{index:02d}.wav'
        file_path = output_dir / filename
        sf.write(str(file_path), audio.samples, samplerate=audio.sample_rate, subtype='PCM_16')
        manifest.append({
            'index': index - 1,
            'file': filename,
            'text': text,
            'sampleRate': audio.sample_rate,
            'duration': len(audio.samples) / audio.sample_rate,
        })

    with open(output_dir / 'manifest.json', 'w', encoding='utf-8') as handle:
        json.dump({'engine': 'trillionai-local-kitten', 'items': manifest}, handle, indent=2)
        handle.write('\n')


if __name__ == '__main__':
    main()
