// All sound is made here, in the browser: no recordings.
export type Mood = 'title' | 'day' | 'night' | 'boss' | 'quiet';
type Air = 'birds' | 'wind' | 'sea' | 'swamp' | 'fire';
interface Ear { x: number; z: number; dist: number; yaw: number }

const GAP: Record<string, number> = { arrow: 0.07, thud: 0.06, clash: 0.09, chop: 0.14, die: 0.09, mandie: 0.3, crash: 0.1, stone: 0.12, bolt: 0.12, spark: 0.12, fire: 0.25, frost: 0.3, hex: 0.12, heal: 0.6, coin: 0.2, boom: 0.12, collapse: 0.2, place: 0.05, done: 0.08, thunder: 0.3, roar: 0.6, horn: 1 };

/** Small sounds that would be lost under the music. */
const LIFT: Record<string, number> = { click: 1.7, open: 1.9, coin: 1.7, arrow: 1.2, clash: 1.6, volley: 2.2, fire: 1.6, meteor: 2.6, frost: 1.4, heal: 1.8, masons: 2.2, hex: 1.5, splash: 1.5, die: 1.5, mandie: 1.4, warn: 1.8, firework: 1.6, bell: 1.2, dawn: 1.2 };
export class Audio {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private sfx!: GainNode; private music!: GainNode; private duckG!: GainNode; private air!: GainNode; private hall!: GainNode;
  private noise!: AudioBuffer; private plucks = new Map<number, AudioBuffer>();
  private last = new Map<string, number>();
  private vol = { music: 0.55, sfx: 0.75 };
  private mood: Mood = 'title'; private heat = 0; private night = 0; private kind: Air = 'birds';
  private next = 0; private beat = 0; private timer = 0; private motif = [0, 2, 4, 3]; private nextBird = 0;
  private wind: { g: GainNode; f: BiquadFilterNode } | null = null; private sea: GainNode | null = null; private bugs: GainNode | null = null;
  ear: Ear = { x: 0, z: 0, dist: 80, yaw: 0 };

  /** Browsers allow sound only after a touch or a key. */
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC()), g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(c.destination);
    this.out = g(1, comp); this.sfx = g(0, this.out); this.duckG = g(1, this.out); this.music = g(0, this.duckG); this.air = g(0, this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a stone hall
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - t * 0.6); q[i] = lp * Math.pow(1 - t, 3.2); } }
    const conv = c.createConvolver(); conv.buffer = ir; this.hall = g(0.4, conv); conv.connect(this.out);
    this.airs(); this.volume(this.vol.music, this.vol.sfx); this.next = c.currentTime + 0.2; this.timer = window.setInterval(() => this.play(), 110);
  }
  volume(music: number, sfx: number) { this.vol = { music, sfx }; if (!this.ctx) return; const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(music * music * 1.5, t, 0.1); this.sfx.gain.setTargetAtTime(sfx * sfx * 1.3, t, 0.1); this.air.gain.setTargetAtTime(sfx * sfx * 0.7, t, 0.2); }
  hide(h: boolean) { if (!this.ctx) return; if (h) void this.ctx.suspend(); else void this.ctx.resume(); }
  set(m: Mood, night: number, heat: number, kind: Air) {
    if (m !== this.mood) { this.mood = m; this.beat = 0; } this.heat = heat; this.night = night; this.kind = kind; if (!this.ctx) return; const t = this.ctx.currentTime;
    const w = kind === 'wind' ? 1 : kind === 'sea' ? 0.7 : 0.35; this.wind?.g.gain.setTargetAtTime(w * 0.22, t, 1); this.wind?.f.frequency.setTargetAtTime(260 + 240 * Math.sin(t * 0.31) * Math.sin(t * 0.13) + (kind === 'wind' ? 200 : 0), t, 0.8);
    this.sea?.gain.setTargetAtTime(kind === 'sea' ? 0.12 + 0.12 * Math.sin(t * 0.7) : 0, t, 0.6); this.bugs?.gain.setTargetAtTime((kind === 'birds' || kind === 'swamp') && night > 0.5 && m !== 'boss' ? 0.012 : 0, t, 1.5);
    if (kind === 'birds' && night < 0.3 && t > this.nextBird && m !== 'boss') { this.nextBird = t + 1.4 + Math.random() * 5; this.bird(t); } if (kind === 'swamp' && t > this.nextBird) { this.nextBird = t + 1 + Math.random() * 4; this.frog(t); }
  }
  private airs() {
    const c = this.ctx!, loop = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.air); s.start(0, Math.random() * 2); return { g, f: fl }; };
    this.wind = loop('bandpass', 300, 0.8); this.sea = loop('lowpass', 520, 0.3).g; const b = loop('bandpass', 4600, 22), l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 15; l.type = 'square'; lg.gain.value = 0.01; l.connect(lg).connect(b.g.gain); l.start(); this.bugs = b.g;
  }
  private bird(t: number) { const c = this.ctx!, p = c.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; p.connect(this.air); const f = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 5); for (let i = 0; i < n; i++) this.tone(p, f * (1 + Math.random() * 0.2), t + i * 0.13, 0.09, 0.09, 'sine', 0.75 + Math.random() * 0.6); }
  private frog(t: number) { for (let i = 0; i < 3; i++) this.tone(this.air, 150 + Math.random() * 40, t + i * 0.16, 0.1, 0.12, 'square', 1.25); }

  private env(g: GainNode, t: number, v: number, a: number, d: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  private tone(o: AudioNode, f: number, t: number, d: number, v: number, type: OscillatorType = 'triangle', slide = 1, a = 0.008) { const c = this.ctx!, s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (slide !== 1) s.frequency.exponentialRampToValueAtTime(Math.max(18, f * slide), t + d); this.env(g, t, v, a, d); s.connect(g).connect(o); s.start(t); s.stop(t + a + d + 0.05); }
  private hiss(o: AudioNode, t: number, d: number, v: number, f: number, q = 1, type: BiquadFilterType = 'bandpass', sweep = 1, a = 0.004) { const c = this.ctx!, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); if (sweep !== 1) fl.frequency.exponentialRampToValueAtTime(Math.max(40, f * sweep), t + d); fl.Q.value = q; this.env(g, t, v, a, d); s.connect(fl).connect(g).connect(o); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05); }
  /** A plucked string, worked out once for each note. */
  private pluck(o: AudioNode, f: number, t: number, v: number) {
    const c = this.ctx!, key = Math.round(f * 10); let b = this.plucks.get(key);
    if (!b) { const sr = c.sampleRate, n = Math.floor(sr * 2.6), N = Math.max(2, Math.round(sr / f)), ring = new Float32Array(N); b = c.createBuffer(1, n, sr); const d = b.getChannelData(0); let lp = 0; for (let i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.55; ring[i] = lp; } for (let i = 0, p = 0; i < n; i++, p = (p + 1) % N) { const q = (p + 1) % N; d[i] = ring[p]; ring[p] = (ring[p] * 0.5 + ring[q] * 0.5) * 0.9965; } this.plucks.set(key, b); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(o); s.start(t);
  }
  private duck(k: number, d: number) { const g = this.duckG.gain, t = this.ctx!.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.04); g.setTargetAtTime(1, t + d * 0.5, d * 0.4); }

  // ------------------------------------------------------------ what one hears of the world
  at(what: string, x: number, z: number, k = 1) {
    if (!this.ctx || this.vol.sfx <= 0.01) return; const t = this.ctx.currentTime, e = this.ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz, e.dist * 0.7), far = 1 / (1 + Math.pow(d / (46 + 30 * k), 2)), gap = GAP[what] ?? 0;
    if (t - (this.last.get(what) ?? -9) < gap || far * k < 0.05) return; this.last.set(what, t);
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(), c = Math.cos(e.yaw), s = Math.sin(e.yaw); g.gain.value = Math.min(1.5, far * (0.7 + k * 0.4)); p.pan.value = Math.max(-0.85, Math.min(0.85, (dx * c - dz * s) / (e.dist + 20))); g.connect(p).connect(this.sfx); if (k > 0.9) p.connect(this.hall); this.make(what, g, t, k);
  }
  /** A sound of the interface, or one that everybody hears. */
  ui(what: string, k = 1) { if (!this.ctx || this.vol.sfx <= 0.01) return; const g = this.ctx.createGain(); g.gain.value = 0.8 * k; g.connect(this.sfx); if (['win', 'lose', 'horn', 'dawn', 'grand', 'bell'].includes(what)) g.connect(this.hall); this.make(what, g, this.ctx.currentTime, k); }
  private make(w: string, o: AudioNode, t: number, k: number) {
    const v = 0.88 + Math.random() * 0.24, lift = LIFT[w]; if (lift) { const g = this.ctx!.createGain(); g.gain.value = lift; g.connect(o); o = g; }
    switch (w) {
      case 'click': this.hiss(o, t, 0.03, 0.25, 2400 * v, 2); this.tone(o, 420 * v, t, 0.04, 0.12, 'sine'); break;
      case 'open': this.hiss(o, t, 0.16, 0.16, 900, 0.8, 'bandpass', 2.4, 0.03); break;
      case 'no': this.tone(o, 150, t, 0.12, 0.3, 'triangle', 0.7); this.tone(o, 140, t + 0.1, 0.14, 0.26, 'triangle', 0.7); break;
      case 'coin': [2093, 2637].forEach((f, i) => { this.tone(o, f * v, t + i * 0.05, 0.22, 0.10, 'sine'); this.tone(o, f * 2.76 * v, t + i * 0.05, 0.1, 0.04, 'sine'); }); break;
      case 'place': this.hiss(o, t, 0.1, 0.7, 260 * v, 0.8, 'lowpass'); this.tone(o, 118 * v, t, 0.14, 0.6, 'sine', 0.55); for (let i = 0; i < 3; i++) this.hiss(o, t + 0.09 + i * 0.07, 0.03, 0.25, 1500 * v, 4); break;
      case 'setstone': this.hiss(o, t, 0.13, 0.9, 210 * v / Math.sqrt(k), 0.7, 'lowpass'); this.tone(o, 96 * v / Math.sqrt(k), t, 0.12 + k * 0.07, 0.85, 'sine', 0.5); this.hiss(o, t + 0.02, 0.05, 0.34, 1700 * v, 3); for (let i = 0; i < 4; i++) this.hiss(o, t + 0.1 + i * 0.05 + Math.random() * 0.04, 0.03, 0.16, 1300 + Math.random() * 1700, 5); break;
      case 'setwood': this.hiss(o, t, 0.07, 0.7, 520 * v, 1.2, 'lowpass'); this.tone(o, 205 * v / Math.sqrt(k), t, 0.09, 0.6, 'triangle', 0.62); this.tone(o, 318 * v, t + 0.07, 0.05, 0.28, 'triangle', 0.7); this.hiss(o, t + 0.07, 0.03, 0.3, 1100 * v, 4); break;
      case 'rise': [392, 523.25, 659.25, 783.99].slice(0, 1 + Math.round(k)).forEach((f, i) => this.pluck(o, f, t + i * 0.085, 0.42)); break;
      case 'closed': this.hiss(o, t, 0.3, 0.8, 240, 0.7, 'lowpass'); this.tone(o, 74, t, 0.45, 0.9, 'sine', 0.55); [293.7, 440, 587.3].forEach((f, i) => this.pluck(o, f, t + 0.12 + i * 0.1, 0.45)); break;
      case 'undo': this.hiss(o, t, 0.14, 0.4, 1500, 1.2, 'bandpass', 0.3); this.tone(o, 330, t, 0.13, 0.3, 'triangle', 0.6); break;
      case 'done': for (let i = 0; i < 2; i++) { this.hiss(o, t + i * 0.13, 0.035, 0.5, 2100 * v, 5); this.tone(o, 640 * v, t + i * 0.13, 0.07, 0.18, 'triangle', 0.9); } this.pluck(o, 440, t + 0.26, 0.5); this.pluck(o, 659.25, t + 0.34, 0.45); break;
      case 'lovely': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.pluck(o, f, t + i * 0.09, 0.4)); break;
      case 'grand': [146.8, 220, 293.7, 440].forEach((f, i) => this.brass(o, f, t + i * 0.12, 1.5, 0.16)); this.drum(o, t, 1); this.drum(o, t + 0.5, 1.2); break;
      case 'bell': case 'dawn': [523.25, 392, 659.25].forEach((f, i) => { const q = t + i * 0.55; for (const [m, a, d] of [[1, 0.2, 2.6], [2.0, 0.12, 1.8], [2.76, 0.09, 1.2], [5.4, 0.05, 0.5]]) this.tone(o, f * m * 0.5, q, d, a, 'sine'); }); break;
      case 'horn': this.brass(o, 98, t, 1.7, 0.34); this.brass(o, 146.8, t + 0.3, 1.5, 0.28); this.duck(0.45, 2); break;
      case 'arrow': this.hiss(o, t, 0.16, 0.34, 2600 * v, 1.4, 'bandpass', 0.4); this.tone(o, 190 * v, t, 0.06, 0.16, 'triangle', 0.6); break;
      case 'bolt': this.tone(o, 95 * v, t, 0.2, 0.7, 'triangle', 0.5); this.hiss(o, t, 0.24, 0.5, 1500, 0.8, 'bandpass', 0.3); break;
      case 'stone': this.hiss(o, t, 0.12, 0.6, 500, 0.7, 'lowpass'); this.tone(o, 70, t, 0.24, 0.7, 'sine', 0.6); this.hiss(o, t + 0.1, 0.5, 0.18, 500 * v, 1.2, 'bandpass', 1.8, 0.12); break;
      case 'thud': this.hiss(o, t, 0.05, 0.4 * k, 800 * v, 1, 'lowpass'); this.tone(o, 160 * v, t, 0.05, 0.3 * k, 'sine', 0.5); break;
      case 'clash': this.hiss(o, t, 0.05, 0.26, 4200 * v, 5); this.tone(o, 1850 * v, t, 0.14, 0.05, 'square'); this.tone(o, 2790 * v, t, 0.1, 0.04, 'triangle'); break;
      case 'chop': this.hiss(o, t, 0.06, 0.5, 700 * v, 1.4, 'bandpass'); this.tone(o, 210 * v, t, 0.07, 0.3, 'triangle', 0.6); break;
      case 'crash': this.hiss(o, t, 0.4, 0.9 * k, 900 * v, 0.6, 'lowpass', 0.25); this.tone(o, 62 * v, t, 0.3, 0.8, 'sine', 0.5); for (let i = 0; i < 4; i++) this.hiss(o, t + 0.08 + Math.random() * 0.3, 0.05, 0.25, 500 + Math.random() * 1400, 3); break;
      case 'collapse': this.hiss(o, t, 1.5 + k * 0.4, 1, 700, 0.5, 'lowpass', 0.16); this.tone(o, 48, t, 1.2, 1, 'sine', 0.5); for (let i = 0; i < 14; i++) this.hiss(o, t + Math.random() * 1.3, 0.09, 0.45, 260 + Math.random() * 900, 2); this.duck(0.4, 1.6); break;
      case 'boom': this.hiss(o, t, 0.9 + k * 0.4, 1, 1100, 0.5, 'lowpass', 0.09); this.tone(o, 64, t, 0.8 + k * 0.2, 1, 'sine', 0.35); if (k > 1.5) this.duck(0.35, 1.5); break;
      case 'spark': this.hiss(o, t, 0.22, 0.4, 5200 * v, 1, 'highpass'); this.tone(o, 1400 * v, t, 0.16, 0.10, 'sawtooth', 0.3); break;
      case 'frost': [2349, 2960, 3520, 4186].forEach((f, i) => this.tone(o, f * v, t + i * 0.03, 0.6, 0.05, 'sine')); this.hiss(o, t, 0.6, 0.26, 6200, 1.5, 'bandpass', 0.5, 0.05); break;
      case 'fire': case 'meteor': this.hiss(o, t, w === 'fire' ? 0.5 : 1.5, 0.5 * k, w === 'fire' ? 700 : 260, 0.7, 'bandpass', w === 'fire' ? 0.6 : 5, w === 'fire' ? 0.05 : 0.5); break;
      case 'hex': case 'splash': this.tone(o, 620 * v, t, 0.35, 0.14, 'sine', w === 'hex' ? 0.4 : 0.25); this.hiss(o, t, 0.3, 0.25, 1200, 2, 'bandpass', 0.4); break;
      case 'heal': case 'masons': [659.25, 830.6, 987.8].forEach((f, i) => this.tone(o, f, t + i * 0.07, 0.6, 0.08, 'sine')); if (w === 'masons') for (let i = 0; i < 9; i++) this.hiss(o, t + 0.1 + i * 0.1 + Math.random() * 0.04, 0.03, 0.4, 2300 * (0.9 + Math.random() * 0.3), 6); break;
      case 'volley': for (let i = 0; i < 7; i++) this.hiss(o, t + i * 0.09, 0.4, 0.2, 2200 + Math.random() * 900, 1, 'bandpass', 0.45, 0.06); break;
      case 'thunder': this.hiss(o, t, 0.12, 0.9, 5200, 0.4, 'highpass'); this.hiss(o, t + 0.03, 2.2, 1, 420, 0.4, 'lowpass', 0.2); this.tone(o, 52, t, 1.2, 0.7, 'sine', 0.5); this.duck(0.5, 1.4); break;
      case 'die': this.tone(o, 330 * v, t, 0.2, 0.12, 'sawtooth', 0.45); this.hiss(o, t, 0.16, 0.16, 900 * v, 2, 'bandpass', 0.5); break;
      case 'mandie': this.tone(o, 210 * v, t, 0.26, 0.16, 'sawtooth', 0.6); break;
      case 'bigdie': case 'roar': { const d = w === 'roar' ? 1.5 : 0.8; for (const m of [1, 1.5, 2.02]) this.tone(o, 66 * m * v, t, d, 0.26, 'sawtooth', 0.6, 0.12); this.hiss(o, t, d, 0.6, 520, 1.4, 'bandpass', 0.5, 0.1); if (w === 'roar') this.duck(0.5, 1.6); break; }
      case 'bossdown': this.hiss(o, t, 2.6, 0.9, 900, 0.4, 'lowpass', 0.1); [73.4, 110, 146.8].forEach((f) => this.brass(o, f, t + 0.6, 2.6, 0.2)); break;
      case 'firework': this.tone(o, 500, t, 0.35, 0.05, 'sine', 3); this.hiss(o, t + 0.3, 0.5, 0.6, 1400, 0.5, 'lowpass', 0.2); for (let i = 0; i < 16; i++) this.hiss(o, t + 0.45 + Math.random() * 0.8, 0.02, 0.2, 5200, 2); break;
      case 'warn': [440, 349.2].forEach((f, i) => this.brass(o, f, t + i * 0.18, 0.3, 0.14)); break;
      case 'win': [[293.7, 0], [370, 0.16], [440, 0.32], [587.3, 0.5], [440, 0.86], [587.3, 1.02], [740, 1.2]].forEach(([f, d], i) => { this.brass(o, f, t + d, i > 5 ? 2.4 : 0.34, 0.2); this.brass(o, f / 2, t + d, i > 5 ? 2.4 : 0.34, 0.14); }); this.drum(o, t, 1); this.drum(o, t + 1.2, 1.4); this.duck(0.15, 4); break;
      case 'lose': [293.7, 277.2, 220, 146.8].forEach((f, i) => this.brass(o, f / 2, t + i * 0.42, i === 3 ? 3 : 0.6, 0.24)); this.duck(0.15, 4); break;
    }
  }
  private brass(o: AudioNode, f: number, t: number, d: number, v: number) { const c = this.ctx!, fl = c.createBiquadFilter(), g = c.createGain(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 1.6, t); fl.frequency.linearRampToValueAtTime(f * 6, t + Math.min(0.16, d * 0.4)); fl.frequency.linearRampToValueAtTime(f * 3, t + d); this.env(g, t, v, 0.05, d); fl.connect(g).connect(o); for (const m of [0.997, 1.004]) { const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = f * m; s.connect(fl); s.start(t); s.stop(t + d + 0.2); } }
  private drum(o: AudioNode, t: number, v: number, f = 62) { this.tone(o, f * 1.7, t, 0.42, v, 'sine', 0.45, 0.003); this.hiss(o, t, 0.07, v * 0.5, 340, 0.8, 'lowpass'); }
  private pad(o: AudioNode, fs: number[], t: number, d: number, v: number, bright: number) { const c = this.ctx!, fl = c.createBiquadFilter(), g = c.createGain(); fl.type = 'lowpass'; fl.frequency.value = bright; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d * 1.15); fl.connect(g).connect(o); for (const f of fs) for (const m of [0.996, 1.005]) { const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = f * m; s.connect(fl); s.start(t); s.stop(t + d * 1.2); } }

  // ------------------------------------------------------------ music: a lute by day, drums by night
  private play() {
    const c = this.ctx; if (!c || c.state !== 'running' || this.vol.music <= 0.01) { if (c) this.next = Math.max(this.next, c.currentTime + 0.1); return; }
    const D = [146.83, 164.81, 174.61, 196, 220, 246.94, 261.63], note = (i: number) => D[((i % 7) + 7) % 7] * Math.pow(2, Math.floor(i / 7)), roots = this.mood === 'boss' ? [0, 0, -2, 1] : this.mood === 'night' ? [0, -2, -3, -1] : [0, 3, -1, 4, 0, 5, 3, 4];
    if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.4) {
      const t = this.next, b = this.beat, bar = Math.floor(b / 8), q = b % 8, root = roots[bar % roots.length], m = this.music, soft = this.mood === 'title' || this.mood === 'day'; let step = this.mood === 'title' ? 0.36 : soft ? 0.31 : this.mood === 'boss' ? 0.2 : 0.25;
      if (soft) {
        if (q === 0) { this.pluck(m, note(root) / 2, t, 0.55); this.pad(m, [note(root), note(root + 4)], t, step * 8, 0.030, 620); if (bar % 4 === 0) this.motif = Array.from({ length: 4 }, (_, i) => (i ? this.motif[i - 1] : 2) + Math.floor(Math.random() * 5) - 2).map((v) => Math.max(-1, Math.min(8, v))); }
        const rest = bar % 8 === 7 && q > 3; if (!rest) { if ([2, 4, 6].includes(q)) this.pluck(m, note(root + [0, 0, 2, 0, 4, 0, 2][q]), t, 0.26); if ((bar % 8 > 1 || this.mood === 'title') && (q % 2 === 0 || (q === 5 && bar % 2)) && Math.random() < 0.86) { const n = root + this.motif[(q >> 1) % 4] + 7; this.pluck(m, note(n), t + Math.random() * 0.012, 0.42); if (q === 0 && bar % 2 === 0) this.pluck(m, note(n + 2), t + 0.02, 0.2); } }
      } else {
        const hot = this.mood === 'boss' ? 1 : this.heat; if (q === 0) { this.pad(m, [note(root) / 2, note(root + 4) / 2, note(root) / 4], t, step * 8, 0.05 + hot * 0.035, 420 + hot * 700); if (this.mood === 'boss' && bar % 2 === 0) this.brass(m, note(root) / 2, t, step * 5, 0.09); }
        if (q === 0 || (hot > 0.25 && (q === 3 || q === 6)) || (hot > 0.7 && q === 5)) this.drum(m, t, (q === 0 ? 0.62 : 0.4) * (0.45 + hot * 0.55)); if (hot > 0.45 && q % 2) this.hiss(m, t, 0.05, 0.07, 1800, 1); if (hot > 0.55 && q % 2 === 0) this.tone(m, note(root + [0, 2, 4, 2][q >> 1]) / 1, t, step * 0.8, 0.035, 'sawtooth'); if (this.mood === 'night' && hot < 0.3 && q === 4 && bar % 2) this.pluck(m, note(root + this.motif[bar % 4] + 7), t, 0.24);
        step *= 1;
      }
      this.beat++; this.next += step;
    }
  }
  dispose() { clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; }
}
