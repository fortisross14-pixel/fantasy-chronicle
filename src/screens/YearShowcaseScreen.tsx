import { Link, useParams } from 'react-router-dom';
import { Crown, Gem, Sparkles, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fighterName } from '../engine/selectors';
import { assetUrl, ContractTurnSimulator, FighterAvatar, GuildMark, PageHeader, Pill, Section, TurnCombatSimulator } from '../components/UI';

export function YearShowcaseScreen(){
  const {year}=useParams();const {world}=useGame();if(!world)return null;const y=Number(year);
  const convergence=Object.values(world.tournaments).find(t=>t.year===y&&t.type==='grand_convergence');
  const maxRound=convergence?Math.max(0,...convergence.matches.map(m=>m.round)):0;const final=convergence?.matches.find(m=>m.round===maxRound);
  const champion=convergence?.championId?world.fighters[convergence.championId]:undefined;
  const grand=Object.values(world.grandContracts).find(g=>g.year===y);const winner=grand?.winnerGuildId?world.guilds[grand.winnerGuildId]:undefined;const finalStage=grand?.stages.at(-1);
  const majorChallenges=Object.values(world.relicChallenges).filter(c=>c.year===y&&world.guildRelics[c.relicId]?.tier==='major');
  return <>
    <PageHeader eyebrow={`Year ${y} · Season finales`} title={`Year ${y} Showcase`} subtitle="Watch the events that defined the end of the year: the fighter championship, the guild finale and Major Relic battles."/>
    <div className="showcase-index-grid">
      <a href="#convergence" className="showcase-index-card"><Trophy/><div><span>Grand Convergence</span><b>{champion?fighterName(world,champion):'Pending'}</b></div></a>
      <a href="#grand-contract" className="showcase-index-card"><Crown/><div><span>Grand Contract</span><b>{winner?.name??'Pending'}</b></div></a>
      <a href="#major-relics" className="showcase-index-card"><Gem/><div><span>Major Relic Challenges</span><b>{majorChallenges.length}</b></div></a>
    </div>
    <div id="convergence" className="anchor-target"/>
    <Section title="Grand Convergence — Championship Fight" right={convergence&&<Link className="text-link" to={`/tournaments/${convergence.id}`}>Full bracket</Link>}>
      {final&&champion?<><div className="finale-vs"><div><FighterAvatar fighter={world.fighters[final.fighterAId]} size="lg"/><h3>{fighterName(world,world.fighters[final.fighterAId])}</h3></div><div><Trophy/><b>FINAL</b><span>Year {y}</span></div><div><FighterAvatar fighter={world.fighters[final.fighterBId]} size="lg"/><h3>{fighterName(world,world.fighters[final.fighterBId])}</h3></div></div><div className="victory-banner"><Trophy/><div><span className="eyebrow">World Champion</span><h3>{fighterName(world,champion)}</h3><p>Watch the final turn by turn below.</p></div></div><TurnCombatSimulator world={world} turns={final.turns} title="Grand Convergence Final"/></>:<div className="empty">Grand Convergence finale not available for this year.</div>}
    </Section>
    <div id="grand-contract" className="anchor-target"/>
    <Section title="Grand Contract — Final Objective" right={grand&&<Link className="text-link" to={`/grand-contracts/${grand.id}`}>Full three-stage finale</Link>}>
      {grand&&finalStage&&winner?<><div className="victory-banner"><Sparkles/><div><span className="eyebrow">Guild finale winner</span><h3>{winner.name}</h3><p>{grand.name} · {grand.subtitle}</p></div><GuildMark guild={winner}/></div><div className="grand-final-runs">{finalStage.guildIds.map(gid=>{const g=world.guilds[gid],run=finalStage.runs?.[gid];return <div className="grand-run" key={gid}><div className="grand-run-head"><GuildMark guild={g}/><div><h3>{g.name}</h3><Pill tone={gid===grand.winnerGuildId?'good':'default'}>{gid===grand.winnerGuildId?'WINNER':'FINALIST'}</Pill></div></div><ContractTurnSimulator world={world} turns={run?.turns} title={`${g.name} · Final objective`}/></div>})}</div></>:<div className="empty">Grand Contract finale not available for this year.</div>}
    </Section>
    <div id="major-relics" className="anchor-target"/>
    <Section title="Major Relic Challenges"><div className="stack">{majorChallenges.length?majorChallenges.map(c=>{const relic=world.guildRelics[c.relicId],challenger=world.guilds[c.challengerGuildId],defender=world.guilds[c.defenderGuildId],win=world.guilds[c.winnerGuildId];return <article className="major-relic-showcase" key={c.id}><div className="major-relic-head"><img src={assetUrl(relic.iconKey)} alt=""/><div><span className="eyebrow">Major Relic · Year {y}</span><h3>{relic.name}</h3><p>{challenger.name} challenged {defender.name}. <b>{win.name}</b> finished with the relic.</p></div><Link className="secondary button-link" to={`/relics/challenges/${c.id}`}>Open challenge</Link></div><TurnCombatSimulator world={world} turns={c.turns} title={`${relic.name} · 4 vs 4`}/></article>}):<div className="empty">No Major Relic changed hands or was challenged during Year {y}.</div>}</div></Section>
  </>
}
