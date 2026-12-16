'use client';
// Home → "Made by two friends in Colombo": Colombo's skyline drawn in dots (lib/skyline.js), same look
// as the globe below. The Lotus Tower's bud slowly changes colour like it does at night, windows
// twinkle, the lake below shimmers with the reflection, the dots shy away from your pointer, and
// pointing at a building names it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SKY_W, SKY_H, GROUND, BUILDINGS, LOTUS, inside } from '../../lib/skyline';

const STEP = 3.6;
const LOTUS_COLORS = ['#ff8fc4', '#c9a7ff', '#7ee8c6', '#ffd166'];

function buildDots() {
  const out = [];
  const shapes = [...BUILDINGS.map((b) => ({ ...b, part: 'b' })), { name: LOTUS.name, poly: LOTUS.base, part: 'l' }, { name: LOTUS.name, poly: LOTUS.shaft, part: 'l' }, { name: LOTUS.name, poly: LOTUS.spire, part: 'l' }, { name: LOTUS.name, poly: LOTUS.bud, part: 'bud' }];
  for (let y = STEP / 2; y < GROUND; y += STEP) {
    for (let x = STEP / 2; x < SKY_W; x += STEP) {
      // last match wins, so the bud is drawn over the shaft
      let hit = null;
      for (const s of shapes) if (inside([x, y], s.poly)) hit = s;
      if (!hit) continue;
      out.push({ x, y, name: hit.name, part: hit.part, tw: Math.random() < 0.07 && hit.part === 'b' ? Math.random() * 6 : -1 });
    }
  }
  // the spire is thinner than a dot row: add a column of dots
  for (let y = 8; y < 40; y += STEP) out.push({ x: LOTUS.spire[0][0] + 2, y, name: LOTUS.name, part: 'l', tw: -1 });
  return out;
}

export default function MakersSkyline() {
  const cv = useRef(null);
  const [label, setLabel] = useState(null);
  const dots0 = useMemo(buildDots, []);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d');
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const css = getComputedStyle(c);
    const col = (v, f) => (css.getPropertyValue(v) || '').trim() || f;
    const A = col('--accent', '#7ee8c6'), P = col('--pink', '#ff8fc4'), Y = col('--new', '#ffc83d');
    const dots = dots0.map((d) => ({ ...d, dx: 0, dy: 0, vx: 0, vy: 0 }));
    let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0;
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr;
      k = Math.min(W / SKY_W, H / SKY_H); ox = (W - SKY_W * k) / 2; oy = (H - SKY_H * k) / 2;
    };
    size();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
    if (ro) ro.observe(c);
    let px = -1e4, py = -1e4, seen = false, raf = 0, shown = '';
    const t0 = performance.now();
    const move = (e) => {
      const r = c.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top;
      // name the building under the pointer
      const bx = (px - ox) / k, by = (py - oy) / k;
      let name = '';
      for (const d of dots0) if (d.name && Math.abs(d.x - bx) < STEP && Math.abs(d.y - by) < STEP) { name = d.name; break; }
      if (name !== shown) { shown = name; setLabel(name ? { name, x: px, y: py } : null); } else if (name) setLabel({ name, x: px, y: py });
    };
    const leave = () => { px = py = -1e4; shown = ''; setLabel(null); };
    c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave);
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.05 }) : null;
    if (io) io.observe(c); else seen = true;
    const lotusAt = (T) => {
      const i = Math.floor(T / 2.5) % LOTUS_COLORS.length;
      return LOTUS_COLORS[reduce ? 0 : i];
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!seen || document.hidden) return;
      const T = (now - t0) / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const R = 46 * k, r0 = Math.max(1, 1.15 * k);
      const bud = lotusAt(T);
      // crescent moon: dots in a disc, minus a shifted disc
      g.globalAlpha = 0.6; g.fillStyle = Y;
      for (let y = -12; y <= 12; y += STEP * 0.8) for (let x = -12; x <= 12; x += STEP * 0.8) {
        if (x * x + y * y <= 144 && (x - 6) ** 2 + (y + 3) ** 2 > 110) { g.beginPath(); g.arc(ox + (380 + x) * k, oy + (38 + y) * k, r0, 0, 7); g.fill(); }
      }
      for (const d of dots) {
        const bx = ox + d.x * k, by = oy + d.y * k;
        if (!reduce) {
          const ax = bx + d.dx - px, ay = by + d.dy - py, dist = Math.hypot(ax, ay);
          if (dist < R && dist > 0.1) { const f = (1 - dist / R) * 1.5; d.vx += (ax / dist) * f; d.vy += (ay / dist) * f; }
          d.vx += -d.dx * 0.07; d.vy += -d.dy * 0.07; d.vx *= 0.8; d.vy *= 0.8; d.dx += d.vx; d.dy += d.vy;
        }
        const x = bx + d.dx, y = by + d.dy;
        let color = A, a = 0.38 + (1 - d.y / GROUND) * 0.3;
        if (d.part === 'bud') { color = bud; a = 0.95; }
        else if (d.part === 'l') { color = A; a = 0.55; }
        else if (d.tw >= 0 && !reduce) { const on = Math.sin(T * 1.3 + d.tw * 3) > 0.55; if (on) { color = Y; a = 0.95; } }
        g.globalAlpha = a; g.fillStyle = color;
        g.beginPath(); g.arc(x, y, r0, 0, 7); g.fill();
        // the lake: a faint, wavy reflection under the ground line
        const ry = GROUND + (GROUND - d.y) * 0.32;
        if (ry < SKY_H - 2 && (Math.round(d.y / STEP) % 2 === 0)) {
          const wob = reduce ? 0 : Math.sin(T * 2 + d.y * 0.4) * 1.6 * k;
          g.globalAlpha = (d.part === 'bud' ? 0.4 : 0.12) * (1 - (ry - GROUND) / (SKY_H - GROUND));
          g.beginPath(); g.arc(x + wob, oy + ry * k, r0 * 0.9, 0, 7); g.fill();
        }
      }
      // shoreline
      g.globalAlpha = 0.5; g.fillStyle = A;
      for (let x = 2; x < SKY_W; x += STEP) { g.beginPath(); g.arc(ox + x * k, oy + (GROUND + 2) * k, r0 * 0.8, 0, 7); g.fill(); }
      // the bud's glow
      g.globalAlpha = reduce ? 0.18 : 0.14 + Math.sin(T * 2) * 0.05;
      const gx = ox + LOTUS.bud[9][0] * k, gy = oy + 72 * k;
      const grd = g.createRadialGradient(gx, gy, 0, gx, gy, 34 * k);
      grd.addColorStop(0, bud); grd.addColorStop(1, 'transparent');
      g.fillStyle = grd; g.beginPath(); g.arc(gx, gy, 34 * k, 0, 7); g.fill();
      g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (io) io.disconnect(); c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); };
  }, [dots0]);
  return (
    <div className="mk-sky">
      <canvas ref={cv} role="img" aria-label="Colombo's skyline drawn in dots: the Lotus Tower, the World Trade Center, Bank of Ceylon, Altair, Cinnamon Life, ITC Ratnadipa and One Galle Face" />
      {label && <span className="mk-tag" style={{ left: label.x, top: label.y }}>{label.name}</span>}
      <span className="mk-place">Colombo, Sri Lanka</span>
    </div>
  );
}
