import { useEffect, useState } from 'react';
import { KO_THRESHOLD, MAX_AMMO } from '../types/game.ts';
import type { InferenceResult, ShotRecord, SpriteTemplate } from '../types/game.ts';
import styles from './StatusPanel.module.css';

interface StatusPanelProps {
  sprite: SpriteTemplate;
  inference: InferenceResult;
  ammoLeft: number;
  shots: ShotRecord[];
}

function getHpBarColor(confidence: number): string {
  if (confidence < KO_THRESHOLD) return '#ff3b5c';
  if (confidence < 72) return '#ff8a2b';
  return '#1fd18b';
}

export function StatusPanel({ sprite, inference, ammoLeft, shots }: StatusPanelProps) {
  const [delayedConfidence, setDelayedConfidence] = useState(inference.targetConfidence);

  // Classic fighting-game delayed yellow damage trail
  useEffect(() => {
    if (inference.targetConfidence > delayedConfidence) {
      // Stage reset: snap immediately
      setDelayedConfidence(inference.targetConfidence);
      return;
    }

    const timer = window.setTimeout(() => {
      setDelayedConfidence(inference.targetConfidence);
    }, 240);

    return () => window.clearTimeout(timer);
  }, [inference.targetConfidence, delayedConfidence]);

  const top3 = inference.probabilities.slice(0, 3);
  const hpColor = getHpBarColor(inference.targetConfidence);
  const isDanger = inference.targetConfidence < KO_THRESHOLD;

  return (
    <aside className={styles.panel} aria-label="AI解析ステータス">
      {/* Target Identity */}
      <div className={`pop-card ${styles.card}`}>
        <div className={styles.targetRow}>
          <div className={styles.targetEmoji} aria-hidden="true">
            {sprite.emoji}
          </div>
          <div className={styles.targetMeta}>
            <div className={styles.targetEyebrow}>TARGET CLASS</div>
            <h2 className={styles.targetName}>{sprite.name}</h2>
            <p className={styles.targetTagline}>{sprite.tagline}</p>
          </div>
        </div>
      </div>

      {/* AI Confidence Delayed HP Bar + Ammo */}
      <div className={`pop-card ${styles.card}`}>
        <div className={styles.hpHeader}>
          <span className={styles.sectionTitle}>AI 確信度 (HP)</span>
          <span className={`${styles.hpValue} ${isDanger ? styles.hpDanger : ''}`}>
            {inference.targetConfidence.toFixed(1)}%
          </span>
        </div>

        <div
          className={styles.hpBarTrack}
          role="progressbar"
          aria-valuenow={Math.round(inference.targetConfidence)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="AI確信度"
        >
          <div
            className={styles.hpDelayed}
            style={{ width: `${Math.max(0, Math.min(100, delayedConfidence))}%` }}
          />
          <div
            className={styles.hpCurrent}
            style={{
              width: `${Math.max(0, Math.min(100, inference.targetConfidence))}%`,
              backgroundColor: hpColor,
            }}
          />
          <div className={styles.koMarker} title="KOライン (50%)" />
        </div>

        <div className={styles.koMarkerLabel}>
          <span>0%</span>
          <span className={styles.koPill}>50%未満で KO!!</span>
          <span>100%</span>
        </div>

        <div className={styles.ammoRow}>
          <span className={styles.sectionTitle}>残弾 AMMO</span>
          <div className={styles.bullets} aria-label={`残り${ammoLeft}発`}>
            {Array.from({ length: MAX_AMMO }).map((_, idx) => {
              const loaded = idx < ammoLeft;
              return (
                <span
                  key={idx}
                  className={`${styles.bullet} ${!loaded ? styles.bulletSpent : ''}`}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 20 34" width="20" height="32">
                    <path
                      d="M10 2 C14 2 16 8 16 13 L16 29 L4 29 L4 13 C4 8 6 2 10 2 Z"
                      fill={loaded ? '#ffca28' : '#cbd5e1'}
                      stroke="#141926"
                      strokeWidth="2"
                    />
                    <rect
                      x="3"
                      y="27"
                      width="14"
                      height="5"
                      rx="1"
                      fill={loaded ? '#ff8a2b' : '#94a3b8'}
                      stroke="#141926"
                      strokeWidth="2"
                    />
                  </svg>
                </span>
              );
            })}
          </div>
          <span className={styles.ammoCount}>
            {ammoLeft}/{MAX_AMMO}
          </span>
        </div>

        {shots.length > 0 && (
          <div className={styles.shotLog}>
            {shots.map((shot, i) => (
              <span
                key={shot.id}
                className={`${styles.shotChip} ${
                  shot.quality === 'CRITICAL'
                    ? styles.chipCritical
                    : shot.quality === 'HIT'
                      ? styles.chipHit
                      : styles.chipGraze
                }`}
              >
                #{i + 1} -{shot.damage.toFixed(1)}%
              </span>
            ))}
          </div>
        )}
      </div>

      {/* AI TOP 3 Predictions */}
      <div className={`pop-card ${styles.card}`}>
        <div className={styles.sectionTitle}>AI 予測ランキング (PLS-DA TOP 3)</div>
        <div className={styles.predList}>
          {top3.map((item, rankIdx) => {
            const isTarget = item.classId === sprite.id;
            const isMisclassifiedTop = rankIdx === 0 && !isTarget;
            return (
              <div key={item.classId} className={styles.predItem}>
                <div className={styles.predTop}>
                  <span className={styles.predName}>
                    <span>{rankIdx + 1}.</span>
                    <span>{item.emoji}</span>
                    <span>{item.name}</span>
                    {isMisclassifiedTop && <span className={styles.bugBadge}>BUG!!</span>}
                  </span>
                  <span className={styles.predPct}>{item.probability.toFixed(1)}%</span>
                </div>
                <div className={styles.predTrack}>
                  <div
                    className={styles.predFill}
                    style={{
                      width: `${Math.max(2, item.probability)}%`,
                      backgroundColor: isTarget
                        ? '#ff3b5c'
                        : isMisclassifiedTop
                          ? '#7c4dff'
                          : '#3b82f6',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PCA Destruction Meter */}
      <div className={`pop-card ${styles.card}`}>
        <div className={styles.pcaHeader}>
          <span className={styles.sectionTitle}>PCA 破壊度メーター</span>
          <span className={styles.pcaPct}>{Math.round(inference.pcaDestruction)}%</span>
        </div>
        <div className={styles.pcaTrack}>
          <div
            className={styles.pcaFill}
            style={{ width: `${Math.max(0, Math.min(100, inference.pcaDestruction))}%` }}
          />
        </div>
        <p className={styles.pcaSub}>主成分空間からの逸脱（PCA再構成誤差）をリアルタイム計測</p>
      </div>
    </aside>
  );
}
