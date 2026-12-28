import { PALETTE } from '../data/sprites.ts';
import { CELL_COUNT, GRID_SIZE } from '../types/game.ts';

/**
 * Feature layout (1280 dimensions total):
 *  - [0 .. 255]    Silhouette (256 dims): foreground vs background (high weight)
 *  - [256 .. 511]  Structural Edge (256 dims): 4-neighbor color gradient / boundary (high weight)
 *  - [512 .. 1279] RGB Color (768 dims): normalized RGB relative to background (lower weight)
 */
export const SILHOUETTE_OFFSET = 0;
export const EDGE_OFFSET = CELL_COUNT;
export const RGB_OFFSET = CELL_COUNT * 2;
export const FEATURE_DIM = CELL_COUNT * 5; // 256 + 256 + 768 = 1280

export const SILHOUETTE_WEIGHT = 2.2;
export const EDGE_WEIGHT = 2.0;
export const RGB_WEIGHT = 0.65;

const PALETTE_RGB_NORM: Array<[number, number, number]> = PALETTE.map((c) => [
  c.rgb[0] / 255,
  c.rgb[1] / 255,
  c.rgb[2] / 255,
]);

function getRgb(paletteId: number): [number, number, number] {
  return PALETTE_RGB_NORM[paletteId] ?? PALETTE_RGB_NORM[0];
}

function rgbDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((dr * dr + dg * dg + db * db) / 3);
}

/**
 * Extract 1280-dim shape-prioritized feature vector from a 16x16 palette-ID grid.
 */
export function extractFeatures(grid: number[]): Float64Array {
  const feat = new Float64Array(FEATURE_DIM);

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const idx = r * GRID_SIZE + c;
      const pid = grid[idx] ?? 0;
      const rgb = getRgb(pid);

      // 1. Silhouette (high weight)
      feat[SILHOUETTE_OFFSET + idx] = pid !== 0 ? SILHOUETTE_WEIGHT : 0;

      // 2. Structural Edge (4-neighbor RGB difference, high weight)
      const upRgb = r > 0 ? getRgb(grid[(r - 1) * GRID_SIZE + c] ?? 0) : PALETTE_RGB_NORM[0];
      const downRgb =
        r < GRID_SIZE - 1 ? getRgb(grid[(r + 1) * GRID_SIZE + c] ?? 0) : PALETTE_RGB_NORM[0];
      const leftRgb = c > 0 ? getRgb(grid[r * GRID_SIZE + (c - 1)] ?? 0) : PALETTE_RGB_NORM[0];
      const rightRgb =
        c < GRID_SIZE - 1 ? getRgb(grid[r * GRID_SIZE + (c + 1)] ?? 0) : PALETTE_RGB_NORM[0];

      const edgeEnergy =
        (rgbDistance(rgb, upRgb) +
          rgbDistance(rgb, downRgb) +
          rgbDistance(rgb, leftRgb) +
          rgbDistance(rgb, rightRgb)) /
        4;
      feat[EDGE_OFFSET + idx] = edgeEnergy * EDGE_WEIGHT;

      // 3. RGB Color difference from white background (lower weight, shape-focused)
      const rgbBase = RGB_OFFSET + idx * 3;
      feat[rgbBase] = (1 - rgb[0]) * RGB_WEIGHT;
      feat[rgbBase + 1] = (1 - rgb[1]) * RGB_WEIGHT;
      feat[rgbBase + 2] = (1 - rgb[2]) * RGB_WEIGHT;
    }
  }

  return feat;
}
