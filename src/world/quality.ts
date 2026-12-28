/** How much the picture may cost on this device. */
export type Tier = 'low' | 'medium' | 'high' | 'ultra';
export interface Quality { tier: Tier; pixel: number; shadow: number; tex: number; msaa: number; ao: 0 | 1 | 2; grass: number; mirror: boolean; trees: number; weather: number; aniso: number; fx: number }
export const TIERS: Record<Tier, Quality> = {
  low: { tier: 'low', pixel: 1, shadow: 1024, tex: 512, msaa: 0, ao: 0, grass: 3500, mirror: false, trees: 0.5, weather: 0.35, aniso: 2, fx: 900 },
  medium: { tier: 'medium', pixel: 1.35, shadow: 2048, tex: 512, msaa: 2, ao: 1, grass: 9000, mirror: false, trees: 0.8, weather: 0.6, aniso: 4, fx: 1800 },
  high: { tier: 'high', pixel: 1.75, shadow: 4096, tex: 1024, msaa: 4, ao: 1, grass: 18000, mirror: true, trees: 1, weather: 1, aniso: 8, fx: 3000 },
  ultra: { tier: 'ultra', pixel: 2, shadow: 4096, tex: 1024, msaa: 4, ao: 2, grass: 34000, mirror: true, trees: 1.5, weather: 1, aniso: 16, fx: 4000 },
};

/** A first guess from the graphics chip; the game lowers it by itself if it runs slowly. */
export function guessTier(): Tier {
  try {
    const g = document.createElement('canvas').getContext('webgl2');
    if (!g) return 'low';
    const e = g.getExtension('WEBGL_debug_renderer_info'), name = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '').toLowerCase();
    g.getExtension('WEBGL_lose_context')?.loseContext();
    const touch = navigator.maxTouchPoints > 1 && !/windows/i.test(navigator.userAgent);
    if (/swiftshader|llvmpipe|software/.test(name)) return 'low';
    if (/nvidia|geforce|rtx|radeon rx|radeon pro/.test(name)) return 'high';
    if (/apple/.test(name)) return touch ? 'medium' : 'high';
    if (/adreno \(tm\) [78]|mali-g7[1-9]\d|xclipse/.test(name)) return 'medium';
    if (touch) return 'low';
    return 'medium';
  } catch { return 'medium'; }
}
