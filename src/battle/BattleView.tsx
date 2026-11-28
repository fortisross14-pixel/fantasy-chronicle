import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Thumb } from '../ui/thumbs';
import { ABILITIES, HERO_CLASSES } from '../game/data';
import type { BattleOutcome } from '../game/state';
import { reducedMotion, setMode, settings, sfx, type Sfx } from '../ui/audio';
import { BattleRenderer } from './render';
import { Battle, active, fighting, type BattleSetup, type BUnit } from './sim';

/** Battles run at 70% of real time, so manoeuvres can be read and answered. */
const BATTLE_PACE = 0.7;

const SPELL_ICON: Record<string, string> = { warcry: 'flag', cleave: 'arms', fireball: 'fire', blizzard: 'snow', heal: 'spark', rally: 'banner', volley: 'bow', snare: 'web' };
const KIND_GLYPH: Record<string, string> = { sword: '⚔', spear: '🔱', bow: '🏹', cav: '🐎' };

/** Plain-language state of a regiment, most important first. */
function stateLabel(u: BUnit, t: number): { text: string; cls: string } {
  if (u.state === 'dead') return { text: 'Lost', cls: 'dead' };
  if (u.state === 'fled') return { text: 'Fled', cls: 'dead' };
  if (u.state === 'rout') return { text: 'Routing', cls: 'rout' };
  if (u.isHero) return { text: u.state === 'fight' ? 'Fighting' : 'Hero', cls: 'ok' };
  if (t - u.flankT < 1.5) return { text: 'Flanked!', cls: 'rout' };
  if (u.morale < 25) return { text: 'Low morale', cls: 'warn' };
  if (u.blocked) return { text: u.state === 'fight' ? 'Battering gate' : 'Blocked by gate', cls: 'warn' };
  if (u.ford) return { text: 'In the ford', cls: 'warn' };
  if (u.state === 'fight' && u.chargeBuff > 0) return { text: 'Charging', cls: 'fight' };
  if (u.state === 'fight') return { text: 'Fighting', cls: 'fight' };
  if (u.range > 0 && u.ammo <= 0) return { text: 'Out of ammo', cls: 'warn' };
  if (u.kind === 'spear' && !u.moving) return { text: 'Braced', cls: 'ok' };
  return { text: u.state === 'move' ? 'Moving' : 'Ready', cls: 'ok' };
}

export function BattleView({ setup, onDone }: { setup: BattleSetup; onDone: (o: BattleOutcome) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const battle = useMemo(() => new Battle(setup), [setup]);
  const rendRef = useRef<BattleRenderer | null>(null);
  const [, setTick] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [started, setStarted] = useState(false);
  const [sel, setSel] = useState<number[]>([]);
  const [multi, setMulti] = useState(false);
  const [casting, setCasting] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const live = useRef({ speed, sel, multi, casting });
  live.current = { speed, sel, multi, casting };
  const ps = battle.playerSide;
  const mine = battle.units.filter((u) => u.side === ps);
  const hero = battle.heroOf(ps);

  const flash = (t: string) => { setMsg(t); window.setTimeout(() => setMsg((m) => (m === t ? '' : m)), 1800); };
  const begin = (sp: number) => {
    if (battle.deploying) { battle.begin(); sfx('horn'); }
    setSpeed(sp);
    setStarted(true);
  };

  useEffect(() => {
    setMode('battle');
    const r = new BattleRenderer(canvasRef.current!, battle);
    r.shake = settings.shake && !reducedMotion();
    rendRef.current = r;
    r.rig.onTap = (x, z, ev) => {
      const L = live.current;
      if (L.casting !== null) {
        const err = battle.cast(ps, L.casting, x, z);
        if (err) { flash(err); sfx('error'); }
        setCasting(null);
        return;
      }
      const u = battle.unitAt(x, z);
      if (u && u.side === ps) {
        sfx('click');
        if (L.multi || ev.shiftKey || ev.ctrlKey) setSel(L.sel.includes(u.id) ? L.sel.filter((i) => i !== u.id) : [...L.sel, u.id]);
        else setSel([u.id]);
      } else if (L.sel.length) {
        if (battle.deploying) { battle.deployTo(L.sel, x, z); r.snap(); sfx('click'); }
        else if (u && fighting(u)) { battle.orderAttack(L.sel, u.id); sfx('march'); }
        else { battle.orderMove(L.sel, x, z); sfx('click'); }
      }
    };
    let raf = 0, last = performance.now(), acc = 0, uiT = 0, clashT = 0, volleyT = 0, wasOver = false;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // battles run a little slower than real time so manoeuvres can be read and answered
      const simDt = document.hidden ? 0 : dt * live.current.speed * BATTLE_PACE;
      acc += simDt;
      while (acc >= 0.05) { battle.step(0.05); acc -= 0.05; }
      r.selection.clear();
      for (const id of live.current.sel) r.selection.add(id);
      r.frame(dt, simDt);

      // sound: queued events plus a clash texture that follows how much fighting there is
      volleyT -= dt;
      for (const s of battle.sounds) {
        if (s === 'volley') { if (volleyT <= 0) { sfx('volley'); volleyT = 0.35; } }
        else sfx(s as Sfx);
      }
      battle.sounds.length = 0;
      clashT -= simDt;
      if (clashT <= 0 && simDt > 0) {
        let n = 0;
        for (const u of battle.units) if (u.state === 'fight') n++;
        if (n) sfx('clash', Math.min(1, 0.4 + n / 12));
        clashT = n ? Math.max(0.07, 0.5 / n) + Math.random() * 0.08 : 0.3;
      }
      if (battle.winner !== null && !wasOver) { wasOver = true; sfx(battle.winner === ps ? 'victory' : 'defeat'); }

      uiT += dt;
      if (uiT > 0.2) { uiT = 0; setTick((n) => n + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ') { e.preventDefault(); if (battle.deploying) begin(1); else setSpeed((s) => (s ? 0 : 1)); }
      if (e.key === 'Escape') { setSel([]); setCasting(null); }
      if ((e.key === 'a' && (e.ctrlKey || e.metaKey)) || e.key === 'Tab') { e.preventDefault(); setSel(battle.units.filter((u) => u.side === ps && fighting(u)).map((u) => u.id)); }
      if (e.key === '1') useAbility(0);
      if (e.key === '2') useAbility(1);
    };
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); r.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle]);

  const useAbility = (slot: number) => {
    if (!hero?.hero || !active(hero) || battle.deploying) return;
    const ab = ABILITIES[HERO_CLASSES[hero.hero.cls].abilities[slot]];
    if (battle.cds[ps][slot] > 0) return;
    if (ab.target === 'self') { const err = battle.cast(ps, slot, hero.x, hero.z); if (err) flash(err); }
    else { setCasting(slot); flash(`Tap the target for ${ab.name}`); }
  };

  const myMen = battle.menOf(ps), foeMen = battle.menOf(1 - ps);
  const share = myMen + foeMen > 0 ? myMen / (myMen + foeMen) : 0.5;
  const over = battle.winner !== null;
  const won = battle.winner === ps;
  const selectAll = () => {
    const us = mine.filter(fighting);
    setSel(us.map((u) => u.id));
    const r = rendRef.current;
    if (r && us.length) { r.rig.tx = us.reduce((a, u) => a + u.x, 0) / us.length; r.rig.tz = us.reduce((a, u) => a + u.z, 0) / us.length; }
  };
  const mm = Math.floor(battle.time / 60), ss = Math.floor(battle.time % 60);
  const rig = rendRef.current?.rig;
  const gate = battle.wallZ !== null ? battle.gateHp / battle.gateMax : null;
  const attacking = ps === 0;

  return (
    <div className="battle">
      <canvas ref={canvasRef} className={casting !== null ? 'casting' : ''} />
      <div className="b-top">
        <div className="b-balance">
          <span className="b-side" style={{ color: setup.sides[ps].color }}>{setup.sides[ps].name} · {myMen}</span>
          <div className="b-bar"><i style={{ width: `${share * 100}%`, background: setup.sides[ps].color }} /><b style={{ background: setup.sides[1 - ps].color }} /></div>
          <span className="b-side" style={{ color: setup.sides[1 - ps].color }}>{foeMen} · {setup.sides[1 - ps].name}</span>
        </div>
        <div className="b-ctrl">
          <span className="b-time">{mm}:{String(ss).padStart(2, '0')}</span>
          <button aria-label="Pause" className={speed === 0 ? 'on' : ''} onClick={() => setSpeed(0)}><Icon n="pause" size={18} /></button>
          <button aria-label="Play" className={speed === 1 ? 'on' : ''} onClick={() => begin(1)}><Icon n="play" size={18} /></button>
          <button aria-label="Fast" className={speed === 2 ? 'on' : ''} onClick={() => begin(2)}><Icon n="fast" size={18} /></button>
          <button className="danger" onClick={() => { if (window.confirm('Withdraw and concede the battle?')) battle.withdraw(); }}>Withdraw</button>
        </div>
      </div>

      {gate !== null && !over && (
        <div className="b-gate">
          <span>{battle.anyOpen() ? (attacking ? 'A gate is down: charge through' : 'A gate has fallen: hold the breach') : attacking ? 'Tap a gate to send troops at it' : 'The gates hold'}</span>
          {battle.gates.map((gt) => (
            <div className="gate-row" key={gt.name}>
              <em>{gt.name}</em>
              <div className="meter"><u style={{ width: `${(gt.hp / gt.max) * 100}%`, background: gt.hp / gt.max > 0.5 ? '#62c98a' : '#e8c14a' }} /></div>
            </div>
          ))}
          {attacking && !battle.anyOpen() && <span className="dim">The postern is weaker but narrow, and its towers shoot hard at anyone near it.</span>}
        </div>
      )}
      {setup.river && !over && battle.deploying && <div className="b-river">River ahead: the bridge is fast, the ford is slow and leaves troops easier to hit.</div>}
      {battle.deploying && !over && (
        <div className="b-deploy">
          <div><b>Deploy your army</b><span>Tap a regiment, then tap inside the blue zone to place it.</span></div>
          <button className="primary" onClick={() => { begin(1); if (!sel.length) selectAll(); }}>Begin battle</button>
        </div>
      )}
      {msg && <div className="b-msg">{msg}</div>}

      <div className="b-cam">
        <button aria-label="Zoom in" onClick={() => rig?.zoomBy(0.8)}><Icon n="plus" size={18} /></button>
        <button aria-label="Zoom out" onClick={() => rig?.zoomBy(1.25)}><Icon n="minus" size={18} /></button>
        <button aria-label="Turn left" onClick={() => rig?.turnBy(0.4)}><Icon n="turnl" size={18} /></button>
        <button aria-label="Turn right" onClick={() => rig?.turnBy(-0.4)}><Icon n="turnr" size={18} /></button>
      </div>

      {hero?.hero && !battle.deploying && (
        <div className="b-abilities">
          {HERO_CLASSES[hero.hero.cls].abilities.map((id, slot) => {
            const ab = ABILITIES[id];
            const cd = battle.cds[ps][slot];
            const dead = !active(hero);
            return (
              <button key={id} className={`ability ${casting === slot ? 'on' : ''}`} disabled={dead || cd > 0} onClick={() => useAbility(slot)} title={ab.desc}>
                <span className="glyph"><Icon n={SPELL_ICON[ab.id] ?? 'hero'} size={30} /></span>
                <span className="nm">{ab.name}</span>
                {cd > 0 && <span className="cd">{Math.ceil(cd)}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="b-bottom">
        <div className="b-tools">
          <button onClick={selectAll}>All</button>
          <button className={multi ? 'on' : ''} onClick={() => setMulti(!multi)}>Multi</button>
          <button onClick={() => battle.halt(sel)} disabled={!sel.length || battle.deploying}>Halt</button>
        </div>
        <div className="b-tools">
          <button onClick={() => { battle.reform(sel, true); rendRef.current?.snap(); }} disabled={!sel.length}>Wider</button>
          <button onClick={() => { battle.reform(sel, false); rendRef.current?.snap(); }} disabled={!sel.length}>Deeper</button>
          <button onClick={() => setSel([])} disabled={!sel.length}>Clear</button>
        </div>
        <div className="b-cards">
          {mine.map((u) => {
            const st = stateLabel(u, battle.time);
            const k = u.hp / (u.maxMen * u.hpPer);
            return (
              <button
                key={u.id}
                className={`ucard ${sel.includes(u.id) ? 'sel' : ''} ${st.cls}`}
                onClick={() => {
                  if (!fighting(u) && u.state !== 'rout') return;
                  if (multi) setSel(sel.includes(u.id) ? sel.filter((i) => i !== u.id) : [...sel, u.id]);
                  else { if (sel.length === 1 && sel[0] === u.id) rendRef.current?.focus(u); setSel([u.id]); }
                }}
              >
                <span className="ug"><Thumb u={u.isHero && u.hero ? `hero_${u.hero.cls}` : u.src?.unit} size={34} /></span>
                <span className="un">{u.name}</span>
                <span className="um">{u.isHero ? `${Math.ceil(k * 100)}%` : u.men}</span>
                <span className="uhp"><i style={{ width: `${k * 100}%` }} /></span>
                <span className="us">{st.text}</span>
              </button>
            );
          })}
        </div>
      </div>

      {started && speed === 0 && !over && <div className="b-paused">Paused · you can still give orders</div>}
      {over && (
        <div className="b-overlay">
          <div className="b-card">
            <h2 className={won ? 'good' : 'bad'}>{won ? 'Victory' : 'Defeat'}</h2>
            <p>{won ? 'The enemy has broken.' : 'Your army has broken.'}</p>
            {setup.drill && (() => {
              const d = battle.drillScore();
              return (
                <div className="reward">
                  <b>Drill score {d.score} / 100 · {d.score >= 80 ? 'Gold' : d.score >= 60 ? 'Silver' : 'Bronze'}</b>
                  <span>{Math.round(d.kept * 100)}% of your troops kept · {d.flanks} enemy regiment{d.flanks === 1 ? '' : 's'} struck in the flank</span>
                  {d.flanks === 0 && <em>Next time: hold them with the spearmen, then send the knights round the side.</em>}
                </div>
              );
            })()}
            <button className="primary big" onClick={() => onDone(battle.finish())}>Continue</button>
          </div>
        </div>
      )}
    </div>
  );
}
