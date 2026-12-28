import type { Bag } from './data';
import type { Sim } from './sim';

/** Things that happen on some days: a visitor on the road and a choice with a price. */
export interface Choice { label: string; note: string; cost?: Bag; act: (s: Sim) => string }
export interface Chance { id: string; title: string; text: string; who: string[]; from?: number; when?: (s: Sim) => boolean; a: Choice; b: Choice }
const live = (s: Sim) => [...s.structs.values()].filter((q) => !q.ruin && q.built >= 1);
export const CHANCES: Chance[] = [
  { id: 'caravan', title: 'A caravan at the gate', text: 'Stone and timber, too heavy to carry home again.', who: ['horse', 'worker', 'horse', 'villager', 'horse', 'worker'],
    a: { label: 'Buy the load', note: '120 gold for 200 wood and 160 stone', cost: { gold: 120 }, act: (s) => { s.gain({ wood: 200, stone: 160 }); return 'The masons are already unloading.'; } }, b: { label: 'Charge them a toll', note: '+60 gold', act: (s) => { s.gain({ gold: 60 }); return 'They pay, and take another road next year.'; } } },
  { id: 'refugees', title: 'People on the road', text: 'Their village burned last night. They can work.', who: ['villager', 'villager', 'worker', 'villager', 'villager', 'woodsman'],
    a: { label: 'Take them in', note: '60 wood; work goes twice as fast until dusk', cost: { wood: 60 }, act: (s) => { s.blessed = s.time + 90; return 'Every pair of hands counts.'; } }, b: { label: 'Point them south', note: 'They leave what they cannot carry: +50 stone', act: (s) => { s.gain({ stone: 50 }); return 'They do not look back.'; } } },
  { id: 'smithy', title: 'A smith without a shop', text: 'He swears he can put an edge on anything before dark.', who: ['worker', 'horse'], from: 3,
    a: { label: 'Hire him', note: '110 gold; towers and soldiers hit 20% harder tonight', cost: { gold: 110 }, act: (s) => { s.honed = s.attack; return 'Sparks fly until sunset.'; } }, b: { label: 'Not today', note: 'He leaves a barrel of nails: +40 wood', act: (s) => { s.gain({ wood: 40 }); return 'He shrugs.'; } } },
  { id: 'spy', title: 'A deserter', text: 'A goblin with one ear, and a very good memory for plans.', who: ['goblin'], from: 3,
    a: { label: 'Pay for the plan', note: '70 gold; fewer of them tonight', cost: { gold: 70 }, act: (s) => { s.thin(0.72); return 'We met some of them on the road first.'; } }, b: { label: 'Throw him out', note: 'Nothing', act: () => 'He throws something back.' } },
  { id: 'mason', title: 'The master mason', text: 'She has seen your walls. She has notes.', who: ['hero', 'worker', 'worker'], from: 4, when: (s) => live(s).some((q) => q.type === 'wall'),
    a: { label: 'Let her work', note: '90 stone; every wall and gate gains a fifth in strength', cost: { stone: 90 }, act: (s) => { for (const q of live(s)) if (q.type === 'wall' || q.type === 'gate') { q.max *= 1.2; q.hp = q.max; } return 'Even the mortar looks proud.'; } }, b: { label: 'Thank her and decline', note: 'She trades her plans for supper: +50 gold', act: (s) => { s.gain({ gold: 50 }); return 'She still leaves the notes.'; } } },
  { id: 'feast', title: 'A wedding in the yard', text: 'They ask for wine, music and one evening without catapults.', who: ['villager', 'villager', 'hero', 'villager', 'villager'], from: 2,
    a: { label: 'Give the feast', note: '80 gold; your lord and soldiers fight a third harder tonight', cost: { gold: 80 }, act: (s) => { s.merry = s.attack; for (const m of s.men) { m.act = 'cheer'; m.t = 0; } return 'You can hear the singing from the walls.'; } }, b: { label: 'A small one', note: 'The guests leave gifts: +45 gold', act: (s) => { s.gain({ gold: 45 }); return 'Short, but sweet.'; } } },
  { id: 'star', title: 'Something fell last night', text: 'It hums, and the grass around it is blue.', who: ['worker', 'worker', 'horse'], from: 4, when: (s) => s.has.has('build:arcanum'),
    a: { label: 'Bring it to the arcanum', note: '100 gold for 70 essence', cost: { gold: 100 }, act: (s) => { s.gain({ essence: 70 }); return 'The windows of the arcanum glow all day.'; } }, b: { label: 'Break it up for stone', note: '+120 stone', act: (s) => { s.gain({ stone: 120 }); return 'It screams a little.'; } } },
];
