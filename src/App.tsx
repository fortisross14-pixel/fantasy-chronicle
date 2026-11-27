import { useEffect, useMemo, useState } from 'react';
import { BattleView } from './battle/BattleView';
import type { BattleSetup, SideSetup } from './battle/sim';
import { CITIES, CITY_DEF, FACTION, HERO_CLASSES, MAX_REGS, PLAYER_COLOR, RACES, RACE_IDS, UNIT, ownerColor, ownerName, type HeroClass } from './game/data';
import {
  advance, armyPower, autoResolvePending, cityHasWalls, clearSave, concludeBattle, defenders, defencePower, income, loadGame, newGame, regPower,
  retreatPending, saveGame, type Game, type Hero, type Regiment,
} from './game/state';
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
  const att: SideSetup = { name: ownerName(army.owner) === 'You' ? 'Your army' : ownerName(army.owner), color: ownerColor(army.owner), regs: best(army.regs), hero: army.hero.wounded > 0 ? null : army.hero, walls: false, player: army.owner === 'player' };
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
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      const gg = g;
      if (!gg || fighting) return;
      advance(gg, 0.2);
      touch();
    }, 200);
    return () => window.clearInterval(id);
  }, [g, fighting]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' && g && !fighting && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); act((gg) => { gg.speed = gg.speed ? 0 : 1; }); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [g, fighting]);

  if (fighting) {
    return <BattleView setup={fighting} onDone={(o) => { act((gg) => { concludeBattle(gg, o); saveGame(gg); }); setFighting(null); setView('map'); }} />;
  }
  if (!g) return <StartScreen onSkirmish={() => setFighting(skirmishSetup())} />;

  const inc = income(g);
  const myCities = Object.values(g.cities).filter((c) => c.owner === 'player');
  const curCity = view === 'city' && cityId && g.cities[cityId]?.owner === 'player' ? cityId : null;
  const toasts = g.log.filter((l) => g.day - l.day <= 2).slice(-3);

  return (
    <div className="app">
      <header className="hud">
        <button className="brand" onClick={() => setMenu(true)}><b>C&L</b></button>
        <div className="res" title="Gold"><span>🪙</span><b>{fmt(g.gold)}</b><i className={inc.gold >= 0 ? 'good' : 'bad'}>{signed(inc.gold)}</i></div>
        <div className="res" title="Food"><span>🌾</span><b>{fmt(g.food)}</b><i className={inc.food >= 0 ? 'good' : 'bad'}>{signed(inc.food)}</i></div>
        <div className="res" title="Ore"><span>⛏️</span><b>{fmt(g.ore)}</b><i className="good">{signed(inc.ore)}</i></div>
        <div className="res" title="People"><span>👥</span><b>{fmt(inc.pop)}</b></div>
        <div className="grow" />
        <div className="seg nav">
          <button className={!curCity ? 'on' : ''} onClick={() => setView('map')}>World</button>
          {myCities.map((c) => <button key={c.id} className={curCity === c.id ? 'on' : ''} onClick={() => { setCityId(c.id); setView('city'); }}>{CITY_DEF[c.id].name}</button>)}
        </div>
        <div className="day">Day {g.day}</div>
        <div className="seg speed">
          {[0, 1, 2, 4].map((s) => <button key={s} className={g.speed === s ? 'on' : ''} onClick={() => act((gg) => { gg.speed = s; })}>{s === 0 ? '❚❚' : '▶'.repeat(s === 4 ? 3 : s)}</button>)}
        </div>
      </header>

      <main className="main">
        {curCity ? <CityView key={curCity} g={g} cityId={curCity} /> : (
          <MapView g={g} selCity={selCity} selArmy={selArmy} onSelCity={setSelCity} onSelArmy={setSelArmy} onEnterCity={(id) => { setCityId(id); setView('city'); }} />
        )}
        <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}</div>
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
            <p>{g.over === 'won' ? `Every rival is broken after ${g.day} days.` : `You held out for ${g.day} days.`}</p>
            <button className="primary big" onClick={() => { clearSave(); setGame(null); }}>New campaign</button>
          </div>
        </div>
      )}
      {menu && (
        <div className="modal" onClick={() => setMenu(false)}>
          <div className="b-card" onClick={(e) => e.stopPropagation()}>
            <h2>Citadels & Legions</h2>
            <p>Your campaign saves itself on this device.</p>
            <button className="primary big" onClick={() => setMenu(false)}>Back to the game</button>
            <button className="big danger" onClick={() => { if (window.confirm('Abandon this campaign and start again?')) { clearSave(); setGame(null); setMenu(false); } }}>Start a new campaign</button>
          </div>
        </div>
      )}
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
  return (
    <div className="modal">
      <div className="b-card">
        <span className="eyebrow">{p.playerAttacks ? 'Assault' : 'You are under attack'}</span>
        <h2>{p.playerAttacks ? `The gates of ${name}` : `${ownerName(army.owner)} at ${name}`}</h2>
        <div className="versus">
          <div><b>{fmt(p.playerAttacks ? attMen : defMen)}</b><span>your soldiers</span></div><i>vs</i>
          <div><b>{fmt(p.playerAttacks ? defMen : attMen)}</b><span>enemy soldiers</span></div>
        </div>
        <p className={mine >= theirs * 0.9 ? 'hint' : 'warn'}>{mine > theirs * 1.4 ? 'You are much stronger.' : mine >= theirs * 0.9 ? 'An even fight.' : 'You are outmatched. Lead it yourself to have a chance.'}</p>
        <button className="primary big" onClick={onFight}>Fight the battle</button>
        <button className="big" onClick={() => act((gg) => { autoResolvePending(gg); saveGame(gg); })}>Auto-resolve</button>
        {p.playerAttacks && <button className="big" onClick={() => act(retreatPending)}>Call off the attack</button>}
      </div>
    </div>
  );
}

function skirmishSetup(): BattleSetup {
  let id = 1;
  const regs = (units: string[]): Regiment[] => units.map((unit) => ({ id: id++, unit, men: UNIT[unit].men, xp: 0, wt: 1, at: 1 }));
  const hero = (name: string, cls: HeroClass): Hero => ({ id: id++, name, cls, level: 5, xp: 0, ...HERO_CLASSES[cls].base, might: HERO_CLASSES[cls].base.might + 3, arcana: HERO_CLASSES[cls].base.arcana + 3, points: 0, wounded: 0, items: [] });
  return {
    place: 'Ashford', siege: false,
    sides: [
      { name: 'Your army', color: PLAYER_COLOR, player: true, walls: false, hero: hero('Seraphine', 'archmage'), regs: regs(['footmen', 'footmen', 'spearmen', 'ironbreakers', 'ironbreakers', 'bladedancers', 'spearmen', 'rangers', 'rangers', 'thunderers', 'knights', 'knights']) },
      { name: 'Ironfang Horde', color: FACTION.horde.color, player: false, walls: false, hero: hero('Gorzak the Red', 'warlord'), regs: regs(['brutes', 'brutes', 'brutes', 'rabble', 'rabble', 'rabble', 'brutes', 'slingers', 'slingers', 'slingers', 'wolfriders', 'wolfriders', 'wolfriders']) },
    ],
  };
}

function StartScreen({ onSkirmish }: { onSkirmish: () => void }) {
  const saved = useMemo(() => loadGame(), []);
  const starts = CITIES.filter((c) => c.owner === 'start');
  const [city, setCity] = useState(starts[0].id);
  const [cls, setCls] = useState<HeroClass>('warlord');
  return (
    <div className="start">
      <div className="start-in">
        <span className="eyebrow">City-builder · real-time battles · heroes</span>
        <h1>Citadels & Legions</h1>
        <p className="lead">Build a city the races want to live in. Turn its people into armies. Conquer Valdris.</p>
        {saved && <button className="primary big wide" onClick={() => setGame(saved)}>Continue campaign · day {saved.day}</button>}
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
        <button className="primary big wide" onClick={() => { if (saved && !window.confirm('This replaces your saved campaign. Continue?')) return; const ng = newGame(city, cls); saveGame(ng); setGame(ng); }}>Begin a new campaign</button>
        <button className="big wide" onClick={onSkirmish}>Just fight: try a 2,000-soldier battle</button>
        <p className="dim">Made for tablets and laptops.</p>
      </div>
    </div>
  );
}
