import type { Style } from '../castle/mason';
import type { RoofLook, StoneLook } from './data';
import type { Look } from './store';

export const STONES: Record<StoneLook, { name: string; swatch: string; set: Pick<Style, 'stone' | 'stoneTint' | 'trimTint'> }> = {
  ashlar: { name: 'Cut stone', swatch: '#b9b3a6', set: { stone: 'ashlar', stoneTint: '#ebe9e6', trimTint: '#dedad0' } },
  rubble: { name: 'Field stone', swatch: '#8f897c', set: { stone: 'rubble', stoneTint: '#f0ece4', trimTint: '#e2ddd2' } },
  dark: { name: 'Black basalt', swatch: '#3d3f47', set: { stone: 'dark', stoneTint: '#ffffff', trimTint: '#9a9ba4' } },
  marble: { name: 'White marble', swatch: '#ece8df', set: { stone: 'marble', stoneTint: '#ffffff', trimTint: '#fff4dc' } },
};
export const ROOFS: Record<RoofLook, { name: string; swatch: string; set: Pick<Style, 'roof' | 'roofTint'> }> = {
  slate: { name: 'Blue slate', swatch: '#5c6f8c', set: { roof: 'slate', roofTint: '#b3c4de' } },
  clay: { name: 'Red clay', swatch: '#a4502f', set: { roof: 'clay', roofTint: '#ffffff' } },
  thatch: { name: 'Thatch', swatch: '#b99a55', set: { roof: 'thatch', roofTint: '#ffffff' } },
  copper: { name: 'Old copper', swatch: '#5fa58d', set: { roof: 'slate', roofTint: '#8df0cc' } },
  gilt: { name: 'Gold leaf', swatch: '#d9a441', set: { roof: 'gilt', roofTint: '#ffe6b0' } },
};
export const CLOTHS = ['#1f4f9c', '#9c1f24', '#1f6b3a', '#5b2a86', '#c98a12', '#17181d', '#e9e4d6', '#0f7f86'];
export const styleOf = (l: Look): Style => ({ ...STONES[l.stone].set, ...ROOFS[l.roof].set, cloth: l.cloth, accent: l.cloth === '#c98a12' ? '#7a1c1c' : '#e3b04b' });
