'use client';
// Home → "Made by two friends in Colombo": Sri Lanka drawn in dots (same look as the globe below).
// Signals ripple out of Colombo and light the island up as they pass, the dots shy away from your
// pointer and settle back, and the Nibble logo floats over Colombo.
import { useEffect, useMemo, useRef } from 'react';
import { LK_W, LK_H, LK_DOTS, COLOMBO } from '../../lib/lankaMap';

export default function MakersIsland() {
  const cv = useRef(null);
  const logo = useRef(null);
  const base = useMemo(() => LK_DOTS.split(';').map((p) => p.split(',').map(Number)), []);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d');
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const css = getComputedStyle(c);
    const col = (v, f) => (css.getPropertyValue(v) || '').trim() || f;
    const A = col('--accent', '#7ee8c6'), P = col('--pink', '#ff8fc4');
    let W = 0, H = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
    const dots = base.map(([x, y]) => ({ x, y, dx: 0, dy: 0, vx: 0, vy: 0 }));
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = c.clientWidth; H = c.clientHeight;
      c.width = W * dpr; c.height = H * dpr;
      scale = Math.min((W * 0.82) / LK_W, (H * 0.86) / LK_H);
      ox = (W - LK_W * scale) / 2; oy = (H - LK_H * scale) / 2;
    };
    size();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
    if (ro) ro.observe(c);
    let px = -1e4, py = -1e4, seen = false, raf = 0, t0 = performance.now();
    const move = (e) => { const r = c.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
    const leave = () => { px = py = -1e4; };
    c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave);
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.05 }) : null;
    if (io) io.observe(c); else seen = true;
    const cx = () => ox + COLOMBO[0] * scale, cy = () => oy + COLOMBO[1] * scale;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!seen || document.hidden) return;
      const T = (now - t0) / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const hx = cx(), hy = cy();
      const R = 90, gap = 3.2, speed = scale * 0.32; // ripple: a ring leaving Colombo every 3.2 s
      for (const d of dots) {
        const bx = ox + d.x * scale, by = oy + d.y * scale;
        if (!reduce) {
          // pointer pushes dots away; a spring pulls them home
          const ax = bx + d.dx - px, ay = by + d.dy - py, dist = Math.hypot(ax, ay);
          if (dist < R && dist > 0.1) { const f = (1 - dist / R) * 1.6; d.vx += (ax / dist) * f; d.vy += (ay / dist) * f; }
          d.vx += -d.dx * 0.06; d.vy += -d.dy * 0.06; d.vx *= 0.82; d.vy *= 0.82;
          d.dx += d.vx; d.dy += d.vy;
        }
        const x = bx + d.dx, y = by + d.dy;
        const r0 = Math.hypot(bx - hx, by - hy);
        let glow = 0;
        if (!reduce) for (let k = 0; k < 2; k++) { const front = (((T + k * gap) % (gap * 2)) * speed); const off = Math.abs(r0 - front); if (off < 14) glow = Math.max(glow, 1 - off / 14); }
        const fade = Math.max(0, 1 - ((T % (gap * 2)) * speed) / (scale * 1.1));
        g.globalAlpha = 0.34 + glow * 0.6 * (0.4 + 0.6 * fade);
        g.fillStyle = glow > 0.35 ? P : A;
        const s = 1.6 + glow * 1.4;
        g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      // Colombo: pin + ping
      const ping = (T % 2) / 2;
      g.strokeStyle = P; g.lineWidth = 2; g.globalAlpha = reduce ? 0.5 : 1 - ping;
      g.beginPath(); g.arc(hx, hy, 6 + (reduce ? 6 : ping * 22), 0, 7); g.stroke();
      g.globalAlpha = 1; g.fillStyle = P; g.beginPath(); g.arc(hx, hy, 5.5, 0, 7); g.fill();
      if (logo.current) logo.current.style.transform = `translate(${hx}px, ${hy - 12 + (reduce ? 0 : Math.sin(T * 2) * 4)}px) translate(-50%, -100%)`;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (io) io.disconnect(); c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); };
  }, [base]);
  return (
    <div className="mk-island">
      <canvas ref={cv} role="img" aria-label="Sri Lanka drawn in dots, with Colombo marked: where Nibble is made" />
      <span ref={logo} className="mk-logo" aria-hidden="true"><img src="/logo.svg" alt="" width="44" height="44" /><em>Colombo</em></span>
    </div>
  );
}
