import type { GuildRelic } from './types';

type RelicSeed = Omit<GuildRelic,'ownerGuildId'|'ownershipHistory'>;
const icons=['moonblade','emberfang','frostguard','seven-winds','briar-heart','tempest-ring','white-crane','sun-spear','star-compass','rootband','watcher-mask','tideglass','kael-scale','scorpion-vial','wolfs-tooth','hollow-crown'];
const icon=(i:number)=>`/assets/artifacts/${icons[i%icons.length]}.svg`;

export const guildRelicSeeds:RelicSeed[]=[
  {id:'major-sun-crown',name:'Crown of the First Sun',tier:'major',description:'A royal relic said to command the fire of creation.',bonusStat:'all',bonusValue:4,prestigeValue:14,iconKey:icon(15)},
  {id:'major-world-heart',name:'Heart of the Worldroot',tier:'major',description:'Living amber from the oldest root beneath the world.',bonusStat:'hp',bonusValue:18,prestigeValue:14,iconKey:icon(4)},
  {id:'major-eternal-eye',name:'Eye of the Eternal Sky',tier:'major',description:'A crystal eye that seems to anticipate movement before it begins.',bonusStat:'all',bonusValue:4,prestigeValue:14,iconKey:icon(8)},
  {id:'minor-ember-seal',name:'Ember Seal',tier:'minor',description:'Warm to the touch and prized by aggressive guilds.',bonusStat:'strength',bonusValue:3,prestigeValue:3,iconKey:icon(1)},
  {id:'minor-gale-feather',name:'Gale Feather',tier:'minor',description:'A silver feather that sharpens footwork.',bonusStat:'speed',bonusValue:3,prestigeValue:3,iconKey:icon(5)},
  {id:'minor-mirror-shard',name:'Mirror Shard',tier:'minor',description:'Reflects minute errors in technique.',bonusStat:'technique',bonusValue:3,prestigeValue:3,iconKey:icon(0)},
  {id:'minor-sage-orb',name:'Sage Orb',tier:'minor',description:'An old focus that rewards patient thought.',bonusStat:'mind',bonusValue:3,prestigeValue:3,iconKey:icon(10)},
  {id:'minor-spirit-bell',name:'Spirit Bell',tier:'minor',description:'Its tone steadies the wielder under pressure.',bonusStat:'spirit',bonusValue:3,prestigeValue:3,iconKey:icon(6)},
  {id:'minor-stonehide',name:'Stonehide Talisman',tier:'minor',description:'A dense charm carried into long battles.',bonusStat:'endurance',bonusValue:3,prestigeValue:3,iconKey:icon(2)},
  {id:'minor-renewal-cup',name:'Cup of Renewal',tier:'minor',description:'Strengthens restoration and plant magic.',bonusStat:'healing',bonusValue:6,prestigeValue:4,iconKey:icon(11)},
  {id:'minor-trail-compass',name:'Trail Compass',tier:'minor',description:'Points toward the safest route through unknown ground.',bonusStat:'contract',bonusValue:4,prestigeValue:3,iconKey:icon(8)},
  {id:'minor-iron-heart',name:'Iron Heart',tier:'minor',description:'A compact relic that toughens a guild expedition.',bonusStat:'hp',bonusValue:8,prestigeValue:3,iconKey:icon(14)},
  {id:'minor-serpent-ring',name:'Serpent Ring',tier:'minor',description:'A duelist relic favored by poison schools.',bonusStat:'technique',bonusValue:2,prestigeValue:2,iconKey:icon(13)},
  {id:'minor-river-stone',name:'River Stone',tier:'minor',description:'Smooth and cold, said to teach perfect counters.',bonusStat:'endurance',bonusValue:2,prestigeValue:2,iconKey:icon(11)},
  {id:'minor-wolf-mark',name:'Wolf Mark',tier:'minor',description:'A hunter relic that rewards decisive movement.',bonusStat:'speed',bonusValue:2,prestigeValue:2,iconKey:icon(14)},
  {id:'minor-star-thread',name:'Star Thread',tier:'minor',description:'A luminous cord woven through arcane foci.',bonusStat:'mind',bonusValue:2,prestigeValue:2,iconKey:icon(8)},
  {id:'minor-oak-token',name:'Oak Token',tier:'minor',description:'A simple charm of stubborn survival.',bonusStat:'endurance',bonusValue:2,prestigeValue:2,iconKey:icon(9)},
  {id:'minor-crane-pin',name:'Crane Pin',tier:'minor',description:'A precision charm from an old martial lineage.',bonusStat:'technique',bonusValue:2,prestigeValue:2,iconKey:icon(6)},
  {id:'minor-bright-ash',name:'Bright Ash',tier:'minor',description:'Preserved ash that emboldens direct attacks.',bonusStat:'strength',bonusValue:2,prestigeValue:2,iconKey:icon(1)},
  {id:'minor-calm-water',name:'Calm Water Vial',tier:'minor',description:'A restorative vial used between hard exchanges.',bonusStat:'healing',bonusValue:4,prestigeValue:2,iconKey:icon(11)},
  {id:'minor-shadow-coin',name:'Shadow Coin',tier:'minor',description:'A lucky token used in infiltration contracts.',bonusStat:'contract',bonusValue:3,prestigeValue:2,iconKey:icon(10)},
  {id:'minor-thunder-knot',name:'Thunder Knot',tier:'minor',description:'A braided cord said to quicken reactions.',bonusStat:'speed',bonusValue:2,prestigeValue:2,iconKey:icon(5)},
  {id:'minor-deep-lens',name:'Deep Lens',tier:'minor',description:'A polished lens for reading hidden paths and wards.',bonusStat:'mind',bonusValue:2,prestigeValue:2,iconKey:icon(8)},
];

export const disputedProvinceSeeds=[
  ['land-01','Ashen March','land'],['land-02','Silver Vale','land'],['land-03','Redwater Fields','land'],['land-04','Nine Hills','land'],
  ['land-05','Verdant Gate','land'],['land-06','Iron Pass','land'],['land-07','Saffron Reach','land'],['land-08','Frostmere','land'],
  ['land-09','Amber Plains','land'],['land-10','Moonstep','land'],['land-11','Blackwood Border','land'],['land-12','Sunward Basin','land'],
  ['land-13','Stonewind','land'],['land-14','River Crown','land'],['land-15','Whitegrass','land'],['land-16','Obsidian Corridor','land'],
  ['sea-01','Azure Strait','sea'],['sea-02','Pearl Sound','sea'],['sea-03','Storm Channel','sea'],['sea-04','Ember Gulf','sea'],
  ['sea-05','Whispering Sea','sea'],['sea-06','Golden Shoals','sea'],['sea-07','Frost Current','sea'],['sea-08','Jade Passage','sea'],
  ['sea-09','Blackwater Reach','sea'],['sea-10','Crescent Bay','sea'],['sea-11','Starfall Waters','sea'],['sea-12','Wolf Sea','sea'],
  ['sea-13','Glass Coast','sea'],['sea-14','Deep Lantern','sea'],['sea-15','Sunken Road','sea'],['sea-16','Tempest Expanse','sea'],
] as const;
