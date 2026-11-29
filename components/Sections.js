'use client';
import { useEffect, useState } from 'react';
import PetFigure, { useNibble } from './PetFigure';
import release from '../public/version.json';
import { MS_STORE, DL_WIN, DL_MAC } from '../lib/facts';

const FEATURES = [
  { mood: 'walk', skin: 'ocean', t: 'Walks on every window', d: 'Window tops become platforms. It only uses the visible parts, skips anything covered by another window, and hops between them.' },
  { mood: 'wave', skin: 'hikari', t: 'Anime crew + special moves', d: 'Eight original anime-style characters, each with a signature move: shadow step, sparkle transform, iai dash, rocket boost, rage mode, spirit float, cloud surf, drop the beat.', tag: 'New' },
  { mood: 'thrown', skin: 'lava', t: 'Drag, throw, bounce', d: 'Real physics, wall bounces, the occasional wall-grab, and a dizzy, angry landing if you overdo it.' },
  { mood: 'work', skin: 'volt', t: 'Codes along with you', d: 'Open VS Code, Figma, Photoshop or Blender and it pulls out a tiny laptop and gets to work.' },
  { mood: 'dance', skin: 'lavender', t: 'Vibes to your music', d: 'Spotify in focus means headphones on and a dance break.' },
  { mood: 'happy', skin: 'kuro', t: 'Anime emotes', d: 'Sweat drops when you grab it, anger marks after a hard landing, blush when petted, speed lines when it runs.', tag: 'New' },
  { mood: 'sleep', skin: 'yuki', t: 'Naps when you\'re away', d: 'Uses system idle time: dozes off when you leave and says hi when you\'re back.' },
  { mood: 'idle', skin: 'tetsu', t: 'Break reminders', d: 'Every 30–90 minutes (your choice) it waves you down to stretch, drink water and rest your eyes.' },
];

export function Features() {
  return (
    <div className="features">
      {FEATURES.map((f) => (
        <article key={f.t} className="feat reveal">
          {f.tag && <span className="new">{f.tag}</span>}
          <PetFigure skin={f.skin} mood={f.mood} size={1} w={150} h={120} />
          <h3>{f.t}</h3>
          <p>{f.d}</p>
        </article>
      ))}
    </div>
  );
}

const TABS = [
  { k: 'char_mojo', label: 'Mojo', mood: 'dance', skin: 'mojo' },
  { k: 'char_kaze', label: 'Kaze', mood: 'idle', skin: 'kaze' },
  { k: 'char_hikari', label: 'Hikari', mood: 'wave', skin: 'hikari' },
  { k: 'char_tetsu', label: 'Tetsu', mood: 'idle', skin: 'tetsu' },
  { k: 'char_volt', label: 'Volt', mood: 'work', skin: 'volt' },
  { k: 'char_kuro', label: 'Kuro', mood: 'happy', skin: 'kuro' },
  { k: 'char_yuki', label: 'Yuki', mood: 'sleep', skin: 'yuki' },
  { k: 'char_kumo', label: 'Kumo', mood: 'wave', skin: 'kumo' },
  { k: 'code', label: 'In VS Code', mood: 'work', skin: 'peach' },
  { k: 'design', label: 'In Figma', mood: 'work', skin: 'lavender' },
  { k: 'ads', label: 'In Ads Manager', mood: 'wave', skin: 'goldie' },
  { k: 'lateNight', label: 'After midnight', mood: 'sleep', skin: 'midnight' },
];

export function Quotes() {
  const ready = useNibble();
  const [tab, setTab] = useState(TABS[0]);
  const [lines, setLines] = useState([]);
  useEffect(() => {
    if (!ready) return;
    const all = (window.NibbleLines.L[tab.k] || []).map((s) => s.split('{name}').join('Nibble'));
    setLines(all.slice().sort(() => Math.random() - 0.5).slice(0, 3));
  }, [ready, tab]);
  return (
    <div className="quotes reveal">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.k} role="tab" aria-selected={t.k === tab.k} className={t.k === tab.k ? 'on' : ''} onClick={() => setTab(t)}>{t.label}</button>
        ))}
      </div>
      <div className="quote-stage">
        <PetFigure skin={tab.skin} mood={tab.mood} size={1.5} w={200} h={170} />
        <div className="bubbles">
          {lines.map((l, i) => <div key={tab.k + l} className="bubble" style={{ animationDelay: `${i * 0.12}s` }}>{l}</div>)}
        </div>
      </div>
    </div>
  );
}

export function Download() {
  const [os, setOs] = useState('win');
  const [mac, setMac] = useState(null); // { ready, version, signed, notarized, size }
  useEffect(() => { fetch('/api/mac-release').then((r) => r.json()).then(setMac).catch(() => setMac({ ready: false })); }, []);
  useEffect(() => {
    if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) setOs('mac');
  }, []);
  return (
    <div className="dl reveal">
      <div className="dl-os" role="tablist">
        <button role="tab" aria-selected={os === 'win'} className={os === 'win' ? 'on' : ''} onClick={() => setOs('win')}>⊞ Windows</button>
        <button role="tab" aria-selected={os === 'mac'} className={os === 'mac' ? 'on' : ''} onClick={() => setOs('mac')}>⌘ Mac</button>
      </div>
      <div className="dl-main">
        <div className="dl-pets">
          <PetFigure skin="mojo" mood="wave" size={1.2} w={130} h={130} />
          <PetFigure skin="mint" mood="wave" size={1.5} w={160} h={170} />
          <PetFigure skin="hikari" mood="happy" size={1.2} w={130} h={130} />
        </div>
        {os === 'win' ? (
          <div className="dl-cta">
            <a className="dl-store" href={MS_STORE + "?mode=direct"} target="_blank" rel="noopener">
              <img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Get it from Microsoft" width={176} height={52} />
              <span><b>Recommended</b>Installs and updates through the Microsoft Store. No security warnings.</span>
            </a>
            <p className="dl-or">or download the installer directly</p>
            <a className="btn big" href={DL_WIN}>⬇ Download Nibble {release.version} (.exe)</a>
            <p className="dl-meta">Windows 10 / 11 · 64-bit · installer + ~110 MB runtime · free</p>
            <p className="dl-upd">Already have Nibble? Download and run the installer again (or use <b>Update Nibble</b> in the tray menu). Your pets and settings stay.</p>
            <a className="btn ghost dl-guide" href="/install-help#windows">🛡️ Windows blocked it? Step-by-step help</a>
            <a className="btn ghost dl-guide" href="/Nibble-Reinstall-Guide.pdf" target="_blank" rel="noopener">📄 How to reinstall the latest version</a>
          </div>
        ) : (
          <div className="dl-cta">
            <a className="btn big" href={DL_MAC}>⬇ Download Nibble {mac && mac.version ? mac.version + ' ' : ''}for Mac (.dmg)</a>
            <p className="dl-meta">macOS 12 Monterey or newer · Apple silicon and Intel · {mac && mac.size ? Math.round(mac.size / 1048576) + ' MB' : 'about 200 MB'} · free{mac && mac.notarized ? ' · signed and notarized by Apple ✓' : ''}</p>
            {!(mac && mac.notarized) && <p className="dl-upd">First time only: macOS may say it can’t check Nibble. Open <b>System Settings → Privacy &amp; Security</b>, scroll down and click <b>Open Anyway</b>.</p>}
            <p className="dl-upd">Updates install from the menu bar icon (<b>Update Nibble</b>). Your pets and settings stay.</p>
            <a className="btn ghost dl-guide" href="/install-help#mac">🛡️ Mac blocked it, or says it’s damaged? Step-by-step help</a>
          </div>
        )}
      </div>
      <div className="dl-bottom">
        <div className="changelog">
          <div className="kicker">What's new in {release.version}</div>
          <ul>{release.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
        {os === 'win' ? (
          <ol className="steps">
            <li><b>Run Get-Nibble.exe.</b> A small Nibble setup window opens. First time only, Windows SmartScreen may say "unknown publisher". Click <i>More info → Run anyway</i> (it's safe; it just isn't code-signed yet). Blocked by Defender, Smart App Control or your antivirus? See the <a href="/install-help#windows"><u>install help</u></a>.</li>
            <li><b>It fetches the runtime</b> (Electron, ~110 MB) from GitHub and checks its SHA-256 before installing. You'll see the progress bar fill.</li>
            <li><b>Nibble drops onto your screen</b>, installed to <code>%LOCALAPPDATA%\Programs\Nibble</code> with Start menu and Desktop shortcuts, and listed in <i>Add or remove programs</i>.</li>
            <li><b>Say hi to friends:</b> double-click the tray icon to open the Nibble Hub, sign in with Google or email and add friends by username.</li>
            <li><b>Uninstall</b> any time from <i>Settings → Apps</i>, or Start → <i>Uninstall Nibble</i>.</li>
          </ol>
        ) : (
          <ol className="steps">
            <li><b>Open Nibble.dmg</b> and drag <i>Nibble</i> onto <i>Applications</i>.</li>
            <li><b>Open Nibble</b> from Applications (or Launchpad). {mac && mac.notarized ? 'It’s signed and checked by Apple, so it opens straight away.' : <>First time only, if macOS says it can’t check it: System Settings → Privacy &amp; Security → Open Anyway. Says it’s damaged? See the <a href="/install-help#mac"><u>install help</u></a>.</>}</li>
            <li><b>The pets drop onto your screen.</b> Nibble lives in the menu bar (top right), not the Dock.</li>
            <li><b>Say hi to friends:</b> click the Nibble icon in the menu bar (top right) → <i>Open Nibble Hub</i>, then sign in and add friends.</li>
            <li><b>Uninstall:</b> quit Nibble from the menu bar, then drag <i>Nibble</i> from Applications to the Bin.</li>
          </ol>
        )}
      </div>
    </div>
  );
}
