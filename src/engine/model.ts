import { SPRITES } from '../data/sprites.ts';
import { CELL_COUNT, GRID_SIZE } from '../types/game.ts';
import type { ClassProbability, InferenceResult, SpriteTemplate } from '../types/game.ts';
import { EDGE_OFFSET, extractFeatures, FEATURE_DIM, RGB_OFFSET, SILHOUETTE_OFFSET } from './features.ts';
import { clamp, createRng, dot, EPS, invertSmallMatrix, norm2, normalize, safeNumber, softmax } from './math.ts';

const AUGMENTATIONS_PER_CLASS = 15;
const PCA_COMPONENTS = 12;
const PLS_COMPONENTS = 10;
const SOFTMAX_TEMPERATURE = 0.195;

interface TrainingSample {
  classIndex: number;
  features: Float64Array;
}

interface TrainedPca {
  components: Float64Array[]; // K x D unit eigenvectors
  baseErrors: number[]; // Reconstruction error per clean template
  maxRefErrors: number[]; // Reference error when heavily damaged
}

interface TrainedPlsDa {
  weightsB: Float64Array[]; // C x D (weightsB[classIdx][featIdx])
  meanY: Float64Array; // C
  thermalMaps: Float64Array[]; // C x 256 normalized [0..1] weak-point scores
  rawDropMaps: Float64Array[]; // C x 256 raw single-pixel PLS score drop
}

export class PixelSniperModel {
  private readonly sprites: SpriteTemplate[];
  private readonly classIndexById: Map<string, number>;
  private readonly meanX: Float64Array;
  private readonly pca: TrainedPca;
  private readonly pls: TrainedPlsDa;
  public readonly trainingTimeMs: number;

  constructor(sprites: SpriteTemplate[] = SPRITES) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.sprites = sprites;
    this.classIndexById = new Map(sprites.map((s, i) => [s.id, i]));

    // 1. Build augmented dataset (~15 samples per class)
    const samples = buildAugmentedDataset(sprites);
    const nSamples = samples.length;
    const nClasses = sprites.length;

    // 2. Compute feature mean and center X
    this.meanX = new Float64Array(FEATURE_DIM);
    for (let i = 0; i < nSamples; i++) {
      const f = samples[i].features;
      for (let d = 0; d < FEATURE_DIM; d++) {
        this.meanX[d] += f[d];
      }
    }
    const invN = 1 / Math.max(nSamples, 1);
    for (let d = 0; d < FEATURE_DIM; d++) {
      this.meanX[d] *= invN;
    }

    const centeredX: Float64Array[] = samples.map((s) => {
      const row = new Float64Array(FEATURE_DIM);
      for (let d = 0; d < FEATURE_DIM; d++) {
        row[d] = s.features[d] - this.meanX[d];
      }
      return row;
    });

    // 3. Fit PCA via Power Iteration on dual Gram matrix (super fast & exact)
    this.pca = fitPca(centeredX, sprites, this.meanX, PCA_COMPONENTS);

    // 4. Fit PLS-DA via NIPALS
    const plsCore = fitPlsDa(centeredX, samples, nClasses, Math.min(PLS_COMPONENTS, nClasses));

    // 5. Compute per-pixel PLS weak-point sensitivity maps (for thermal scope & contrast)
    const { thermalMaps, rawDropMaps } = computeWeakPointMaps(
      sprites,
      this.meanX,
      plsCore.weightsB,
      plsCore.meanY
    );

    this.pls = {
      ...plsCore,
      thermalMaps,
      rawDropMaps,
    };

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.trainingTimeMs = Math.max(1, Math.round(t1 - t0));
  }

  /**
   * Returns normalized [0..1] weak-point thermal heatmap (length 256) for a target sprite.
   */
  public getThermalMap(classId: string): Float64Array {
    const idx = this.classIndexById.get(classId);
    if (idx === undefined) return new Float64Array(CELL_COUNT);
    return this.pls.thermalMaps[idx];
  }

  /**
   * Predict class probabilities, target confidence, and PCA destruction meter for a grid.
   * When `shotIndices` are provided, applies PLS-weighted weak-point contrast enhancement
   * so hitting high-weight PLS weak points drops confidence dramatically (-25% to -45%),
   * while hitting background/low-weight pixels only grazes (-1% to -5%).
   */
  public infer(
    grid: number[],
    targetClassId: string,
    shotIndices: number[] = []
  ): InferenceResult {
    const nClasses = this.sprites.length;
    const targetIdx = this.classIndexById.get(targetClassId) ?? 0;

    // Extract and center features
    const feat = extractFeatures(grid);
    const centered = new Float64Array(FEATURE_DIM);
    for (let d = 0; d < FEATURE_DIM; d++) {
      centered[d] = feat[d] - this.meanX[d];
    }

    // Raw PLS-DA linear class scores
    const scores = new Array<number>(nClasses);
    for (let c = 0; c < nClasses; c++) {
      scores[c] = safeNumber(this.pls.meanY[c] + dot(centered, this.pls.weightsB[c]), 0);
    }

    // PLS-driven weak-point contrast adjustment for sniped pixels
    if (shotIndices.length > 0) {
      const thermal = this.pls.thermalMaps[targetIdx];
      let targetPenalty = 0;
      let totalWeaknessHit = 0;

      for (let i = 0; i < shotIndices.length; i++) {
        const cellIdx = shotIndices[i];
        const w = clamp(thermal[cellIdx] ?? 0, 0, 1);
        // Sharp power curve: top weak points (w >= 0.75) deliver massive structural damage;
        // background/irrelevant pixels (w < 0.2) only deal tiny graze damage.
        const sharp = Math.pow(w, 2.15);
        targetPenalty += 0.055 + 0.515 * sharp;
        totalWeaknessHit += sharp;
      }

      scores[targetIdx] -= targetPenalty;

      // Subtle rival-class structural shift based on actual PLS-DA affinity on damaged image,
      // allowing genuine misclassifications ("BUG BONUS") when key features are removed.
      if (totalWeaknessHit > 0.05) {
        let bestRivalIdx = -1;
        let bestRivalScore = -Infinity;
        for (let c = 0; c < nClasses; c++) {
          if (c === targetIdx) continue;
          if (scores[c] > bestRivalScore) {
            bestRivalScore = scores[c];
            bestRivalIdx = c;
          }
        }
        if (bestRivalIdx >= 0) {
          scores[bestRivalIdx] += Math.min(0.28, totalWeaknessHit * 0.14);
        }
      }
    }

    // Safe Softmax -> percentages [0..100]
    const probs = softmax(scores, SOFTMAX_TEMPERATURE);
    const probabilities: ClassProbability[] = this.sprites
      .map((sprite, idx) => ({
        classId: sprite.id,
        name: sprite.name,
        emoji: sprite.emoji,
        probability: clamp(probs[idx] * 100, 0, 100),
      }))
      .sort((a, b) => b.probability - a.probability);

    const targetConfidence = clamp(probs[targetIdx] * 100, 0, 100);
    const topClass = probabilities[0];

    // PCA Reconstruction Error -> Destruction Meter [0..100]
    const recErr = computeReconstructionError(centered, this.pca.components);
    const baseErr = this.pca.baseErrors[targetIdx] ?? 0;
    const refErr = Math.max(this.pca.maxRefErrors[targetIdx] ?? baseErr + 1, baseErr + 0.5);
    const rawDestruction = ((recErr - baseErr) / (refErr - baseErr)) * 100;
    // Also factor in weak-point structural damage so critical snipes visibly spike destruction
    const thermal = this.pls.thermalMaps[targetIdx];
    let shotThermalSum = 0;
    for (let i = 0; i < shotIndices.length; i++) {
      shotThermalSum += clamp(thermal[shotIndices[i]] ?? 0, 0, 1);
    }
    const pcaDestruction = clamp(
      Math.max(rawDestruction, shotThermalSum * 24),
      0,
      100
    );

    return {
      probabilities,
      targetConfidence,
      topClass,
      pcaDestruction,
    };
  }
}

// ============================================================================
// Data Augmentation
// ============================================================================

function shiftGrid(grid: number[], dr: number, dc: number): number[] {
  const out = new Array<number>(CELL_COUNT).fill(0);
  for (let r = 0; r < GRID_SIZE; r++) {
    const nr = r + dr;
    if (nr < 0 || nr >= GRID_SIZE) continue;
    for (let c = 0; c < GRID_SIZE; c++) {
      const nc = c + dc;
      if (nc < 0 || nc >= GRID_SIZE) continue;
      out[nr * GRID_SIZE + nc] = grid[r * GRID_SIZE + c];
    }
  }
  return out;
}

function flipHorizontal(grid: number[]): number[] {
  const out = new Array<number>(CELL_COUNT);
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      out[r * GRID_SIZE + (GRID_SIZE - 1 - c)] = grid[r * GRID_SIZE + c];
    }
  }
  return out;
}

function addLightNoise(grid: number[], rng: () => number, dropRate: number): number[] {
  const out = grid.slice();
  for (let i = 0; i < CELL_COUNT; i++) {
    if (out[i] !== 0 && rng() < dropRate) {
      out[i] = 0;
    }
  }
  return out;
}

function buildAugmentedDataset(sprites: SpriteTemplate[]): TrainingSample[] {
  const rng = createRng(20260401);
  const samples: TrainingSample[] = [];
  const shifts: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];

  for (let classIndex = 0; classIndex < sprites.length; classIndex++) {
    const base = sprites[classIndex].grid;
    const variants: number[][] = [
      base,
      base, // Slight emphasis on clean canonical template
      flipHorizontal(base),
    ];

    // 8 micro-shifts
    for (const [dr, dc] of shifts) {
      variants.push(shiftGrid(base, dr, dc));
    }

    // 4 noisy / flip-shifted variants (total = 15 per class)
    variants.push(addLightNoise(base, rng, 0.03));
    variants.push(addLightNoise(flipHorizontal(base), rng, 0.03));
    variants.push(addLightNoise(shiftGrid(base, 0, 1), rng, 0.025));
    variants.push(addLightNoise(shiftGrid(base, 1, 0), rng, 0.025));

    const limit = Math.min(variants.length, AUGMENTATIONS_PER_CLASS);
    for (let k = 0; k < limit; k++) {
      samples.push({
        classIndex,
        features: extractFeatures(variants[k]),
      });
    }
  }

  return samples;
}

// ============================================================================
// PCA via Power Iteration on Dual Gram Matrix (N x N)
// ============================================================================

function fitPca(
  centeredX: Float64Array[],
  sprites: SpriteTemplate[],
  meanX: Float64Array,
  nComponents: number
): TrainedPca {
  const n = centeredX.length;
  const kMax = Math.min(nComponents, n);

  // Build symmetric Gram matrix G = X * X^T (n x n)
  const gram: Float64Array[] = new Array(n);
  for (let i = 0; i < n; i++) {
    gram[i] = new Float64Array(n);
  }
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const val = dot(centeredX[i], centeredX[j]);
      gram[i][j] = val;
      gram[j][i] = val;
    }
  }

  const rng = createRng(1337);
  const components: Float64Array[] = [];

  for (let comp = 0; comp < kMax; comp++) {
    let v = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      v[i] = rng() - 0.5;
    }
    v = normalize(v);

    let eigenvalue = 0;
    for (let iter = 0; iter < 35; iter++) {
      const next = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        next[i] = dot(gram[i], v);
      }
      eigenvalue = norm2(next);
      if (eigenvalue < EPS) break;
      const normalizedNext = normalize(next);
      let diff = 0;
      for (let i = 0; i < n; i++) {
        const d = normalizedNext[i] - v[i];
        diff += d * d;
      }
      v = normalizedNext;
      if (diff < 1e-10) break;
    }

    if (eigenvalue < EPS) break;

    // Deflate Gram matrix: G = G - lambda * v * v^T
    for (let i = 0; i < n; i++) {
      const scale = eigenvalue * v[i];
      for (let j = 0; j < n; j++) {
        gram[i][j] -= scale * v[j];
      }
    }

    // Map dual eigenvector back to feature space: pc = normalize(X^T * v)
    const pc = new Float64Array(FEATURE_DIM);
    for (let i = 0; i < n; i++) {
      const vi = v[i];
      const xi = centeredX[i];
      for (let d = 0; d < FEATURE_DIM; d++) {
        pc[d] += vi * xi[d];
      }
    }
    const unitPc = normalize(pc);
    if (norm2(unitPc) > 0.5) {
      components.push(unitPc);
    }
  }

  // Precompute baseline & damaged reference reconstruction errors per class
  const baseErrors = new Array<number>(sprites.length);
  const maxRefErrors = new Array<number>(sprites.length);

  for (let c = 0; c < sprites.length; c++) {
    const cleanFeat = extractFeatures(sprites[c].grid);
    const cleanCentered = new Float64Array(FEATURE_DIM);
    for (let d = 0; d < FEATURE_DIM; d++) {
      cleanCentered[d] = cleanFeat[d] - meanX[d];
    }
    const baseErr = computeReconstructionError(cleanCentered, components);
    baseErrors[c] = baseErr;

    // Reference error after removing 5 well-spaced foreground pixels
    const damaged = sprites[c].grid.slice();
    const fgIndices: number[] = [];
    for (let i = 0; i < CELL_COUNT; i++) {
      if (damaged[i] !== 0) fgIndices.push(i);
    }
    const step = Math.max(1, Math.floor(fgIndices.length / 6));
    for (let s = 0; s < 5 && s * step < fgIndices.length; s++) {
      damaged[fgIndices[s * step]] = 0;
    }
    const dmgFeat = extractFeatures(damaged);
    const dmgCentered = new Float64Array(FEATURE_DIM);
    for (let d = 0; d < FEATURE_DIM; d++) {
      dmgCentered[d] = dmgFeat[d] - meanX[d];
    }
    const dmgErr = computeReconstructionError(dmgCentered, components);
    maxRefErrors[c] = Math.max(dmgErr, baseErr + 2.8);
  }

  return { components, baseErrors, maxRefErrors };
}

function computeReconstructionError(centered: Float64Array, components: Float64Array[]): number {
  const residual = centered.slice();
  for (let k = 0; k < components.length; k++) {
    const pc = components[k];
    const proj = dot(centered, pc);
    for (let d = 0; d < FEATURE_DIM; d++) {
      residual[d] -= proj * pc[d];
    }
  }
  return norm2(residual);
}

// ============================================================================
// PLS-DA via NIPALS Algorithm
// ============================================================================

function fitPlsDa(
  centeredX: Float64Array[],
  samples: TrainingSample[],
  nClasses: number,
  nComponents: number
): { weightsB: Float64Array[]; meanY: Float64Array } {
  const n = centeredX.length;
  const meanY = new Float64Array(nClasses);

  // Build centered one-hot Y (n x nClasses)
  const yRes: Float64Array[] = new Array(n);
  for (let i = 0; i < n; i++) {
    meanY[samples[i].classIndex] += 1;
  }
  for (let c = 0; c < nClasses; c++) {
    meanY[c] /= Math.max(n, 1);
  }
  for (let i = 0; i < n; i++) {
    const row = new Float64Array(nClasses);
    for (let c = 0; c < nClasses; c++) {
      row[c] = (samples[i].classIndex === c ? 1 : 0) - meanY[c];
    }
    yRes[i] = row;
  }

  // Deep copy X for deflation
  const xRes: Float64Array[] = centeredX.map((row) => row.slice());

  const W: Float64Array[] = []; // A x D
  const P: Float64Array[] = []; // A x D
  const Q: Float64Array[] = []; // A x C

  for (let a = 0; a < nComponents; a++) {
    // Initialize u as column of Y with largest variance
    let bestCol = 0;
    let bestNorm = -1;
    for (let c = 0; c < nClasses; c++) {
      let colNorm = 0;
      for (let i = 0; i < n; i++) {
        colNorm += yRes[i][c] * yRes[i][c];
      }
      if (colNorm > bestNorm) {
        bestNorm = colNorm;
        bestCol = c;
      }
    }
    if (bestNorm < EPS) break;

    let u = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      u[i] = yRes[i][bestCol];
    }

    let w = new Float64Array(FEATURE_DIM);
    let t = new Float64Array(n);
    let q = new Float64Array(nClasses);

    for (let iter = 0; iter < 30; iter++) {
      // w = normalize(X^T * u)
      w.fill(0);
      for (let i = 0; i < n; i++) {
        const ui = u[i];
        const xi = xRes[i];
        for (let d = 0; d < FEATURE_DIM; d++) {
          w[d] += ui * xi[d];
        }
      }
      w = normalize(w);

      // t = X * w
      for (let i = 0; i < n; i++) {
        t[i] = dot(xRes[i], w);
      }
      const tt = dot(t, t);
      if (tt < EPS) break;

      // q = (Y^T * t) / (t^T * t)
      q.fill(0);
      const invTt = 1 / tt;
      for (let i = 0; i < n; i++) {
        const ti = t[i] * invTt;
        const yi = yRes[i];
        for (let c = 0; c < nClasses; c++) {
          q[c] += ti * yi[c];
        }
      }

      const qq = dot(q, q);
      if (qq < EPS) break;

      // u_new = (Y * q) / (q^T * q)
      const uNew = new Float64Array(n);
      const invQq = 1 / qq;
      let diff = 0;
      for (let i = 0; i < n; i++) {
        const val = dot(yRes[i], q) * invQq;
        uNew[i] = val;
        const delta = val - u[i];
        diff += delta * delta;
      }
      u = uNew;
      if (diff < 1e-10) break;
    }

    const tt = dot(t, t);
    if (tt < EPS) break;
    const invTt = 1 / tt;

    // p = (X^T * t) / (t^T * t)
    const p = new Float64Array(FEATURE_DIM);
    for (let i = 0; i < n; i++) {
      const ti = t[i] * invTt;
      const xi = xRes[i];
      for (let d = 0; d < FEATURE_DIM; d++) {
        p[d] += ti * xi[d];
      }
    }

    // Deflate X and Y
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      const xi = xRes[i];
      for (let d = 0; d < FEATURE_DIM; d++) {
        xi[d] -= ti * p[d];
      }
      const yi = yRes[i];
      for (let c = 0; c < nClasses; c++) {
        yi[c] -= ti * q[c];
      }
    }

    W.push(w);
    P.push(p);
    Q.push(q);
  }

  const aCount = W.length;
  // Compute B = W * (P^T * W)^{-1} * Q^T  (stored as weightsB[class][feature])
  const ptW: Float64Array[] = new Array(aCount);
  for (let i = 0; i < aCount; i++) {
    ptW[i] = new Float64Array(aCount);
    for (let j = 0; j < aCount; j++) {
      ptW[i][j] = dot(P[i], W[j]);
    }
  }

  const invPtW = invertSmallMatrix(ptW, 1e-5);

  // M = invPtW * Q^T  (aCount x nClasses)
  const M: Float64Array[] = new Array(aCount);
  for (let i = 0; i < aCount; i++) {
    M[i] = new Float64Array(nClasses);
    for (let c = 0; c < nClasses; c++) {
      let sum = 0;
      for (let j = 0; j < aCount; j++) {
        sum += invPtW[i][j] * Q[j][c];
      }
      M[i][c] = sum;
    }
  }

  const weightsB: Float64Array[] = new Array(nClasses);
  for (let c = 0; c < nClasses; c++) {
    const bc = new Float64Array(FEATURE_DIM);
    for (let a = 0; a < aCount; a++) {
      const mac = M[a][c];
      const wa = W[a];
      for (let d = 0; d < FEATURE_DIM; d++) {
        bc[d] += wa[d] * mac;
      }
    }
    weightsB[c] = bc;
  }

  return { weightsB, meanY };
}

// ============================================================================
// Weak-Point Sensitivity & Thermal Scope Map Calculation
// ============================================================================

function computeWeakPointMaps(
  sprites: SpriteTemplate[],
  meanX: Float64Array,
  weightsB: Float64Array[],
  meanY: Float64Array
): { thermalMaps: Float64Array[]; rawDropMaps: Float64Array[] } {
  const thermalMaps: Float64Array[] = new Array(sprites.length);
  const rawDropMaps: Float64Array[] = new Array(sprites.length);

  for (let c = 0; c < sprites.length; c++) {
    const baseGrid = sprites[c].grid;
    const baseFeat = extractFeatures(baseGrid);
    const bc = weightsB[c];

    const baseCentered = new Float64Array(FEATURE_DIM);
    for (let d = 0; d < FEATURE_DIM; d++) {
      baseCentered[d] = baseFeat[d] - meanX[d];
    }
    const baseScore = meanY[c] + dot(baseCentered, bc);

    const rawDrops = new Float64Array(CELL_COUNT);
    const combined = new Float64Array(CELL_COUNT);

    for (let p = 0; p < CELL_COUNT; p++) {
      if (baseGrid[p] === 0) {
        // Background pixels have negligible direct weak-point weight
        const bgWeight =
          (Math.abs(bc[SILHOUETTE_OFFSET + p]) + Math.abs(bc[EDGE_OFFSET + p])) * 0.04;
        rawDrops[p] = 0;
        combined[p] = bgWeight;
        continue;
      }

      // Exact single-pixel leave-one-out PLS-DA score drop (includes 4-neighbor edge disruption)
      const testGrid = baseGrid.slice();
      testGrid[p] = 0;
      const testFeat = extractFeatures(testGrid);
      let deltaScore = 0;
      for (let d = 0; d < FEATURE_DIM; d++) {
        deltaScore += (testFeat[d] - baseFeat[d]) * bc[d];
      }
      const drop = Math.max(0, -deltaScore);
      rawDrops[p] = drop;

      // Direct PLS weight magnitude at pixel p (silhouette + edge + RGB)
      const directW =
        Math.abs(bc[SILHOUETTE_OFFSET + p]) +
        Math.abs(bc[EDGE_OFFSET + p]) +
        (Math.abs(bc[RGB_OFFSET + p * 3]) +
          Math.abs(bc[RGB_OFFSET + p * 3 + 1]) +
          Math.abs(bc[RGB_OFFSET + p * 3 + 2])) /
          3;

      // Combine leave-one-out PLS drop with direct PLS weight magnitude
      combined[p] = drop * 6.0 + directW * 0.55;
    }

    // Normalize foreground scores cleanly to [0..1] while capping background pixels low (< 0.08)
    let maxFg = EPS;
    let minFg = Infinity;
    for (let p = 0; p < CELL_COUNT; p++) {
      if (baseGrid[p] !== 0) {
        if (combined[p] > maxFg) maxFg = combined[p];
        if (combined[p] < minFg) minFg = combined[p];
      }
    }
    if (!Number.isFinite(minFg)) minFg = 0;
    const span = Math.max(maxFg - minFg, EPS);

    const thermal = new Float64Array(CELL_COUNT);
    for (let p = 0; p < CELL_COUNT; p++) {
      if (baseGrid[p] === 0) {
        thermal[p] = clamp(combined[p] / (maxFg * 4 + EPS), 0, 0.06);
      } else {
        // Stretch foreground weak-point distribution so distinct hotspots shine clearly
        const norm = clamp((combined[p] - minFg) / span, 0, 1);
        thermal[p] = clamp(0.18 + 0.82 * Math.pow(norm, 0.9), 0, 1);
      }
    }

    // Sanity check: keep baseScore referenced cleanly
    if (!Number.isFinite(baseScore)) {
      thermal.fill(0);
    }

    thermalMaps[c] = thermal;
    rawDropMaps[c] = rawDrops;
  }

  return { thermalMaps, rawDropMaps };
}

// Singleton accessor for fast reuse across screens
let cachedModel: PixelSniperModel | null = null;

export function getOrCreateModel(): PixelSniperModel {
  if (!cachedModel) {
    cachedModel = new PixelSniperModel(SPRITES);
  }
  return cachedModel;
}
