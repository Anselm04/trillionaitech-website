import { assertRecognitionProvider, assertSpeechProvider, assertVADProvider } from './voice-provider.js';

export function createVoiceSessionController({
  microphone,
  vad,
  recognition,
  speech,
  tutor,
  onState = () => {},
  onTranscript = () => {},
  onTutorText = () => {},
  onTutorResult = () => {},
  onError = () => {},
} = {}) {
  if (!microphone || typeof microphone.request !== 'function' || typeof microphone.stop !== 'function') throw new TypeError('Microphone controller is required');
  assertVADProvider(vad);
  assertRecognitionProvider(recognition);
  assertSpeechProvider(speech);
  if (!tutor || typeof tutor.ask !== 'function') throw new TypeError('Tutor controller is required');

  let state = 'stopped';
  let muted = false;
  let disposed = false;
  let activeStream = null;
  let responseSerial = 0;

  function setState(next) {
    state = next;
    onState(next);
  }

  async function handleFinalTranscript(value) {
    const transcript = String(value || '').trim();
    if (!transcript || muted || disposed) return;
    onTranscript(transcript);
    const serial = ++responseSerial;
    setState('thinking');
    let streamed = '';
    try {
      const result = await tutor.ask(transcript, {
        onToken(token) {
          if (serial !== responseSerial || disposed) return;
          const text = String(token || '');
          streamed += text;
          onTutorText(text);
        },
      });
      if (serial !== responseSerial || disposed) return;
      onTutorResult(result || { answer: streamed, sources: [] });
      const answer = String(result?.answer || streamed || '').trim();
      if (answer) {
        setState('speaking');
        await speech.speak(answer);
      }
      if (!disposed && !muted) setState('listening');
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
      if (!disposed) setState(muted ? 'muted' : 'listening');
    }
  }

  async function start() {
    if (disposed) throw new Error('Voice session is disposed');
    if (state !== 'stopped') return activeStream;
    try {
      setState('preparing');
      const [recognitionAvailable, speechAvailable, vadAvailable] = await Promise.all([
        recognition.isAvailable(),
        speech.isAvailable(),
        vad.isAvailable(),
      ]);
      if (!recognitionAvailable) throw new Error('Local speech recognition is unavailable');
      if (!speechAvailable) throw new Error('Local speech synthesis is unavailable');
      if (!vadAvailable) throw new Error('Voice activity detection is unavailable');
      await Promise.all([
        typeof recognition.prepare === 'function' ? recognition.prepare() : undefined,
        typeof speech.prepare === 'function' ? speech.prepare() : undefined,
      ]);

      setState('requesting-permission');
      activeStream = await microphone.request();
      await recognition.start(activeStream, {
        onPartial(value) { if (!muted && !disposed) onTranscript(String(value || '')); },
        onFinal: handleFinalTranscript,
        onError(error) { onError(error instanceof Error ? error : new Error(String(error))); },
      });
      await vad.start(activeStream, {
        onSpeechStart: async () => {
          if (state === 'speaking') await interrupt();
        },
        onSpeechEnd() {},
      });
      setState('listening');
      return activeStream;
    } catch (error) {
      await Promise.allSettled([recognition.stop(), vad.stop(), speech.stop()]);
      microphone.stop();
      activeStream = null;
      setState('stopped');
      const normalized = error instanceof Error ? error : new Error(String(error));
      onError(normalized);
      throw normalized;
    }
  }

  async function stop() {
    responseSerial += 1;
    await Promise.allSettled([recognition.stop(), vad.stop(), speech.stop()]);
    microphone.stop();
    activeStream = null;
    if (!disposed) setState('stopped');
  }

  async function interrupt() {
    responseSerial += 1;
    await speech.stop();
    if (!disposed) setState(muted ? 'muted' : (activeStream ? 'listening' : 'stopped'));
  }

  return {
    start,
    stop,
    mute() { muted = true; if (!disposed) setState('muted'); },
    unmute() { muted = false; if (!disposed) setState(activeStream ? 'listening' : 'stopped'); },
    interrupt,
    getState() { return state; },
    async dispose() {
      if (disposed) return;
      await stop();
      disposed = true;
      await Promise.allSettled([recognition.dispose(), vad.dispose(), speech.dispose(), microphone.dispose?.()]);
      setState('disposed');
    },
  };
}
