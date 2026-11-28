// Small isometric pictures of buildings and troops, rendered once from the game's own 3D models.
// When painted art is supplied (see art.ts) it is used instead.
import * as THREE from 'three';
import { soldierMaterial, soldierModel } from '../battle/models';
import { buildingModel } from '../city/buildings';
import { BUILDING, PLAYER_COLOR } from '../game/data';
import { ART, sprite } from './art';
import { lowPolyMat } from './three-util';

let renderer: THREE.WebGLRenderer | null = null;
let failed = false;
const cache = new Map<string, string>();
const SIZE = 192;

function shot(key: string, make: (scene: THREE.Scene) => THREE.Object3D, yaw: number): string {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (failed) return '';
  try {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(SIZE, SIZE, false);
      renderer.setClearColor(0x000000, 0);
    }
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3a4a44, 1.15));
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
    sun.position.set(-6, 10, 7);
    scene.add(sun);
    const obj = make(scene);
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() * 0.52;
    const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, 500);
    cam.position.set(c.x + Math.sin(yaw) * 60, c.y + 46, c.z + Math.cos(yaw) * 60);
    cam.lookAt(c);
    renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL('image/png');
    cache.set(key, url);
    return url;
  } catch {
    failed = true;
    return '';
  }
}

export function buildingThumb(def: string): string {
  const d = BUILDING[def];
  return shot(`b:${def}`, () => {
    const m = new THREE.Mesh(buildingModel(d?.model ?? def), Object.assign(lowPolyMat(), { side: THREE.DoubleSide }));
    if (d) m.scale.set(1, 1, d.h / d.w > 1.3 ? 1.25 : 1);
    return m;
  }, 0.7);
}

export function unitThumb(unit: string): string {
  return shot(`u:${unit}`, () => {
    const geo = soldierModel(unit).clone();
    geo.setAttribute('iAnim', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    const m = new THREE.InstancedMesh(geo, soldierMaterial(), 1);
    m.setMatrixAt(0, new THREE.Matrix4());
    m.setColorAt(0, new THREE.Color(PLAYER_COLOR));
    return m;
  }, 0.55);
}

export function Thumb({ b, u, size = 56 }: { b?: string; u?: string; size?: number }) {
  const id = b ?? u ?? '';
  if (ART.icons.has(id)) return <img className="thumb" src={`${import.meta.env.BASE_URL}art/icons/${id}.webp`} width={size} height={size} alt="" draggable={false} loading="lazy" />;
  const sp = sprite(id);
  if (sp) return <span className="thumb sprite" style={{ width: size, height: size, backgroundImage: `url(${sp.url})`, backgroundSize: sp.size, backgroundPosition: sp.pos }} />;
  const src = b ? buildingThumb(b) : u ? unitThumb(u) : '';
  return src ? <img className="thumb" src={src} width={size} height={size} alt="" draggable={false} /> : <span className="thumb none" style={{ width: size, height: size }} />;
}
