'use client';
// Voice notes in private chats and groups: a mic button that opens a little recorder above the chat bar
// (live waveform, timer, pet voices to pick from, preview), and the bubble that plays one.
import { useEffect, useRef, useState } from 'react';
import { startRecording, canRecord, cleanVoice, barsOf, fmtSec, VOICE_FX, MAX_VOICE_S } from '../../lib/voice';

let playing = null; // only one voice note plays at a time
const FX_KEY = 'nibble-voice-fx';

function setRate(a, fx) {
  const rate = (VOICE_FX[fx] || VOICE_FX.n).rate;
  a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; // pet voices: pitch moves with speed
  a.playbackRate = rate;
}

export function VoiceView({ v: raw, fx: fxOver }) {
  const v = raw && /^blob:/.test(String(raw.u || '')) ? raw : cleanVoice(raw); // blob: = the preview before sending
  const audio = useRef(null);
  const [on, setOn] = useState(false);
  const [pos, setPos] = useState(0); // 0..1
  const [err, setErr] = useState(false);
  const fx = fxOver || (v && v.fx) || 'n';
  useEffect(() => () => { if (audio.current) { audio.current.pause(); if (playing === audio.current) playing = null; } }, []);
  useEffect(() => { if (audio.current) setRate(audio.current, fx); }, [fx]);
  if (!v) return null;
  const bars = barsOf(v.w);
  const shown = bars.length ? bars : Array(24).fill(0.35);
  const get = () => {
    if (!audio.current) {
      const a = new Audio(v.u);
      a.preload = 'auto';
      a.ontimeupdate = () => setPos(Math.min(1, a.currentTime / v.d));
      a.onended = () => { setOn(false); setPos(0); if (playing === a) playing = null; };
      a.onpause = () => setOn(false);
      a.onplay = () => setOn(true);
      a.onerror = () => { setErr(true); setOn(false); };
      audio.current = a;
    }
    setRate(audio.current, fx);
    return audio.current;
  };
  const toggle = () => {
    const a = get();
    if (!a.paused) { a.pause(); return; }
    if (playing && playing !== a) playing.pause();
    playing = a;
    a.play().catch(() => setErr(true));
  };
  const seek = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const a = get();
    try { a.currentTime = f * v.d; setPos(f); } catch {}
    if (a.paused) toggle();
  };
  const rate = (VOICE_FX[fx] || VOICE_FX.n).rate;
  const left = on || pos > 0 ? v.d * (1 - pos) / rate : v.d / rate;
  return (
    <span className={'vn' + (on ? ' on' : '')}>
      <button type="button" className="vn-play" onClick={toggle} aria-label={on ? 'Pause voice note' : 'Play voice note'}>{on ? <PauseIco /> : <PlayIco />}</button>
      <span className="vn-bars" onClick={seek} role="slider" aria-label="Voice note position" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos * 100)} tabIndex={-1}>
        {shown.map((h, i) => <i key={i} className={i / shown.length < pos ? 'p' : ''} style={{ height: 4 + Math.round(h * 20) }} />)}
      </span>
      <span className="vn-t">{err ? 'can’t play' : fmtSec(Math.max(0, Math.ceil(left)))}</span>
      {fx !== 'n' && <span className="vn-fx" title={VOICE_FX[fx].label + ' voice'}>{VOICE_FX[fx].emoji}</span>}
    </span>
  );
}
const PlayIco = () => <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor" /></svg>;
const PauseIco = () => <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" /></svg>;
const MicIco = () => <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15z" fill="currentColor" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;

// The mic button + recorder. onSend(voice) gets the uploaded voice object; it should send the message.
export function VoiceButton({ social, onSend, disabled, toast }) {
  const [mode, setMode] = useState(''); // '' | 'starting' | 'rec' | 'review' | 'sending'
  const [secs, setSecs] = useState(0);
  const [live, setLive] = useState([]);
  const [clip, setClip] = useState(null);
  const [prev, setPrev] = useState(null);
  const [fx, setFx] = useState(() => { try { return VOICE_FX[localStorage.getItem(FX_KEY)] ? localStorage.getItem(FX_KEY) : 'n'; } catch { return 'n'; } });
  const ctl = useRef(null);
  useEffect(() => () => { if (ctl.current) ctl.current.cancel(); }, []);
  useEffect(() => { if (!clip) { setPrev(null); return; } const u = URL.createObjectURL(clip.blob); setPrev({ u, d: clip.d, w: clip.w, fx }); return () => URL.revokeObjectURL(u); }, [clip]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickFx = (k) => { setFx(k); try { localStorage.setItem(FX_KEY, k); } catch {} };
  const oops = (e) => toast && toast({ err: true, text: (e && e.message) || 'Couldn’t record.' });
  const reset = () => { ctl.current = null; setMode(''); setSecs(0); setLive([]); setClip(null); };

  const start = async () => {
    if (!canRecord()) { oops(new Error('This app can’t record audio yet. Use the web app or the desktop app for voice notes.')); return; }
    setMode('starting');
    try {
      ctl.current = await startRecording({
        onTick: ({ s, level }) => { setSecs(s); setLive((l) => [...l.slice(-31), level]); },
        onAutoStop: (c) => { ctl.current = null; setClip(c); setMode('review'); },
      });
      setMode('rec');
    } catch (e) {
      reset();
      // the phone app's built-in browser can't use the mic yet (needs an app update); playing works
      oops(/NibbleMobile/.test(navigator.userAgent) ? new Error('Recording isn’t in the phone app yet. Use meetnibble.com/app in your browser or the desktop app. Playing voice notes works here.') : e);
    }
  };
  const cancel = () => { if (ctl.current) ctl.current.cancel(); reset(); };
  const stop = async () => { const c = ctl.current; if (!c) return; ctl.current = null; const got = await c.stop(); setClip(got); setMode('review'); };
  const send = async () => {
    let c = clip;
    if (ctl.current) { const r = ctl.current; ctl.current = null; c = await r.stop(); }
    if (!c) return;
    if (c.d < 1 || c.blob.size < 800) { reset(); oops(new Error('That was too short. Hold on a little longer.')); return; }
    setMode('sending');
    try { const v = await social.uploadVoice(c, fx); await onSend(v); reset(); }
    catch (e) { setClip(c); setMode('review'); oops(e); }
  };

  return (
    <>
      <button type="button" className={'vn-mic' + (mode ? ' on' : '')} disabled={disabled || !!mode} onClick={start} title="Record a voice note" aria-label="Record a voice note"><MicIco /></button>
      {mode && (
        <div className="vn-rec" role="dialog" aria-label="Voice note">
          {(mode === 'rec' || mode === 'starting') && (
            <div className="vn-row">
              <button type="button" className="vn-x" onClick={cancel} aria-label="Cancel">✕</button>
              <span className="vn-dot" aria-hidden="true" />
              <span className="vn-clock">{fmtSec(secs)}<small> / {fmtSec(MAX_VOICE_S)}</small></span>
              <span className="vn-live" aria-hidden="true">{Array.from({ length: 32 }, (_, i) => { const l = live[live.length - 32 + i]; return <i key={i} style={{ height: 3 + Math.round((l || 0) * 22) }} />; })}</span>
              <button type="button" className="btn small ghost" onClick={stop} disabled={mode !== 'rec'}>Stop</button>
              <button type="button" className="btn small" onClick={send} disabled={mode !== 'rec'}>Send</button>
            </div>
          )}
          {(mode === 'review' || mode === 'sending') && prev && (
            <div className="vn-row">
              <button type="button" className="vn-x" onClick={cancel} aria-label="Delete recording" title="Delete">🗑</button>
              <VoiceView v={prev} fx={fx} />
              <button type="button" className="btn small" onClick={send} disabled={mode === 'sending'}>{mode === 'sending' ? 'Sending…' : 'Send'}</button>
            </div>
          )}
          <div className="vn-fxs" role="radiogroup" aria-label="Pet voice">
            <small>Voice</small>
            {Object.entries(VOICE_FX).map(([k, f]) => (
              <button key={k} type="button" role="radio" aria-checked={fx === k} className={fx === k ? 'on' : ''} onClick={() => pickFx(k)}>{f.emoji} {f.label}</button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
