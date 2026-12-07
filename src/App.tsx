import { useEffect, useState } from 'react';
import { BattleView } from './battle/BattleView';
import type { BattleSetup, SideSetup } from './battle/sim';
import { AGES, CITY_DEF, FACTION, FACTIONS, HERO_CLASSES, LAIRS, MAP, MAPS, MAX_REGS, PLAYER_COLOR, RACES, RACE_IDS, RARITIES, RES, RES_META, UNIT, ownerColor, ownerName, HABITS, RELICS, type HeroClass, type RaceId } from './game/data';
import { LEVEL_XP, MAX_LEVEL, RACE_WINS, heroSlots, loadLegacy, mapOpen, maxRarity, raceLevel, raceOpen, track } from './game/legacy';
import {
  lairOf,
  GIFT_COST, GOALS, GOAL_REWARD, SLOTS, advance, advice, alliance, autoResolvePending, battleBuffs, checkGoals, cityHasWalls, clearSave, clock, concede, concludeBattle, costText,
  declareWarOn, demandTribute, goals, homeCover, loadGame, newGame, peaceCost, peekGame, pendingSides, pickRelic, planRaid, regPower, chooseOpening, staleSlots, OPENING_SECS, LAIR_MARCH, relWord, retreatPending, saveGame, sendGift,
  stats, suePeace, tradeIncome, tradePact, type Game, type Hero, type Regiment,
} from './game/state';
import { pauseAudio, saveSettings, setMode, settings, sfx, unlockAudio } from './ui/audio';
import { CityView } from './ui/CityView';
import { OutpostView } from './ui/OutpostView';
import { MapView } from './ui/MapView';
import { ART } from './ui/art';
import { Icon } from './ui/Icon';
import { Thumb } from './ui/thumbs';
import { act, flushSave, setGame, setSaver, touch, useGame } from './ui/store';

const fmt = (n: number) => Math.floor(n).toLocaleString();
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n) < 10 ? Math.abs(Math.round(n * 10) / 10) : Math.abs(Math.round(n))}`;
const best = (regs: Regiment[]) => [...regs].sort((a, b) => regPower(b) - regPower(a)).slice(0, MAX_REGS + 4);

const armyPowerOf = (a: { regs: Regiment[] }) => a.regs.reduce((n, r) => n + regPower(r), 0);
const defensePowerOf = (g: Game, id: string) => g.cities[id].garrison.reduce((n, r) => n + regPower(r), 0);
const lairPowerOf = (g: Game, id: string) => g.lairs[id].guards.reduce((n, r) => n + regPower(r), 0);

function battleSetup(g: Game): BattleSetup | null {
  const p = g.pending;
  if (!p) return null;
  const s = pendingSides(g), army = s.army;
  const buffs = battleBuffs(g);
  if (p.lair) {
    return {
      place: lairOf(g, p.lair).name, siege: false,
      sides: [
        { name: 'Your army', color: PLAYER_COLOR, regs: best(army.regs), hero: army.hero.wounded > 0 ? null : army.hero, walls: false, player: true, buffs },
        { name: 'Savages', color: ownerColor('savage'), regs: best(s.def), hero: null, walls: false, player: false },
      ],
    };
  }
  const city = g.cities[p.cityId];
  const mine = army.owner === 'player';
  const field = p.stage === 'field';
  const att: SideSetup = { name: mine ? 'Your army' : ownerName(army.owner), color: ownerColor(army.owner), regs: best(army.regs), hero: army.hero.wounded > 0 ? null : army.hero, walls: false, player: mine, buffs: mine ? buffs : undefined };
  const def: SideSetup = { name: city.owner === 'player' ? 'Your army' : city.owner === 'neutral' ? CITY_DEF[city.id].name : ownerName(city.owner), color: ownerColor(city.owner), regs: best(s.def), hero: s.defHero, walls: !field && cityHasWalls(g, city), player: city.owner === 'player', buffs: city.owner === 'player' ? buffs : undefined };
  return { sides: [att, def], siege: !field, place: CITY_DEF[city.id].name, river: !def.walls && !!CITY_DEF[city.id].river };
}

export function App() {
  const g = useGame();
  const [view, setView] = useState<'map' | 'city' | 'post'>('city');
  const [postId, setPostId] = useState<string | null>(null);
  const [selCity, setSelCity] = useState<string | null>(null);
  const [selArmy, setSelArmy] = useState<number | null>(null);
  const [fighting, setFighting] = useState<BattleSetup | null>(null);
  const [panel, setPanel] = useState<null | 'menu' | 'diplomacy' | 'goals' | 'ledger'>(null);
  const [, setRedraw] = useState(0);

  useEffect(() => {
    setSaver((gg) => saveGame(gg));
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
  if (!g) return <StartScreen onSkirmish={(kind, race) => setFighting(skirmishSetup(kind, race))} onBegin={() => setView('city')} />;

  const s = stats(g);
  const m = MAP[g.mission];
  const toasts = g.log.filter((l) => g.day - l.day <= 5).slice(-3);
  const goal = g.tut >= 0 && g.tut < GOALS.length ? GOALS[g.tut] : null;
  const op = g.opening;
  const tip = goal ?? (op && (op.stage === 'town' || op.stage === 'lair') ? { title: op.stage === 'town' ? `Take ${CITY_DEF[op.town].name}` : `Burn ${lairOf(g, op.lair).name}`, hint: `Your plan: ${clock(Math.max(0, op.until - g.t))} left for the reward. ${op.stage === 'town' ? 'World map → your army → the town.' : 'World map → the lair → Attack.'}` } : advice(g));
  const raidIn = g.raid.next - g.t;
  const CORE = ['gold', 'food', 'wood', 'stone'] as const;
  const extra = RES.filter((r) => !(CORE as readonly string[]).includes(r)).filter((r) => g.age >= 2 || g.res[r] > 0 || (r === 'ore' && g.tech.ironworks));

  return (
    <div className="app">
      <header className="hud">
        <button className="brand" aria-label="Menu" onClick={() => setPanel('menu')}><Icon n="crest" size={30} /></button>
        <div className="place"><b>{CITY_DEF[g.home].name}</b><span>{['', 'I', 'II', 'III', 'IV'][g.age]} · {AGES[g.age]}</span></div>
        <div className="res-strip">
          {CORE.map((r) => (
            <div className="res" key={r} title={RES_META[r].name}><Icon n={r} size={24} /><div><em>{RES_META[r].name}</em><b>{fmt(g.res[r])}<i className={s.net[r] >= 0 ? 'good' : 'bad'}>{signed(s.net[r])}</i></b></div></div>
          ))}
          <div className="res" title="People"><Icon n="people" size={24} /><div><em>People</em><b>{fmt(s.pop)} / {s.cap}</b></div></div>
          {extra.length > 0 && (
            <button className={`ledger-btn ${panel === 'ledger' ? 'on' : ''}`} onClick={() => setPanel(panel === 'ledger' ? null : 'ledger')} aria-label="All resources">
              <Icon n="iron" size={20} /><span>{extra.length} more</span>
            </button>
          )}
        </div>
        <button className={`raid ${Number.isFinite(raidIn) ? '' : 'calm'} ${raidIn < 45 ? 'soon' : ''}`} onClick={() => setPanel('goals')} title="Goals and raids">
          <span>{Number.isFinite(raidIn) ? (g.raid.warned && g.raid.target ? `Raid on ${CITY_DEF[g.raid.target].name}` : 'Next raid') : 'Time'}</span><b>{clock(Number.isFinite(raidIn) ? Math.max(0, raidIn) : g.t)}</b>
        </button>
        <div className="seg speed">
          {[0, 1, 2].map((sp) => <button key={sp} aria-label={['Pause', 'Normal speed', 'Fast speed'][sp]} className={g.speed === sp ? 'on' : ''} onClick={() => act((gg) => { gg.speed = sp; })}><Icon n={['pause', 'play', 'fast'][sp]} size={20} /></button>)}
        </div>
        <div className="seg nav">
          <button className={view === 'city' ? 'on' : ''} onClick={() => setView('city')}>City</button>
          <button className={view !== 'city' ? 'on' : ''} onClick={() => setView('map')}>World</button>
        </div>
      </header>

      <main className="main">
        <div className="view" key={view}>
          {view === 'city' ? <CityView g={g} /> : view === 'post' && postId ? <OutpostView g={g} id={postId} onMap={() => setView('map')} /> : (
            <MapView g={g} selCity={selCity} selArmy={selArmy} onSelCity={setSelCity} onSelArmy={setSelArmy} onEnterCity={() => setView('city')} onEnterPost={(id) => { setPostId(id); setView('post'); }} onDiplomacy={() => setPanel('diplomacy')} />
          )}
        </div>
        {panel === 'ledger' && (
          <div className="ledger" onClick={() => setPanel(null)}>
            <span className="eyebrow">Stores · per minute</span>
            {RES.map((r) => <div key={r}><Icon n={r} size={20} /><span>{RES_META[r].name}</span><b>{fmt(g.res[r])}</b><i className={s.net[r] >= 0 ? 'good' : 'bad'}>{signed(s.net[r])}</i></div>)}
            <span className="dim">Workers: food {Math.round(s.effFood * 100)}% · industry {Math.round(s.effWork * 100)}% · town {Math.round(s.effTown * 100)}%</span>
          </div>
        )}
        {staleSlots.has(g.slot) && (
          <div className="stale">This game was opened in another tab, so this tab has stopped saving it. <button onClick={() => { const fresh = loadGame(g.slot); if (fresh) setGame(fresh); }}>Load the newer copy</button></div>
        )}
        {g.opening?.stage === 'brief' && <OpeningCard g={g} />}
        {g.tut !== -3 && g.opening?.stage !== 'brief' && (
          <div className={`advisor ${goal ? 'goal' : ''}`}>
            <div>
              <span className="eyebrow">{goal ? `Step ${g.tut + 1} of ${GOALS.length} · reward ${costText(GOAL_REWARD)}` : 'Advisor'}</span>
              <b>{tip.title}</b>
              <span>{tip.hint}</span>
            </div>
            <button aria-label="Hide advisor" onClick={() => act((gg) => { gg.tut = -3; })}><Icon n="x" size={16} /></button>
          </div>
        )}
        <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}</div>
        {g.speed === 0 && <div className="paused-tag">Paused</div>}
      </main>

      {g.relicOffer && !g.report && !g.pending && (
        <div className="modal">
          <div className="b-card">
            <span className="eyebrow">Spoils of the lair</span>
            <h2>Choose a relic</h2>
            <p>It goes to the hero who led the attack, in place of their trinket.</p>
            <div className="grid2">{g.relicOffer.ids.map((id) => <button key={id} className="pick" onClick={() => act((gg) => pickRelic(gg, id))}><b>{RELICS[id].name}</b><span>{RELICS[id].desc}</span></button>)}</div>
          </div>
        </div>
      )}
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
            {(g.over === 'won' ? ART.victory : ART.defeat) && <img className="banner" src={`${import.meta.env.BASE_URL}art/${g.over === 'won' ? 'victory' : 'defeat'}.webp`} alt="" />}
            <h2 className={g.over === 'won' ? 'good' : 'bad'}>{g.over === 'won' ? `${m.name} is yours` : 'Your realm has fallen'}</h2>
            <p>{g.over === 'won' ? `Every rival is broken after ${clock(g.t)}.` : `You held out for ${clock(g.t)}.`}</p>
            {g.reward && (
              <div className="reward">
                <b>+{g.reward.xp} legacy for the {RACES[g.race].plural}</b>
                <span>{g.reward.to > g.reward.from ? `Level ${g.reward.from} → ${g.reward.to}` : `Level ${g.reward.to}`}</span>
                {g.reward.unlocks.map((u) => <em key={u}>★ {u}</em>)}
              </div>
            )}
            <button className="primary big" onClick={() => { clearSave(g.slot); setGame(null); }}>Back to the title screen</button>
          </div>
        </div>
      )}
      {panel === 'goals' && (
        <div className="modal" onClick={() => setPanel(null)}>
          <div className="b-card left" onClick={(e) => e.stopPropagation()}>
            <span className="eyebrow">{m.kind}</span>
            <h2>{m.name}</h2>
            <p className="dim">{m.brief}</p>
            {goals(g).map((st, i) => <p key={i} className={`goal ${st.done ? 'done' : ''}`}>{st.done ? '✔' : '○'} {st.text}</p>)}
            <p className="dim">{Number.isFinite(raidIn) ? `Next raid in ${clock(Math.max(0, raidIn))} from ${lairOf(g, g.raid.from)?.name ?? 'the wilds'} · raid ${g.raid.wave + 1} · ${g.raid.won} beaten off` : 'No raids while every lair is burnt.'}</p>
            {Number.isFinite(raidIn) && <RaidPreview g={g} />}
            <p className="dim">Time {clock(g.t)} · time bonus under {m.par} minutes · {RACES[g.race].plural} at legacy level {g.lvl}</p>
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
            <button className="big" onClick={() => { flushSave(); saveGame(g); setGame(null); setPanel(null); }}>Save and go to the title screen</button>
            <button className="big danger" onClick={() => { if (window.confirm('Give up this game? It counts as a loss, and you keep a little legacy.')) { act((gg) => concede(gg)); setPanel(null); } }}>Concede</button>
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
          {FACTIONS.filter((fd) => !g.factions[fd.id].absent).map((fd) => {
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
                  {HABITS[fd.id] && <span className="dim"><i>Habit:</i> {HABITS[fd.id].text}</span>}
                  <div className="meter rel"><u style={{ width: `${(f.rel + 100) / 2}%`, background: f.rel >= 15 ? '#62c98a' : f.rel > -15 ? '#e8c14a' : '#e8695c' }} /></div>
                </div>
                <div className="dip-acts">
                  {f.team === 0 ? <span className="dim">Sworn to your side</span> : f.war ? <button onClick={() => run((gg) => suePeace(gg, f.id))}>Buy truce · {peaceCost(g, f.id)}g</button> : (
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
  const men = (rs: Regiment[]) => rs.reduce((a, r) => a + r.men, 0);
  const attMen = men(s.att), defMen = men(s.def);
  const mine = p.playerAttacks ? s.attPower : s.defPower, theirs = p.playerAttacks ? s.defPower : s.attPower;
  const name = p.lair ? lairOf(g, p.lair).name : CITY_DEF[p.cityId].name;
  const field = p.stage === 'field', storm = p.stage === 'walls' && !!p.after;
  const walls = !p.lair && !field && cityHasWalls(g, g.cities[p.cityId]);
  const guards = field ? men(g.cities[p.cityId].garrison) : 0;
  const ratio = mine / Math.max(1, theirs);
  const predict = ratio > 1.35 ? 'Auto-resolve would very likely win.' : ratio > 1.1 ? 'Auto-resolve would probably win.' : ratio > 0.9 ? 'Auto-resolve is a coin toss.' : 'Auto-resolve would probably lose. Leading it yourself gives you a chance.';
  const full = s.att.reduce((a, r) => a + UNIT[r.unit].men, 0);
  const owner = g.cities[p.cityId]?.owner;
  const back = owner && g.factions[owner] ? Math.max(0, (g.factions[owner].respawn - g.day) * 4) : 0;
  return (
    <div className="modal">
      <div className="b-card wide left">
        <span className="eyebrow">{p.raid ? `Raid ${g.raid.wave}` : storm ? 'After the field battle' : field ? 'Battle in the field' : p.playerAttacks ? 'Assault on the walls' : 'You are under attack'}</span>
        <h2>{p.raid ? 'Savages at the gate' : p.lair ? name : storm ? `Their army is broken before ${name}` : field ? `Their army meets you before ${name}` : p.playerAttacks ? `The gates of ${name}` : `${ownerName(s.army.owner)} at ${name}`}</h2>
        {storm && (
          <div className="aftermath">
            <div><b>{attMen}</b><span>of {full} soldiers still stand</span></div>
            <div><b>{s.army.regs.length}</b><span>regiments</span></div>
            <div><b className={s.army.hero.wounded > 0 ? 'bad' : 'good'}>{s.army.hero.wounded > 0 ? 'Wounded' : 'Ready'}</b><span>{s.army.hero.name}</span></div>
            <div><b>{defMen}</b><span>guards on the walls</span></div>
            <div><b>{walls ? 'Shut' : 'None'}</b><span>gate</span></div>
            <div><b>{back ? clock(back) : 'Soon'}</b><span>until a new army</span></div>
          </div>
        )}
        {storm && p.after!.map((l, i) => <p key={i} className="dim">{l}</p>)}
        {!storm && (
          <div className="versus">
            <div><b>{fmt(p.playerAttacks ? attMen : defMen)}</b><span>your soldiers</span></div><i>vs</i>
            <div><b>{fmt(p.playerAttacks ? defMen : attMen)}</b><span>enemy soldiers</span></div>
          </div>
        )}
        {p.raid && <RaidPreview g={g} regs={s.att.map((r) => r.unit)} />}
        <p className={ratio >= 0.9 ? 'hint' : 'warn'}>{predict}</p>
        {walls && <p className="dim">{p.playerAttacks ? 'The city is walled: break the main gate, or the weaker postern under its towers.' : 'Your walls will hold them at the gate.'}</p>}
        {field && <p className="dim">Beat this army and {guards} guards will still hold the walls behind it.</p>}
        {storm && <p className="dim"><b>Storm now:</b> no time for their guards to grow, but your worn ranks fight as they are. <b>Fall back:</b> your army refills in a held town, but their new army returns first.</p>}
        <div className="grid2">
          <button className="primary big" onClick={onFight}>{storm ? 'Storm now' : 'Fight the battle'}</button>
          <button className="big" onClick={() => act((gg) => { autoResolvePending(gg); saveGame(gg); })}>Auto-resolve</button>
        </div>
        {p.playerAttacks && <button className="big" onClick={() => act(retreatPending)}>{p.stage === 'walls' ? 'Fall back and recover' : 'Call off the attack'}</button>}
      </div>
    </div>
  );
}

/** What the next raid brings, so the player can prepare to hold, intercept or bring the army home. */
function RaidPreview({ g, regs }: { g: Game; regs?: string[] }) {
  const list = regs ?? g.raid.plan;
  const counts = new Map<string, number>();
  for (const u of list) counts.set(u, (counts.get(u) ?? 0) + 1);
  return (
    <div className="raidplan">
      {[...counts].map(([u, n]) => <span key={u}><Thumb u={u} size={34} /><b>{n} ×</b> {UNIT[u].name}</span>)}
    </div>
  );
}

/** The opening decision, shown in place of the advisor. */
function OpeningCard({ g }: { g: Game }) {
  const o = g.opening!;
  const town = CITY_DEF[o.town], tc = g.cities[o.town];
  const lair = lairOf(g, o.lair);
  const guards = tc.garrison.reduce((a, r) => a + r.men, 0);
  const lairMen = g.lairs[o.lair].guards.reduce((a, r) => a + r.men, 0);
  const cover = homeCover(g);
  const raidIn = g.raid.next - g.t;
  const army = g.armies.find((a) => a.owner === 'player' && a.at === g.home);
  const odds = (theirs: number) => { const m = army ? armyPowerOf(army) : 0; return m > theirs * 1.4 ? 'strong odds' : m > theirs * 0.9 ? 'an even fight' : 'poor odds for your founding army'; };
  return (
    <div className="opening">
      <span className="eyebrow">Scout report · choose your opening</span>
      <p className="hint">Raid in {Number.isFinite(raidIn) ? clock(Math.max(0, raidIn)) : '—'} · without your army the city {cover.mine >= cover.raid ? 'can hold it' : 'would struggle to hold it'}.</p>
      <div className="grid2">
        <button className="pick" onClick={() => act((gg) => chooseOpening(gg, 'town'))}>
          <b>Secure {town.name}</b>
          <span>{guards} guards · {odds(defensePowerOf(g, o.town))}. Sends {costText(town.tribute)} a minute once held.</span>
          <em>Take it within {Math.round(OPENING_SECS / 60)} min: +150 gold, +100 food. Raids go on.</em>
        </button>
        <button className="pick" onClick={() => act((gg) => chooseOpening(gg, 'lair'))}>
          <b>Strike {lair.name}</b>
          <span>{lairMen} savages · {odds(lairPowerOf(g, o.lair))}. Your army is away about {LAIR_MARCH + 25} seconds.</span>
          <em>Burn it: raids stop for 9 minutes, and you choose one of two relics.</em>
        </button>
      </div>
      <button className="plain" onClick={() => act((gg) => { gg.opening!.stage = 'done'; })}>Skip both plans</button>
    </div>
  );
}

type Practice = 'field' | 'siege' | 'drill';
const PRACTICE_ARMY: Record<RaceId, string[]> = {
  human: ['footmen', 'footmen', 'spearmen', 'spearmen', 'halberdiers', 'rangers', 'rangers', 'knights', 'knights', 'paladins'],
  elf: ['bladedancers', 'bladedancers', 'spearmen', 'rangers', 'rangers', 'starbows', 'starbows', 'treants', 'treants', 'knights'],
  orc: ['brutes', 'brutes', 'brutes', 'blackguard', 'rabble', 'slingers', 'wolfriders', 'wolfriders', 'trolls', 'trolls'],
  dwarf: ['ironbreakers', 'ironbreakers', 'hammerers', 'thunderers', 'thunderers', 'spearmen', 'golems', 'golems', 'footmen', 'knights'],
  goblin: ['rabble', 'rabble', 'rabble', 'slingers', 'slingers', 'firepots', 'wargs', 'wargs', 'trolls', 'brutes'],
};
function skirmishSetup(kind: Practice, race: RaceId = 'human'): BattleSetup {
  let id = 1;
  const regs = (units: string[]): Regiment[] => units.map((unit) => ({ id: id++, unit, men: UNIT[unit].men, xp: 0, wt: 1, at: 1 }));
  const hero = (name: string, cls: HeroClass): Hero => ({ id: id++, name, cls, level: 5, xp: 0, ...HERO_CLASSES[cls].base, might: HERO_CLASSES[cls].base.might + 3, arcana: HERO_CLASSES[cls].base.arcana + 3, points: 0, wounded: 0, items: [], rar: 1 });
  if (kind === 'drill') {
    // three regiments: hold the line with spears, ride round the flank, break them
    return {
      place: 'the training field', siege: false, drill: true,
      sides: [
        { name: 'Your company', color: PLAYER_COLOR, player: true, walls: false, hero: null, regs: regs(['spearmen', 'footmen', 'knights']) },
        { name: 'Raiders', color: ownerColor('savage'), player: false, walls: false, hero: null, regs: regs(['brutes', 'rabble', 'slingers']) },
      ],
    };
  }
  const siege = kind === 'siege';
  return {
    place: siege ? 'Kragmaw' : 'Ashford', siege, river: !siege,
    sides: [
      { name: 'Your army', color: PLAYER_COLOR, player: true, walls: false, hero: hero('Seraphine', 'archmage'), regs: regs(PRACTICE_ARMY[race]) },
      { name: 'Ironfang Horde', color: FACTION.horde.color, player: false, walls: siege, hero: hero('Gorzak the Red', 'warlord'), regs: regs(siege ? ['brutes', 'brutes', 'rabble', 'rabble', 'slingers', 'slingers', 'trolls'] : ['brutes', 'brutes', 'brutes', 'rabble', 'rabble', 'slingers', 'slingers', 'wolfriders', 'wargs', 'trolls']) },
    ],
  };
}


/** Placeholder key art in the house style: a keep on a faceted cliff, gate lit from within. Replaced by painted art when supplied. */
function TitleArt() {
  if (ART.title) return <img src={`${import.meta.env.BASE_URL}art/title.webp`} alt="" />;
  return (
    <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ta-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1a24" /><stop offset="0.55" stopColor="#1d3c4c" /><stop offset="1" stopColor="#2f5562" /></linearGradient>
        <radialGradient id="ta-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#ffdf9a" /><stop offset="0.5" stopColor="#f0a94a" stopOpacity="0.55" /><stop offset="1" stopColor="#f0a94a" stopOpacity="0" /></radialGradient>
        <linearGradient id="ta-gate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe9b0" /><stop offset="1" stopColor="#e39a3c" /></linearGradient>
      </defs>
      <rect width="1200" height="800" fill="url(#ta-sky)" />
      <g fill="#16303c" opacity="0.8"><path d="M0 420 120 300 260 380 380 250 520 360 640 290 800 400 1200 330V800H0Z" /></g>
      <g fill="#1a3a47" opacity="0.7"><path d="M0 520 180 430 330 480 470 410 620 470 760 440 1200 520V800H0Z" /></g>
      {/* cliff */}
      <path d="M300 800 380 610 470 560 560 430 690 380 1010 380 1120 470 1200 520V800Z" fill="#16262f" />
      <path d="M380 610 470 560 500 640 430 700Z" fill="#22394a" /><path d="M470 560 560 430 600 520 500 640Z" fill="#2a4658" /><path d="M560 430 690 380 700 470 600 520Z" fill="#335466" />
      <path d="M430 700 500 640 560 720 500 800 360 800Z" fill="#1b2f3c" /><path d="M500 640 600 520 660 610 560 720Z" fill="#243d4d" /><path d="M600 520 700 470 760 560 660 610Z" fill="#2c4a5c" />
      <path d="M560 720 660 610 760 700 700 800 500 800Z" fill="#1f3543" /><path d="M660 610 760 560 880 640 760 700Z" fill="#27414f" /><path d="M760 700 880 640 1000 720 940 800 700 800Z" fill="#1a2c38" />
      <path d="M1010 380 1120 470 1040 560 960 470Z" fill="#253f4e" /><path d="M1120 470 1200 520V690L1040 560Z" fill="#1d3340" /><path d="M880 640 1040 560 1200 690V800H940L1000 720Z" fill="#162731" />
      {/* stair */}
      <path d="M640 800 700 700 760 640 800 560 830 480 870 480 850 570 820 650 780 720 740 800Z" fill="#3a5564" /><path d="M700 700 760 640 790 660 735 722Z M800 560 830 480 858 492 832 574Z" fill="#4a6878" />
      {/* keep */}
      <path d="M700 380V250h50v-30h36v30h40V150h20v-22h22v22h26v-22h22v22h20v100h44v-34h34v34h46v130Z" fill="#24323d" />
      <path d="M826 150h20v-22h22v22h26v-22h22v22h20v230H826Z" fill="#2d3e4a" /><path d="M936 150v230h-40V128h18v22Z" fill="#3a4e5b" />
      <path d="M700 250h126v130H700Z" fill="#27353f" /><path d="M936 216h144v164H936Z" fill="#2a3a45" /><path d="M1036 216h44v164h-44Z" fill="#374a56" />
      <path d="M860 90h44v38h-44Z" fill="#2d3e4a" /><path d="M882 90V44l40 14-40 14" fill="#1d5a8c" stroke="#0e2233" strokeWidth="2" />
      {/* gate and light */}
      <ellipse cx="882" cy="430" rx="190" ry="150" fill="url(#ta-glow)" opacity="0.75" />
      <path d="M838 380V310a44 44 0 0 1 88 0v70Z" fill="url(#ta-gate)" /><path d="M838 380V310a44 44 0 0 1 88 0v70" fill="none" stroke="#18242c" strokeWidth="10" />
      {/* banners */}
      <g><path d="M770 262h40v96l-20 20-20-20Z" fill="#1d4f80" /><path d="M770 262h40v8h-40Z" fill="#cdb074" /><path d="M784 300v26h4v-12h4v12h4v-26h-3v6h-2v-6h-2v6h-2v-6Z" fill="#dcc189" /></g>
      <g><path d="M952 262h40v96l-20 20-20-20Z" fill="#1d4f80" /><path d="M952 262h40v8h-40Z" fill="#cdb074" /><path d="M966 300v26h4v-12h4v12h4v-26h-3v6h-2v-6h-2v6h-2v-6Z" fill="#dcc189" /></g>
      <g fill="#ffd98a" opacity="0.85"><rect x="720" y="300" width="6" height="12" /><rect x="1010" y="270" width="6" height="12" /><rect x="868" y="200" width="6" height="14" /><rect x="892" y="240" width="6" height="12" /></g>
      <path d="M0 800V640l120-60 100 50 110-70 60 50-20 110-40 120Z" fill="#0d1a22" /><path d="M120 580 220 630 180 720 60 700Z" fill="#132530" />
    </svg>
  );
}

type Sheet = null | 'new' | 'legacy' | 'settings' | 'practice';
function StartScreen({ onSkirmish, onBegin }: { onSkirmish: (kind: Practice, race: RaceId) => void; onBegin: () => void }) {
  const [saves, setSaves] = useState(() => SLOTS.map((sl) => peekGame(sl)));
  const [prace, setPrace] = useState<RaceId>('human');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [, redraw] = useState(0);
  const L = loadLegacy();
  const [slot, setSlot] = useState<number>(() => SLOTS[Math.max(0, saves.findIndex((x) => !x))]);
  const [race, setRace] = useState<RaceId>(L.first ?? 'human');
  const [map, setMap] = useState(MAPS[0].id);
  const [cls, setCls] = useState<HeroClass>('warlord');
  const lvl = raceLevel(L, race);
  const next = track(race).find((t) => t.lvl > lvl);
  // the slot played most recently, by when it was last saved (not by how far its clock has run)
  const latest = saves.filter((x): x is Game => !!x).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0) || b.t - a.t)[0];
  const resume = (sv: Game) => { const fresh = loadGame(sv.slot); if (fresh) { setGame(fresh); onBegin(); } };
  const open = (sh: Sheet) => setSheet(sheet === sh ? null : sh);

  const peoples = (
    <div className="grid5">
      {RACE_IDS.map((r) => {
        const ok = raceOpen(L, r), lv = raceLevel(L, r);
        const a = LEVEL_XP[lv - 1], b = LEVEL_XP[lv] ?? a;
        return (
          <button key={r} disabled={!ok} className={`pick ${race === r ? 'on' : ''}`} onClick={() => setRace(r)}>
            <b style={{ color: RACES[r].color }}>{RACES[r].plural}</b>
            {ok ? (
              <>
                <em>Level {lv}{lv >= MAX_LEVEL ? ' · max' : ''}</em>
                <i className="xp"><u style={{ width: `${lv >= MAX_LEVEL ? 100 : ((L.xp[r] - a) / (b - a)) * 100}%`, background: RACES[r].color }} /></i>
                <span>{RACES[r].perk}</span>
              </>
            ) : <span>{L.first === null ? 'Pick one of the three great peoples first.' : `Opens at ${RACE_WINS[r]} ${RACE_WINS[r] === 1 ? 'win' : 'wins'}.`}</span>}
          </button>
        );
      })}
    </div>
  );
  const trackCard = (
    <div className="card">
      <span className="eyebrow">{RACES[race].plural} · level {lvl}</span>
      <p className="hint">{heroSlots(lvl)} hero{heroSlots(lvl) > 1 ? 'es' : ''} · up to {RARITIES[maxRarity(lvl)].name.toLowerCase()} heroes{next ? ` · next at level ${next.lvl}: ${next.text}` : ' · everything unlocked'}</p>
      <div className="track">{track(race).map((t) => <span key={t.lvl} className={t.lvl <= lvl ? 'got' : ''}>{t.lvl} · {t.text}</span>)}</div>
    </div>
  );

  return (
    <div className="title">
      <div className="title-menu">
        <div className="logo"><Icon n="crest" size={72} /><h1>Citadels<br />&amp; Legions</h1></div>
        {latest ? (
          <>
            <button className="primary cta" onClick={() => resume(latest)}><span>Continue</span><Icon n="arrow" size={26} /></button>
            <div className="cta-sub">Save {latest.slot} · {CITY_DEF[latest.home].name} · {MAP[latest.mission].name} · {clock(latest.t)}</div>
          </>
        ) : (
          <>
            <button className="primary cta" onClick={() => setSheet('new')}><span>Begin</span><Icon n="arrow" size={26} /></button>
            <div className="cta-sub">{L.first === null ? 'Choose your first people' : 'Start a new campaign'}</div>
          </>
        )}
        <button className={`tm ${sheet === 'new' ? 'on' : ''}`} onClick={() => open('new')}>New campaign</button>
        <button className={`tm ${sheet === 'legacy' ? 'on' : ''}`} onClick={() => open('legacy')}>Legacy</button>
        <button className={`tm ${sheet === 'practice' ? 'on' : ''}`} onClick={() => open('practice')}>Battle practice</button>
        <button className={`tm rule ${sheet === 'settings' ? 'on' : ''}`} onClick={() => open('settings')}><Icon n="gear" size={22} />Settings</button>
        <div className="title-foot"><InstallButton /><OfflineState /><span className="dim">{L.wins} {L.wins === 1 ? 'win' : 'wins'} in {L.games} {L.games === 1 ? 'game' : 'games'} · made for tablets and laptops</span></div>
      </div>
      <div className="title-art"><TitleArt /><div className="mist" /></div>

      {sheet === 'new' && (
        <div className="sheet" key="new">
          <h2>New campaign</h2>
          <h4>Save</h4>
          <div className="grid3">
            {SLOTS.map((sl, i) => {
              const sv = saves[i];
              return (
                <div key={sl} className={`pick slot ${slot === sl ? 'on' : ''}`} onClick={() => setSlot(sl)}>
                  <em>Save {sl}</em>
                  {sv ? (
                    <>
                      <b>{MAP[sv.mission].name}</b><span>{RACES[sv.race].plural} · {AGES[sv.age]} · {clock(sv.t)}</span>
                      <button onClick={() => resume(sv)}>Continue</button>
                      <button className="danger" onClick={() => { if (window.confirm(`Delete save ${sl}?`)) { clearSave(sl); setSaves(SLOTS.map((x) => peekGame(x))); } }}>Delete</button>
                    </>
                  ) : <><b>Empty</b><span>{slot === sl ? 'The new campaign goes here.' : 'Tap to use this slot.'}</span></>}
                </div>
              );
            })}
          </div>
          <h4>Your people</h4>
          {peoples}
          {L.first === null && <p className="hint pad">Win a game and the other two great peoples join you. Dwarves and goblins come later.</p>}
          <h4>Map</h4>
          <div className="missions">
            {MAPS.map((m) => {
              const ok = mapOpen(L, m), t = L.best[m.id];
              return (
                <button key={m.id} disabled={!ok} className={`pick ${map === m.id ? 'on' : ''}`} onClick={() => setMap(m.id)}>
                  <em>{m.kind}{t ? ' · won' : ''}</em>
                  <b>{m.name}</b>
                  <span>{ok ? m.brief : `Opens at ${m.wins} wins.`}</span>
                  {ok && <em>{m.cities.length} towns · legacy ×{m.mult}{t ? ` · best ${t} min` : ''}</em>}
                </button>
              );
            })}
          </div>
          <h4>Your hero</h4>
          <div className="grid4">
            {(Object.keys(HERO_CLASSES) as HeroClass[]).map((c) => (
              <button key={c} className={`pick ${cls === c ? 'on' : ''}`} onClick={() => setCls(c)}>
                <b>{HERO_CLASSES[c].name}</b><span>{HERO_CLASSES[c].desc}</span>
              </button>
            ))}
          </div>
          <h4>{RACES[race].plural} on {MAP[map].name}</h4>
          <div className="card">
            <span className="eyebrow">To win</span>
            <p className="hint">{MAP[map].enemies.length === 1 ? 'Take every town of the ' + FACTION[MAP[map].enemies[0]].name + '.' : `Break ${MAP[map].enemies.map((e) => 'the ' + FACTION[e].name).join(' and ')}.`}{MAP[map].keepAlly ? ' Keep your ally alive.' : ''}</p>
            <span className="dim">Bonus · {MAP[map].bonus.name}: {MAP[map].bonus.text} (+{MAP[map].bonus.xp} legacy)</span>
            {L.first === null && <span className="dim">Your first people is the one you start with. The other two great peoples open after your first win, or after two full games.</span>}
          </div>
          <button className="primary big" disabled={!raceOpen(L, race) || !mapOpen(L, MAP[map])} onClick={() => { if (saves[SLOTS.indexOf(slot)] && !window.confirm(`Replace save ${slot}?`)) return; const ng = newGame(map, race, cls, slot); saveGame(ng); setGame(ng); onBegin(); }}>Begin the campaign<Icon n="arrow" /></button>
        </div>
      )}
      {sheet === 'legacy' && (
        <div className="sheet" key="legacy">
          <h2>Legacy</h2>
          <p className="hint">Every finished game strengthens the people you played, for good.</p>
          <h4>{L.wins} {L.wins === 1 ? 'win' : 'wins'} in {L.games} {L.games === 1 ? 'game' : 'games'}</h4>
          {peoples}
          <h4>{RACES[race].plural}</h4>
          {trackCard}
          <h4>Maps</h4>
          <div className="track">{MAPS.map((m) => <span key={m.id} className={mapOpen(L, m) ? 'got' : ''}>{m.kind} · {m.name}{mapOpen(L, m) ? '' : ` · ${m.wins} wins`}</span>)}</div>
        </div>
      )}
      {sheet === 'practice' && (
        <div className="sheet" key="practice">
          <h2>Battle practice</h2>
          <p className="hint">A single battle with a ready-made army. Nothing is saved and no legacy is earned.</p>
          <h4>Your army</h4>
          <div className="seg wrap">{RACE_IDS.map((r) => <button key={r} className={prace === r ? 'on' : ''} onClick={() => setPrace(r)}>{RACES[r].plural}</button>)}</div>
          <h4>Choose a field</h4>
          <div className="grid2">
            <button className="pick" onClick={() => onSkirmish('drill', prace)}><b>Hold and flank</b><span>Three regiments. Hold with spears, ride round, break them. Scored.</span></button>
            <button className="pick" onClick={() => onSkirmish('field', prace)}><b>River crossing</b><span>Two full armies, a bridge and a slow ford.</span></button>
            <button className="pick" onClick={() => onSkirmish('siege', prace)}><b>Storm a walled city</b><span>Main gate or the weaker postern under its towers.</span></button>
          </div>
        </div>
      )}
      {sheet === 'settings' && (
        <div className="sheet" key="settings">
          <h2>Settings</h2>
          <h4>Sound and display</h4>
          <SettingsRows onChange={() => redraw((n) => n + 1)} />
        </div>
      )}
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

/** Whether the whole game is stored on this device, so it can start without a connection. */
function OfflineState() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!('caches' in window) || !('serviceWorker' in navigator)) return;
    let live = true;
    const check = () => caches.open('citadels-legions-v2').then((c) => c.match('./')).then((r) => { if (live) setReady(!!r); }).catch(() => {});
    void navigator.serviceWorker.ready.then(check);
    const id = window.setInterval(check, 3000);
    return () => { live = false; window.clearInterval(id); };
  }, []);
  if (ready === null) return null;
  return <span className="dim">{ready ? 'Ready to play offline' : 'Preparing offline play…'}</span>;
}
