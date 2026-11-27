import { useEffect, useState } from 'react';
import { BattleView } from './battle/BattleView';
import type { BattleSetup, SideSetup } from './battle/sim';
import { AGES, CITIES, CITY_DEF, FACTION, FACTIONS, HERO_CLASSES, LAIRS, MAX_REGS, MISSION, MISSIONS, PLAYER_COLOR, RACES, RACE_IDS, RES, RES_META, UNIT, ownerColor, ownerName, type HeroClass, type RaceId } from './game/data';
import {
  GIFT_COST, GOALS, GOAL_REWARD, SLOTS, advance, advice, alliance, autoResolvePending, battleBuffs, checkGoals, cityHasWalls, clearSave, clock, concludeBattle, costText,
  declareWarOn, defenders, demandTribute, goalState, loadGame, newGame, peaceCost, pendingSides, progress, regPower, relWord, retreatPending, saveGame, sendGift,
  stats, suePeace, tradeIncome, tradePact, type Game, type Hero, type Regiment,
} from './game/state';
import { pauseAudio, saveSettings, setMode, settings, sfx, unlockAudio } from './ui/audio';
import { CityView } from './ui/CityView';
import { MapView } from './ui/MapView';
import { act, setGame, touch, useGame } from './ui/store';

const fmt = (n: number) => Math.floor(n).toLocaleString();
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n) < 10 ? Math.abs(Math.round(n * 10) / 10) : Math.abs(Math.round(n))}`;
const best = (regs: Regiment[]) => [...regs].sort((a, b) => regPower(b) - regPower(a)).slice(0, MAX_REGS + 4);

function battleSetup(g: Game): BattleSetup | null {
  const p = g.pending;
  if (!p) return null;
  const s = pendingSides(g), army = s.army;
  const buffs = battleBuffs(g);
  if (p.lair) {
    return {
      place: LAIRS.find((l) => l.id === p.lair)!.name, siege: false,
      sides: [
        { name: 'Your army', color: PLAYER_COLOR, regs: best(army.regs), hero: army.hero.wounded > 0 ? null : army.hero, walls: false, player: true, buffs },
        { name: 'Savages', color: ownerColor('savage'), regs: best(s.def), hero: null, walls: false, player: false },
      ],
    };
  }
  const city = g.cities[p.cityId];
  const d = defenders(g, p.cityId);
  const mine = army.owner === 'player';
  const att: SideSetup = { name: mine ? 'Your army' : ownerName(army.owner), color: ownerColor(army.owner), regs: best(army.regs), hero: army.hero.wounded > 0 ? null : army.hero, walls: false, player: mine, buffs: mine ? buffs : undefined };
  const def: SideSetup = { name: city.owner === 'player' ? 'Your army' : city.owner === 'neutral' ? CITY_DEF[city.id].name : ownerName(city.owner), color: ownerColor(city.owner), regs: best(d.regs), hero: d.hero, walls: cityHasWalls(g, city), player: city.owner === 'player', buffs: city.owner === 'player' ? buffs : undefined };
  return { sides: [att, def], siege: true, place: CITY_DEF[city.id].name };
}

export function App() {
  const g = useGame();
  const [view, setView] = useState<'map' | 'city'>('city');
  const [selCity, setSelCity] = useState<string | null>(null);
  const [selArmy, setSelArmy] = useState<number | null>(null);
  const [fighting, setFighting] = useState<BattleSetup | null>(null);
  const [panel, setPanel] = useState<null | 'menu' | 'diplomacy' | 'goals'>(null);
  const [, setRedraw] = useState(0);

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

  useEffect(() => { if (!fighting) setMode(!g ? 'menu' : view === 'city' ? 'city' : 'world'); }, [g, fighting, view]);

  if (fighting) {
    return <BattleView setup={fighting} onDone={(o) => { act((gg) => { concludeBattle(gg, o); saveGame(gg); }); setFighting(null); }} />;
  }
  if (!g) return <StartScreen onSkirmish={(siege) => setFighting(skirmishSetup(siege))} onBegin={() => setView('city')} />;

  const s = stats(g);
  const m = MISSION[g.mission];
  const toasts = g.log.filter((l) => g.day - l.day <= 5).slice(-3);
  const goal = g.tut >= 0 && g.tut < GOALS.length ? GOALS[g.tut] : null;
  const tip = goal ?? advice(g);
  const raidIn = g.raid.next - g.t;
  const shown = RES.filter((r) => r !== 'ore' || g.age >= 2 || g.res.ore > 0).filter((r) => g.age >= 2 || !['iron', 'arms', 'lore'].includes(r) || g.res[r] > 0);

  return (
    <div className="app">
      <header className="hud">
        <button className="brand" aria-label="Menu" onClick={() => setPanel('menu')}>☰</button>
        {shown.map((r) => (
          <div className="res" key={r} title={RES_META[r].name}><span>{RES_META[r].glyph}</span><div><b>{fmt(g.res[r])}</b><i className={s.net[r] >= 0 ? 'good' : 'bad'}>{signed(s.net[r])}</i></div></div>
        ))}
        <div className="res" title="People"><span>👥</span><div><b>{fmt(s.pop)}</b><i>/{s.cap}</i></div></div>
        <div className="grow" />
        <div className="seg nav">
          <button className={view === 'city' ? 'on' : ''} onClick={() => setView('city')}>City</button>
          <button className={view === 'map' ? 'on' : ''} onClick={() => setView('map')}>World</button>
        </div>
        <button className={`raid ${raidIn < 60 ? 'soon' : ''}`} onClick={() => setPanel('goals')} title="Mission and raids">
          <b>{clock(g.t)}</b><span>{Number.isFinite(raidIn) ? `💀 ${clock(Math.max(0, raidIn))}` : AGES[g.age]}</span>
        </button>
        <div className="seg speed">
          {[0, 1, 2].map((sp) => <button key={sp} aria-label={['Pause', 'Normal speed', 'Fast speed'][sp]} className={g.speed === sp ? 'on' : ''} onClick={() => act((gg) => { gg.speed = sp; })}>{['❚❚', '▶', '▶▶'][sp]}</button>)}
        </div>
      </header>

      <main className="main">
        {view === 'city' ? <CityView g={g} /> : (
          <MapView g={g} selCity={selCity} selArmy={selArmy} onSelCity={setSelCity} onSelArmy={setSelArmy} onEnterCity={() => setView('city')} onDiplomacy={() => setPanel('diplomacy')} />
        )}
        {g.tut !== -3 && (
          <div className={`advisor ${goal ? 'goal' : ''}`}>
            <div>
              <span className="eyebrow">{goal ? `Step ${g.tut + 1} of ${GOALS.length} · reward ${costText(GOAL_REWARD)}` : 'Advisor'}</span>
              <b>{tip.title}</b>
              <span>{tip.hint}</span>
            </div>
            <button aria-label="Hide advisor" onClick={() => act((gg) => { gg.tut = -3; })}>✕</button>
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
            <h2 className={g.over === 'won' ? 'good' : 'bad'}>{g.over === 'won' ? `${m.name} complete` : 'Your capital has fallen'}</h2>
            <p>{g.over === 'won' ? `Finished in ${clock(g.t)}. ${g.t / 60 <= m.par ? 'Gold medal!' : `Gold medal time is ${m.par} minutes.`}` : `You held out for ${clock(g.t)}.`}</p>
            <button className="primary big" onClick={() => { clearSave(g.slot); setGame(null); }}>Back to the missions</button>
            {g.over === 'won' && <button className="big" onClick={() => act((gg) => { gg.over = null; gg.mission = 'free'; })}>Keep playing this city</button>}
          </div>
        </div>
      )}
      {panel === 'goals' && (
        <div className="modal" onClick={() => setPanel(null)}>
          <div className="b-card left" onClick={(e) => e.stopPropagation()}>
            <span className="eyebrow">Mission</span>
            <h2>{m.name}</h2>
            <p className="dim">{m.brief}</p>
            {m.goals.map((o, i) => { const st = goalState(g, o); return <p key={i} className={`goal ${st.done ? 'done' : ''}`}>{st.done ? '✔' : '○'} {st.text}</p>; })}
            <p className="dim">{Number.isFinite(raidIn) ? `Next raid in ${clock(Math.max(0, raidIn))} · raid ${g.raid.wave + 1} · ${g.raid.won} beaten off` : 'No raids.'}</p>
            <p className="dim">Time {clock(g.t)} · gold medal under {m.par} minutes</p>
            <button className="primary big" onClick={() => setPanel(null)}>Close</button>
          </div>
        </div>
      )}
      {panel === 'diplomacy' && <Diplomacy g={g} onClose={() => setPanel(null)} />}
      {panel === 'menu' && (
        <div className="modal" onClick={() => setPanel(null)}>
          <div className="b-card left" onClick={(e) => e.stopPropagation()}>
            <h2>Citadels & Legions</h2>
            <p className="dim">{m.name} · save {g.slot} · saves itself on this device</p>
            <SettingsRows onChange={() => setRedraw((n) => n + 1)} />
            <button className="big" onClick={() => { act((gg) => { gg.tut = GOALS.length; }); setPanel(null); }}>Show the advisor</button>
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
  return (
    <div className="settings">
      <div><span>Music</span><div className="seg">{[0, 0.3, 0.6, 1].map((v, i) => <button key={v} className={settings.music === v ? 'on' : ''} onClick={() => set(() => { settings.music = v; })}>{['Off', 'Low', 'Mid', 'High'][i]}</button>)}</div></div>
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
        <p className="dim">{trade ? `Trade pacts bring in ${trade} gold a minute.` : 'Gifts warm relations. Warm relations open trade, and trade opens alliances.'}</p>
        {note && <p className="warn">{note}</p>}
        <div className="dip">
          {FACTIONS.map((fd) => {
            const f = g.factions[fd.id];
            const n = Object.values(g.cities).filter((c) => c.owner === fd.id).length;
            if (!f.alive) return <div className="dip-row" key={fd.id}><i style={{ background: fd.color }} /><div className="dip-main"><b>{fd.name}</b><span className="dim">Destroyed</span></div></div>;
            const status = f.war ? 'At war' : f.ally ? 'Ally' : f.trade ? 'Trade partner' : g.day <= f.truceUntil ? 'Truce' : 'At peace';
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
  const s = pendingSides(g);
  const attMen = s.att.reduce((a, r) => a + r.men, 0), defMen = s.def.reduce((a, r) => a + r.men, 0);
  const mine = p.playerAttacks ? s.attPower : s.defPower, theirs = p.playerAttacks ? s.defPower : s.attPower;
  const name = p.lair ? LAIRS.find((l) => l.id === p.lair)!.name : CITY_DEF[p.cityId].name;
  const walls = !p.lair && cityHasWalls(g, g.cities[p.cityId]);
  const ratio = mine / Math.max(1, theirs);
  const predict = ratio > 1.35 ? 'Auto-resolve would very likely win.' : ratio > 1.1 ? 'Auto-resolve would probably win.' : ratio > 0.9 ? 'Auto-resolve is a coin toss.' : 'Auto-resolve would probably lose. Leading it yourself gives you a chance.';
  return (
    <div className="modal">
      <div className="b-card">
        <span className="eyebrow">{p.raid ? `Raid ${g.raid.wave}` : p.playerAttacks ? 'Assault' : 'You are under attack'}</span>
        <h2>{p.raid ? 'Savages at the gate' : p.lair ? name : p.playerAttacks ? `The gates of ${name}` : `${ownerName(s.army.owner)} at ${name}`}</h2>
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
      { name: 'Your army', color: PLAYER_COLOR, player: true, walls: false, hero: hero('Seraphine', 'archmage'), regs: regs(['footmen', 'footmen', 'spearmen', 'ironbreakers', 'bladedancers', 'rangers', 'thunderers', 'knights', 'golems', 'treants']) },
      { name: 'Ironfang Horde', color: FACTION.horde.color, player: false, walls: siege, hero: hero('Gorzak the Red', 'warlord'), regs: regs(siege ? ['brutes', 'brutes', 'rabble', 'rabble', 'slingers', 'slingers', 'trolls'] : ['brutes', 'brutes', 'brutes', 'rabble', 'rabble', 'slingers', 'slingers', 'wolfriders', 'wargs', 'trolls']) },
    ],
  };
}

function StartScreen({ onSkirmish, onBegin }: { onSkirmish: (siege: boolean) => void; onBegin: () => void }) {
  const [saves, setSaves] = useState(() => SLOTS.map((s) => loadGame(s)));
  const [slot, setSlot] = useState<number | null>(() => (saves.every((x) => !x) ? SLOTS[0] : null));
  const [mission, setMission] = useState<string | null>(null);
  const starts = CITIES.filter((c) => c.owner === 'start');
  const [city, setCity] = useState(starts[0].id);
  const [race, setRace] = useState<RaceId>('human');
  const [cls, setCls] = useState<HeroClass>('warlord');
  const done = progress();
  return (
    <div className="start">
      <div className="start-in">
        <span className="eyebrow">City-builder · research · raids · real-time battles</span>
        <h1>Citadels & Legions</h1>
        <p className="lead">Grow a settlement into an empire in about forty-five minutes. Pick a people, hold off the savages, deal with your neighbours.</p>
        <div className="grid3">
          {SLOTS.map((s, i) => {
            const sv = saves[i];
            return (
              <div key={s} className={`pick slot ${slot === s ? 'on' : ''}`}>
                <em>Save {s}</em>
                {sv ? (
                  <>
                    <b>{MISSION[sv.mission].name}</b><span>{RACES[sv.race].plural} · {AGES[sv.age]} · {clock(sv.t)}</span>
                    <button className="primary" onClick={() => { setGame(sv); onBegin(); }}>Continue</button>
                    <button className="danger" onClick={() => { if (window.confirm(`Delete save ${s}?`)) { clearSave(s); setSaves(SLOTS.map((x) => loadGame(x))); } }}>Delete</button>
                  </>
                ) : (
                  <>
                    <b>Empty</b><span>Start a mission here.</span>
                    <button className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>New game</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {slot !== null && (
          <>
            <h4>Mission</h4>
            <div className="missions">
              {MISSIONS.map((m, i) => {
                const open = i === 0 || m.id === 'free' || !!done[MISSIONS[i - 1].id] || !!done[m.id];
                const t = done[m.id];
                return (
                  <button key={m.id} disabled={!open} className={`pick ${mission === m.id ? 'on' : ''}`} onClick={() => setMission(m.id)}>
                    <b>{m.id === 'free' ? '∞' : i + 1}. {m.name} {t ? (t <= m.par ? '🥇' : '✔') : ''}</b>
                    <span>{open ? m.brief : 'Finish the mission before to unlock.'}</span>
                    <em>{t ? `Best ${t} min · ` : ''}gold under {m.par} min</em>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {slot !== null && mission && (
          <>
            <h4>Your people</h4>
            <div className="grid5">
              {RACE_IDS.map((r) => (
                <button key={r} className={`pick ${race === r ? 'on' : ''}`} onClick={() => setRace(r)}>
                  <b style={{ color: RACES[r].color }}>{RACES[r].plural}</b><span>{RACES[r].perk}</span>
                </button>
              ))}
            </div>
            <h4>Your land</h4>
            <div className="grid3">
              {starts.map((c) => {
                const top = [...RACE_IDS].sort((a, b) => c.bias[b] - c.bias[a]);
                return (
                  <button key={c.id} className={`pick ${city === c.id ? 'on' : ''}`} onClick={() => setCity(c.id)}>
                    <b>{c.name}</b>
                    <span>{c.biome === 'plains' ? 'Open farmland' : c.biome === 'mountain' ? 'Mountain pass' : 'Deep forest'}</span>
                    <em style={{ color: RACES[top[0]].color }}>{RACES[top[0]].plural} settle fastest here</em>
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
            <button className="primary big wide" onClick={() => { const ng = newGame(mission, city, race, cls, slot); saveGame(ng); setGame(ng); onBegin(); }}>Begin: {MISSION[mission].name}</button>
          </>
        )}
        <h4>Or just fight</h4>
        <div className="grid2 wide">
          <button className="big" onClick={() => onSkirmish(false)}>Open battle</button>
          <button className="big" onClick={() => onSkirmish(true)}>Storm a walled city</button>
        </div>
        <InstallButton />
        <p className="dim">Made for tablets and laptops.</p>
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
