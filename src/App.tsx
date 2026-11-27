import { useEffect, useState } from 'react';
import { BattleView } from './battle/BattleView';
import type { BattleSetup, SideSetup } from './battle/sim';
import { CITIES, CITY_DEF, FACTION, FACTIONS, HERO_CLASSES, MAX_REGS, PLAYER_COLOR, RACES, RACE_IDS, UNIT, ownerColor, ownerName, type HeroClass } from './game/data';
import {
  GIFT_COST, GOALS, GOAL_REWARD, SLOTS, WIN_CITIES, advance, advice, alliance, armyPower, autoResolvePending, checkGoals, cityHasWalls, clearSave,
  concludeBattle, declareWarOn, defenders, defencePower, demandTribute, income, loadGame, newGame, peaceCost, regPower, relWord, retreatPending,
  saveGame, sendGift, suePeace, tradeIncome, tradePact, type Game, type Hero, type Regiment,
} from './game/state';
import { pauseAudio, saveSettings, setMode, settings, sfx, unlockAudio } from './ui/audio';
import { CityView } from './ui/CityView';
import { MapView } from './ui/MapView';
import { act, setGame, touch, useGame } from './ui/store';

const fmt = (n: number) => Math.floor(n).toLocaleString();
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n))}`;
const best = (regs: Regiment[]) => [...regs].sort((a, b) => regPower(b) - regPower(a)).slice(0, MAX_REGS);

function battleSetup(g: Game): BattleSetup | null {
  const p = g.pending;
  if (!p) return null;
  const army = g.armies.find((a) => a.id === p.armyId);
  if (!army) return null;
  const city = g.cities[p.cityId];
  const d = defenders(g, p.cityId);
  const att: SideSetup = { name: army.owner === 'player' ? 'Your army' : ownerName(army.owner), color: ownerColor(army.owner), regs: best(army.regs), hero: army.hero.wounded > 0 ? null : army.hero, walls: false, player: army.owner === 'player' };
  const def: SideSetup = { name: city.owner === 'player' ? 'Your army' : city.owner === 'neutral' ? CITY_DEF[city.id].name : ownerName(city.owner), color: ownerColor(city.owner), regs: best(d.regs), hero: d.hero, walls: cityHasWalls(city), player: city.owner === 'player' };
  return { sides: [att, def], siege: true, place: CITY_DEF[city.id].name };
}

export function App() {
  const g = useGame();
  const [view, setView] = useState<'map' | 'city'>('map');
  const [cityId, setCityId] = useState<string | null>(null);
  const [selCity, setSelCity] = useState<string | null>(null);
  const [selArmy, setSelArmy] = useState<number | null>(null);
  const [fighting, setFighting] = useState<BattleSetup | null>(null);
  const [panel, setPanel] = useState<null | 'menu' | 'diplomacy'>(null);
  const [, setRedraw] = useState(0);

  // one-time wiring: sound needs a first tap, every button gets a click, and nothing runs in a hidden tab
  useEffect(() => {
    saveSettings();
    const first = () => unlockAudio();
    const click = (e: MouseEvent) => { if ((e.target as HTMLElement).closest?.('button')) sfx('click'); };
    const vis = () => pauseAudio(document.hidden);
    window.addEventListener('pointerdown', first);
    window.addEventListener('keydown', first);
    window.addEventListener('click', click);
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); window.removeEventListener('click', click); document.removeEventListener('visibilitychange', vis); };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!g || fighting || document.hidden) return;
      const before = g.log.length ? g.log[g.log.length - 1].id : 0;
      advance(g, 0.2);
      if (checkGoals(g)) sfx('good');
      const last = g.log[g.log.length - 1];
      if (last && last.id !== before) sfx(last.tone === 'bad' ? 'bad' : last.tone === 'good' ? 'coin' : 'click');
      touch();
    }, 200);
    return () => window.clearInterval(id);
  }, [g, fighting]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' && g && !fighting && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); act((gg) => { gg.speed = gg.speed ? 0 : 1; }); }
      if (e.key === 'Escape') setPanel(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [g, fighting]);

  const curCity = g && view === 'city' && cityId && g.cities[cityId]?.owner === 'player' ? cityId : null;
  useEffect(() => { if (!fighting) setMode(!g ? 'menu' : curCity ? 'city' : 'world'); }, [g, fighting, curCity]);

  if (fighting) {
    return <BattleView setup={fighting} onDone={(o) => { act((gg) => { concludeBattle(gg, o); saveGame(gg); }); setFighting(null); setView('map'); }} />;
  }
  if (!g) return <StartScreen onSkirmish={(siege) => setFighting(skirmishSetup(siege))} />;

  const inc = income(g);
  const myCities = Object.values(g.cities).filter((c) => c.owner === 'player');
  const toasts = g.log.filter((l) => g.day - l.day <= 2).slice(-3);
  const goal = g.tut >= 0 && g.tut < GOALS.length ? GOALS[g.tut] : null;
  const tip = goal ?? advice(g);

  return (
    <div className="app">
      <header className="hud">
        <button className="brand" aria-label="Menu" onClick={() => setPanel('menu')}>☰</button>
        <div className="res" title="Gold"><span>🪙</span><b>{fmt(g.gold)}</b><i className={inc.gold >= 0 ? 'good' : 'bad'}>{signed(inc.gold)}</i></div>
        <div className="res" title="Food"><span>🌾</span><b>{fmt(g.food)}</b><i className={inc.food >= 0 ? 'good' : 'bad'}>{signed(inc.food)}</i></div>
        <div className="res" title="Ore"><span>⛏️</span><b>{fmt(g.ore)}</b><i className="good">{signed(inc.ore)}</i></div>
        <div className="res" title="People"><span>👥</span><b>{fmt(inc.pop)}</b></div>
        <div className="grow" />
        <div className="seg nav">
          <button className={!curCity ? 'on' : ''} onClick={() => setView('map')}>World</button>
          {myCities.map((c) => <button key={c.id} className={curCity === c.id ? 'on' : ''} onClick={() => { setCityId(c.id); setView('city'); }}>{CITY_DEF[c.id].name}</button>)}
        </div>
        <button onClick={() => setPanel('diplomacy')}>Diplomacy</button>
        <div className="day">Day {g.day}</div>
        <div className="seg speed">
          {[0, 1, 2, 4].map((s) => <button key={s} aria-label={s === 0 ? 'Pause' : `Speed ${s}`} className={g.speed === s ? 'on' : ''} onClick={() => act((gg) => { gg.speed = s; })}>{s === 0 ? '❚❚' : '▶'.repeat(s === 4 ? 3 : s)}</button>)}
        </div>
      </header>

      <main className="main">
        {curCity ? <CityView key={curCity} g={g} cityId={curCity} /> : (
          <MapView g={g} selCity={selCity} selArmy={selArmy} onSelCity={setSelCity} onSelArmy={setSelArmy} onEnterCity={(id) => { setCityId(id); setView('city'); }} />
        )}
        {g.tut !== -2 && (
          <div className={`advisor ${goal ? 'goal' : ''}`}>
            <div>
              <span className="eyebrow">{goal ? `Goal ${g.tut + 1} of ${GOALS.length} · +${GOAL_REWARD} gold` : 'Advisor'}</span>
              <b>{tip.title}</b>
              <span>{tip.hint}</span>
            </div>
            <button aria-label="Hide advisor" onClick={() => act((gg) => { gg.tut = -2; })}>✕</button>
          </div>
        )}
        <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}</div>
        {g.speed === 0 && <div className="paused-tag">Paused</div>}
      </main>

      {g.pending && !g.report && <PendingModal g={g} onFight={() => setFighting(battleSetup(g))} />}
      {g.report && (
        <div className="modal">
          <div className="b-card">
            <h2 className={g.report.won ? 'good' : 'bad'}>{g.report.title}</h2>
            {g.report.lines.map((l, i) => <p key={i}>{l}</p>)}
            <button className="primary big" onClick={() => act((gg) => { gg.report = null; })}>Continue</button>
          </div>
        </div>
      )}
      {g.over && !g.report && (
        <div className="modal">
          <div className="b-card">
            <h2 className={g.over === 'won' ? 'good' : 'bad'}>{g.over === 'won' ? 'Valdris is yours' : 'Your realm has fallen'}</h2>
            <p>{g.over === 'won' ? `The realm bows to you after ${g.day} days.` : `You held out for ${g.day} days.`}</p>
            <button className="primary big" onClick={() => { clearSave(g.slot); setGame(null); }}>Back to the title screen</button>
          </div>
        </div>
      )}
      {panel === 'diplomacy' && <Diplomacy g={g} onClose={() => setPanel(null)} />}
      {panel === 'menu' && (
        <div className="modal" onClick={() => setPanel(null)}>
          <div className="b-card left" onClick={(e) => e.stopPropagation()}>
            <h2>Citadels & Legions</h2>
            <p className="dim">Save {g.slot} · saves itself on this device</p>
            <SettingsRows onChange={() => setRedraw((n) => n + 1)} />
            <button className="big" onClick={() => { act((gg) => { gg.tut = gg.tut === -2 ? GOALS.length : gg.tut; }); setPanel(null); }}>Show the advisor</button>
            <button className="big" onClick={() => { act((gg) => { gg.tut = 0; gg.done = {}; }); setPanel(null); }}>Replay the guided goals</button>
            <button className="big" onClick={() => { saveGame(g); setGame(null); setPanel(null); }}>Save and go to the title screen</button>
            <button className="primary big" onClick={() => setPanel(null)}>Back to the game</button>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingsRows({ onChange }: { onChange: () => void }) {
  const set = (fn: () => void) => { fn(); saveSettings(); onChange(); };
  const steps = [0, 0.3, 0.6, 1];
  return (
    <div className="settings">
      <div><span>Music</span><div className="seg">{steps.map((v, i) => <button key={v} className={settings.music === v ? 'on' : ''} onClick={() => set(() => { settings.music = v; })}>{['Off', 'Low', 'Mid', 'High'][i]}</button>)}</div></div>
      <div><span>Sound</span><div className="seg">{[0, 0.4, 0.8, 1].map((v, i) => <button key={v} className={settings.sfx === v ? 'on' : ''} onClick={() => set(() => { settings.sfx = v; })}>{['Off', 'Low', 'Mid', 'High'][i]}</button>)}</div></div>
      <div><span>Text size</span><div className="seg">{['Normal', 'Large', 'Largest'].map((n, i) => <button key={n} className={settings.text === i ? 'on' : ''} onClick={() => set(() => { settings.text = i; })}>{n}</button>)}</div></div>
      <div><span>Screen shake</span><div className="seg">{[true, false].map((v) => <button key={String(v)} className={settings.shake === v ? 'on' : ''} onClick={() => set(() => { settings.shake = v; })}>{v ? 'On' : 'Off'}</button>)}</div></div>
    </div>
  );
}

function Diplomacy({ g, onClose }: { g: Game; onClose: () => void }) {
  const [note, setNote] = useState('');
  const run = (fn: (gg: Game) => string | null | void) => { const e = act(fn); setNote(typeof e === 'string' ? e : ''); sfx(typeof e === 'string' ? 'error' : 'coin'); };
  const trade = tradeIncome(g);
  return (
    <div className="modal" onClick={onClose}>
      <div className="b-card left wide" onClick={(e) => e.stopPropagation()}>
        <h2>Diplomacy</h2>
        <p className="dim">{trade ? `Trade pacts bring in ${trade} gold a day.` : 'Gifts warm relations. Warm relations open trade, and trade opens alliances.'}</p>
        {note && <p className="warn">{note}</p>}
        <div className="dip">
          {FACTIONS.map((fd) => {
            const f = g.factions[fd.id];
            const n = Object.values(g.cities).filter((c) => c.owner === fd.id).length;
            if (!f.alive) return <div className="dip-row" key={fd.id}><i style={{ background: fd.color }} /><div className="dip-main"><b>{fd.name}</b><span className="dim">Destroyed</span></div></div>;
            const status = f.war ? 'At war' : f.ally ? 'Ally' : f.trade ? 'Trade partner' : g.day <= f.truceUntil ? `Truce to day ${f.truceUntil}` : 'At peace';
            return (
              <div className="dip-row" key={fd.id}>
                <i style={{ background: fd.color }} />
                <div className="dip-main">
                  <b>{fd.name}</b>
                  <span className={f.war ? 'warn' : 'dim'}>{status} · {relWord(f.rel)} · {n} {n === 1 ? 'city' : 'cities'}</span>
                  <div className="meter rel"><u style={{ width: `${(f.rel + 100) / 2}%`, background: f.rel >= 15 ? '#62c98a' : f.rel > -15 ? '#e8c14a' : '#e8695c' }} /></div>
                </div>
                <div className="dip-acts">
                  {f.war ? <button onClick={() => run((gg) => suePeace(gg, f.id))}>Buy truce · {peaceCost(g, f.id)}g</button> : (
                    <>
                      <button onClick={() => run((gg) => sendGift(gg, f.id))}>Gift · {GIFT_COST}g</button>
                      {!f.trade && <button onClick={() => run((gg) => tradePact(gg, f.id))}>Trade pact</button>}
                      {f.trade && !f.ally && <button onClick={() => run((gg) => alliance(gg, f.id))}>Alliance</button>}
                      <button onClick={() => run((gg) => demandTribute(gg, f.id))}>Demand tribute</button>
                      <button className="danger" onClick={() => { if (window.confirm(`Declare war on the ${fd.name}?`)) run((gg) => declareWarOn(gg, f.id)); }}>Declare war</button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <button className="primary big" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function PendingModal({ g, onFight }: { g: Game; onFight: () => void }) {
  const p = g.pending!;
  const army = g.armies.find((a) => a.id === p.armyId)!;
  const d = defenders(g, p.cityId);
  const attMen = army.regs.reduce((s, r) => s + r.men, 0), defMen = d.regs.reduce((s, r) => s + r.men, 0);
  const mine = p.playerAttacks ? armyPower(army) : defencePower(g, p.cityId);
  const theirs = p.playerAttacks ? defencePower(g, p.cityId) : armyPower(army);
  const name = CITY_DEF[p.cityId].name;
  const walls = cityHasWalls(g.cities[p.cityId]);
  const ratio = mine / Math.max(1, theirs);
  const predict = ratio > 1.35 ? 'Auto-resolve would very likely win.' : ratio > 1.1 ? 'Auto-resolve would probably win.' : ratio > 0.9 ? 'Auto-resolve is a coin toss.' : 'Auto-resolve would probably lose. Leading it yourself gives you a chance.';
  return (
    <div className="modal">
      <div className="b-card">
        <span className="eyebrow">{p.playerAttacks ? 'Assault' : 'You are under attack'}</span>
        <h2>{p.playerAttacks ? `The gates of ${name}` : `${ownerName(army.owner)} at ${name}`}</h2>
        <div className="versus">
          <div><b>{fmt(p.playerAttacks ? attMen : defMen)}</b><span>your soldiers</span></div><i>vs</i>
          <div><b>{fmt(p.playerAttacks ? defMen : attMen)}</b><span>enemy soldiers</span></div>
        </div>
        <p className={ratio >= 0.9 ? 'hint' : 'warn'}>{predict}</p>
        {walls && <p className="dim">{p.playerAttacks ? 'The city is walled: you must break the gate.' : 'Your walls will hold them at the gate.'}</p>}
        <button className="primary big" onClick={onFight}>Fight the battle</button>
        <button className="big" onClick={() => act((gg) => { autoResolvePending(gg); saveGame(gg); })}>Auto-resolve</button>
        {p.playerAttacks && <button className="big" onClick={() => act(retreatPending)}>Call off the attack</button>}
      </div>
    </div>
  );
}

function skirmishSetup(siege = false): BattleSetup {
  let id = 1;
  const regs = (units: string[]): Regiment[] => units.map((unit) => ({ id: id++, unit, men: UNIT[unit].men, xp: 0, wt: 1, at: 1 }));
  const hero = (name: string, cls: HeroClass): Hero => ({ id: id++, name, cls, level: 5, xp: 0, ...HERO_CLASSES[cls].base, might: HERO_CLASSES[cls].base.might + 3, arcana: HERO_CLASSES[cls].base.arcana + 3, points: 0, wounded: 0, items: [] });
  return {
    place: siege ? 'Kragmaw' : 'Ashford', siege,
    sides: [
      { name: 'Your army', color: PLAYER_COLOR, player: true, walls: false, hero: hero('Seraphine', 'archmage'), regs: regs(['footmen', 'footmen', 'spearmen', 'ironbreakers', 'ironbreakers', 'bladedancers', 'spearmen', 'rangers', 'rangers', 'thunderers', 'knights', 'knights']) },
      { name: 'Ironfang Horde', color: FACTION.horde.color, player: false, walls: siege, hero: hero('Gorzak the Red', 'warlord'), regs: regs(siege ? ['brutes', 'brutes', 'brutes', 'rabble', 'rabble', 'brutes', 'slingers', 'slingers', 'wolfriders'] : ['brutes', 'brutes', 'brutes', 'rabble', 'rabble', 'rabble', 'brutes', 'slingers', 'slingers', 'slingers', 'wolfriders', 'wolfriders', 'wolfriders']) },
    ],
  };
}

function StartScreen({ onSkirmish }: { onSkirmish: (siege: boolean) => void }) {
  const [saves, setSaves] = useState(() => SLOTS.map((s) => loadGame(s)));
  const [slot, setSlot] = useState<number | null>(() => (saves.every((x) => !x) ? SLOTS[0] : null));
  const starts = CITIES.filter((c) => c.owner === 'start');
  const [city, setCity] = useState(starts[0].id);
  const [cls, setCls] = useState<HeroClass>('warlord');
  return (
    <div className="start">
      <div className="start-in">
        <span className="eyebrow">City-builder · real-time battles · heroes</span>
        <h1>Citadels & Legions</h1>
        <p className="lead">Build a city the races want to live in. Turn its people into armies. Conquer Valdris.</p>
        <div className="grid3">
          {SLOTS.map((s, i) => {
            const sv = saves[i];
            const n = sv ? Object.values(sv.cities).filter((c) => c.owner === 'player').length : 0;
            return (
              <div key={s} className={`pick slot ${slot === s ? 'on' : ''}`}>
                <em>Save {s}</em>
                {sv ? (
                  <>
                    <b>Day {sv.day}</b><span>{n} {n === 1 ? 'city' : 'cities'} · {fmt(sv.gold)} gold</span>
                    <button className="primary" onClick={() => setGame(sv)}>Continue</button>
                    <button className="danger" onClick={() => { if (window.confirm(`Delete save ${s}?`)) { clearSave(s); setSaves(SLOTS.map((x) => loadGame(x))); } }}>Delete</button>
                  </>
                ) : (
                  <>
                    <b>Empty</b><span>Start a new realm here.</span>
                    <button className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>New campaign</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {slot !== null && (
          <>
            <h4>Your city</h4>
            <div className="grid3">
              {starts.map((c) => {
                const top = [...RACE_IDS].sort((a, b) => c.bias[b] - c.bias[a]);
                return (
                  <button key={c.id} className={`pick ${city === c.id ? 'on' : ''}`} onClick={() => setCity(c.id)}>
                    <b>{c.name}</b>
                    <span>{c.biome === 'plains' ? 'Open farmland' : c.biome === 'mountain' ? 'Mountain pass' : 'Deep forest'}</span>
                    <em style={{ color: RACES[top[0]].color }}>{RACES[top[0]].plural} thrive here</em>
                  </button>
                );
              })}
            </div>
            <h4>Your hero</h4>
            <div className="grid4">
              {(Object.keys(HERO_CLASSES) as HeroClass[]).map((c) => (
                <button key={c} className={`pick ${cls === c ? 'on' : ''}`} onClick={() => setCls(c)}>
                  <b>{HERO_CLASSES[c].glyph} {HERO_CLASSES[c].name}</b><span>{HERO_CLASSES[c].desc}</span>
                </button>
              ))}
            </div>
            <button className="primary big wide" onClick={() => { const ng = newGame(city, cls, slot); saveGame(ng); setGame(ng); }}>Begin the campaign</button>
          </>
        )}
        <h4>Or just fight</h4>
        <div className="grid2 wide">
          <button className="big" onClick={() => onSkirmish(false)}>Open battle · 2,000 soldiers</button>
          <button className="big" onClick={() => onSkirmish(true)}>Storm a walled city</button>
        </div>
        <InstallButton />
        <p className="dim">Made for tablets and laptops. Win by holding {WIN_CITIES} cities or breaking every rival.</p>
      </div>
    </div>
  );
}

interface InstallEvent extends Event { prompt: () => Promise<void> }
let installEvent: InstallEvent | null = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent; });

/** Offers to install the game as an app where the browser supports it; on iPad it explains the manual way. */
function InstallButton() {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); window.addEventListener('beforeinstallprompt', f); return () => window.removeEventListener('beforeinstallprompt', f); }, []);
  const standalone = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  if (standalone) return null;
  if (installEvent) return <button className="big wide" onClick={() => { void installEvent?.prompt(); installEvent = null; bump((n) => n + 1); }}>Install as an app</button>;
  const ios = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios ? <p className="dim">To install on iPad: tap Share, then “Add to Home Screen”.</p> : null;
}
