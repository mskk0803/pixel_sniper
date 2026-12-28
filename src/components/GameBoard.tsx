import { useEffect, useState } from 'react';
import { PALETTE_BY_ID } from '../data/sprites.ts';
import { GRID_SIZE } from '../types/game.ts';
import type { HitQuality, ShotRecord } from '../types/game.ts';
import styles from './GameBoard.module.css';

interface GameBoardProps {
  grid: number[];
  shotIndices: number[];
  thermalMap: Float64Array;
  thermalEnabled: boolean;
  disabled: boolean;
  lastShot: ShotRecord | null;
  onShoot: (cellIndex: number) => void;
}

interface ActiveImpact {
  id: number;
  row: number;
  col: number;
  damage: number;
  quality: HitQuality;
}

function getThermalColor(score: number): string {
  if (score <= 0.1) return 'rgba(30, 64, 175, 0.16)';
  if (score < 0.45) {
    const t = (score - 0.1) / 0.35;
    return `rgba(34, 211, 238, ${(0.22 + t * 0.25).toFixed(2)})`;
  }
  if (score < 0.72) {
    const t = (score - 0.45) / 0.27;
    return `rgba(255, 212, 59, ${(0.42 + t * 0.28).toFixed(2)})`;
  }
  const t = Math.min(1, (score - 0.72) / 0.28);
  return `rgba(255, ${Math.round(92 - t * 65)}, ${Math.round(52 + t * 40)}, ${(0.64 + t * 0.24).toFixed(2)})`;
}

function formatPopupText(damage: number, quality: HitQuality): string {
  const rounded = Math.max(0.1, damage).toFixed(1);
  if (quality === 'CRITICAL') return `-${rounded}% CRITICAL!!`;
  if (quality === 'HIT') return `-${rounded}% HIT!`;
  return `-${rounded}% GRAZE...`;
}

export function GameBoard({
  grid,
  shotIndices,
  thermalMap,
  thermalEnabled,
  disabled,
  lastShot,
  onShoot,
}: GameBoardProps) {
  const [hoverCell, setHoverCell] = useState<{ row: number; col: number } | null>(null);
  const [impacts, setImpacts] = useState<ActiveImpact[]>([]);
  const [shaking, setShaking] = useState(false);

  const shotSet = new Set(shotIndices);

  useEffect(() => {
    if (!lastShot) return;

    const newImpact: ActiveImpact = {
      id: lastShot.id,
      row: lastShot.row,
      col: lastShot.col,
      damage: lastShot.damage,
      quality: lastShot.quality,
    };

    setImpacts((prev) => [...prev.slice(-3), newImpact]);

    if (lastShot.quality === 'CRITICAL') {
      setShaking(false);
      const raf = requestAnimationFrame(() => setShaking(true));
      const shakeTimer = window.setTimeout(() => setShaking(false), 360);
      const cleanupTimer = window.setTimeout(() => {
        setImpacts((prev) => prev.filter((item) => item.id !== newImpact.id));
      }, 980);
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(shakeTimer);
        window.clearTimeout(cleanupTimer);
      };
    }

    const cleanupTimer = window.setTimeout(() => {
      setImpacts((prev) => prev.filter((item) => item.id !== newImpact.id));
    }, 980);
    return () => window.clearTimeout(cleanupTimer);
  }, [lastShot]);

  return (
    <section className={`pop-card ${styles.boardShell}`} aria-label="16x16 狙撃キャンバス">
      <div className={styles.boardHeader}>
        <div className={styles.scopeLabel}>
          <span className={styles.liveDot} />
          <span>SNIPER SCOPE // 16×16</span>
        </div>
        <div className={styles.coordReadout}>
          {hoverCell
            ? `X:${String(hoverCell.col + 1).padStart(2, '0')}  Y:${String(hoverCell.row + 1).padStart(2, '0')}`
            : 'AIM TARGET'}
        </div>
      </div>

      {thermalEnabled && (
        <div className={styles.thermalBanner}>
          <span>THERMAL SCAN ACTIVE — PLS重み急所表示中</span>
          <span>SCORE ×0.5</span>
        </div>
      )}

      <div
        className={`${styles.canvasFrame} ${shaking ? styles.shaking : ''}`}
        onMouseLeave={() => setHoverCell(null)}
      >
        <div className={styles.pixelGrid}>
          {grid.map((paletteId, idx) => {
            const row = Math.floor(idx / GRID_SIZE);
            const col = idx % GRID_SIZE;
            const isShot = shotSet.has(idx);
            const color = PALETTE_BY_ID[paletteId]?.hex ?? '#FFFFFF';
            const heat = thermalMap[idx] ?? 0;
            const isHotspot = thermalEnabled && !isShot && heat >= 0.78;

            return (
              <button
                key={idx}
                type="button"
                className={`${styles.cell} ${isShot ? styles.cellShot : ''} ${
                  disabled ? styles.cellDisabled : ''
                }`}
                style={{ backgroundColor: color }}
                disabled={disabled || isShot}
                aria-label={`行${row + 1} 列${col + 1}${isShot ? ' 狙撃済み' : ''}`}
                onMouseEnter={() => setHoverCell({ row, col })}
                onFocus={() => setHoverCell({ row, col })}
                onClick={() => {
                  if (!disabled && !isShot) {
                    onShoot(idx);
                  }
                }}
              >
                {thermalEnabled && !isShot && (
                  <span
                    className={`${styles.thermalLayer} ${
                      isHotspot ? styles.thermalHotspotPulse : ''
                    }`}
                    style={{ backgroundColor: getThermalColor(heat) }}
                  />
                )}

                {isShot && (
                  <span className={styles.bulletHole} aria-hidden="true">
                    <svg viewBox="0 0 24 24" className={styles.bulletHoleSvg}>
                      <circle cx="12" cy="12" r="7.5" fill="rgba(20, 25, 38, 0.14)" />
                      <path
                        d="M12 2.5 L12 7 M12 17 L12 21.5 M2.5 12 L7 12 M17 12 L21.5 12 M5.2 5.2 L8.4 8.4 M15.6 15.6 L18.8 18.8 M18.8 5.2 L15.6 8.4 M8.4 15.6 L5.2 18.8"
                        stroke="#334155"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <circle cx="12" cy="12" r="4.2" fill="#141926" />
                      <circle cx="11" cy="11" r="1.3" fill="#475569" />
                    </svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tactical crosshair & row/col guides */}
        {hoverCell && !disabled && (
          <>
            <div
              className={styles.guideRow}
              style={{ top: `${(hoverCell.row / GRID_SIZE) * 100}%` }}
            />
            <div
              className={styles.guideCol}
              style={{ left: `${(hoverCell.col / GRID_SIZE) * 100}%` }}
            />
            <div
              className={styles.reticleBox}
              style={{
                top: `${(hoverCell.row / GRID_SIZE) * 100}%`,
                left: `${(hoverCell.col / GRID_SIZE) * 100}%`,
              }}
            />
          </>
        )}

        {/* Muzzle flash, shockwave, and damage popups */}
        <div className={styles.fxLayer} aria-live="polite">
          {impacts.map((fx) => {
            const leftPct = ((fx.col + 0.5) / GRID_SIZE) * 100;
            const topPct = ((fx.row + 0.5) / GRID_SIZE) * 100;
            const clampedPopupLeft = Math.min(80, Math.max(20, leftPct));
            const clampedPopupTop = Math.max(18, topPct);

            return (
              <div key={fx.id}>
                <div
                  className={styles.muzzleFlash}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                />
                <div
                  className={`${styles.shockwave} ${
                    fx.quality === 'CRITICAL'
                      ? styles.shockwaveCritical
                      : fx.quality === 'HIT'
                        ? styles.shockwaveHit
                        : styles.shockwaveGraze
                  }`}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                />
                <div
                  className={`${styles.damagePopup} ${
                    fx.quality === 'CRITICAL'
                      ? styles.popupCritical
                      : fx.quality === 'HIT'
                        ? styles.popupHit
                        : styles.popupGraze
                  }`}
                  style={{ left: `${clampedPopupLeft}%`, top: `${clampedPopupTop}%` }}
                >
                  {formatPopupText(fx.damage, fx.quality)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.boardFooter}>
        <span>クリック一発でピクセル破壊（同マス再狙撃不可）</span>
        {thermalEnabled && (
          <span className={styles.thermalLegend}>
            <span>弱</span>
            <span className={styles.legendBar} />
            <span>急所</span>
          </span>
        )}
      </div>
    </section>
  );
}
