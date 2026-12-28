import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from './audio/sound.ts';
import { FinalResult } from './components/FinalResult.tsx';
import { GameBoard } from './components/GameBoard.tsx';
import { StageClearModal } from './components/StageClearModal.tsx';
import { StatusPanel } from './components/StatusPanel.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';
import { SPRITES } from './data/sprites.ts';
import { getOrCreateModel, PixelSniperModel } from './engine/model.ts';
import { GRID_SIZE, KO_THRESHOLD, MAX_AMMO } from './types/game.ts';
import type {
  HitQuality,
  InferenceResult,
  OverallRank,
  RunMode,
  ScreenState,
  ShotRecord,
  SpriteTemplate,
  StageRank,
  StageResultRecord,
  StageScoreBreakdown,
} from './types/game.ts';
import styles from './App.module.css';

function shuffleSprites(list: SpriteTemplate[]): SpriteTemplate[] {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function classifyHitQuality(damage: number): HitQuality {
  if (damage >= 20) return 'CRITICAL';
  if (damage >= 7) return 'HIT';
  return 'GRAZE';
}

function computeStageRank(isKO: boolean, shotsUsed: number): StageRank {
  if (!isKO) return 'MISS';
  if (shotsUsed <= 2) return 'S';
  if (shotsUsed === 3) return 'A';
  return 'B';
}

function computeStageScore(
  isKO: boolean,
  shotsUsed: number,
  inference: InferenceResult,
  targetClassId: string,
  usedThermal: boolean
): StageScoreBreakdown {
  if (!isKO) {
    return {
      koBase: 0,
      ammoBonus: 0,
      bugBonus: 0,
      thermalMultiplier: usedThermal ? 0.5 : 1,
      total: 0,
      misclassifiedAs: null,
    };
  }

  const koBase = 1000;
  const remainingAmmo = Math.max(0, MAX_AMMO - shotsUsed);
  const ammoBonus = remainingAmmo * 500;
  const misclassifiedAs =
    inference.topClass.classId !== targetClassId ? inference.topClass : null;
  const bugBonus = misclassifiedAs ? 300 : 0;
  const thermalMultiplier = usedThermal ? 0.5 : 1;
  const total = Math.round((koBase + ammoBonus + bugBonus) * thermalMultiplier);

  return {
    koBase,
    ammoBonus,
    bugBonus,
    thermalMultiplier,
    total,
    misclassifiedAs,
  };
}

function computeOverallRank(totalScore: number, stageCount: number): OverallRank {
  const maxRef = Math.max(1, stageCount * 3000);
  const ratio = totalScore / maxRef;
  if (ratio >= 0.72) return 'S';
  if (ratio >= 0.5) return 'A';
  if (ratio >= 0.25) return 'B';
  return 'C';
}

export default function App() {
  const [model, setModel] = useState<PixelSniperModel | null>(null);
  const [screen, setScreen] = useState<ScreenState>('TITLE');
  const [runMode, setRunMode] = useState<RunMode>(5);
  const [muted, setMuted] = useState<boolean>(false);

  // Run state
  const [stageQueue, setStageQueue] = useState<SpriteTemplate[]>([]);
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [stageResults, setStageResults] = useState<StageResultRecord[]>([]);
  const [totalScore, setTotalScore] = useState<number>(0);

  // Active stage state
  const [currentGrid, setCurrentGrid] = useState<number[]>([]);
  const [shotIndices, setShotIndices] = useState<number[]>([]);
  const [shots, setShots] = useState<ShotRecord[]>([]);
  const [inference, setInference] = useState<InferenceResult | null>(null);
  const [initialConfidence, setInitialConfidence] = useState<number>(100);
  const [thermalEnabled, setThermalEnabled] = useState<boolean>(false);
  const [usedThermalInStage, setUsedThermalInStage] = useState<boolean>(false);
  const [stageLocked, setStageLocked] = useState<boolean>(false);
  const [pendingStageResult, setPendingStageResult] = useState<StageResultRecord | null>(null);

  const shotIdCounter = useRef<number>(1);
  const modalTimerRef = useRef<number | null>(null);

  // Initialize PCA x PLS-DA model asynchronously after initial paint
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trained = getOrCreateModel();
      setModel(trained);
    }, 30);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (modalTimerRef.current !== null) {
        window.clearTimeout(modalTimerRef.current);
      }
    };
  }, []);

  const currentSprite = stageQueue[stageIndex] ?? null;

  const thermalMap = useMemo(() => {
    if (!model || !currentSprite) return new Float64Array(GRID_SIZE * GRID_SIZE);
    return model.getThermalMap(currentSprite.id);
  }, [model, currentSprite]);

  const loadStage = useCallback(
    (sprite: SpriteTemplate, activeModel: PixelSniperModel) => {
      if (modalTimerRef.current !== null) {
        window.clearTimeout(modalTimerRef.current);
        modalTimerRef.current = null;
      }
      const freshGrid = sprite.grid.slice();
      const initialInf = activeModel.infer(freshGrid, sprite.id, []);
      setCurrentGrid(freshGrid);
      setShotIndices([]);
      setShots([]);
      setInference(initialInf);
      setInitialConfidence(initialInf.targetConfidence);
      setThermalEnabled(false);
      setUsedThermalInStage(false);
      setStageLocked(false);
      setPendingStageResult(null);
      sound.playReload();
    },
    []
  );

  const startRun = useCallback(() => {
    if (!model) return;
    sound.playButton();
    const queue = shuffleSprites(SPRITES).slice(0, runMode);
    setStageQueue(queue);
    setStageIndex(0);
    setStageResults([]);
    setTotalScore(0);
    setScreen('PLAYING');
    loadStage(queue[0], model);
  }, [model, runMode, loadStage]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleToggleThermal = useCallback(() => {
    if (stageLocked) return;
    setThermalEnabled((prev) => {
      const next = !prev;
      if (next) {
        setUsedThermalInStage(true);
      }
      sound.playThermalToggle(next);
      return next;
    });
  }, [stageLocked]);

  const handleShoot = useCallback(
    (cellIndex: number) => {
      if (!model || !currentSprite || !inference || stageLocked) return;
      if (shotIndices.includes(cellIndex)) return;
      if (shotIndices.length >= MAX_AMMO) return;

      const nextGrid = currentGrid.slice();
      nextGrid[cellIndex] = 0; // Destroy pixel -> background white
      const nextShotIndices = [...shotIndices, cellIndex];
      const nextInf = model.infer(nextGrid, currentSprite.id, nextShotIndices);

      const damage = Math.max(0, inference.targetConfidence - nextInf.targetConfidence);
      const quality = classifyHitQuality(damage);

      const shotRecord: ShotRecord = {
        id: shotIdCounter.current++,
        cellIndex,
        row: Math.floor(cellIndex / GRID_SIZE),
        col: cellIndex % GRID_SIZE,
        damage,
        quality,
        confidenceBefore: inference.targetConfidence,
        confidenceAfter: nextInf.targetConfidence,
      };

      setCurrentGrid(nextGrid);
      setShotIndices(nextShotIndices);
      setShots((prev) => [...prev, shotRecord]);
      setInference(nextInf);

      // Play synchronized gunshot + impact SE
      sound.playGunshot();
      if (quality === 'CRITICAL') {
        sound.playCritical();
      } else if (quality === 'HIT') {
        sound.playHit();
      } else {
        sound.playGraze();
      }

      const isKO = nextInf.targetConfidence < KO_THRESHOLD;
      const outOfAmmo = nextShotIndices.length >= MAX_AMMO;

      if (isKO || outOfAmmo) {
        setStageLocked(true);
        const usedThermal = usedThermalInStage || thermalEnabled;
        const score = computeStageScore(
          isKO,
          nextShotIndices.length,
          nextInf,
          currentSprite.id,
          usedThermal
        );
        const rank = computeStageRank(isKO, nextShotIndices.length);

        const record: StageResultRecord = {
          stageNumber: stageIndex + 1,
          sprite: currentSprite,
          originalGrid: currentSprite.grid.slice(),
          finalGrid: nextGrid,
          shotIndices: nextShotIndices,
          shotsUsed: nextShotIndices.length,
          isKO,
          initialConfidence,
          finalConfidence: nextInf.targetConfidence,
          pcaDestruction: nextInf.pcaDestruction,
          rank,
          usedThermal,
          score,
        };

        // Brief dramatic pause so player sees the HP bar drain & damage popup before modal
        modalTimerRef.current = window.setTimeout(() => {
          if (isKO) {
            sound.playKO();
          } else {
            sound.playMiss();
          }
          setPendingStageResult(record);
          setStageResults((prev) => [...prev, record]);
          setTotalScore((prev) => prev + score.total);
          setScreen('STAGE_RESULT');
        }, 620);
      }
    },
    [
      model,
      currentSprite,
      inference,
      stageLocked,
      shotIndices,
      currentGrid,
      usedThermalInStage,
      thermalEnabled,
      stageIndex,
      initialConfidence,
    ]
  );

  const handleNextStage = useCallback(() => {
    if (!model) return;
    sound.playButton();
    const nextIdx = stageIndex + 1;
    if (nextIdx >= stageQueue.length) {
      setScreen('FINAL_RESULT');
      return;
    }
    setStageIndex(nextIdx);
    setScreen('PLAYING');
    loadStage(stageQueue[nextIdx], model);
  }, [model, stageIndex, stageQueue, loadStage]);

  const handleBackToTitle = useCallback(() => {
    sound.playButton();
    if (modalTimerRef.current !== null) {
      window.clearTimeout(modalTimerRef.current);
      modalTimerRef.current = null;
    }
    setScreen('TITLE');
  }, []);

  const overallRank = useMemo(
    () => computeOverallRank(totalScore, stageQueue.length || runMode),
    [totalScore, stageQueue.length, runMode]
  );

  if (screen === 'TITLE') {
    return (
      <div className={styles.appShell}>
        <TitleScreen
          isModelReady={model !== null}
          trainingTimeMs={model?.trainingTimeMs ?? null}
          runMode={runMode}
          onChangeMode={(mode) => {
            sound.playButton();
            setRunMode(mode);
          }}
          onStart={startRun}
        />
      </div>
    );
  }

  if (screen === 'FINAL_RESULT') {
    return (
      <div className={styles.appShell}>
        <FinalResult
          results={stageResults}
          totalScore={totalScore}
          overallRank={overallRank}
          onRetry={startRun}
          onBackToTitle={handleBackToTitle}
        />
      </div>
    );
  }

  return (
    <div className={styles.appShell}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.brandGroup}>
            <button
              type="button"
              className={styles.brandBtn}
              onClick={handleBackToTitle}
              title="タイトルに戻る"
            >
              PIXEL <span className={styles.brandAccent}>SNIPER</span>
            </button>
            <span className={styles.stagePill}>
              STAGE {stageIndex + 1} / {stageQueue.length}
            </span>
            <span className={styles.scorePill}>SCORE {totalScore.toLocaleString()} pt</span>
          </div>

          <div className={styles.controls}>
            <button
              type="button"
              className={`${styles.hudBtn} ${thermalEnabled ? styles.hudBtnThermalActive : ''}`}
              onClick={handleToggleThermal}
              title="PLS重みの急所をヒートマップ表示（使用するとこの問題のスコアが0.5倍）"
            >
              {thermalEnabled ? '🔥 サーマル ON (×0.5)' : '🔍 弱点スキャン'}
            </button>
            <button
              type="button"
              className={styles.hudBtn}
              onClick={handleToggleMute}
              aria-label={muted ? 'サウンドをオンにする' : 'サウンドをミュートする'}
            >
              {muted ? '🔇 OFF' : '🔊 ON'}
            </button>
          </div>
        </div>
      </header>

      {currentSprite && inference && (
        <main className={styles.playMain}>
          <GameBoard
            grid={currentGrid}
            shotIndices={shotIndices}
            thermalMap={thermalMap}
            thermalEnabled={thermalEnabled}
            disabled={stageLocked || screen !== 'PLAYING'}
            lastShot={shots.length > 0 ? shots[shots.length - 1] : null}
            onShoot={handleShoot}
          />
          <StatusPanel
            sprite={currentSprite}
            inference={inference}
            ammoLeft={Math.max(0, MAX_AMMO - shotIndices.length)}
            shots={shots}
          />
        </main>
      )}

      {screen === 'STAGE_RESULT' && pendingStageResult && (
        <StageClearModal
          result={pendingStageResult}
          isLastStage={stageIndex + 1 >= stageQueue.length}
          onNext={handleNextStage}
        />
      )}
    </div>
  );
}
