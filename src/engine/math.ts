export const EPS = 1e-10;

export function safeNumber(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  const safe = safeNumber(value, min);
  if (safe < min) return min;
  if (safe > max) return max;
  return safe;
}

export function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return safeNumber(sum, 0);
}

export function norm2(v: Float64Array): number {
  const sq = dot(v, v);
  return sq > 0 ? Math.sqrt(sq) : 0;
}

export function normalize(v: Float64Array): Float64Array {
  const n = norm2(v);
  const out = new Float64Array(v.length);
  if (n < EPS) return out;
  const inv = 1 / n;
  for (let i = 0; i < v.length; i++) {
    out[i] = v[i] * inv;
  }
  return out;
}

/**
 * Numerically stable Softmax with temperature and zero-division / NaN guards.
 * Returns probabilities summing to 1.0.
 */
export function softmax(scores: number[], temperature = 1.0): number[] {
  const n = scores.length;
  if (n === 0) return [];
  const temp = Math.max(safeNumber(temperature, 1.0), EPS);

  let maxVal = -Infinity;
  const scaled = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const val = safeNumber(scores[i], 0) / temp;
    scaled[i] = val;
    if (val > maxVal) maxVal = val;
  }

  let sumExp = 0;
  const exps = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const shifted = clamp(scaled[i] - maxVal, -700, 0);
    const e = Math.exp(shifted);
    exps[i] = e;
    sumExp += e;
  }

  if (sumExp < EPS || !Number.isFinite(sumExp)) {
    const uniform = 1 / n;
    return new Array<number>(n).fill(uniform);
  }

  return exps.map((e) => safeNumber(e / sumExp, 1 / n));
}

/**
 * Invert a small square matrix A (k x k) with tiny ridge regularization for numerical safety.
 * Uses Gauss-Jordan elimination with partial pivoting.
 */
export function invertSmallMatrix(matrix: Float64Array[], ridge = 1e-6): Float64Array[] {
  const k = matrix.length;
  const aug: Float64Array[] = new Array(k);
  for (let i = 0; i < k; i++) {
    const row = new Float64Array(2 * k);
    for (let j = 0; j < k; j++) {
      row[j] = safeNumber(matrix[i][j], 0) + (i === j ? ridge : 0);
    }
    row[k + i] = 1;
    aug[i] = row;
  }

  for (let col = 0; col < k; col++) {
    // Partial pivot
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let r = col + 1; r < k; r++) {
      const absVal = Math.abs(aug[r][col]);
      if (absVal > maxAbs) {
        maxAbs = absVal;
        pivotRow = r;
      }
    }

    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const pivot = aug[col][col];
    const safePivot = Math.abs(pivot) < EPS ? (pivot >= 0 ? EPS : -EPS) : pivot;
    const invPivot = 1 / safePivot;
    for (let j = 0; j < 2 * k; j++) {
      aug[col][j] *= invPivot;
    }

    for (let r = 0; r < k; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (Math.abs(factor) < EPS) continue;
      for (let j = 0; j < 2 * k; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }

  const inv: Float64Array[] = new Array(k);
  for (let i = 0; i < k; i++) {
    inv[i] = aug[i].slice(k);
  }
  return inv;
}

/**
 * Deterministic PRNG (Mulberry32) so training & augmentation are 100% reproducible.
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
