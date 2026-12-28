import { SPRITES } from '../data/sprites.ts';
import type { RunMode } from '../types/game.ts';
import styles from './TitleScreen.module.css';

interface TitleScreenProps {
  isModelReady: boolean;
  trainingTimeMs: number | null;
  runMode: RunMode;
  onChangeMode: (mode: RunMode) => void;
  onStart: () => void;
}

export function TitleScreen({
  isModelReady,
  trainingTimeMs,
  runMode,
  onChangeMode,
  onStart,
}: TitleScreenProps) {
  return (
    <main className={styles.wrapper}>
      <section className={`pop-card ${styles.heroCard}`}>
        <div className={styles.badge}>🎯 PURE TS PCA × PLS-DA AI PUZZLE</div>

        <h1 className={styles.title}>
          PIXEL <span className={styles.titleAccent}>SNIPER</span>
        </h1>

        <p className={styles.subtitle}>
          クリック一発でドット絵の「AI急所ピクセル」を撃ち抜け！
          <br />
          5発以内にAIの確信度（HP）を50%未満へ叩き落とすスコアアタック。
        </p>

        <div className={styles.spriteParade} aria-label="登場お題一覧">
          {SPRITES.map((s) => (
            <span key={s.id} className={styles.spriteChip}>
              <span>{s.emoji}</span>
              <span>{s.name}</span>
            </span>
          ))}
        </div>

        <div className={styles.modeSelector} role="group" aria-label="ステージ数選択">
          <button
            type="button"
            className={`${styles.modeBtn} ${runMode === 5 ? styles.modeBtnActive : ''}`}
            onClick={() => onChangeMode(5)}
          >
            5問モード（標準）
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${runMode === 10 ? styles.modeBtnActive : ''}`}
            onClick={() => onChangeMode(10)}
          >
            全10問フルアタック
          </button>
        </div>

        <div className={styles.ctaArea}>
          <button
            type="button"
            className={`pop-btn pop-btn-primary ${styles.startBtn}`}
            disabled={!isModelReady}
            onClick={onStart}
          >
            {isModelReady ? '🎯 START SCORE ATTACK' : 'AIモデル学習中...'}
          </button>

          <div className={styles.engineStatus} aria-live="polite">
            {isModelReady ? (
              <>
                <span className={styles.readyDot} />
                <span>
                  PCA × PLS-DA READY（ブラウザ内学習完了：{trainingTimeMs ?? 0}ms / 外部API不使用）
                </span>
              </>
            ) : (
              <>
                <span className={styles.spinner} />
                <span>データ拡張・PCA / PLS-DA 学習中...</span>
              </>
            )}
          </div>
        </div>

        <div className={styles.rulesGrid}>
          <div className={styles.ruleBox}>
            <div className={styles.ruleTitle}>1. 急所を1クリック狙撃</div>
            <p className={styles.ruleDesc}>
              色選び不要。形や輪郭の急所を撃ち抜くとAI確信度がゴリッと激減！
            </p>
          </div>
          <div className={styles.ruleBox}>
            <div className={styles.ruleTitle}>2. 最小弾数 &amp; BUG BONUS</div>
            <p className={styles.ruleDesc}>
              残弾1発ごとに+500pt。別クラスへ誤認させるとさらに+300pt！
            </p>
          </div>
          <div className={styles.ruleBox}>
            <div className={styles.ruleTitle}>3. サーマルは諸刃の剣</div>
            <p className={styles.ruleDesc}>
              弱点スキャンでPLS重みを可視化できるが、使うと獲得スコアが0.5倍。
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
