import { assertRecognitionProvider, assertSpeechProvider, assertVADProvider } from './voice-provider.js';
import { createSpeechQueue } from './speech-queue.js';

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
  let activeSpeechQueue = null;

  function setState(next) {
    state = next;
    onState(next);
  }

  async function cancelActiveResponse() {
    responseSerial += 1;
    const queue = activeSpeechQueue;
    activeSpeechQueue = null;
    const work = [];
    if (queue) work.push(queue.cancel());
    else work.push(speech.stop());
    if (typeof tutor.cancel === 'function') work.push(tutor.cancel());
    await Promise.allSettled(work);
  }

  async function handleFinalTranscript(value) {
    const transcript = String(value || '').trim();
    if (!transcript || muted || disposed) return;
    onTranscript(transcript);
    await cancelActiveResponse();
    const serial = responseSerial;
    setState('thinking');
    let streamed = '';
    const speechQueue = createSpeechQueue({
      speech,
      onSpeaking() {
        if (serial === responseSerial && !disposed && !muted) setState('speaking');
      },
    });
    activeSpeechQueue = speechQueue;

    try {
      const result = await tutor.ask(transcript, {
        onToken(token) {
          if (serial !== responseSerial || disposed) return;
          const text = String(token || '');
          if (!text) return;
          streamed += text;
          onTutorText(text);
          speechQueue.enqueue(text);
        },
      });
      if (serial !== responseSerial || disposed) return;
      const resolved = result || { answer: streamed, sources: [] };
      onTutorResult(resolved);
      const answer = String(resolved.answer || '').trim();
      if (!streamed.trim() && answer) speechQueue.enqueue(answer);
      await speechQueue.finish();
      if (serial !== responseSerial || disposed) return;
      if (activeSpeechQueue === speechQueue) activeSpeechQueue = null;
      setState(muted ? 'muted' : 'listening');
    } catch (error) {
      if (activeSpeechQueue === speechQueue) activeSpeechQueue = null;
      if (serial !== responseSerial || disposed) return;
      await speechQueue.cancel().catch(() => {});
      onError(error instanceof Error ? error : new Error(String(error)));
      setState(muted ? 'muted' : 'listening');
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
          if (state === 'speaking' || state === 'thinking') await interrupt();
        },
        onSpeechEnd() {},
      });
      setState('listening');
      return activeStream;
    } catch (error) {
      await cancelActiveResponse();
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
    await cancelActiveResponse();
    await Promise.allSettled([recognition.stop(), vad.stop(), speech.stop()]);
    microphone.stop();
    activeStream = null;
    if (!disposed) setState('stopped');
  }

  async function interrupt() {
    await cancelActiveResponse();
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
