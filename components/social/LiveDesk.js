'use client';
import { useEffect, useRef, useState } from 'react';
import { createStage } from '../../lib/stage';
import { loadNibble } from '../PetFigure';
import { EMOTES, EMOTE_SAY, MAX_TEXT } from '../../lib/social/social';

// The web version of your desktop: your pet + every online friend's pet, live.
// Hold your pet to talk to everyone, hold a friend's pet to whisper, double-click a friend to poke.
export default function LiveDesk({ social, state, onBell }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const stage = useRef(null);
  const pops = useRef([]);
  const live = useRef({ state, social });
  live.current = { state, social };
  const [compose, setCompose] = useState(null); // { pet, to, toName, x, y }
  const [text, setText] = useState('');
  const [pick, setPick] = useState(''); // who your own pet's message goes to: friend uid or 'all'
  const [ready, setReady] = useState(false);
  // subtle pet sounds on the web desk (off until you turn them on — browsers need a click first)
  const [soundOn, setSoundOn] = useState(false);
  const soundRef = useRef(false);
  soundRef.current = soundOn;
  useEffect(() => { try { setSoundOn(localStorage.getItem('nibble-web-sound') === '1'); } catch {} }, []);
  const toggleSound = () => {
    const v = !soundOn;
    setSoundOn(v);
    try { localStorage.setItem('nibble-web-sound', v ? '1' : '0'); } catch {}
    if (v && window.NibbleSound) { window.NibbleSound.unlock(); window.NibbleSound.play('happy'); }
  };
  const interact = (k) => {
    const s = stage.current;
    if (!s) return;
    if (!s.interact(k)) { const me = s.env.pets.find((p) => p.mine); if (me) { me.bubble = null; me.say('I need a buddy here for that! 🫂', 3); } }
  };
  const visitors = useRef(new Map()); // uid -> until (ms): friends' pets that stay even when offline
  const [vtick, setVtick] = useState(0);
  const visit = (uid, secs) => { visitors.current.set(uid, Math.max(visitors.current.get(uid) || 0, Date.now() + secs * 1000)); setVtick((n) => n + 1); };

  useEffect(() => {
    let s, ro, dead = false;
    loadNibble().then(() => {
      if (dead) return;
      s = createStage({
        canvas: canvas.current,
        getWins: () => [],
        hooks: {
          onHold(p) {
            const r = wrap.current.getBoundingClientRect();
            const x = Math.max(150, Math.min(r.width - 150, p.x)), y = Math.max(70, p.y - 95 * 1.1 * s.env.settings.size);
            setText('');
            setCompose(p.friend ? { pet: p, to: p.friend.uid, toName: p.friend.username, x, y } : { pet: p, x, y });
          },
          onDbl(p) {
            if (!p.friend) return false;
            live.current.social.send(p.friend.uid, 'poke').catch(() => {});
            pops.current.push({ text: EMOTES.poke, x: p.x, y: p.y - 70, t: 0, max: 1.4, size: 24 });
            p.enter && p.enter('dizzy', 1.2);
            return true;
          },
          decorate(ctx, u, pets, env, hold) {
            const D = window.NibbleSocialDraw;
            if (!D) return;
            if (hold && hold.k > 0) D.holdRing(ctx, hold.p, u, Math.min(1, hold.k));
            for (const p of pets) {
              if (p.friend) {
                D.nameTag(ctx, p, u, (p.friend.np || p.music ? '🎧 ' : '') + '@' + p.friend.username, p.friend.dnd ? '#ffd166' : '#7ee8c6');
                if (p.friend.typing && !p.bubble) D.thought(ctx, p, u, env.time);
              } else if (p.mine) {
                D.nameTag(ctx, p, u, 'you', '#ff8fd0');
                if (p.typingSelf && !p.bubble) D.thought(ctx, p, u, env.time);
              }
            }
            const list = pops.current;
            for (let i = list.length - 1; i >= 0; i--) if (!D.pop(ctx, list[i], 1 / 60)) list.splice(i, 1);
          },
        },
      });
      s.env.settings.chatty = 'quiet';
      s.env.sound = (name, opts) => { if (soundRef.current && window.NibbleSound) window.NibbleSound.play(name, opts); };
      stage.current = s;
      ro = new ResizeObserver(() => s.resize());
      ro.observe(wrap.current);
      setReady(true);
    });
    return () => { dead = true; ro && ro.disconnect(); s && s.destroy(); stage.current = null; };
  }, []);

  // a friend's pet on the desk (spawns it if it isn't here yet)
  const petOf = (uid) => {
    const s = stage.current;
    if (!s) return null;
    let p = s.env.pets.find((q) => q.friend && q.friend.uid === uid);
    if (p) return p;
    const f = live.current.state.friends.find((x) => x.uid === uid);
    if (!f) return null;
    p = s.addPet(f.skin, f.petName || f.username, { friend: f });
    p.greeted = true;
    p.speak = () => false;
    return p;
  };

  // deadline reminders: your pet on the desk hops and says it
  useEffect(() => {
    const say = (r) => {
      const s = stage.current;
      const me = s && s.env.pets.find((p) => p.mine);
      if (!me || !r) return false;
      me.bubble = null;
      me.say(String(r.text || '').slice(0, 140), 12);
      if (me.grounded && me.grounded()) me.enter('wave', 1.8);
      window.__nibbleRem = null;
      return true;
    };
    const onRemind = (e) => say(e.detail);
    window.addEventListener('nibble-remind', onRemind);
    // a reminder that fired while you were on another tab: say it now (if it's recent)
    const t = setTimeout(() => { const p = window.__nibbleRem; if (p && Date.now() - p.at < 10 * 60_000) say(p.r); }, 1200);
    return () => { window.removeEventListener('nibble-remind', onRemind); clearTimeout(t); };
  }, [ready]);

  // a reminder rang and you haven't opened Reminders yet: your pet holds up a ringing bell (tap it to go
  // there) and every 90 seconds it reminds you again
  const bell = useRef(null);
  const alertsN = (state.remAlerts || []).length;
  useEffect(() => {
    if (!alertsN) return;
    let raf;
    const loop = () => {
      const s = stage.current, el = bell.current;
      const me = s && s.env.pets.find((p) => p.mine);
      if (el && me) {
        const sz = (s.env.settings && s.env.settings.size) || 1;
        const u = 1.1 * sz, D = window.NibbleSocialDraw;
        const hy = D && D.headY ? D.headY(me, u) : me.y - 60 * u; // beside its head, clear of speech bubbles
        el.style.transform = `translate(${Math.round(me.x + 44 * u - 19)}px, ${Math.round(hy - 8)}px)`;
        el.style.opacity = me.poofed || me.hidden ? '0' : '1';
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    const nag = setInterval(() => {
      const s = stage.current, a = (live.current.state.remAlerts || [])[0];
      const me = s && s.env.pets.find((p) => p.mine);
      if (!me || !a || me.bubble) return;
      me.say(`🔔 Psst! “${a.title || 'Your reminder'}”. Tap my bell 👆`, 5);
      if (me.grounded && me.grounded()) me.enter('wave', 1.2);
    }, 90_000);
    return () => { cancelAnimationFrame(raf); clearInterval(nag); };
  }, [alertsN, ready]);

  useEffect(() => {
    const onBring = (e) => visit(e.detail, 30 * 60);
    window.addEventListener('nibble-bring', onBring);
    const t = setInterval(() => { for (const [uid, until] of visitors.current) if (until < Date.now()) { visitors.current.delete(uid); setVtick((n) => n + 1); } }, 5000);
    return () => { window.removeEventListener('nibble-bring', onBring); clearInterval(t); };
  }, []);

  // keep pets in sync with your profile + online friends (+ visitors)
  useEffect(() => {
    const s = stage.current;
    if (!s || !state.profile) return;
    const env = s.env;
    env.about = state.about || null; // "About me" shapes what your pet thinks about
    let mine = env.pets.find((p) => p.mine);
    if (!mine) {
      mine = s.addPet(state.profile.skin || 'mint', state.profile.petName || 'Nibble', { mine: true });
      mine.greeted = true;
    }
    mine.skinKey = state.profile.skin || 'mint';
    mine.name = state.profile.petName || 'Nibble';
    mine.acc = state.profile.acc || []; mine.tint = state.profile.tint || ''; mine.makeup = state.profile.makeup || ''; mine.setStyle && mine.setStyle(state.profile.style);
    const show = state.prefs.dnd ? [] : state.friends.filter((f) => f.online || (visitors.current.get(f.uid) || 0) > Date.now());
    const ids = new Set(show.map((f) => f.uid));
    for (const p of env.pets.slice()) if (p.friend && !ids.has(p.friend.uid)) s.removePetObj(p);
    for (const f of show) {
      let p = env.pets.find((q) => q.friend && q.friend.uid === f.uid);
      if (!p) {
        p = s.addPet(f.skin, f.petName || f.username, { friend: f });
        p.greeted = true;
        p.speak = () => false; // friends' pets only say what your friend types
      }
      p.friend = f;
      p.skinKey = f.skin;
      p.acc = f.acc || []; p.tint = f.tint || ''; p.makeup = f.makeup || ''; p.setStyle && p.setStyle(f.style);
    }
    const mu = state.music && state.music.room;
    const room = new Set(mu ? mu.present : []);
    for (const p of env.pets) p.music = !!(mu && mu.playing && mu.track && (p.mine || (p.friend && room.has(p.friend.uid))));
  }, [ready, state.profile, state.friends, state.prefs, state.about, state.music && state.music.room, vtick]);

  // incoming messages → bubbles & reactions
  useEffect(() => {
    if (!social) return;
    return social.onMessage((m) => {
      const s = stage.current;
      if (!s || live.current.state.prefs.dnd) return;
      const env = s.env;
      const mine = env.pets.find((p) => p.mine);
      // whatever a friend sends is said by THEIR pet, so bring it over if it isn't here
      if (m.mine) return;
      if (!env.pets.some((q) => q.friend && q.friend.uid === m.from)) visit(m.from, m.kind === 'visit' ? 10 * 60 : 90);
      const from = petOf(m.from);
      if (m.kind === 'say' || m.kind === 'whisper') {
        if (from) { from.bubble = null; from.say(m.text, Math.min(10, 3.5 + m.text.length * 0.08)); }
        return;
      }
      if (m.kind === 'visit') {
        if (from) { from.bubble = null; from.say(`Hi! @${m.fromName} sent me to visit 👋`, 5); }
        return;
      }
      if (!mine) return;
      // their pet comes over to yours and acts it out
      if (from && s.act && s.act(m.kind, from, mine)) { pops.current.push({ text: EMOTES[m.kind] || '✨', x: mine.x, y: mine.y - 70, t: 0, max: 1.6, size: 26 }); return; }
      {
        pops.current.push({ text: EMOTES[m.kind] || '✨', x: mine.x, y: mine.y - 70, t: 0, max: 1.6, size: 26 });
        if (from) {
          pops.current.push({ text: EMOTES[m.kind] || '✨', x: from.x, y: from.y - 70, t: 0, max: 1.6, size: 26 });
          from.bubble = null;
          from.say(EMOTE_SAY[m.kind] || 'hi!', 3.5);
        }
        if ((m.kind === 'hug' || m.kind === 'kiss') && from && mine.grounded()) {
          // the friend's pet hops over next to yours (or drops in right beside it)
          const side = from.x < mine.x ? -1 : 1;
          from.x = mine.x + side * 46; if (from.grounded()) from.y = mine.y; from.dir = -side; mine.dir = side;
          from.enter('happy', 2); s.emit('dust', from.x, from.y, { n: 6 });
        }
        if (m.kind === 'dance') mine.command({ type: 'dance' }, env);
        else if (m.kind === 'poke' || m.kind === 'tickle') mine.enter('dizzy', 1.2);
        else mine.enter('happy', 1.6);
        if (m.kind === 'hug' || m.kind === 'kiss' || m.kind === 'heart') for (let i = 0; i < 5; i++) s.emit('heart', mine.x + (i - 2) * 6, mine.y - 40, { delay: i * 0.12 });
      }
    });
  }, [social]);

  // you sent something: your pet runs over to theirs and does it
  useEffect(() => {
    if (!social || !social.onSent) return;
    return social.onSent((m) => {
      const s = stage.current;
      if (!s || !m || !m.to || m.to === 'all' || m.kind === 'say' || m.kind === 'whisper' || m.kind === 'visit') return;
      const mine = s.env.pets.find((p) => p.mine);
      if (!mine) return;
      if (!s.env.pets.some((q) => q.friend && q.friend.uid === m.to)) visit(m.to, 60);
      const to = petOf(m.to);
      if (to && s.act(m.kind, mine, to)) pops.current.push({ text: EMOTES[m.kind] || '✨', x: mine.x, y: mine.y - 70, t: 0, max: 1.6, size: 26 });
    });
  }, [social]);

  const close = () => {
    if (compose && compose.pet) compose.pet.typingSelf = false;
    setCompose(null);
    setText('');
    social.setTyping(false).catch(() => {});
  };
  const ownTo = () => (pick === 'all' ? 'all' : (state.friends.find((f) => f.uid === pick) || state.friends[0] || {}).uid || 'all');
  const send = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return close();
    let c = compose;
    if (!c.to && ownTo() !== 'all') {
      const f = state.friends.find((x) => x.uid === ownTo());
      c = { ...c, to: f.uid, toName: f.username, fromMine: true };
    }
    close();
    if (c.fromMine) {
      await social.send(c.to, 'whisper', t).catch(() => {});
      c.pet.bubble = null;
      c.pet.say(`🔒 @${c.toName}: ${t}`, Math.min(9, 3 + t.length * 0.08));
    } else if (c.to) {
      await social.send(c.to, 'whisper', t).catch(() => {});
      const mine = stage.current?.env.pets.find((p) => p.mine);
      if (mine) { mine.bubble = null; mine.say(`→ @${c.toName}: ${t}`, 4); }
    } else {
      await social.say(t).catch(() => {});
      c.pet.bubble = null;
      c.pet.say(t, Math.min(9, 3 + t.length * 0.08));
    }
  };
  const onType = (v) => {
    setText(v);
    const to = compose.to || (ownTo() === 'all' ? '' : ownTo());
    if (!compose.to) compose.pet.typingSelf = !!v;
    social.setTyping(!!v, to).catch(() => {});
  };

  const pt = (e) => { const r = canvas.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const online = state.friends.filter((f) => f.online).length;

  return (
    <div className="sa-desk" ref={wrap}>
      <div className="sa-taskbar"><span>⊞</span><span className="sa-clock">{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
      <canvas
        ref={canvas}
        onPointerDown={(e) => { const [x, y] = pt(e); if (stage.current?.down(x, y)) e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const [x, y] = pt(e); stage.current?.move(x, y); e.currentTarget.style.cursor = stage.current?.over(x, y) ? 'grab' : 'default'; }}
        onPointerUp={() => stage.current?.up()}
        onPointerCancel={() => stage.current?.up()}
        onPointerLeave={() => stage.current?.leave()}
        onDoubleClick={(e) => { const [x, y] = pt(e); stage.current?.dbl(x, y); }}
      />
      <div className="sa-desk-hud">
        <span className="sa-dot on" /> {online ? `${online} friend${online > 1 ? 's' : ''} here` : 'No friends online yet'}
        <span className="sa-hint">Hold your pet, let go, pick a friend and type · hold a friend's pet to message them · double-click to poke · shake your pet to poof it away</span>
      </div>
      <div className="sa-desk-play">
        {online > 0 && [['chat', '💬'], ['play', '🕺'], ['snuggle', '🤗'], ['annoy', '😜'], ['argue', '😤']].map(([k, i]) => (
          <button key={k} title={{ chat: 'Chat', play: 'Dance-off', snuggle: 'Cuddle', annoy: 'Tease', argue: 'Squabble' }[k]} onClick={() => interact(k)}>{i}</button>
        ))}
        <button title={soundOn ? 'Sounds on' : 'Sounds off'} onClick={toggleSound} className={soundOn ? '' : 'off'}>{soundOn ? '🔈' : '🔇'}</button>
      </div>
      {alertsN > 0 && (
        <button ref={bell} type="button" className="pet-bell" onClick={onBell} title="A reminder rang: tap to see it" aria-label={`${alertsN} reminder${alertsN > 1 ? 's' : ''} waiting. Open Reminders`}>
          <span className="pb-ic" aria-hidden="true">🔔</span>
          {alertsN > 1 && <em>{alertsN}</em>}
        </button>
      )}
      {compose && (
        <form className="sa-compose" style={{ left: compose.x, top: compose.y }} onSubmit={send}>
          {compose.to
            ? <span className="sa-compose-to">🔒 Private to @{compose.toName}</span>
            : (
              <select className="sa-compose-sel" value={ownTo()} onChange={(e) => setPick(e.target.value)} onMouseDown={(e) => e.stopPropagation()}>
                {state.friends.map((f) => <option key={f.uid} value={f.uid}>🔒 Private to @{f.username}</option>)}
                <option value="all">📣 All friends</option>
              </select>
            )}
          <input autoFocus value={text} maxLength={MAX_TEXT} onChange={(e) => onType(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && close()} onBlur={(e) => { if (!e.relatedTarget || !e.currentTarget.form.contains(e.relatedTarget)) setTimeout(close, 150); }} placeholder="Type something short…" />
          <em>{MAX_TEXT - text.length}</em>
        </form>
      )}
    </div>
  );
}
