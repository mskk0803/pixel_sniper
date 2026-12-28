import { SPRITES } from '../src/data/sprites.ts';
import { PixelSniperModel } from '../src/engine/model.ts';
import { CELL_COUNT, GRID_SIZE } from '../src/types/game.ts';

const model = new PixelSniperModel(SPRITES);
console.log(`Model trained in ${model.trainingTimeMs} ms`);
console.log('------------------------------------------------------------------');

let allPassed = true;

for (const sprite of SPRITES) {
  const cleanResult = model.infer(sprite.grid, sprite.id, []);
  const thermal = model.getThermalMap(sprite.id);

  // Rank foreground pixels by thermal score descending
  const fgPixels: Array<{ idx: number; score: number }> = [];
  const bgPixels: number[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    if (sprite.grid[i] !== 0) {
      fgPixels.push({ idx: i, score: thermal[i] });
    } else {
      bgPixels.push(i);
    }
  }
  fgPixels.sort((a, b) => b.score - a.score);

  // Simulate shooting top 3 weak points sequentially
  const grid = sprite.grid.slice();
  const shots: number[] = [];
  const drops: number[] = [];
  let prevConf = cleanResult.targetConfidence;
  let shotsToKO = -1;
  let misclassified = '';

  for (let s = 0; s < 3; s++) {
    const targetPixel = fgPixels[s].idx;
    grid[targetPixel] = 0;
    shots.push(targetPixel);
    const res = model.infer(grid, sprite.id, shots);
    const drop = prevConf - res.targetConfidence;
    drops.push(drop);
    prevConf = res.targetConfidence;
    if (shotsToKO === -1 && res.targetConfidence < 50) {
      shotsToKO = s + 1;
      if (res.topClass.classId !== sprite.id) {
        misclassified = res.topClass.name;
      }
    }
  }

  // Simulate shooting 1 background pixel
  const bgGrid = sprite.grid.slice();
  const bgIdx = bgPixels[0];
  bgGrid[bgIdx] = 0;
  const bgRes = model.infer(bgGrid, sprite.id, [bgIdx]);
  const bgDrop = cleanResult.targetConfidence - bgRes.targetConfidence;

  // Simulate shooting 5 background pixels
  const bg5Grid = sprite.grid.slice();
  const bg5Shots = bgPixels.slice(0, 5);
  for (const idx of bg5Shots) bg5Grid[idx] = 0;
  const bg5Res = model.infer(bg5Grid, sprite.id, bg5Shots);

  const cleanOk = cleanResult.topClass.classId === sprite.id && cleanResult.targetConfidence >= 90;
  const koOk = shotsToKO >= 1 && shotsToKO <= 3;
  const bgOk = bgDrop < 6 && bg5Res.targetConfidence >= 50;

  if (!cleanOk || !koOk || !bgOk) {
    allPassed = false;
  }

  const topCoords = fgPixels
    .slice(0, 3)
    .map((p) => `(${Math.floor(p.idx / GRID_SIZE)},${p.idx % GRID_SIZE})`)
    .join(' ');

  console.log(
    `${sprite.emoji} ${sprite.name.padEnd(5, '　')} | Clean: ${cleanResult.targetConfidence.toFixed(
      1
    )}% (Top: ${cleanResult.topClass.name}) | Top3 drops: [${drops
      .map((d) => `-${d.toFixed(1)}%`)
      .join(', ')}] | KO@${shotsToKO} ${
      misclassified ? `-> BUG:${misclassified}` : ''
    } | BG1: -${bgDrop.toFixed(1)}% | BG5: ${bg5Res.targetConfidence.toFixed(
      1
    )}% | Hotspots: ${topCoords}`
  );
}

console.log('------------------------------------------------------------------');
console.log(allPassed ? 'ALL CHECKS PASSED!' : 'SOME CHECKS FAILED!');
if (!allPassed) process.exit(1);
