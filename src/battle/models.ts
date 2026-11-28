// Low-poly soldier models, one per unit type, built from primitives.
// Every vertex carries: colour + a "team" mask (how much of the faction colour it takes) and an
// animation tag (which limb it belongs to and where that limb pivots), so one instanced mesh can
// march and swing without skeletons.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HeroClass } from '../game/data';

type G = THREE.BufferGeometry;
interface Tag { team?: number; part?: number; py?: number; pz?: number }

const STEEL = 0xcfd4dc, DSTEEL = 0x9aa0aa, IRON = 0x5a5e66, WOOD = 0x7a5534, LEATHER = 0x6b4a2c, DLEATHER = 0x45301c, GOLD = 0xe0b84a, BONE = 0xe6dfcc;
const SKIN = { human: 0xe0b48c, elf: 0xf0d9c0, dwarf: 0xd9a27c, orc: 0x6f9a4a, goblin: 0x9bbf52 };
const LEG_L = 1, LEG_R = 2, ARM = 3;

function tag(geo: G, color: number, t: Tag = {}): G {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const col = new Float32Array(n * 4), an = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = t.team ?? 0;
    an[i * 3] = t.part ?? 0; an[i * 3 + 1] = t.py ?? 0; an[i * 3 + 2] = t.pz ?? 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('aAnim', new THREE.BufferAttribute(an, 3));
  return g;
}
/** Box with its base at y. Optional tilt (rx) and turn (ry). */
function bx(w: number, h: number, d: number, x: number, y: number, z: number, color: number, t: Tag = {}, rx = 0, ry = 0, rz = 0): G {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return tag(g, color, t);
}
function cn(r: number, h: number, x: number, y: number, z: number, color: number, t: Tag = {}, seg = 5, rx = 0, rz = 0): G {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(0, h / 2, 0);
  if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
  g.translate(x, y, z);
  return tag(g, color, t);
}
function cy(r: number, h: number, x: number, y: number, z: number, color: number, t: Tag = {}, seg = 6, rTop = r, rx = 0): G {
  const g = new THREE.CylinderGeometry(rTop, r, h, seg);
  g.translate(0, h / 2, 0);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return tag(g, color, t);
}
/** Upright disc facing sideways (shield faces). `inner` < 1 makes a ring-like smaller face. */
function disc(r: number, thick: number, x: number, y: number, z: number, color: number, t: Tag = {}, inner = 1): G {
  const g = new THREE.CylinderGeometry(r * inner, r * inner, thick + (inner < 1 ? 0.03 : 0), 8);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return tag(g, color, t);
}
function done(parts: G[]): G {
  const g = mergeGeometries(parts, false)!;
  g.computeVertexNormals();
  return g;
}

type Weapon = 'none' | 'club' | 'sword' | 'axe' | 'greataxe' | 'spear' | 'pike' | 'bow' | 'gun' | 'sling' | 'blades' | 'hammer' | 'staff' | 'greatsword' | 'lance';
type Helm = 'none' | 'kettle' | 'full' | 'horned' | 'hood' | 'point' | 'plume' | 'hat' | 'skull';
interface Fig {
  skin: number; cloth: number; clothTeam?: number; trousers?: number;
  armour?: number;        // chest plate colour (omit for cloth only)
  legH?: number; torsoW?: number; torsoH?: number; headS?: number;
  helm?: Helm; helmCol?: number; hair?: number; beard?: number; ears?: boolean; tusks?: boolean;
  shield?: 'kite' | 'round' | 'tower' | 'none'; weapon: Weapon; cape?: boolean; pauldrons?: boolean; robe?: boolean; quiver?: boolean;
  /** Seated on a mount: no walking legs, lifted by `seat`. */
  seat?: number;
}

function figure(f: Fig): G[] {
  const p: G[] = [];
  const mounted = f.seat !== undefined;
  const y0 = f.seat ?? 0;
  const legH = f.legH ?? 0.52, tw = f.torsoW ?? 0.5, th = f.torsoH ?? 0.56, hs = f.headS ?? 0.3;
  const hip = y0 + legH, sh = hip + th, team = f.clothTeam ?? 1;
  const trousers = f.trousers ?? DLEATHER;

  // legs
  if (mounted) {
    p.push(bx(0.18, legH, 0.24, -0.3, y0 + 0.05, 0.05, trousers, {}, 0.5), bx(0.18, legH, 0.24, 0.3, y0 + 0.05, 0.05, trousers, {}, 0.5));
  } else if (f.robe) {
    p.push(cy(tw * 0.72, legH + 0.04, 0, y0, 0, f.cloth, { team }, 7, tw * 0.5));
  } else {
    for (const [sx, part] of [[-1, LEG_L], [1, LEG_R]] as const) {
      const t = { part, py: hip };
      p.push(bx(0.19, legH * 0.62, 0.22, sx * 0.13, y0 + legH * 0.38, 0, trousers, t));
      p.push(bx(0.21, legH * 0.38, 0.27, sx * 0.13, y0, 0.02, f.armour ? IRON : DLEATHER, t));
    }
  }
  // torso: tabard over armour, or plain cloth
  p.push(bx(tw, th, 0.3, 0, hip, 0, f.armour ?? f.cloth, f.armour ? {} : { team }));
  if (f.armour) p.push(bx(tw * 0.84, th * 0.82, 0.335, 0, hip - 0.08, 0, f.cloth, { team }), bx(tw * 0.5, 0.2, 0.34, 0, hip - 0.24, 0, f.cloth, { team }));
  p.push(bx(tw + 0.04, 0.09, 0.34, 0, hip, 0, LEATHER));
  if (f.pauldrons) p.push(bx(0.22, 0.16, 0.3, -tw / 2 - 0.08, sh - 0.12, 0, f.armour ?? STEEL), bx(0.22, 0.16, 0.3, tw / 2 + 0.08, sh - 0.12, 0, f.armour ?? STEEL));
  if (f.cape) p.push(bx(tw * 0.95, th + legH * 0.55, 0.07, 0, hip - legH * 0.5, -0.2, f.cloth, { team: 1 }, -0.12));
  if (f.quiver) p.push(bx(0.14, 0.5, 0.14, 0.12, hip + 0.12, -0.24, LEATHER, {}, 0, 0, 0.25), bx(0.16, 0.08, 0.16, 0.06, hip + 0.6, -0.24, BONE));

  // head
  const hy = sh + 0.02;
  p.push(bx(hs, hs, hs, 0, hy, 0.01, f.skin));
  if (f.ears) p.push(cn(0.07, 0.3, -hs / 2 - 0.1, hy + hs * 0.45, 0, f.skin, {}, 4, 0, Math.PI / 2.3), cn(0.07, 0.3, hs / 2 + 0.1, hy + hs * 0.45, 0, f.skin, {}, 4, 0, -Math.PI / 2.3));
  if (f.tusks) p.push(cn(0.035, 0.12, -0.08, hy + 0.03, hs / 2 + 0.02, BONE, {}, 4), cn(0.035, 0.12, 0.08, hy + 0.03, hs / 2 + 0.02, BONE, {}, 4));
  if (f.beard !== undefined) p.push(bx(hs * 0.95, hs * 0.75, 0.12, 0, hy - hs * 0.55, hs / 2 + 0.02, f.beard));
  if (f.hair !== undefined) p.push(bx(hs + 0.04, hs * 0.5, hs * 0.5, 0, hy + hs * 0.55, -hs * 0.3, f.hair), bx(hs * 0.9, hs * 0.9, 0.08, 0, hy - hs * 0.3, -hs / 2 - 0.03, f.hair));
  const hc = f.helmCol ?? STEEL, top = hy + hs;
  switch (f.helm ?? 'none') {
    case 'kettle': p.push(bx(hs + 0.06, hs * 0.42, hs + 0.06, 0, top - hs * 0.3, 0.01, hc), cy(hs * 0.78, 0.05, 0, top - hs * 0.32, 0.01, hc, {}, 8)); break;
    case 'full': p.push(bx(hs + 0.07, hs * 0.72, hs + 0.07, 0, top - hs * 0.62, 0.01, hc), bx(hs * 0.7, 0.05, 0.03, 0, top - hs * 0.45, hs / 2 + 0.05, IRON)); break;
    case 'plume': p.push(bx(hs + 0.07, hs * 0.72, hs + 0.07, 0, top - hs * 0.62, 0.01, hc), bx(0.07, 0.3, hs * 0.9, 0, top + 0.02, -0.03, 0xffffff, { team: 1 })); break;
    case 'horned': p.push(bx(hs + 0.07, hs * 0.5, hs + 0.07, 0, top - hs * 0.4, 0.01, hc), cn(0.06, 0.28, -hs / 2 - 0.08, top - 0.08, 0, BONE, {}, 4, 0, 0.5), cn(0.06, 0.28, hs / 2 + 0.08, top - 0.08, 0, BONE, {}, 4, 0, -0.5)); break;
    case 'hood': p.push(bx(hs + 0.09, hs * 0.75, hs + 0.1, 0, top - hs * 0.6, -0.03, f.cloth, { team: f.clothTeam ?? 1 }), cn(hs * 0.5, 0.2, 0, top + 0.1, -0.1, f.cloth, { team: f.clothTeam ?? 1 }, 4, -0.6)); break;
    case 'point': p.push(bx(hs + 0.06, hs * 0.4, hs + 0.06, 0, top - hs * 0.3, 0.01, hc), cn(hs * 0.52, 0.34, 0, top + 0.08, 0.01, hc, {}, 6)); break;
    case 'hat': p.push(cy(hs * 1.05, 0.05, 0, top - 0.04, 0.01, f.cloth, { team: 1 }, 8), cn(hs * 0.62, 0.62, 0, top, 0.01, f.cloth, { team: 1 }, 6, -0.18)); break;
    case 'skull': p.push(bx(hs + 0.08, hs * 0.5, hs + 0.1, 0, top - hs * 0.35, 0.02, BONE), cn(0.07, 0.25, -hs / 2 - 0.05, top, 0, BONE, {}, 4, 0, 0.3), cn(0.07, 0.25, hs / 2 + 0.05, top, 0, BONE, {}, 4, 0, -0.3)); break;
  }

  // shield arm (left, still)
  const lx = -tw / 2 - 0.09;
  p.push(bx(0.15, th * 0.85, 0.17, lx, hip + th * 0.12, 0.02, f.armour ?? f.cloth, f.armour ? {} : { team }));
  switch (f.shield ?? 'none') {
    case 'kite': p.push(bx(0.07, 0.62, 0.42, lx - 0.1, hip - 0.02, 0.1, 0xffffff, { team: 1 }), bx(0.09, 0.14, 0.14, lx - 0.11, hip + 0.26, 0.1, STEEL), cn(0.2, 0.2, lx - 0.1, hip - 0.2, 0.1, 0xffffff, { team: 1 }, 4, Math.PI)); break;
    case 'round': p.push(disc(0.3, 0.07, lx - 0.12, hip + 0.3, 0.1, WOOD), disc(0.31, 0.03, lx - 0.12, hip + 0.3, 0.1, 0xffffff, { team: 1 }, 0.62), disc(0.1, 0.12, lx - 0.14, hip + 0.3, 0.1, IRON)); break;
    case 'tower': p.push(bx(0.09, 0.85, 0.5, lx - 0.11, hip - 0.18, 0.12, DSTEEL), bx(0.1, 0.5, 0.26, lx - 0.12, hip, 0.12, 0xffffff, { team: 1 }), bx(0.11, 0.1, 0.1, lx - 0.13, hip + 0.2, 0.12, GOLD)); break;
  }

  // weapon arm (right, swings from the shoulder)
  const rx = tw / 2 + 0.09, arm = { part: ARM, py: sh - 0.06, pz: 0 };
  const hand = hip + th * 0.1;
  p.push(bx(0.15, th * 0.85, 0.17, rx, hip + th * 0.12, 0.02, f.armour ?? f.cloth, { ...arm, team: f.armour ? 0 : team }));
  switch (f.weapon) {
    case 'sword': p.push(bx(0.06, 0.78, 0.11, rx, hand, 0.16, STEEL, arm, 0.35), bx(0.24, 0.05, 0.07, rx, hand + 0.02, 0.17, GOLD, arm, 0.35)); break;
    case 'greatsword': p.push(bx(0.08, 1.25, 0.16, rx, hand, 0.18, STEEL, arm, 0.3), bx(0.34, 0.06, 0.08, rx, hand + 0.03, 0.19, GOLD, arm, 0.3)); break;
    case 'blades': p.push(bx(0.05, 0.7, 0.09, rx, hand, 0.16, 0xdfe6ea, arm, 0.45), bx(0.05, 0.7, 0.09, lx, hand, 0.16, 0xdfe6ea, {}, 0.9)); break;
    case 'axe': p.push(bx(0.06, 0.85, 0.06, rx, hand - 0.1, 0.16, WOOD, arm, 0.3), bx(0.05, 0.26, 0.3, rx, hand + 0.5, 0.44, IRON, arm, 0.3)); break;
    case 'greataxe': p.push(bx(0.08, 1.3, 0.08, rx, hand - 0.15, 0.18, WOOD, arm, 0.3), bx(0.06, 0.4, 0.46, rx, hand + 0.78, 0.62, IRON, arm, 0.3), bx(0.06, 0.3, 0.3, rx, hand + 0.86, 0.22, IRON, arm, 0.3)); break;
    case 'hammer': p.push(bx(0.07, 1.05, 0.07, rx, hand - 0.1, 0.16, WOOD, arm, 0.3), bx(0.24, 0.24, 0.42, rx, hand + 0.72, 0.5, GOLD, arm, 0.3)); break;
    case 'spear': p.push(bx(0.05, 2.3, 0.05, rx, hand - 0.5, 0.14, WOOD, arm, 0.18), cn(0.07, 0.3, rx, hand + 1.76, 0.55, STEEL, arm, 4, 0.18)); break;
    case 'pike': p.push(bx(0.05, 2.9, 0.05, rx, hand - 0.6, 0.14, WOOD, arm, 0.12), cn(0.07, 0.3, rx, hand + 2.28, 0.49, STEEL, arm, 4, 0.12)); break;
    case 'lance': p.push(bx(0.07, 3.0, 0.07, rx, hand - 0.3, 0.1, WOOD, arm, 1.15), cn(0.09, 0.36, rx, hand + 0.92, 2.83, STEEL, arm, 4, 1.15), bx(0.03, 0.3, 0.5, rx, hand + 0.6, 2.1, 0xffffff, { ...arm, team: 1 }, 1.15)); break;
    case 'staff': p.push(bx(0.06, 1.9, 0.06, rx, y0, 0.2, WOOD, arm), tag(new THREE.OctahedronGeometry(0.17).translate(rx, y0 + 2.05, 0.2), 0x8ff0ff, arm)); break;
    case 'bow':
      // held out in the left hand; the right arm draws
      p.push(bx(0.05, 0.5, 0.05, lx, hip + 0.42, 0.34, WOOD, {}, 0.35), bx(0.05, 0.5, 0.05, lx, hip - 0.02, 0.5, WOOD, {}, -0.35), bx(0.02, 0.92, 0.02, lx, hip - 0.02, 0.3, BONE));
      break;
    case 'gun': p.push(bx(0.09, 0.12, 0.95, rx - 0.06, hip + th * 0.55, 0.1, IRON, {}), bx(0.1, 0.2, 0.32, rx - 0.06, hip + th * 0.42, -0.12, WOOD, {})); break;
    case 'club': p.push(bx(0.12, 0.9, 0.12, rx, hand - 0.1, 0.16, WOOD, arm, 0.3), bx(0.26, 0.6, 0.26, rx, hand + 0.6, 0.38, 0x5a4028, arm, 0.3)); break;
    case 'none': break;
    case 'sling': p.push(bx(0.03, 0.5, 0.03, rx, hand - 0.3, 0.1, LEATHER, arm), bx(0.1, 0.1, 0.1, rx, hand - 0.4, 0.1, 0x8b8f93, arm)); break;
  }
  return p;
}

function horse(coat: number, cloth: boolean, armoured: boolean): G[] {
  const p: G[] = [];
  const dark = new THREE.Color(coat).multiplyScalar(0.7).getHex();
  p.push(bx(0.6, 0.62, 1.7, 0, 0.78, 0, coat));
  if (cloth) p.push(bx(0.66, 0.5, 1.2, 0, 0.72, -0.1, 0xffffff, { team: 1 }), bx(0.68, 0.08, 1.22, 0, 0.7, -0.1, GOLD));
  p.push(bx(0.3, 0.75, 0.38, 0, 1.15, 0.78, coat, {}, 0.55), bx(0.26, 0.28, 0.58, 0, 1.72, 1.2, coat, {}, 0.25));
  if (armoured) p.push(bx(0.3, 0.22, 0.42, 0, 1.86, 1.2, STEEL, {}, 0.25));
  p.push(cn(0.05, 0.14, -0.09, 1.96, 1.02, dark, {}, 4), cn(0.05, 0.14, 0.09, 1.96, 1.02, dark, {}, 4));
  p.push(bx(0.08, 0.5, 0.1, 0, 1.3, 0.62, dark, {}, 0.55)); // mane
  p.push(bx(0.12, 0.6, 0.12, 0, 0.72, -0.92, dark, {}, -0.5)); // tail
  for (const [sx, sz, part] of [[-1, 1, LEG_L], [1, 1, LEG_R], [-1, -1, LEG_R], [1, -1, LEG_L]] as const) {
    const t = { part, py: 0.8, pz: sz * 0.62 };
    p.push(bx(0.16, 0.5, 0.18, sx * 0.2, 0.3, sz * 0.62, coat, t), bx(0.14, 0.32, 0.15, sx * 0.2, 0, sz * 0.62, dark, t));
  }
  return p;
}

function wolf(): G[] {
  const p: G[] = [];
  const fur = 0x6f6a66, dark = 0x48433f;
  p.push(bx(0.56, 0.5, 1.5, 0, 0.5, 0, fur), bx(0.62, 0.3, 0.6, 0, 0.82, 0.4, dark));
  p.push(bx(0.36, 0.36, 0.5, 0, 0.72, 0.95, fur), bx(0.2, 0.18, 0.34, 0, 0.72, 1.32, dark));
  p.push(cn(0.07, 0.2, -0.13, 1.06, 0.85, dark, {}, 4), cn(0.07, 0.2, 0.13, 1.06, 0.85, dark, {}, 4));
  p.push(bx(0.14, 0.14, 0.7, 0, 0.68, -1.05, dark, {}, 0.3));
  for (const [sx, sz, part] of [[-1, 1, LEG_L], [1, 1, LEG_R], [-1, -1, LEG_R], [1, -1, LEG_L]] as const) {
    p.push(bx(0.15, 0.55, 0.17, sx * 0.2, 0, sz * 0.52, dark, { part, py: 0.55, pz: sz * 0.52 }));
  }
  return p;
}

const BUILD: Record<string, () => G[]> = {
  militia: () => figure({ skin: SKIN.human, cloth: 0xd8cdb4, clothTeam: 0.55, hair: 0x5a4028, weapon: 'spear', shield: 'round', helm: 'none' }),
  footmen: () => figure({ skin: SKIN.human, cloth: 0xffffff, armour: STEEL, helm: 'kettle', weapon: 'sword', shield: 'kite', pauldrons: true }),
  spearmen: () => figure({ skin: SKIN.human, cloth: 0xffffff, armour: DSTEEL, helm: 'kettle', weapon: 'pike', shield: 'kite' }),
  knights: () => [...horse(0x8d6a4a, true, true), ...figure({ skin: SKIN.human, cloth: 0xffffff, armour: STEEL, helm: 'plume', weapon: 'lance', shield: 'kite', pauldrons: true, seat: 1.25, legH: 0.42 })],
  rangers: () => figure({ skin: SKIN.elf, cloth: 0xffffff, clothTeam: 0.75, trousers: 0x4a5a3a, helm: 'hood', weapon: 'bow', quiver: true, cape: true, torsoW: 0.42, legH: 0.58 }),
  bladedancers: () => figure({ skin: SKIN.elf, cloth: 0xffffff, armour: 0xd9dfe6, helm: 'point', helmCol: 0xd9dfe6, hair: 0xf0e2a8, weapon: 'blades', torsoW: 0.42, legH: 0.6 }),
  ironbreakers: () => figure({ skin: SKIN.dwarf, cloth: 0xffffff, armour: 0x8a8f99, helm: 'horned', beard: 0xc8742a, weapon: 'axe', shield: 'tower', pauldrons: true, legH: 0.32, torsoW: 0.66, torsoH: 0.56, headS: 0.34 }),
  thunderers: () => figure({ skin: SKIN.dwarf, cloth: 0xffffff, clothTeam: 0.8, armour: 0x6b6f78, helm: 'kettle', helmCol: 0x8a6a3a, beard: 0xe6e0d0, weapon: 'gun', legH: 0.32, torsoW: 0.62, headS: 0.34 }),
  brutes: () => figure({ skin: SKIN.orc, cloth: 0xffffff, clothTeam: 0.7, trousers: 0x4a3a2c, helm: 'skull', tusks: true, weapon: 'greataxe', pauldrons: true, armour: 0x5a4a3c, torsoW: 0.74, torsoH: 0.6, headS: 0.32 }),
  wolfriders: () => [...wolf(), ...figure({ skin: SKIN.orc, cloth: 0xffffff, clothTeam: 0.8, helm: 'skull', tusks: true, weapon: 'spear', shield: 'round', seat: 0.82, legH: 0.4, torsoW: 0.6 })],
  rabble: () => figure({ skin: SKIN.goblin, cloth: 0xffffff, clothTeam: 0.6, ears: true, helm: 'none', weapon: 'spear', shield: 'round', legH: 0.4, torsoW: 0.44, torsoH: 0.46, headS: 0.36 }),
  slingers: () => figure({ skin: SKIN.goblin, cloth: 0xffffff, clothTeam: 0.6, ears: true, helm: 'hood', weapon: 'sling', legH: 0.4, torsoW: 0.42, torsoH: 0.46, headS: 0.36 }),
  trolls: () => figure({ skin: 0x5f8a54, cloth: 0xffffff, clothTeam: 0.8, trousers: 0x4a3a2c, tusks: true, ears: true, weapon: 'club', torsoW: 0.86, torsoH: 0.66, headS: 0.34, legH: 0.46 }),
  treants: () => [...figure({ skin: 0x7a5a38, cloth: 0x6b4a2c, clothTeam: 0, trousers: 0x5a4028, weapon: 'none', torsoW: 0.74, torsoH: 0.8, headS: 0.36, legH: 0.6 }),
    tag(new THREE.IcosahedronGeometry(0.62, 0).translate(0, 2.25, -0.05), 0x3f8a48), tag(new THREE.IcosahedronGeometry(0.4, 0).translate(0.45, 1.95, 0), 0x5aa860), tag(new THREE.IcosahedronGeometry(0.38, 0).translate(-0.45, 2, 0.1), 0x2d6b3a),
    bx(0.5, 0.16, 0.34, 0, 1.0, 0, 0xffffff, { team: 1 }), bx(0.12, 0.7, 0.12, 0.62, 1.3, 0, 0x7a5a38, {}, 0, 0, -0.7), bx(0.12, 0.7, 0.12, -0.62, 1.3, 0, 0x7a5a38, {}, 0, 0, 0.7)],
  golems: () => [...figure({ skin: 0x9a9ea6, cloth: 0x8a8f99, clothTeam: 0, trousers: 0x74787f, armour: 0x8a8f99, weapon: 'none', pauldrons: true, torsoW: 0.9, torsoH: 0.7, headS: 0.3, legH: 0.44 }),
    tag(new THREE.OctahedronGeometry(0.16).translate(0, 0.95, 0.19), 0x5ff0ff), bx(0.56, 0.12, 0.36, 0, 0.5, 0, 0xffffff, { team: 1 }), bx(0.24, 0.3, 0.3, 0.56, 0.42, 0.04, 0x74787f, { part: 3, py: 1.08 }), bx(0.24, 0.3, 0.3, -0.56, 0.42, 0.04, 0x74787f)],
  paladins: () => [...horse(0xe6e0d2, true, true), ...figure({ skin: SKIN.human, cloth: 0xffffff, armour: 0xe6c86a, helm: 'plume', helmCol: 0xe6c86a, weapon: 'lance', shield: 'tower', pauldrons: true, cape: true, seat: 1.25, legH: 0.42 })],
  wargs: () => [...wolf(), ...figure({ skin: SKIN.goblin, cloth: 0xffffff, clothTeam: 0.7, ears: true, weapon: 'spear', seat: 0.82, legH: 0.34, torsoW: 0.42, torsoH: 0.42, headS: 0.34 })],
  halberdiers: () => figure({ skin: SKIN.human, cloth: 0xffffff, armour: 0xdfe3ea, helm: 'plume', weapon: 'pike', shield: 'none', pauldrons: true, cape: true }),
  starbows: () => figure({ skin: SKIN.elf, cloth: 0xffffff, clothTeam: 0.8, armour: 0xd9dfe6, helm: 'point', helmCol: 0xe6d28a, hair: 0xf0e2a8, weapon: 'bow', quiver: true, cape: true, torsoW: 0.42, legH: 0.6 }),
  blackguard: () => figure({ skin: SKIN.orc, cloth: 0xffffff, clothTeam: 0.6, armour: 0x2e3038, helm: 'horned', helmCol: 0x2e3038, tusks: true, weapon: 'greatsword', shield: 'tower', pauldrons: true, torsoW: 0.76, torsoH: 0.62, headS: 0.32 }),
  hammerers: () => figure({ skin: SKIN.dwarf, cloth: 0xffffff, armour: 0xd8b85a, helm: 'full', helmCol: 0xd8b85a, beard: 0xf0ead8, weapon: 'hammer', pauldrons: true, cape: true, legH: 0.32, torsoW: 0.68, headS: 0.34 }),
  firepots: () => [...figure({ skin: SKIN.goblin, cloth: 0xffffff, clothTeam: 0.6, ears: true, helm: 'none', weapon: 'sling', legH: 0.4, torsoW: 0.42, torsoH: 0.46, headS: 0.36 }), tag(new THREE.OctahedronGeometry(0.14).translate(-0.32, 0.72, 0.16), 0xff8a2a)],
  towerguard: () => figure({ skin: SKIN.human, cloth: 0xffffff, clothTeam: 0.8, helm: 'kettle', weapon: 'bow', quiver: true }),
  hero_warlord: () => figure({ skin: SKIN.human, cloth: 0xffffff, armour: 0x3d4250, helm: 'plume', helmCol: 0x3d4250, weapon: 'greatsword', cape: true, pauldrons: true, torsoW: 0.6 }),
  hero_archmage: () => figure({ skin: SKIN.elf, cloth: 0xffffff, robe: true, helm: 'hat', beard: 0xf2f2f2, weapon: 'staff', cape: true }),
  hero_paladin: () => [...figure({ skin: SKIN.human, cloth: 0xffffff, armour: 0xe6dcc0, helm: 'full', helmCol: 0xe6dcc0, weapon: 'hammer', shield: 'tower', cape: true, pauldrons: true, torsoW: 0.58 }), tag(new THREE.TorusGeometry(0.26, 0.035, 4, 10).rotateX(Math.PI / 2).translate(0, 1.72, 0), GOLD)],
  hero_ranger: () => figure({ skin: SKIN.human, cloth: 0xffffff, clothTeam: 0.8, trousers: 0x3f4a34, helm: 'hood', weapon: 'bow', quiver: true, cape: true }),
};

const cache = new Map<string, G>();
/** `far` returns a cut-down model (only the biggest parts) for when the camera is pulled back. */
export function soldierModel(key: string, far = false): G {
  const id = far ? `${key}~far` : key;
  let g = cache.get(id);
  if (!g) {
    let parts = (BUILD[key] ?? BUILD.footmen)();
    if (far) {
      const vol = (p: G) => { p.computeBoundingBox(); const b = p.boundingBox!; return (b.max.x - b.min.x) * (b.max.y - b.min.y + 0.3) * (b.max.z - b.min.z); };
      const keep = /knights|wolfriders|paladins|wargs/.test(key) ? 15 : 9;
      parts = parts.map((p) => ({ p, v: vol(p) })).sort((a, b) => b.v - a.v).slice(0, keep).map((x) => x.p);
    }
    g = done(parts);
    cache.set(id, g);
  }
  return g;
}
export const heroKey = (cls: HeroClass) => `hero_${cls}`;

/** A fallen soldier: one shape for every unit, lying on the ground. */
export function corpseModel(): G {
  return done([bx(0.5, 0.2, 0.6, 0, 0, 0, 0xffffff, { team: 0.8 }), bx(0.42, 0.16, 0.55, 0, 0, 0.55, DLEATHER), bx(0.28, 0.24, 0.28, 0, 0, -0.45, 0xcaa888), bx(0.07, 0.05, 0.8, 0.4, 0, 0.1, STEEL)]);
}

/**
 * Lambert material that (a) applies the faction colour only where the model's team mask says so and
 * (b) swings legs and the weapon arm from two per-soldier angles (`iAnim`: stride, strike).
 */
export function soldierMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aAnim;\nattribute vec2 iAnim;')
      .replace('#include <color_vertex>', `
        vColor = vec4(color.rgb, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, color.a);
        #endif`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        float ang = aAnim.x == 1.0 ? iAnim.x : aAnim.x == 2.0 ? -iAnim.x : aAnim.x == 3.0 ? iAnim.y : 0.0;
        if (ang != 0.0) {
          vec2 q = transformed.yz - aAnim.yz;
          float c = cos(ang), s = sin(ang);
          transformed.yz = aAnim.yz + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
        }`);
  };
  return m;
}
