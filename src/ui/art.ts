// Painted art that has been supplied, by file name (without extension), under public/art/.
// Anything not listed falls back to pictures rendered from the game's own 3D models.
//
//   public/art/title.webp            title screen key art, 16:10
//   public/art/maps/<map id>.webp    world map plate without labels or UI, 16:10 (1600 × 1000 game units)
//   public/art/buildings/<id>.webp   building on a small ground tile, transparent background, square
//   public/art/units/<id>.webp       one soldier of the regiment, transparent background, square
export const ART = {
  title: false,
  maps: [] as string[],
  buildings: [] as string[],
  units: [] as string[],
};
