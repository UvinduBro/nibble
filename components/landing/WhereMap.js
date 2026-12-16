'use client';
// Home → "From Colombo to everywhere": a dotted world map with arcs flying out of Colombo to every country
// Nibble is used in (from /api/where), a little pet sitting on Colombo, and a flag list underneath.
import { useEffect, useMemo, useRef, useState } from 'react';
import PetFigure from '../PetFigure';
import { MAP_W, MAP_H, DOTS, PTS } from '../../lib/worldMap';

const HOME = 'LK';
const dn = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const nameOf = (c) => (c === 'LK' ? 'Sri Lanka' : (dn && dn.of(c)) || c);

// a curved flight path: higher for longer trips, bending north (or south near the bottom of the map)
function arc([x1, y1], [x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
  const lift = Math.min(170, 28 + d * 0.34);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const up = my - lift > 12 ? -1 : 1;
  return `M${x1},${y1} Q${mx + (dy / d) * lift * 0.18},${my + up * lift} ${x2},${y2}`;
}

export default function WhereMap() {
  const box = useRef(null);
  const [countries, setCountries] = useState(null);
  const [go, setGo] = useState(false);
  const [hot, setHot] = useState('');
  useEffect(() => {
    let off = false;
    fetch('/api/where').then((r) => r.json()).then((j) => { if (!off) setCountries(Array.isArray(j.countries) && j.countries.length ? j.countries : [HOME]); }).catch(() => { if (!off) setCountries([HOME]); });
    return () => { off = true; };
  }, []);
  // fly only once the map scrolls into view
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setGo(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setGo(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const dots = useMemo(() => DOTS.split(';').map((p) => p.split(',').map(Number)), []);
  const home = PTS[HOME];
  const away = (countries || []).filter((c) => c !== HOME && PTS[c]);
  const n = (countries || []).length;

  return (
    <section className="lp-sec wm" aria-labelledby="wm-title">
      <div className="lp-wrap">
        <header className="lp-head center">
          <span className="lp-kicker">Sri Lanka and beyond</span>
          <h2 id="wm-title">From Colombo to desktops everywhere.</h2>
          <p>{countries && n > 1 ? `Nibble started on one desk in Colombo. Today pets are walking across screens in ${n} countries.` : 'Nibble started on one desk in Colombo, and now it’s on desktops around the world.'}</p>
        </header>

        <div ref={box} className={'wm-map' + (go ? ' go' : '')}>
          <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label={`World map with Nibble in ${n || 1} ${n === 1 ? 'country' : 'countries'}`}>
            <defs>
              <linearGradient id="wm-arc" x1="0" x2="1">
                <stop offset="0" stopColor="var(--accent)" />
                <stop offset="1" stopColor="var(--pink)" />
              </linearGradient>
              <radialGradient id="wm-glow"><stop offset="0" stopColor="var(--accent)" stopOpacity="0.5" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
            </defs>
            <g className="wm-dots">{dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.1" />)}</g>
            <circle cx={home[0]} cy={home[1]} r="60" fill="url(#wm-glow)" className="wm-homeglow" />
            {away.map((c, i) => {
              const d = arc(home, PTS[c]);
              const t = 3.2 + (i % 5) * 0.55;
              return (
                <g key={c} className={'wm-route' + (hot === c ? ' hot' : '') + (hot && hot !== c ? ' dim' : '')} style={{ '--i': i }}>
                  <path d={d} pathLength="1" className="wm-arc" stroke="url(#wm-arc)" />
                  <circle r="3.4" className="wm-flyer">
                    {go && <animateMotion dur={`${t}s`} begin={`-${((i * 0.83) % t).toFixed(2)}s`} repeatCount="indefinite" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.35 1" />}
                  </circle>
                  <circle cx={PTS[c][0]} cy={PTS[c][1]} r="4" className="wm-pin" />
                  <circle cx={PTS[c][0]} cy={PTS[c][1]} r="4" className="wm-ping" />
                </g>
              );
            })}
            <circle cx={home[0]} cy={home[1]} r="6" className="wm-home" />
            <circle cx={home[0]} cy={home[1]} r="6" className="wm-ping home" />
            {hot && PTS[hot] && (
              <g className="wm-tip" transform={`translate(${PTS[hot][0]},${PTS[hot][1] - 16})`}>
                <rect x={-(nameOf(hot).length * 4.2 + 14)} y="-22" width={nameOf(hot).length * 8.4 + 28} height="26" rx="13" />
                <text y="-4" textAnchor="middle">{nameOf(hot)}</text>
              </g>
            )}
          </svg>
          <span className="wm-pet" style={{ left: `${(home[0] / MAP_W) * 100}%`, top: `${(home[1] / MAP_H) * 100}%` }} aria-hidden>
            <PetFigure skin="mint" mood="sit" w={64} h={60} size={0.7} />
            <em>Colombo</em>
          </span>
        </div>

        <ul className="wm-list" aria-label="Countries where people use Nibble">
          {(countries || [HOME]).map((c) => (
            <li key={c} className={c === HOME ? 'home' : ''} onMouseEnter={() => setHot(c === HOME ? '' : c)} onMouseLeave={() => setHot('')} onFocus={() => setHot(c === HOME ? '' : c)} onBlur={() => setHot('')} tabIndex={0}>
              <img src={`/flags/${c}.svg`} alt="" width="21" height="14" loading="lazy" />
              {nameOf(c)}
              {c === HOME && <small>home</small>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
