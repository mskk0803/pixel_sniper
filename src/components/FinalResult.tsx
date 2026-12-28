import { PALETTE_BY_ID } from '../data/sprites.ts';
import { GRID_SIZE } from '../types/game.ts';
import type { OverallRank, StageResultRecord } from '../types/game.ts';
import styles from './FinalResult.module.css';

interface FinalResultProps {
  results: StageResultRecord[];
  totalScore: number;
  overallRank: OverallRank;
  onRetry: () => void;
  onBackToTitle: () => void;
}

function ThumbnailSvg({ grid, shotIndices }: { grid: number[]; shotIndices: number[] }) {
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

function buildXShareUrl(
  results: StageResultRecord[],
  totalScore: number,
  overallRank: OverallRank
): string {
  const totalShots = results.reduce((sum, r) => sum + r.shotsUsed, 0);
  const koCount = results.filter((r) => r.isKO).length;

  // Pick best highlight: prefer a BUG BONUS misclassification with fewest shots
  const bugStages = results
    .filter((r) => r.isKO && r.score.misclassifiedAs)
    .sort((a, b) => a.shotsUsed - b.shotsUsed);
  const bestKoStages = results.filter((r) => r.isKO).sort((a, b) => a.shotsUsed - b.shotsUsed);

  let highlightLine = '';
  if (bugStages.length > 0) {
    const h = bugStages[0];
    highlightLine = `（${h.sprite.name}を${h.shotsUsed}発で「${h.score.misclassifiedAs!.name}」に誤認させた！）`;
  } else if (bestKoStages.length > 0) {
    const h = bestKoStages[0];
    highlightLine = `（${h.sprite.name}を${h.shotsUsed}発でAI撃破！）`;
  } else {
    highlightLine = '（鉄壁の数理AIに挑んだ！）';
  }

  const appUrl =
    typeof window !== 'undefined' && window.location.href.startsWith('http')
      ? window.location.origin + window.location.pathname
      : '';

  const lines = [
    '【PIXEL SNIPER】スコアアタック結果🎯',
    `総合スコア：${totalScore.toLocaleString()} pt（ランク：${overallRank}）`,
    `全${results.length}問中${koCount}問を合計${totalShots}発でAI撃破！`,
    highlightLine,
    '#PIXELSNIPER',
    ...(appUrl ? [appUrl] : []),
  ];

  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function FinalResult({
  results,
  totalScore,
  overallRank,
  onRetry,
  onBackToTitle,
}: FinalResultProps) {
  const totalShots = results.reduce((sum, r) => sum + r.shotsUsed, 0);
  const koCount = results.filter((r) => r.isKO).length;
  const bugCount = results.filter((r) => r.isKO && r.score.misclassifiedAs).length;
  const shareUrl = buildXShareUrl(results, totalScore, overallRank);

  const rankClass =
    overallRank === 'S'
      ? styles.rankS
      : overallRank === 'A'
        ? styles.rankA
        : overallRank === 'B'
          ? styles.rankB
          : styles.rankC;

  return (
    <main className={styles.wrapper}>
      <section className={`pop-card ${styles.card}`}>
        <div className={styles.topBanner}>
          <div>
            <div className={styles.eyebrow}>SCORE ATTACK COMPLETE</div>
            <h1 className={styles.heading}>最終リザルト</h1>
          </div>

          <div className={styles.rankBox}>
            <div className={styles.scoreBlock}>
              <div className={styles.scoreLabel}>TOTAL SCORE</div>
              <div className={styles.totalScore}>{totalScore.toLocaleString()} pt</div>
            </div>
            <div className={`${styles.rankStamp} ${rankClass}`} aria-label={`総合ランク ${overallRank}`}>
              {overallRank}
            </div>
          </div>
        </div>

        <div className={styles.statsRow}>
          <div className={styles.statTile}>
            <div className={styles.statLabel}>AI 撃破数 (KO)</div>
            <div className={styles.statValue}>
              {koCount} / {results.length}
            </div>
          </div>
          <div className={styles.statTile}>
            <div className={styles.statLabel}>総使用弾数</div>
            <div className={styles.statValue}>{totalShots} 発</div>
          </div>
          <div className={styles.statTile}>
            <div className={styles.statLabel}>誤認バグ誘発</div>
            <div className={styles.statValue}>{bugCount} 回</div>
          </div>
        </div>

        <h2 className={styles.galleryTitle}>🎯 狙撃ギャラリー（全{results.length}問）</h2>
        <div className={styles.galleryGrid}>
          {results.map((item) => (
            <div key={`${item.stageNumber}-${item.sprite.id}`} className={styles.thumbCard}>
              <div className={styles.thumbHeader}>
                <span>
                  {item.sprite.emoji} {item.sprite.name}
                </span>
                <span
                  className={styles.thumbRank}
                  style={{
                    backgroundColor:
                      item.rank === 'S'
                        ? '#ffd43b'
                        : item.rank === 'A'
                          ? '#ff3b5c'
                          : item.rank === 'B'
                            ? '#3b82f6'
                            : '#cbd5e1',
                    color: item.rank === 'A' || item.rank === 'B' ? '#ffffff' : '#141926',
                  }}
                >
                  {item.rank}
                </span>
              </div>
              <div className={styles.thumbCanvas}>
                <ThumbnailSvg grid={item.finalGrid} shotIndices={item.shotIndices} />
              </div>
              <div className={styles.thumbMeta}>
                {item.shotsUsed}発 / +{item.score.total.toLocaleString()}pt
              </div>
              {item.score.misclassifiedAs && (
                <div className={styles.thumbBug}>
                  → {item.score.misclassifiedAs.emoji} {item.score.misclassifiedAs.name}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className={styles.actions}>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`pop-btn pop-btn-dark ${styles.shareBtn}`}
          >
            𝕏 で結果をシェア
          </a>
          <button
            type="button"
            className={`pop-btn pop-btn-primary ${styles.retryBtn}`}
            onClick={onRetry}
          >
            🎯 もう一度挑戦
          </button>
          <button type="button" className="pop-btn pop-btn-secondary" onClick={onBackToTitle}>
            タイトルへ
          </button>
        </div>
      </section>
    </main>
  );
}
