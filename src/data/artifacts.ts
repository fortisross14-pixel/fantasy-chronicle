import type { Artifact, ThreatKind } from './types';

export const artifactSeeds: Array<Omit<Artifact,'holderId'|'foundYear'|'contractId'>> = [
  {id:'artifact-moonblade',name:'Moonblade',rarity:'legendary',kind:'weapon',powerBonus:3,description:'A silver edge said to sharpen beneath a moonless sky.',iconKey:'/assets/artifacts/moonblade.svg'},
  {id:'artifact-kael-scale',name:'Scale of Kael',rarity:'legendary',kind:'armor',powerBonus:3,description:'A surviving scale from an elder wyrm, warm even in snow.',iconKey:'/assets/artifacts/kael-scale.svg'},
  {id:'artifact-seven-winds',name:'Staff of Seven Winds',rarity:'legendary',kind:'focus',powerBonus:3,description:'A storm-carved staff that hums before the weather changes.',iconKey:'/assets/artifacts/seven-winds.svg'},
  {id:'artifact-hollow-crown',name:'Crown of the Hollow King',rarity:'legendary',kind:'relic',powerBonus:3,description:'A blackened crown recovered from a sealed royal tomb.',iconKey:'/assets/artifacts/hollow-crown.svg'},
  {id:'artifact-sun-spear',name:'Sun Spear',rarity:'epic',kind:'weapon',powerBonus:2,description:'A ceremonial spear whose bronze head catches unnatural light.',iconKey:'/assets/artifacts/sun-spear.svg'},
  {id:'artifact-tideglass',name:'Tideglass Buckler',rarity:'epic',kind:'armor',powerBonus:2,description:'Layered blue glass that bends impact like a breaking wave.',iconKey:'/assets/artifacts/tideglass.svg'},
  {id:'artifact-briar-heart',name:'Briar Heart',rarity:'epic',kind:'relic',powerBonus:2,description:'A living green stone wrapped in thorn-like veins.',iconKey:'/assets/artifacts/briar-heart.svg'},
  {id:'artifact-tempest-ring',name:'Tempest Ring',rarity:'epic',kind:'focus',powerBonus:2,description:'A pale metal ring that crackles during sudden movement.',iconKey:'/assets/artifacts/tempest-ring.svg'},
  {id:'artifact-emberfang',name:'Emberfang',rarity:'epic',kind:'weapon',powerBonus:2,description:'A curved blade forged with volcanic glass and red steel.',iconKey:'/assets/artifacts/emberfang.svg'},
  {id:'artifact-watcher-mask',name:'Mask of the Watcher',rarity:'epic',kind:'relic',powerBonus:2,description:'An expressionless mask recovered from an abandoned observatory.',iconKey:'/assets/artifacts/watcher-mask.svg'},
  {id:'artifact-white-crane',name:'White Crane Charm',rarity:'rare',kind:'relic',powerBonus:1,description:'A jade charm carried by generations of temple duelists.',iconKey:'/assets/artifacts/white-crane.svg'},
  {id:'artifact-scorpion-vial',name:'Golden Scorpion Vial',rarity:'rare',kind:'focus',powerBonus:1,description:'An alchemical vial whose contents never seem to evaporate.',iconKey:'/assets/artifacts/scorpion-vial.svg'},
  {id:'artifact-frostguard',name:'Frostguard Bracer',rarity:'rare',kind:'armor',powerBonus:1,description:'A rune-cut bracer that remains cold beside open flame.',iconKey:'/assets/artifacts/frostguard.svg'},
  {id:'artifact-star-compass',name:'Star Compass',rarity:'rare',kind:'focus',powerBonus:1,description:'Its needle turns toward concentrations of magic rather than north.',iconKey:'/assets/artifacts/star-compass.svg'},
  {id:'artifact-wolfs-tooth',name:"Wolf's Tooth",rarity:'rare',kind:'weapon',powerBonus:1,description:'A short hunting blade with a hilt carved from ancient bone.',iconKey:'/assets/artifacts/wolfs-tooth.svg'},
  {id:'artifact-rootband',name:'Rootband',rarity:'rare',kind:'armor',powerBonus:1,description:'A braided armguard that slowly regrows when cut.',iconKey:'/assets/artifacts/rootband.svg'},
];

export const monsterVisuals: Record<ThreatKind,string[]> = {
  dragon:['/assets/monsters/dragon-crimson.svg','/assets/monsters/dragon-frost.svg'],
  beast:['/assets/monsters/beast-marsh.svg','/assets/monsters/beast-wolf.svg'],
  undead:['/assets/monsters/undead-king.svg','/assets/monsters/undead-host.svg'],
  arcane:['/assets/monsters/arcane-construct.svg','/assets/monsters/arcane-rift.svg'],
  bandit:['/assets/monsters/bandit-lord.svg'],
  assassin:['/assets/monsters/assassin.svg'],
  demon:['/assets/monsters/demon-horned.svg'],
  ruin:['/assets/monsters/ruin-vault.svg'],
};
