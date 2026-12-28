export const GRID_SIZE = 16;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;
export const MAX_AMMO = 5;
export const KO_THRESHOLD = 50; // Confidence < 50% triggers KO

export interface PaletteColor {
  id: number;
  name: string;
  hex: string;
  rgb: [number, number, number];
}

export interface SpriteTemplate {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  grid: number[]; // Length 256, palette IDs (0 = background)
}

export interface ClassProbability {
  classId: string;
  name: string;
  emoji: string;
  probability: number; // 0 - 100
}

export interface InferenceResult {
  probabilities: ClassProbability[]; // Sorted descending
  targetConfidence: number; // 0 - 100
  topClass: ClassProbability;
  pcaDestruction: number; // 0 - 100
}

export type HitQuality = 'CRITICAL' | 'HIT' | 'GRAZE';

export interface ShotRecord {
  id: number;
  cellIndex: number;
  row: number;
  col: number;
  damage: number; // Percentage points dropped (positive = confidence drop)
  quality: HitQuality;
  confidenceBefore: number;
  confidenceAfter: number;
}

export type StageRank = 'S' | 'A' | 'B' | 'MISS';
export type OverallRank = 'S' | 'A' | 'B' | 'C';
export type ScreenState = 'TITLE' | 'PLAYING' | 'STAGE_RESULT' | 'FINAL_RESULT';
export type RunMode = 5 | 10;

export interface StageScoreBreakdown {
  koBase: number;
  ammoBonus: number;
  bugBonus: number;
  thermalMultiplier: number;
  total: number;
  misclassifiedAs: ClassProbability | null;
}

export interface StageResultRecord {
  stageNumber: number;
  sprite: SpriteTemplate;
  originalGrid: number[];
  finalGrid: number[];
  shotIndices: number[];
  shotsUsed: number;
  isKO: boolean;
  initialConfidence: number;
  finalConfidence: number;
  pcaDestruction: number;
  rank: StageRank;
  usedThermal: boolean;
  score: StageScoreBreakdown;
}
