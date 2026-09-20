import type { DevelopmentPath, Fighter, Stats } from '../data/types';
import type { SeededRng } from './rng';

export const developmentPathMeta: Record<DevelopmentPath, { label:string; short:string; description:string; retirement:[number,number] }> = {
  young_warrior: {
    label: 'Young Warrior',
    short: 'Early peak',
    description: 'Explodes out of school close to full strength, peaks immediately, then loses ground earlier than most fighters.',
    retirement: [31, 36],
  },
  wise_learner: {
    label: 'Wise Learner',
    short: 'Late peak',
    description: 'Graduates raw and improves for years through experience, usually reaching the best seasons around age 30–32.',
    retirement: [37, 42],
  },
  steady_hand: {
    label: 'Steady Hand',
    short: 'Balanced curve',
    description: 'Develops at a conventional pace, reaches a clear prime in the mid-twenties and declines gradually.',
    retirement: [34, 40],
  },
  late_bloomer: {
    label: 'Late Bloomer',
    short: 'Long development',
    description: 'Starts well below potential but keeps improving deep into the senior career and can peak in the early thirties.',
    retirement: [38, 42],
  },
  long_prime: {
    label: 'Long Prime',
    short: 'Sustained elite years',
    description: 'Reaches peak later than a Young Warrior and can remain at or near that level for several seasons.',
    retirement: [36, 42],
  },
};

const curves: Record<DevelopmentPath, Record<number, number>> = {
  young_warrior: {
    17:-18,18:-14,19:-10,20:-6,21:-2,22:0,23:0,24:-1,25:-1,26:-3,27:-5,28:-7,29:-9,30:-11,31:-13,32:-15,33:-17,34:-19,35:-21,36:-23,37:-25,38:-27,39:-29,40:-31,41:-33,42:-35,
  },
  wise_learner: {
    17:-22,18:-19,19:-16,20:-13,21:-10,22:-9,23:-8,24:-7,25:-6,26:-5,27:-4,28:-3,29:-2,30:-1,31:0,32:-1,33:-2,34:-3,35:-4,36:-5,37:-6,38:-8,39:-10,40:-12,41:-14,42:-16,
  },
  steady_hand: {
    17:-18,18:-14,19:-11,20:-8,21:-5,22:-4,23:-3,24:-2,25:-1,26:0,27:0,28:-1,29:-1,30:-2,31:-3,32:-4,33:-5,34:-6,35:-8,36:-10,37:-12,38:-14,39:-16,40:-18,41:-20,42:-22,
  },
  late_bloomer: {
    17:-24,18:-21,19:-18,20:-15,21:-12,22:-11,23:-10,24:-9,25:-8,26:-7,27:-6,28:-5,29:-4,30:-3,31:-2,32:-1,33:0,34:0,35:-1,36:-2,37:-3,38:-5,39:-7,40:-9,41:-11,42:-13,
  },
  long_prime: {
    17:-20,18:-16,19:-12,20:-9,21:-6,22:-4,23:-3,24:-2,25:-1,26:0,27:0,28:0,29:0,30:-1,31:-1,32:-2,33:-3,34:-4,35:-5,36:-6,37:-7,38:-9,39:-11,40:-13,41:-15,42:-17,
  },
};

export function chooseDevelopmentPath(rng: SeededRng): DevelopmentPath {
  const roll = rng.int(1,100);
  if (roll <= 20) return 'young_warrior';
  if (roll <= 40) return 'wise_learner';
  if (roll <= 70) return 'steady_hand';
  if (roll <= 84) return 'late_bloomer';
  return 'long_prime';
}

export function retirementAgeFor(path: DevelopmentPath, rng: SeededRng): number {
  const [lo,hi] = developmentPathMeta[path].retirement;
  return rng.int(lo,hi);
}

function offsetFor(path: DevelopmentPath, age: number): number {
  const curve=curves[path];
  if (curve[age] !== undefined) return curve[age];
  if (age < 17) return curve[17] - (17-age)*3;
  return curve[42] - (age-42)*2;
}

export function powerForDevelopmentAge(peakPower:number, age:number, path:DevelopmentPath, variance=0):number {
  const offset=offsetFor(path, age);
  if(offset===0) return peakPower;
  const raw=peakPower + offset + variance;
  return Math.max(42,Math.min(peakPower,Math.round(raw)));
}

export function updateFighterPower(fighter:Fighter, age=fighter.age):number {
  const old=fighter.currentPower;
  const next=powerForDevelopmentAge(fighter.peakPower,age,fighter.developmentPath,fighter.developmentVariance);
  const delta=next-old;
  fighter.currentPower=next;
  if(delta!==0){
    for(const key of Object.keys(fighter.stats) as Array<keyof Stats>){
      fighter.stats[key]=Math.max(35,Math.min(100,Math.round(fighter.stats[key]+delta)));
    }
  }
  return next;
}

export function recordPowerHistory(fighter:Fighter, year:number):void {
  fighter.powerHistory ??= [];
  const existing=fighter.powerHistory.find(x=>x.year===year);
  if(existing){existing.age=fighter.age;existing.power=fighter.currentPower;return;}
  fighter.powerHistory.push({year,age:fighter.age,power:fighter.currentPower});
  fighter.powerHistory.sort((a,b)=>a.year-b.year);
}
