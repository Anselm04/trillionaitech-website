const BASE = String(process.env.TRILLIONAI_BASE_URL || 'https://trillionaitech.com').replace(/\/$/, '');
const COOKIE = String(process.env.TRILLIONAI_COURSE_COOKIE || '').trim();

if (!COOKIE) {
  console.error('TRILLIONAI_COURSE_COOKIE is required. Supply only the cookie value from an authorised test purchase/session.');
  process.exit(2);
}

const checks = [];
let failed = false;
function record(name, ok, details = {}) {
  checks.push({ name, ok, ...details });
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${details.message ? ` — ${details.message}` : ''}`);
}

async function request(path, { authorised = true, range = null } = {}) {
  const headers = {};
  if (authorised) headers.cookie = `tat_starter_access=${COOKIE}`;
  if (range) headers.range = range;
  return fetch(`${BASE}${path}`, { method: 'GET', headers, redirect: 'manual' });
}

const protectedPaths = [
  '/downloads/r/7f9c2a4e8b61-starter.html',
  '/courses/knowledge/ai-business-starter.json',
  '/platform/tutor/tutor-ui.js',
  '/platform/voice/voice-ui.js',
  '/platform/xr/xr-runtime.js',
  '/courses/xr/ai-business-starter-scene.js',
  '/platform/video/video-ui.js',
  '/vendor/webllm/0.2.86/manifest.json',
  '/vendor/webllm/0.2.86/webllm.js',
];

for (const path of protectedPaths) {
  const denied = await request(path, { authorised: false });
  record(`unauthorised denied ${path}`, denied.status === 401, { status: denied.status });
  const allowed = await request(path);
  record(`authorised loads ${path}`, allowed.status === 200, { status: allowed.status });
}

const healthResponse = await request('/api/platform-asset-health', { authorised: false });
let health = null;
try { health = healthResponse.ok ? await healthResponse.json() : null; } catch (_) {}
record('platform asset health endpoint loads', healthResponse.status === 200 && health?.schema === 'trillionai-platform-asset-health-v1', { status: healthResponse.status });
const readiness = health?.assetReadiness || {};
for (const key of ['page','knowledge','tutor','aiRuntime','voice','xr','video']) {
  record(`platform asset health ${key}`, readiness[key] === true);
}
record('platform health exposes readiness booleans only', Object.values(readiness).every(value => typeof value === 'boolean'));

const aiManifestResponse = await request('/vendor/webllm/0.2.86/manifest.json');
let aiManifest = null;
try { aiManifest = aiManifestResponse.ok ? await aiManifestResponse.json() : null; } catch (_) {}
record('self-hosted AI manifest loads', aiManifestResponse.status === 200 && aiManifest?.selfHosted === true, { status: aiManifestResponse.status });
record('AI engine is WebLLM', aiManifest?.engine === 'webllm' && aiManifest?.version === '0.2.86');
record('AI model is same-origin protected',
  typeof aiManifest?.model?.baseUrl === 'string' && aiManifest.model.baseUrl.startsWith('/vendor/webllm/') &&
  typeof aiManifest?.model?.modelLibUrl === 'string' && aiManifest.model.modelLibUrl.startsWith('/vendor/webllm/'));

if (aiManifest?.model?.modelLibUrl) {
  const denied = await request(aiManifest.model.modelLibUrl, { authorised:false, range:'bytes=0-1023' });
  record('unauthorised AI model library denied', denied.status === 401, { status: denied.status });
  const allowed = await request(aiManifest.model.modelLibUrl, { range:'bytes=0-1023' });
  record('authorised AI model library is retrievable', [200,206].includes(allowed.status), { status: allowed.status });
} else {
  record('authorised AI model library is retrievable', false, { message:'AI manifest has no model library path' });
}

const voiceManifestResponse = await request('/vendor/sherpa-onnx/v1.13.8/manifest.json');
let voiceManifest = null;
try { voiceManifest = voiceManifestResponse.ok ? await voiceManifestResponse.json() : null; } catch (_) {}
record('self-hosted voice manifest loads', voiceManifestResponse.status === 200 && voiceManifest?.selfHosted === true, { status: voiceManifestResponse.status });
record('voice engine is sherpa-onnx', voiceManifest?.engine === 'sherpa-onnx');
record('voice runtime is English pilot pack', voiceManifest?.asrLanguage === 'en' && voiceManifest?.ttsLanguage === 'en');

const videoManifestResponse = await request('/courses/video/ai-business-starter/manifest.json');
let videoManifest = null;
try { videoManifest = videoManifestResponse.ok ? await videoManifestResponse.json() : null; } catch (_) {}
record('narrated video manifest loads', videoManifestResponse.status === 200, { status: videoManifestResponse.status });
record('video manifest proves motion graphics', videoManifest?.renderMode === 'trillionai-motion-graphics-v1');
record('video manifest proves local narration', videoManifest?.narrationEngine === 'trillionai-local-kitten');
record('video manifest contains eight lessons', Array.isArray(videoManifest?.videos) && videoManifest.videos.length === 8);

const firstVideo = videoManifest?.videos?.[0]?.lesson?.src;
if (firstVideo) {
  const denied = await request(firstVideo, { authorised: false, range: 'bytes=0-1023' });
  record('unauthorised MP4 range denied', denied.status === 401, { status: denied.status });
  const ranged = await request(firstVideo, { range: 'bytes=0-1023' });
  const bytes = ranged.status === 206 ? new Uint8Array(await ranged.arrayBuffer()) : new Uint8Array();
  record('authorised MP4 supports HTTP byte ranges', ranged.status === 206 && bytes.length > 0 && bytes.length <= 1024, {
    status: ranged.status,
    bytes: bytes.length,
    contentRange: ranged.headers.get('content-range'),
  });
} else {
  record('authorised MP4 supports HTTP byte ranges', false, { message: 'video manifest did not provide first lesson source' });
}

const result = {
  schema: 'trillionai-deployed-verification-v1',
  generatedAt: new Date().toISOString(),
  baseUrl: BASE,
  passed: !failed,
  checks,
};
console.log(JSON.stringify(result, null, 2));
process.exit(failed ? 1 : 0);
