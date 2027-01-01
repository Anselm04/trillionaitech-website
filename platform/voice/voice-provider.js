const REQUIRED = {
  recognition: ['isAvailable','start','stop','dispose'],
  speech: ['isAvailable','speak','stop','dispose'],
  vad: ['isAvailable','start','stop','dispose'],
};

function assertProvider(provider, kind) {
  if (!provider || typeof provider !== 'object') throw new TypeError(`${kind} provider is required`);
  for (const method of REQUIRED[kind]) {
    if (typeof provider[method] !== 'function') throw new TypeError(`${kind} provider must implement ${method}()`);
  }
  return provider;
}

export function createSpeechRecognitionRequest({ language = 'en', sampleRate = 16000, interim = true } = {}) {
  const normalizedRate = Number(sampleRate);
  if (!Number.isFinite(normalizedRate) || normalizedRate < 8000 || normalizedRate > 192000) {
    throw new RangeError('Speech recognition sample rate must be between 8000 and 192000 Hz');
  }
  return {
    language: String(language || 'en'),
    sampleRate: Math.round(normalizedRate),
    interim: Boolean(interim),
  };
}

export const assertRecognitionProvider = provider => assertProvider(provider, 'recognition');
export const assertSpeechProvider = provider => assertProvider(provider, 'speech');
export const assertVADProvider = provider => assertProvider(provider, 'vad');
