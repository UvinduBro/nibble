'use client';
// Home → "From Colombo to desktops everywhere": a spinning 3D dotted globe (canvas, orthographic) with
// arcs flying out of Colombo to every country Nibble is used in (/api/where), glowing travellers along
// them, pulsing pins, and a flag list underneath. Drag to spin it; it keeps turning on its own.
import { useEffect, useMemo, useRef, useState } from 'react';
import { DOTS, PTS } from '../../lib/worldMap';

const HOME = 'LK';
const RAD = Math.PI / 180;
const dn = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const nameOf = (c) => (c === 'LK' ? 'Sri Lanka' : (dn && dn.of(c)) || c);
const vec = ([lon, lat]) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];

// points along the great circle from a to b, lifted off the globe in the middle (longer trips fly higher)
function flight(a, b, n = 64) {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const w = Math.acos(dot), s = Math.sin(w) || 1;
  const lift = 0.04 + 0.16 * (w / Math.PI);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k1 = Math.sin((1 - t) * w) / s, k2 = Math.sin(t * w) / s;
    const h = 1 + lift * Math.sin(Math.PI * t);
    out.push([(a[0] * k1 + b[0] * k2) * h, (a[1] * k1 + b[1] * k2) * h, (a[2] * k1 + b[2] * k2) * h]);
  }
  return out;
}

export default function WhereMap() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const [countries, setCountries] = useState(null);
  const [hot, setHot] = useState('');
  const hotRef = useRef('');
  hotRef.current = hot;
  useEffect(() => {
    let off = false;
    fetch('/api/where').then((r) => r.json()).then((j) => { if (!off) setCountries(Array.isArray(j.countries) && j.countries.length ? j.countries : [HOME]); }).catch(() => { if (!off) setCountries([HOME]); });
    return () => { off = true; };
  }, []);
  const dots = useMemo(() => DOTS.split(';').map((p) => vec(p.split(',').map(Number))), []);
  const routes = useMemo(() => {
    const home = vec(PTS[HOME]);
    return (countries || []).filter((c) => c !== HOME && PTS[c]).map((c, i) => ({ c, end: vec(PTS[c]), path: flight(home, vec(PTS[c])), delay: 0.3 + i * 0.12, period: 2.6 + (i % 5) * 0.45, phase: (i * 0.37) % 1 }));
  }, [countries]);

  useEffect(() => {
    const cv = canvas.current, box = wrap.current;
    if (!cv || !box) return;
    const g = cv.getContext('2d');
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, dpr = 1;
    const size = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; cv.width = W * dpr; cv.height = W * dpr; };
    size();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
    if (ro) ro.observe(cv);
    const css = getComputedStyle(box);
    const col = (v, f) => (css.getPropertyValue(v) || '').trim() || f;
    let C = {};
    const readColors = () => { C = { dot: col('--ink-2', '#a5bab2'), accent: col('--accent', '#7ee8c6'), pink: col('--pink', '#ff8fc4'), ink: col('--ink', '#e9f3ef'), bg: col('--bg', '#0f1714') }; };
    readColors();
    // view: start with Sri Lanka facing you, tilted to show a little more of the north
    let yaw = -PTS[HOME][0] * RAD + 0.35, tilt = 0.32, vy = reduce ? 0 : 0.00008, drag = null, seen = false, t0 = 0, raf = 0, last = 0;
    const proj = (p, R, cx, cyy) => {
      const cY = Math.cos(yaw), sY = Math.sin(yaw), cT = Math.cos(tilt), sT = Math.sin(tilt);
      const x = p[0] * cY + p[2] * sY, z1 = -p[0] * sY + p[2] * cY;
      const y = p[1] * cT - z1 * sT, z = p[1] * sT + z1 * cT;
      return [cx + x * R, cyy - y * R, z];
    };
    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      if (!seen || document.hidden) { last = now; return; }
      if (!t0) t0 = now;
      const dt = Math.min(64, now - (last || now)); last = now;
      if (!drag) yaw += vy * dt; // turns west → east, about one turn every 80 s
      const T = (now - t0) / 1000;
      const S = W * dpr, R = S * 0.38, cx = S / 2, cyy = S / 2;
      g.clearRect(0, 0, S, S);
      // halo + body
      const halo = g.createRadialGradient(cx, cyy, R * 0.85, cx, cyy, R * 1.35);
      halo.addColorStop(0, C.accent + '33'); halo.addColorStop(1, C.accent + '00');
      g.fillStyle = halo; g.beginPath(); g.arc(cx, cyy, R * 1.35, 0, 7); g.fill();
      const body = g.createRadialGradient(cx - R * 0.35, cyy - R * 0.4, R * 0.1, cx, cyy, R);
      body.addColorStop(0, C.accent + '14'); body.addColorStop(0.7, C.bg + 'f0'); body.addColorStop(1, C.bg);
      g.fillStyle = body; g.beginPath(); g.arc(cx, cyy, R, 0, 7); g.fill();
      g.strokeStyle = C.accent + '55'; g.lineWidth = 1.2 * dpr; g.stroke();
      // land dots: brighter and bigger facing you (smaller on small globes)
      const ds = Math.max(0.55, Math.min(1, W / 600));
      g.fillStyle = C.accent;
      for (const p of dots) {
        const [x, y, z] = proj(p, R, cx, cyy);
        if (z <= 0.02) continue;
        g.globalAlpha = 0.12 + z * 0.55;
        const r = (0.6 + z * 0.8) * dpr * ds;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1;
      const front = (x, y, z) => z > 0 || (x - cx) ** 2 + (y - cyy) ** 2 > R * R;
      const H = hotRef.current;
      // routes
      for (const rt of routes) {
        const pts = rt.path.map((p) => proj(p, R, cx, cyy));
        const grow = reduce ? 1 : Math.max(0, Math.min(1, (T - rt.delay) / 1.4));
        if (grow <= 0) continue;
        const end = Math.max(1, Math.floor(grow * (pts.length - 1)));
        const dim = H && H !== rt.c;
        g.lineWidth = (H === rt.c ? 2.6 : 1.5) * dpr;
        g.lineCap = 'round';
        for (let i = 1; i <= end; i++) {
          const a = pts[i - 1], b = pts[i];
          if (!front(...a) || !front(...b)) continue;
          const k = i / (pts.length - 1);
          g.strokeStyle = k < 0.5 ? C.accent : C.pink;
          g.globalAlpha = (dim ? 0.12 : 0.7) * (0.55 + 0.45 * Math.sin(Math.PI * k));
          g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        }
        g.globalAlpha = 1;
        // traveller with a short glowing tail
        if (!reduce && grow >= 1 && !dim) {
          const u = ((T / rt.period) + rt.phase) % 1;
          const head = Math.floor(u * (pts.length - 1));
          for (let j = 0; j < 8; j++) {
            const q = pts[Math.max(0, head - j)];
            if (!front(...q)) continue;
            g.globalAlpha = (1 - j / 8) * 0.9;
            g.fillStyle = C.pink;
            g.beginPath(); g.arc(q[0], q[1], (2.6 - j * 0.22) * dpr, 0, 7); g.fill();
          }
          g.globalAlpha = 1;
        }
        // destination pin + ping
        const e = pts[pts.length - 1];
        if (grow >= 1 && e[2] > 0) {
          const ping = ((T + rt.phase * 3) % 2.4) / 2.4;
          g.strokeStyle = C.accent; g.lineWidth = 1.4 * dpr;
          g.globalAlpha = (dim ? 0.15 : 0.8) * (1 - ping);
          g.beginPath(); g.arc(e[0], e[1], (3 + ping * 11) * dpr, 0, 7); g.stroke();
          g.globalAlpha = dim ? 0.3 : 1; g.fillStyle = C.accent;
          g.beginPath(); g.arc(e[0], e[1], (H === rt.c ? 4.5 : 3) * dpr, 0, 7); g.fill();
          g.globalAlpha = 1;
          if (H === rt.c) label(e[0], e[1] - 14 * dpr, nameOf(rt.c), C.ink, C.bg);
        }
      }
      // Colombo
      const h = proj(vec(PTS[HOME]), R, cx, cyy);
      if (h[2] > 0) {
        const ping = (T % 2) / 2;
        g.strokeStyle = C.pink; g.lineWidth = 1.6 * dpr; g.globalAlpha = 1 - ping;
        g.beginPath(); g.arc(h[0], h[1], (4 + ping * 16) * dpr, 0, 7); g.stroke();
        g.globalAlpha = 1; g.fillStyle = C.pink;
        g.beginPath(); g.arc(h[0], h[1], 4.5 * dpr, 0, 7); g.fill();
        g.strokeStyle = C.bg; g.lineWidth = 1.5 * dpr; g.stroke();
        if (!H) label(h[0], h[1] - 16 * dpr, 'Colombo', C.bg, C.pink);
      }
    };
    function label(x, y, text, fg, bgc) {
      g.font = `700 ${12 * dpr}px system-ui, sans-serif`;
      const w = g.measureText(text).width + 16 * dpr, hh = 22 * dpr;
      g.fillStyle = bgc; g.beginPath();
      if (g.roundRect) g.roundRect(x - w / 2, y - hh, w, hh, hh / 2); else g.rect(x - w / 2, y - hh, w, hh);
      g.fill();
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, x, y - hh / 2 + 0.5 * dpr);
    }
    raf = requestAnimationFrame(draw);
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.05 }) : null;
    if (io) io.observe(cv); else seen = true;
    // drag to spin (pointer), then it carries on by itself
    const down = (e) => { drag = { x: e.clientX, y: e.clientY, yaw, tilt }; cv.setPointerCapture(e.pointerId); };
    const move = (e) => {
      if (!drag) return;
      yaw = drag.yaw + (e.clientX - drag.x) * 0.008;
      tilt = Math.max(-0.6, Math.min(0.9, drag.tilt + (e.clientY - drag.y) * 0.006));
    };
    const up = () => { drag = null; };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const theme = new MutationObserver(readColors);
    const lp = box.closest('.lp'); if (lp) theme.observe(lp, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (io) io.disconnect(); theme.disconnect(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
  }, [dots, routes]);

  const n = (countries || []).length;
  return (
    <section className="lp-sec wm" aria-labelledby="wm-title" ref={wrap}>
      <div className="lp-wrap wm-split">
        <div className="wm-text">
          <span className="lp-kicker">Sri Lanka and beyond</span>
          <h2 id="wm-title">From Colombo to desktops everywhere.</h2>
          <p>{countries && n > 1 ? `Nibble started on one desk in Colombo. Today pets are walking across screens in ${n} countries.` : 'Nibble started on one desk in Colombo, and now it’s on desktops around the world.'}</p>
          <ul className="wm-list" aria-label="Countries where people use Nibble">
            {(countries || [HOME]).map((c) => (
              <li key={c} className={c === HOME ? 'home' : ''} tabIndex={0} onMouseEnter={() => setHot(c === HOME ? '' : c)} onMouseLeave={() => setHot('')} onFocus={() => setHot(c === HOME ? '' : c)} onBlur={() => setHot('')}>
                <img src={`/flags/${c}.svg`} alt="" width="21" height="14" loading="lazy" />
                {nameOf(c)}
                {c === HOME && <small>home</small>}
              </li>
            ))}
          </ul>
        </div>
        <div className="wm-globe">
          <canvas ref={canvas} role="img" aria-label={`Spinning globe with arcs from Colombo to ${n > 1 ? n - 1 : 'other'} countries where people use Nibble. Drag to turn it.`} />
        </div>
      </div>
    </section>
  );
}
