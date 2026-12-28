import * as THREE from 'three';

const base = import.meta.env.BASE_URL;

function image(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error(`Could not load ${url}`));
    i.src = url;
  });
}

/** Load a list of tiling pictures into one layered texture. */
async function layered(names: string[], tag: 'c' | 'n', size: number, aniso: number): Promise<THREE.DataArrayTexture> {
  const data = new Uint8Array(size * size * 4 * names.length);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const imgs = await Promise.all(names.map((n) => image(`${base}tex/${n}_${tag}.webp`)));
  imgs.forEach((im, k) => {
    // flipped so that v runs upwards, as it does everywhere else
    g.setTransform(1, 0, 0, -1, 0, size);
    g.drawImage(im, 0, 0, size, size);
    data.set(g.getImageData(0, 0, size, size).data, k * size * size * 4);
  });
  const t = new THREE.DataArrayTexture(data, size, size, names.length);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = tag === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  t.onUpdate = () => { (t.image as { data: Uint8Array | null }).data = null as never; t.onUpdate = null as never; };
  return t;
}

export interface Layers { c: THREE.DataArrayTexture; n: THREE.DataArrayTexture }
export async function loadLayers(names: string[], size: number, aniso: number): Promise<Layers> {
  const [c, n] = await Promise.all([layered(names, 'c', size, aniso), layered(names, 'n', size, aniso)]);
  return { c, n };
}

export async function loadTexture(file: string, srgb = true): Promise<THREE.Texture> {
  const t = new THREE.Texture(await image(`${base}tex/${file}`));
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
