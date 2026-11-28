// Painted art that has been supplied, under public/art/. Anything missing falls back to
// pictures rendered from the game's own 3D models, so the game never depends on it.
//
//   title.webp     home screen picture, 16:10
//   map.webp       the whole continent without labels, 16:10 (every map is a part of it)
//   victory.webp   banner shown when a game is won, 16:9
//   defeat.webp    banner shown when a game is lost, 16:9
//   sheets         icon grids: one picture holding many unit or building icons in equal cells
export interface Sheet {
  file: string; cols: number; rows: number;
  /** Which unit or building is in each cell, left to right, top to bottom (null = unused cell). */
  cells: (string | null)[];
}
export const ART = {
  title: false,
  map: false,
  victory: false,
  defeat: false,
  sheets: [] as Sheet[],
};

/** Where an icon sits in a supplied grid, if it has been supplied. */
export function sprite(id: string): { url: string; size: string; pos: string } | null {
  for (const s of ART.sheets) {
    const i = s.cells.indexOf(id);
    if (i < 0) continue;
    const col = i % s.cols, row = Math.floor(i / s.cols);
    return {
      url: `${import.meta.env.BASE_URL}art/${s.file}`,
      size: `${s.cols * 100}% ${s.rows * 100}%`,
      pos: `${s.cols > 1 ? (col / (s.cols - 1)) * 100 : 0}% ${s.rows > 1 ? (row / (s.rows - 1)) * 100 : 0}%`,
    };
  }
  return null;
}
