import { PALETTE_BY_ID } from '../data/sprites.ts';
import { GRID_SIZE, MAX_AMMO } from '../types/game.ts';
import type { StageResultRecord } from '../types/game.ts';
import styles from './StageClearModal.module.css';

interface StageClearModalProps {
  result: StageResultRecord;
  isLastStage: boolean;
  onNext: () => void;
}

function MiniSpriteSvg({ grid, shotIndices = [] }: { grid: number[]; shotIndices?: number[] }) {
  const shotSet = new Set(shotIndices);
  return (
    <svg viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`} width="100%" height="100%" shapeRendering="crispEdges">
      <rect width={GRID_SIZE} height={GRID_SIZE} fill="#FFFFFF" />
      {grid.map((pid, idx) => {
        const r = Math.floor(idx / GRID_SIZE);
        const c = idx % GRID_SIZE;
        const fill = PALETTE_BY_ID[pid]?.hex ?? '#FFFFFF';
        return (
          <g key={idx}>
            {pid !== 0 && <rect x={c} y={r} width={1} height={1} fill={fill} />}
            {shotSet.has(idx) && (
              <>
                <circle cx={c + 0.5} cy={r + 0.5} r={0.34} fill="#141926" />
                <circle cx={c + 0.5} cy={r + 0.5} r={0.14} fill="#ff3b5c" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function StageClearModal({ result, isLastStage, onNext }: StageClearModalProps) {
  const { sprite, isKO, rank, shotsUsed, score, usedThermal } = result;
  const remainingAmmo = Math.max(0, MAX_AMMO - shotsUsed);

  const rankClass =
    rank === 'S'
      ? styles.rankS
      : rank === 'A'
        ? styles.rankA
        : rank === 'B'
          ? styles.rankB
          : styles.rankMISS;

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="stage-modal-title">
      <div className={`pop-card ${styles.modal}`}>
        <div className={styles.headerRow}>
          <div>
            <h2
              id="stage-modal-title"
              className={`${styles.statusTitle} ${isKO ? styles.statusKO : styles.statusMiss}`}
            >
              {isKO ? '💥 TARGET KO!!' : '🛡️ AI SURVIVED...'}
            </h2>
            <p className={styles.stageSub}>
              STAGE {result.stageNumber} — {sprite.emoji} {sprite.name}（{shotsUsed}発使用）
            </p>
          </div>
          <div className={`${styles.rankBadge} ${rankClass}`}>
            {rank === 'MISS' ? 'MISS' : `${rank} RANK`}
          </div>
        </div>

        {/* Before / After 16x16 Comparison */}
        <div className={styles.compareRow}>
          <div className={styles.compareCol}>
            <span className={styles.compareLabel}>BEFORE</span>
            <div className={styles.miniFrame}>
              <MiniSpriteSvg grid={result.originalGrid} />
            </div>
            <span className={styles.compareStat}>HP {result.initialConfidence.toFixed(1)}%</span>
          </div>

          <div className={styles.arrow} aria-hidden="true">
            →
          </div>

          <div className={styles.compareCol}>
            <span className={styles.compareLabel}>AFTER ({shotsUsed} SHOTS)</span>
            <div className={styles.miniFrame}>
              <MiniSpriteSvg grid={result.finalGrid} shotIndices={result.shotIndices} />
            </div>
            <span className={styles.compareStat}>HP {result.finalConfidence.toFixed(1)}%</span>
          </div>
        </div>

        {score.misclassifiedAs && (
          <div className={styles.bugCallout}>
            <span>⚡ BUG BONUS!!</span>
            <span>
              AIは「{score.misclassifiedAs.emoji} {score.misclassifiedAs.name}」と誤認！（+300 pt）
            </span>
          </div>
        )}

        {/* Score Breakdown */}
        <div className={styles.breakdown}>
          <div className={styles.lineItem}>
            <span>KO 基本点</span>
            <span>{score.koBase.toLocaleString()} pt</span>
          </div>
          <div className={styles.lineItem}>
            <span>残弾ボーナス（残 {remainingAmmo}発 × 500）</span>
            <span>+{score.ammoBonus.toLocaleString()} pt</span>
          </div>
          <div className={styles.lineItem}>
            <span>BUG BONUS（別クラス誤認）</span>
            <span>+{score.bugBonus.toLocaleString()} pt</span>
          </div>
          {usedThermal && (
            <div className={`${styles.lineItem} ${styles.linePenalty}`}>
              <span>サーマルスコープ使用ペナルティ</span>
              <span>× 0.5</span>
            </div>
          )}
          <div className={styles.lineTotal}>
            <span>STAGE SCORE</span>
            <span className={styles.totalPts}>+{score.total.toLocaleString()} pt</span>
          </div>
        </div>

        <button
          type="button"
          className={`pop-btn pop-btn-primary ${styles.nextBtn}`}
          onClick={onNext}
        >
          {isLastStage ? '🏆 最終リザルトを見る' : 'NEXT STAGE ▶'}
        </button>
      </div>
    </div>
  );
}
