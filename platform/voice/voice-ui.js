import { createMicrophoneController } from './microphone.js';
import { createVADProvider } from './vad-provider.js';
import { createLocalSTTProvider } from './local-stt-provider.js';
import { createLocalTTSProvider } from './local-tts-provider.js';
import { createVoiceSessionController } from './voice-session-controller.js';

function renderVoiceShell(tutorHost) {
  if (tutorHost.querySelector('[data-trillion-voice]')) return tutorHost.querySelector('[data-trillion-voice]');
  const section = document.createElement('section');
  section.className = 'trillion-voice';
  section.dataset.trillionVoice = 'true';
  section.innerHTML = `
    <div class="trillion-voice__head">
      <div><strong>Talk to your TrillionAI Tutor</strong><p data-voice-status>Checking local voice capability…</p></div>
      <span data-voice-state>Text only</span>
    </div>
    <div class="trillion-voice__controls">
      <button type="button" data-voice-start disabled>Start voice</button>
      <button type="button" data-voice-mute disabled>Mute</button>
      <button type="button" data-voice-interrupt disabled>Stop speaking</button>
      <button type="button" data-voice-stop disabled>End voice</button>
    </div>
    <div class="trillion-voice__transcript" aria-live="polite"><strong>Live transcript</strong><p data-voice-transcript>Voice has not started.</p></div>
    <p class="trillion-voice__privacy">Microphone access starts only after you press <strong>Start voice</strong>, and local speech models are prepared before the microphone opens. The text tutor remains available if voice is unsupported or unavailable.</p>
  `;
  tutorHost.appendChild(section);
  return section;
}

function getRuntime() {
  const runtime = globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  if (!runtime || typeof runtime.sttFactory !== 'function' || typeof runtime.ttsFactory !== 'function') return null;
  if (!runtime.audioOutput || typeof runtime.audioOutput.play !== 'function' || typeof runtime.audioOutput.stop !== 'function') return null;
  if (runtime.manifest?.selfHosted !== true || runtime.manifest?.engine !== 'sherpa-onnx') return null;
  return runtime;
}

async function bootVoice(bridge) {
  const tutorHost = document.querySelector('[data-trillion-tutor]');
  if (!tutorHost || !bridge?.controller) return;
  const shell = renderVoiceShell(tutorHost);
  if (shell.dataset.voiceBound === 'true') return;
  shell.dataset.voiceBound = 'true';

  const status = shell.querySelector('[data-voice-status]');
  const state = shell.querySelector('[data-voice-state]');
  const transcript = shell.querySelector('[data-voice-transcript]');
  const startButton = shell.querySelector('[data-voice-start]');
  const muteButton = shell.querySelector('[data-voice-mute]');
  const interruptButton = shell.querySelector('[data-voice-interrupt]');
  const stopButton = shell.querySelector('[data-voice-stop]');

  const microphoneSupported = Boolean(globalThis.navigator?.mediaDevices?.getUserMedia);
  if (!microphoneSupported) {
    status.textContent = 'Microphone unavailable on this browser or device. The text tutor remains available.';
    state.textContent = 'Microphone unavailable';
    return;
  }

  status.textContent = 'Checking the protected local speech runtime…';
  try { await globalThis.TRILLIONAI_VOICE_RUNTIME_PROMISE; } catch (_) {}
  const runtime = getRuntime();
  if (!runtime) {
    status.textContent = 'Local voice engine is not deployed or supported on this device. The text tutor remains available.';
    state.textContent = 'Local voice unavailable';
    return;
  }

  status.textContent = 'Ready. Voice processing uses the verified self-hosted speech runtime.';
  state.textContent = 'Ready';
  startButton.disabled = false;
  let session = null;
  let muted = false;

  async function ensureSession() {
    if (session) return session;
    const microphone = createMicrophoneController({ mediaDevices: navigator.mediaDevices });
    const recognition = createLocalSTTProvider({ runtimeFactory: runtime.sttFactory, modelConfig: runtime.sttConfig || {} });
    const speech = createLocalTTSProvider({ runtimeFactory: runtime.ttsFactory, voiceConfig: runtime.ttsConfig || {}, audioOutput: runtime.audioOutput });
    const vad = runtime.vadProvider || createVADProvider(runtime.vadConfig || {});
    session = createVoiceSessionController({
      microphone,
      vad,
      recognition,
      speech,
      tutor: bridge.controller,
      onState(next) {
        state.textContent = next;
        if (next === 'preparing') status.textContent = 'Preparing private local speech models on this device…';
        else if (next === 'requesting-permission') status.textContent = 'Local speech is ready. Requesting microphone permission…';
        else if (next === 'thinking') {
          status.textContent = 'Using the grounded course tutor to answer…';
          bridge.replaceAnswer?.('');
          bridge.renderSources?.([]);
        } else if (next === 'speaking') status.textContent = 'Speaking the grounded answer. You can interrupt at any time.';
        const active = !['stopped','disposed'].includes(next);
        startButton.disabled = active;
        muteButton.disabled = !active;
        interruptButton.disabled = !active;
        stopButton.disabled = !active;
      },
      onTranscript(text) { transcript.textContent = String(text || ''); },
      onTutorText(text) { bridge.appendAnswer?.(text); },
      onTutorResult(result) {
        bridge.renderSources?.(result?.sources || []);
        bridge.setModeBadge?.(result?.kind === 'course-guide' ? 'Course Guide' : 'Local AI Tutor');
        bridge.setStatus?.(result?.kind === 'course-guide'
          ? 'Grounded Course Guide response. This is not being presented as AI.'
          : 'Local AI Tutor response grounded in this course.');
      },
      onError(error) { status.textContent = `Voice unavailable: ${error?.message || 'unknown error'}. The text tutor remains available.`; },
    });
    return session;
  }

  startButton.addEventListener('click', async () => {
    status.textContent = 'Preparing local voice. Your microphone is not open yet…';
    try {
      const active = await ensureSession();
      bridge.controller.setModule?.(bridge.getCurrentModuleIndex?.() ?? 0);
      bridge.controller.setSharedWorkbook?.(bridge.isWorkbookShared?.() ? (bridge.getCurrentWorkbookText?.() || '') : null);
      await active.start();
      status.textContent = 'Listening. Speak naturally; your question will use the same grounded course tutor.';
    } catch (error) {
      status.textContent = `Voice could not start: ${error?.message || 'microphone or local engine error'}. The text tutor remains available.`;
      startButton.disabled = false;
    }
  });

  muteButton.addEventListener('click', () => {
    if (!session) return;
    muted = !muted;
    if (muted) session.mute(); else session.unmute();
    muteButton.textContent = muted ? 'Unmute' : 'Mute';
    status.textContent = muted ? 'Microphone input is muted.' : 'Listening again.';
  });

  interruptButton.addEventListener('click', async () => {
    await session?.interrupt();
    status.textContent = 'Tutor speech stopped. Listening again.';
  });
  stopButton.addEventListener('click', async () => {
    await session?.stop();
    status.textContent = 'Voice ended. Press Start voice whenever you want to talk again.';
    startButton.disabled = false;
  });

  const onDeviceChange = async () => {
    if (!session || ['stopped','disposed'].includes(session.getState())) return;
    await session.stop();
    muted = false;
    muteButton.textContent = 'Mute';
    status.textContent = 'Audio device changed. Voice ended safely; press Start voice to use the new headset or microphone.';
    state.textContent = 'Audio device changed';
    startButton.disabled = false;
  };
  navigator.mediaDevices.addEventListener?.('devicechange', onDeviceChange);

  window.addEventListener('pagehide', () => {
    navigator.mediaDevices.removeEventListener?.('devicechange', onDeviceChange);
    session?.dispose();
  }, { once:true });
}

if (globalThis.TRILLIONAI_TUTOR_BRIDGE) void bootVoice(globalThis.TRILLIONAI_TUTOR_BRIDGE);
else globalThis.addEventListener?.('trillionai:tutor-ready', event => { void bootVoice(event.detail); }, { once:true });
