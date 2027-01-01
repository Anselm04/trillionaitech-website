export function createPcmCapture({
  audioContextFactory = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  AudioWorkletNodeCtor = globalThis.AudioWorkletNode,
  workletUrl = '/platform/voice/pcm-capture-worklet.js',
} = {}) {
  let context = null;
  let source = null;
  let node = null;
  let activeMode = 'stopped';

  async function stop() {
    if (node) {
      try { node.port && (node.port.onmessage = null); } catch (_) {}
      try { node.onaudioprocess = null; } catch (_) {}
      try { node.disconnect?.(); } catch (_) {}
    }
    try { source?.disconnect?.(); } catch (_) {}
    try { await context?.close?.(); } catch (_) {}
    node = source = context = null;
    activeMode = 'stopped';
  }

  async function start(stream, onSamples) {
    if (typeof onSamples !== 'function') throw new TypeError('PCM capture requires an onSamples callback');
    await stop();
    context = audioContextFactory();
    if (!context || typeof context.createMediaStreamSource !== 'function') throw new Error('Web Audio microphone capture is unavailable');
    source = context.createMediaStreamSource(stream);

    if (context.audioWorklet?.addModule && typeof AudioWorkletNodeCtor === 'function') {
      await context.audioWorklet.addModule(workletUrl);
      node = new AudioWorkletNodeCtor(context, 'trillionai-pcm-capture');
      node.port.onmessage = event => {
        const value = event.data instanceof Float32Array ? event.data : new Float32Array(event.data || []);
        if (value.length) onSamples(value, context.sampleRate);
      };
      source.connect(node);
      node.connect(context.destination);
      activeMode = 'audio-worklet';
      return;
    }

    if (typeof context.createScriptProcessor !== 'function') throw new Error('This browser cannot stream microphone PCM to the local speech engine');
    node = context.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = event => {
      const input = event.inputBuffer.getChannelData(0);
      onSamples(new Float32Array(input), context.sampleRate);
    };
    source.connect(node);
    node.connect(context.destination);
    activeMode = 'script-processor';
  }

  return {
    start,
    stop,
    dispose: stop,
    get mode() { return activeMode; },
  };
}
