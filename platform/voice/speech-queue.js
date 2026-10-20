function extractSentences(buffer) {
  const chunks=[];
  let rest=buffer;
  while (rest) {
    const match=rest.match(/^([\s\S]*?[.!?])(?:\s+|$)/);
    if (!match) break;
    const text=match[1].trim();
    if (text) chunks.push(text);
    rest=rest.slice(match[0].length);
  }
  return {chunks,rest};
}

export function createSpeechQueue({speech,onSpeaking=()=>{}}={}) {
  if (!speech || typeof speech.speak!=='function' || typeof speech.stop!=='function') throw new TypeError('Speech provider is required');
  let buffer='';
  let queued=[];
  let pumping=null;
  let epoch=0;
  let failure=null;

  async function pump(myEpoch=epoch) {
    while (queued.length && myEpoch===epoch) {
      const text=queued.shift();
      onSpeaking(text);
      await speech.speak(text);
    }
  }

  function ensurePump() {
    if (pumping) return pumping;
    const myEpoch=epoch;
    pumping=Promise.resolve().then(()=>pump(myEpoch)).catch(error=>{failure=error;}).finally(()=>{
      pumping=null;
      if (queued.length && myEpoch===epoch) ensurePump();
    });
    return pumping;
  }

  function enqueue(text) {
    if (failure) return;
    buffer+=String(text||'');
    const {chunks,rest}=extractSentences(buffer);
    buffer=rest;
    if (chunks.length) {
      queued.push(...chunks);
      ensurePump();
    }
  }

  async function finish() {
    if (buffer.trim()) {
      queued.push(buffer.trim());
      buffer='';
      ensurePump();
    }
    while (pumping || queued.length) {
      if (!pumping && queued.length) ensurePump();
      if (pumping) await pumping;
    }
    if (failure) throw failure;
  }

  async function cancel() {
    epoch+=1;
    buffer='';
    queued=[];
    failure=null;
    await speech.stop();
    if (pumping) await pumping.catch(()=>{});
    pumping=null;
  }

  return {enqueue,finish,cancel};
}
