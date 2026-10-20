export function createMicrophoneController({ mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
    throw new TypeError('Microphone capture requires mediaDevices.getUserMedia');
  }

  let stream = null;
  let pending = null;

  async function request() {
    if (stream) return stream;
    if (pending) return pending;
    pending = Promise.resolve(mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    })).then(value => {
      stream = value;
      return value;
    }).finally(() => { pending = null; });
    return pending;
  }

  function stop() {
    if (stream?.getTracks) {
      for (const track of stream.getTracks()) {
        try { track.stop(); } catch (_) {}
      }
    }
    stream = null;
  }

  return {
    request,
    getStream() { return stream; },
    stop,
    dispose() { stop(); },
  };
}
