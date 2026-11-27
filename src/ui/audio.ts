// Procedural sound and music (Web Audio, no asset files) plus persisted player settings.

export interface Settings { music: number; sfx: number; shake: boolean; text: number }
const KEY = 'citadels-legions-settings';
const DEF: Settings = { music: 0.6, sfx: 0.8, shake: true, text: 1 };

export const settings: Settings = (() => {
  try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEF }; }
})();
export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  document.documentElement.style.fontSize = `${[16, 18, 20][settings.text] ?? 16}px`;
  if (music) music.gain.value = settings.music * 0.5;
  if (sfxBus) sfxBus.gain.value = settings.sfx;
}
export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export type Sfx = 'click' | 'build' | 'coin' | 'error' | 'good' | 'bad' | 'horn' | 'volley' | 'boom' | 'spell' | 'clash' | 'victory' | 'defeat' | 'march' | 'rout';
export type Mode = 'menu' | 'world' | 'city' | 'battle';

let ctx: AudioContext | null = null;
let music: GainNode | null = null;
let sfxBus: GainNode | null = null;
let duckGain: GainNode | null = null;
let mode: Mode = 'menu';
let nextBeat = 0;
let beat = 0;
let timer = 0;

/** Browsers only allow sound after a tap or key press, so this is called from the first one. */
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = settings.sfx;
  sfxBus.connect(comp);
  duckGain = ctx.createGain();
  duckGain.connect(comp);
  music = ctx.createGain();
  music.gain.value = settings.music * 0.5; // music sits well under effects
  music.connect(duckGain);
  nextBeat = ctx.currentTime + 0.1;
  timer = window.setInterval(schedule, 120);
}
export function pauseAudio(hidden: boolean) {
  if (!ctx) return;
  if (hidden) void ctx.suspend(); else void ctx.resume();
}
export function setMode(m: Mode) { if (m !== mode) { mode = m; beat = 0; } }

function env(g: GainNode, t: number, vol: number, a: number, d: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(out: AudioNode, freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'triangle', slide = 0, attack = 0.01) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  env(g, t, vol, attack, dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
}
let noiseBuf: AudioBuffer | null = null;
function noise(out: AudioNode, t: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', sweep = 0) {
  if (!ctx) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur);
  f.Q.value = q;
  env(g, t, vol, 0.005, dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + dur + 0.1);
}
/** Lower the music briefly so a big moment reads. */
function duck(depth = 0.35, dur = 1.2) {
  if (!ctx || !duckGain) return;
  const t = ctx.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setValueAtTime(duckGain.gain.value, t);
  duckGain.gain.linearRampToValueAtTime(depth, t + 0.05);
  duckGain.gain.linearRampToValueAtTime(1, t + dur);
}

export function sfx(name: Sfx, intensity = 1) {
  if (!ctx || !sfxBus || settings.sfx <= 0) return;
  const t = ctx.currentTime, o = sfxBus;
  const v = 0.9 + Math.random() * 0.2; // slight pitch variation so repeats do not grate
  switch (name) {
    case 'click': tone(o, 520 * v, t, 0.05, 0.12, 'square'); break;
    case 'build': noise(o, t, 0.12, 0.5, 300, 1, 'lowpass'); tone(o, 150 * v, t, 0.15, 0.4, 'sine', 0.6); tone(o, 660 * v, t + 0.07, 0.12, 0.12); break;
    case 'coin': tone(o, 1320 * v, t, 0.08, 0.14, 'square'); tone(o, 1760 * v, t + 0.06, 0.18, 0.14, 'square'); break;
    case 'error': tone(o, 180, t, 0.16, 0.22, 'sawtooth', 0.7); break;
    case 'good': [523, 659, 784].forEach((f, i) => tone(o, f, t + i * 0.08, 0.22, 0.16)); break;
    case 'bad': [392, 311, 233].forEach((f, i) => tone(o, f, t + i * 0.11, 0.3, 0.16, 'sawtooth')); break;
    case 'march': [0, 0.18, 0.36].forEach((d) => noise(o, t + d, 0.1, 0.4, 160, 1, 'lowpass')); break;
    case 'horn': tone(o, 147, t, 1.1, 0.3, 'sawtooth', 1, 0.15); tone(o, 220, t + 0.25, 0.9, 0.22, 'sawtooth', 1, 0.15); duck(0.5, 1.4); break;
    case 'volley': noise(o, t, 0.5, 0.16 * intensity, 2400 * v, 0.7, 'bandpass', 0.4); break;
    case 'boom': noise(o, t, 0.9, 0.9, 500, 0.6, 'lowpass', 0.15); tone(o, 70, t, 0.7, 0.7, 'sine', 0.4); duck(); break;
    case 'spell': tone(o, 440 * v, t, 0.5, 0.2, 'sine', 2.2); noise(o, t, 0.6, 0.2, 3000, 2, 'bandpass', 2); duck(0.6, 0.8); break;
    case 'clash': noise(o, t, 0.06, 0.22 * intensity, 3200 * v, 6); tone(o, 1900 * v, t, 0.07, 0.05 * intensity, 'square'); break;
    case 'rout': tone(o, 330, t, 0.5, 0.16, 'triangle', 0.5); break;
    case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => tone(o, f, t + i * 0.14, i === 4 ? 1.2 : 0.3, 0.22, 'sawtooth', 1, 0.03)); duck(0.3, 2.2); break;
    case 'defeat': [392, 370, 311, 196].forEach((f, i) => tone(o, f, t + i * 0.3, i === 3 ? 1.6 : 0.5, 0.2, 'sawtooth', 1, 0.05)); duck(0.3, 2.4); break;
  }
}

// ----- generative music: a slow modal theme outside battle, drums and drone in battle -----
const SCALE = [146.83, 164.81, 174.61, 196, 220, 246.94, 261.63, 293.66, 329.63, 392, 440];
const CHORDS = [[0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8]];
function schedule() {
  if (!ctx || !music || ctx.state !== 'running') return;
  const battle = mode === 'battle';
  const step = battle ? 0.27 : 0.5;
  while (nextBeat < ctx.currentTime + 0.4) {
    const t = nextBeat, b = beat;
    if (battle) {
      if (b % 4 === 0) { tone(music, 58, t, 0.3, 0.9, 'sine', 0.5); noise(music, t, 0.12, 0.4, 120, 1, 'lowpass'); }
      if (b % 4 === 2 || b % 8 === 7) noise(music, t, 0.1, 0.3, 240, 1, 'lowpass');
      if (b % 16 === 0) { tone(music, 73.4, t, step * 16, 0.22, 'sawtooth', 1, 0.4); tone(music, 110, t, step * 16, 0.12, 'sawtooth', 1, 0.4); }
      if (b % 8 === 4 && Math.random() < 0.7) tone(music, SCALE[[0, 3, 4, 7][Math.floor(Math.random() * 4)]] * 2, t, 0.5, 0.14, 'sawtooth', 1, 0.04);
    } else {
      if (b % 8 === 0) {
        const ch = CHORDS[Math.floor(b / 8) % CHORDS.length];
        for (const i of ch) { tone(music, SCALE[i], t, step * 9, 0.11, 'triangle', 1, 1.2); tone(music, SCALE[i] * 1.004, t, step * 9, 0.07, 'sine', 1, 1.5); }
      }
      const busy = mode === 'city' ? 0.5 : mode === 'world' ? 0.35 : 0.2;
      if (Math.random() < busy) tone(music, SCALE[2 + Math.floor(Math.random() * 9)] * 2, t, 0.9, 0.09, 'triangle');
    }
    nextBeat += step;
    beat++;
  }
}
export function stopAudio() { window.clearInterval(timer); }
