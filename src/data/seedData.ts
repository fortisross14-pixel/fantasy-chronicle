import type { Alignment, Discipline, Element, FamilyType } from './types';

export interface FamilySeed { name: string; type: FamilyType; }
export interface SchoolSeed { name: string; discipline: Discipline; }
export interface KingdomSeed {
  id: string;
  name: string;
  shortName: string;
  theme: string;
  capital: string;
  colors: [string, string];
  king: string;
  heir: string;
  families: FamilySeed[];
  schools: SchoolSeed[];
  maleNames: string[];
  femaleNames: string[];
  neutralNames: string[];
}

const categories = (ruling: string, nobles: string[], commercial: string[], religious: string, military: string[], scholarly: string[], common: string[]): FamilySeed[] => [
  { name: ruling, type: 'ruling' },
  ...nobles.map(name => ({ name, type: 'noble' as const })),
  ...commercial.map(name => ({ name, type: 'commercial' as const })),
  { name: religious, type: 'religious' },
  ...military.map(name => ({ name, type: 'military' as const })),
  ...scholarly.map(name => ({ name, type: 'scholarly' as const })),
  ...common.map(name => ({ name, type: 'common' as const })),
];

export const kingdomSeeds: KingdomSeed[] = [
  {
    id: 'shenrai', name: 'Shenrai Dominion', shortName: 'Shenrai', capital: 'Kaishin',
    theme: 'Mountain valleys, river cities, ancient temples and disciplined sword traditions.', colors: ['#b83a3a', '#2d8a68'],
    king: 'Kaien Seiran', heir: 'Reina Seiran',
    schools: [
      { name: 'Azure Crane Temple', discipline: 'martial' }, { name: 'Ninefold Blade Academy', discipline: 'sword' },
      { name: 'Silent Moon Hall', discipline: 'shadow' }, { name: 'Jade Star Institute', discipline: 'wizard' },
    ],
    families: categories('Seiran', ['Moriya','Takane','Kurogane'], ['Hoshida','Kanzai','Umehara'], 'Shiun', ['Arakida','Raiden'], ['Mizuhara','Kosei'], ['Aoki','Fushimi','Hayase','Ishiro','Kaede','Minato','Natsume','Renji','Sora','Tendo','Yashiro','Zenshin']),
    maleNames: ['Akira','Daichi','Haruto','Kenji','Kaien','Riku','Ren','Taro','Shin','Hiro'],
    femaleNames: ['Aiko','Hana','Reina','Mei','Yuna','Kaori','Sora','Emi','Rin','Mika'], neutralNames: ['Nao','Jun','Rei','Aoi'],
  },
  {
    id: 'valeria', name: 'Valerian Crown', shortName: 'Valeria', capital: 'Valeris',
    theme: 'Fortified cities, knightly orders, fertile plains and old royal roads.', colors: ['#315ba8', '#d7dce6'],
    king: 'Hadrian Aurelius', heir: 'Marcus Aurelius',
    schools: [
      { name: 'Crownblade Academy', discipline: 'sword' }, { name: 'Saint Orlan War College', discipline: 'war' },
      { name: 'Tower of Caelum', discipline: 'wizard' }, { name: 'Greywood Ranger Lodge', discipline: 'ranger' },
    ],
    families: categories('Aurelius', ['Varro','Montclair','Arven'], ['Bellori','Casteren','Vennari'], 'Sanctis', ['Greymark','Redmont'], ['Caelum','Merrow'], ['Ardent','Bellan','Corven','Dorel','Esten','Ferran','Halvern','Loric','Maren','Orsini','Tarren','Vale']),
    maleNames: ['Marcus','Lucan','Hadrian','Cassian','Darian','Leoric','Adrian','Galen','Tiber','Rowan'],
    femaleNames: ['Elena','Cassia','Livia','Serena','Mara','Aurelia','Clara','Helena','Elise','Talia'], neutralNames: ['Ari','Vale','Remy','Sage'],
  },
  {
    id: 'qasira', name: 'Qasiran Sultanate', shortName: 'Qasira', capital: 'Az-Qadir',
    theme: 'Desert kingdoms, oasis cities, caravan routes and ancient observatories.', colors: ['#d39b32', '#2b9c9a'],
    king: 'Azhar Sahran', heir: 'Samira Sahran',
    schools: [
      { name: 'Golden Scorpion School', discipline: 'poison' }, { name: 'Crescent Blade Conservatory', discipline: 'sword' },
      { name: 'Lantern of Sahr', discipline: 'mystic' }, { name: 'Dune Hawk Lodge', discipline: 'ranger' },
    ],
    families: categories('Sahran', ['Rashad','Nadir','Jaleel'], ['Marwan','Qadir','Basri'], 'Zahim', ['Faraj','Daryun'], ['Hakim','Safar'], ['Azeem','Baraq','Dawar','Fadil','Ghali','Harun','Iskar','Kamil','Mazin','Nassar','Rafiq','Zayan']),
    maleNames: ['Azhar','Tarek','Rafi','Khalid','Nabil','Omar','Samir','Zayd','Faris','Jamal'],
    femaleNames: ['Samira','Nadia','Layla','Zara','Amira','Mina','Rania','Yasmin','Soraya','Dalia'], neutralNames: ['Noor','Aman','Sahar','Rami'],
  },
  {
    id: 'skeldmark', name: 'Skeldmark', shortName: 'Skeldmark', capital: 'Skarnhold',
    theme: 'Frozen fjords, mountain halls, storm coasts and rune-carved strongholds.', colors: ['#6ba2c9', '#5b6575'],
    king: 'Eirik Vargard', heir: 'Sigrun Vargard',
    schools: [
      { name: 'Iron Wolf Hall', discipline: 'war' }, { name: 'White Bear Monastery', discipline: 'martial' },
      { name: 'Runestone Spire', discipline: 'wizard' }, { name: 'Frostbow Lodge', discipline: 'ranger' },
    ],
    families: categories('Vargard', ['Stenulf','Halvorn','Rimeborn'], ['Frostvik','Keldsen','Brannor'], 'Yrvik', ['Storme','Ironholt'], ['Runek','Veyr'], ['Amsen','Bjarn','Draug','Eiriksen','Fjell','Hald','Isen','Jorund','Karsk','Noren','Skarn','Torvik']),
    maleNames: ['Eirik','Bjorn','Sten','Tor','Ivar','Leif','Hakon','Arne','Jorund','Sven'],
    femaleNames: ['Sigrun','Freya','Astrid','Yrsa','Inga','Kara','Liv','Solveig','Runa','Thyra'], neutralNames: ['Rune','Storm','Kari','Eir'],
  },
  {
    id: 'eryndor', name: 'Eryndor', shortName: 'Eryndor', capital: 'Eldenwood',
    theme: 'Great forests, sacred groves, river valleys and ancient overgrown ruins.', colors: ['#3f7d4b', '#c6b77d'],
    king: 'Elowen Sylvaren', heir: 'Caelan Sylvaren',
    schools: [
      { name: 'Verdant Path Temple', discipline: 'martial' }, { name: 'Greenveil Ranger Lodge', discipline: 'ranger' },
      { name: 'Rootsong Circle', discipline: 'mystic' }, { name: 'Thornblade Academy', discipline: 'sword' },
    ],
    families: categories('Sylvaren', ['Thornmere','Valewyn','Hartgrove'], ['Mossvale','Greenwater','Briarlen'], 'Elderglen', ['Oakshield','Redfern'], ['Willowmere','Starleaf'], ['Ashbloom','Brookmere','Fernwake','Glenroot','Hazelthorn','Ivyrest','Larkwood','Moonfen','Pineward','Reedvale','Sunmeadow','Wrenfall']),
    maleNames: ['Caelan','Alden','Rowan','Elias','Finnian','Oren','Tarin','Sylas','Bren','Callum'],
    femaleNames: ['Elowen','Lyra','Elara','Nessa','Maeve','Ilyra','Seren','Tessa','Wren','Mira'], neutralNames: ['Ash','Lark','River','Briar'],
  },
  {
    id: 'pyrrhos', name: 'Kingdom of Pyrrhos', shortName: 'Pyrrhos', capital: 'Thera',
    theme: 'Volcanic islands, naval cities and black-stone fortresses above a bright sea.', colors: ['#d26332', '#263748'],
    king: 'Theron Pyralis', heir: 'Lyra Pyralis',
    schools: [
      { name: 'Ember Guard Academy', discipline: 'war' }, { name: 'Cinderblade School', discipline: 'sword' },
      { name: 'Obsidian Athenaeum', discipline: 'wizard' }, { name: 'Sea-Wind Lodge', discipline: 'ranger' },
    ],
    families: categories('Pyralis', ['Vulkane','Ashcrest','Marovar'], ['Cinderquay','Emberlane','Seaforge'], 'Helion', ['Ashfall','Redwake'], ['Obsidian','Aerion'], ['Brim','Caelor','Dravos','Eryx','Feros','Ilyon','Kallor','Merek','Naxos','Orien','Tharos','Veylan']),
    maleNames: ['Theron','Damon','Nikos','Alexios','Orien','Cyrus','Dorian','Leon','Merek','Thane'],
    femaleNames: ['Lyra','Thalia','Daphne','Iris','Selene','Kallia','Mara','Neria','Rhea','Tessa'], neutralNames: ['Ari','Cinder','Niko','Echo'],
  },
  {
    id: 'asterra', name: 'Kingdom of Asterra', shortName: 'Asterra', capital: 'Astralis',
    theme: 'High plateaus, observatories, arcane towers and libraries beneath clear night skies.', colors: ['#6848a5', '#bec4d6'],
    king: 'Selene Astravelle', heir: 'Orian Astravelle',
    schools: [
      { name: 'Celestial Academy', discipline: 'wizard' }, { name: 'Silver Mirror School', discipline: 'sword' },
      { name: 'Order of Still Stars', discipline: 'mystic' }, { name: 'Veiled Hand Academy', discipline: 'shadow' },
    ],
    families: categories('Astravelle', ['Lunaris','Veylor','Seraphel'], ['Auric','Celestine','Meridian'], 'Solenne', ['Argent','Starward'], ['Orpheon','Caelus'], ['Alaris','Belenor','Cindra','Elyon','Faelor','Ilyra','Mavren','Novar','Oriel','Quillon','Sylas','Tarian']),
    maleNames: ['Orian','Cael','Alaric','Evren','Lucien','Mavren','Orpheo','Silas','Tarian','Veyl'],
    femaleNames: ['Selene','Astra','Elara','Ilyra','Seraphine','Celia','Mira','Nera','Orielle','Vela'], neutralNames: ['Nova','Aster','Sol','Lux'],
  },
  {
    id: 'orundar', name: 'Kingdom of Orundar', shortName: 'Orundar', capital: 'Karorum',
    theme: 'Great grasslands, rocky steppes, horse clans and storm temples under enormous skies.', colors: ['#b88a42', '#4b91bd'],
    king: 'Arslan Kharad', heir: 'Mira Kharad',
    schools: [
      { name: 'Sky Horse War Hall', discipline: 'war' }, { name: 'Stormstep Temple', discipline: 'martial' },
      { name: 'Eagle Eye Lodge', discipline: 'ranger' }, { name: 'Dust Serpent School', discipline: 'poison' },
    ],
    families: categories('Kharad', ['Temuryn','Borakai','Sarqen'], ['Orbek','Yalmar','Kesran'], 'Altan', ['Qorun','Targai'], ['Selen','Uldar'], ['Arban','Bekir','Chagan','Doran','Erket','Jalun','Kesh','Mergen','Noyan','Oltai','Saran','Tovan']),
    maleNames: ['Arslan','Temur','Batu','Kesh','Orun','Targai','Bek','Noyan','Saran','Jalun'],
    femaleNames: ['Mira','Altana','Sarai','Yara','Tumen','Nara','Selen','Ayla','Kira','Oyun'], neutralNames: ['Altan','Sora','Esen','Tala'],
  },
];

export interface GuildSeed {
  id: string;
  name: string;
  alignment: Alignment;
  element: Element;
  motto: string;
  color: string;
  accent: string;
}

export const guildSeeds: GuildSeed[] = [
  { id: 'dawnforge', name: 'Dawnforge Covenant', alignment: 'good', element: 'fire', motto: 'Burn bright so others may endure.', color: '#c34e38', accent: '#f0ae4c' },
  { id: 'tidewatch', name: 'Tidewatch Order', alignment: 'good', element: 'water', motto: 'Stand where the tide breaks.', color: '#3378a6', accent: '#88c8e8' },
  { id: 'verdant-wardens', name: 'Verdant Wardens', alignment: 'good', element: 'plant', motto: 'What grows, we guard.', color: '#3b814f', accent: '#99c66d' },
  { id: 'skybound', name: 'Skybound Concord', alignment: 'good', element: 'air', motto: 'No chain can hold the open sky.', color: '#6c91ae', accent: '#d8edf3' },
  { id: 'ashen-hand', name: 'Ashen Hand', alignment: 'evil', element: 'fire', motto: 'All crowns become ash.', color: '#7d2e2e', accent: '#dc6a3b' },
  { id: 'drowned-court', name: 'Drowned Court', alignment: 'evil', element: 'water', motto: 'Depth outlasts stone.', color: '#244c69', accent: '#4f8fa5' },
  { id: 'black-briar', name: 'Black Briar', alignment: 'evil', element: 'plant', motto: 'Every garden hides a thorn.', color: '#344b35', accent: '#7ca15e' },
  { id: 'night-tempest', name: 'Night Tempest', alignment: 'evil', element: 'air', motto: 'Strike before thunder speaks.', color: '#4c405f', accent: '#8c7aae' },
];

export const legacyContractSeeds = [
  { title: 'The Dragon of Mount Varak', difficulty: 6 as const, openedYearsAgo: 7, alignmentRequirement: 'neutral' as const, threatPower: 96, description: 'An ancient red wyrm controls the passes around Mount Varak.' },
  { title: 'The Black Tower', difficulty: 7 as const, openedYearsAgo: 14, alignmentRequirement: 'neutral' as const, threatPower: 99, description: 'No expedition has returned from the impossible tower beyond Asterra.' },
  { title: 'The Beast Beneath Lake Namar', difficulty: 5 as const, openedYearsAgo: 3, alignmentRequirement: 'good' as const, threatPower: 91, description: 'Fishing villages vanish whenever the lake turns silver under the moon.' },
  { title: 'Tomb of the Hollow King', difficulty: 6 as const, openedYearsAgo: 11, alignmentRequirement: 'neutral' as const, threatPower: 95, description: 'The sealed royal tomb has defeated every party that entered its lower chambers.' },
  { title: 'The Cinder Crown Theft', difficulty: 5 as const, openedYearsAgo: 5, alignmentRequirement: 'evil' as const, threatPower: 89, description: 'A relic sits behind Pyrrhos royal wards. Several dark patrons will pay for it.' },
];
