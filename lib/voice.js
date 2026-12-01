// Voice notes for private chats and groups: record in the browser, a short Opus clip (≤60 s, ~3 KB/s),
// stored in Firebase Storage at voice/<uid>/<random>.<ext>. A message carries
// voice = { u: download link, d: seconds, w: waveform (one char 0-9a-v per bar), fx: pet voice }.
// Pet voices are applied when playing (speed + pitch), so the file itself is the real voice.

export const MAX_VOICE_S = 60;
export const VOICE_FX = {
  n: { label: 'Normal', emoji: '🙂', rate: 1 },
  s: { label: 'Squeaky', emoji: '🐿️', rate: 1.45 },
  d: { label: 'Deep', emoji: '🐻', rate: 0.72 },
};
const BARS = 40;
const CHARS = '0123456789abcdefghijklmnopqrstuv'; // 32 heights

export function cleanVoice(v) {
  if (!v || typeof v !== 'object') return null;
  const u = String(v.u || '');
  const okUrl = (/^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/voice%2F[A-Za-z0-9_-]{1,64}%2F[A-Za-z0-9]{20,40}\.(webm|ogg|m4a|mp4)\?/.test(u) && u.length <= 500)
    || /^data:audio\/[a-z0-9.+-]+(;[^,]*)?,/.test(u); // local test mode only
  if (!okUrl) return null;
  const d = Math.max(1, Math.min(MAX_VOICE_S, Math.round(Number(v.d) || 1)));
  const w = String(v.w || '').replace(/[^0-9a-v]/g, '').slice(0, 48);
  const fx = VOICE_FX[v.fx] ? v.fx : 'n';
  return { u, d, w, fx };
}
export const barsOf = (w) => String(w || '').split('').map((c) => Math.max(0, CHARS.indexOf(c)) / 31);

export const canRecord = () => typeof window !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

function pickType() {
  const MR = window.MediaRecorder;
  for (const [type, ext] of [['audio/webm;codecs=opus', 'webm'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/mp4', 'm4a'], ['audio/webm', 'webm']]) {
    if (MR.isTypeSupported && MR.isTypeSupported(type)) return { type, ext };
  }
  return { type: '', ext: 'webm' };
}

// Start recording. onTick({ s, level }) ~10×/s. Returns { stop() → Promise<clip>, cancel() }.
// clip = { blob, type, ext, d, w }. Stops by itself at MAX_VOICE_S (onAutoStop(clip)).
export async function startRecording({ onTick, onAutoStop } = {}) {
  if (!canRecord()) throw new Error('Voice notes need a browser that can record audio.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    const n = e && e.name;
    throw new Error(n === 'NotAllowedError' || n === 'SecurityError' ? 'Allow the microphone for Nibble to record a voice note.'
      : n === 'NotFoundError' ? 'No microphone found.' : 'Couldn’t start the microphone.');
  }
  const { type, ext } = pickType();
  const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  // live level for the waveform
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, an = null, buf = null;
  try { ac = new AC(); const src = ac.createMediaStreamSource(stream); an = ac.createAnalyser(); an.fftSize = 512; src.connect(an); buf = new Uint8Array(an.fftSize); } catch {}
  const levels = [];
  const t0 = Date.now();
  let done = false, finish, clip = null;
  const ended = new Promise((res) => { finish = res; });
  const level = () => {
    if (!an) return 0.3;
    an.getByteTimeDomainData(buf);
    let peak = 0; for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
    return Math.min(1, (peak / 128) * 1.6);
  };
  const timer = setInterval(() => {
    const s = (Date.now() - t0) / 1000, l = level();
    levels.push(l);
    if (onTick) onTick({ s, level: l });
    if (s >= MAX_VOICE_S && !done) stop().then((c) => onAutoStop && onAutoStop(c), () => {});
  }, 100);
  const cleanup = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); if (ac) ac.close().catch(() => {}); };
  rec.onstop = () => finish();
  rec.start(250);
  function stop() {
    if (done) return ended.then(() => clip);
    done = true;
    const s = (Date.now() - t0) / 1000;
    if (rec.state !== 'inactive') rec.stop(); else finish();
    return ended.then(() => {
      cleanup();
      const blob = new Blob(chunks, { type: (type || 'audio/webm').split(';')[0] });
      clip = { blob, type: blob.type, ext, d: Math.max(1, Math.min(MAX_VOICE_S, Math.round(s))), w: wave(levels) };
      return clip;
    });
  }
  return {
    stop,
    cancel() { done = true; try { if (rec.state !== 'inactive') rec.stop(); } catch {} cleanup(); },
  };
}

// squeeze the level samples into BARS heights, scaled so the loudest bar is full
function wave(levels) {
  if (!levels.length) return '';
  const out = [];
  const per = levels.length / BARS;
  for (let i = 0; i < BARS; i++) {
    const a = Math.floor(i * per), b = Math.max(a + 1, Math.floor((i + 1) * per));
    let m = 0; for (let j = a; j < b && j < levels.length; j++) m = Math.max(m, levels[j]);
    out.push(m);
  }
  const top = Math.max(0.05, ...out);
  return out.map((v) => CHARS[Math.max(2, Math.round((v / top) * 31))]).join('');
}

export const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
