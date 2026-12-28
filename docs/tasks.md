# tasks.md - PIXEL SNIPER 実装タスク一覧

## Phase 1: プロジェクト初期化・基盤構築
- [x] Vite + React + TypeScript プロジェクトの作成
- [x] ディレクトリ構成（`engine/`, `data/`, `audio/`, `components/`, `types/`）の作成
- [x] `types/game.ts` にゲーム状態・お題・推論結果・スコア履歴の型定義を作成
- [x] 全体のベースCSS（ポップでシンプルな配色・レスポンシブ設計）を設定

## Phase 2: データセット＆数理エンジン実装
- [x] `data/sprites.ts` に12色パレットと16×16ドット絵（10種類：リンゴ、爆弾、ネコ、スマイル、オバケ、ハート、家、宝石、ロケット、王冠）を定義
- [x] `engine/math.ts` に安全な行列計算・正規化・Softmax（`EPS` ガード付き）を実装
- [x] `engine/features.ts` にシルエット＋構造エッジ＋RGB色の特徴量抽出を実装
- [x] `engine/model.ts` にデータ拡張、PCA（再構成誤差）、PLS-DA（学習・推論・急所メリハリ補正・サーマル用重み出力）を実装
- [x] 単体テストまたはコンソール検証で、全10種の元絵が90%以上で正解し、急所1〜3発で50%未満に落ちることを確認

## Phase 3: オーディオ・コアプレイUI実装
- [x] `audio/sound.ts` にWeb Audio APIによる合成SE（銃声、クリティカル、カス当たり、KO、ボタン音）とミュート切替を実装
- [x] `components/GameBoard.tsx` に16×16キャンバス、ホバー時の縦横ガイド付きクロスヘア、弾痕表示、マズルフラッシュ、衝撃波、ダメージ数値ポップアップ、ボードシェイクを実装
- [x] `components/GameBoard.tsx` にサーマルスコープ（急所ヒートマップ）のオーバーレイ表示を実装
- [x] `components/StatusPanel.tsx` に遅延ダメージ付きHPバー、残弾アイコン（5発）、TOP3予測リスト、PCA破壊度メーターを実装

## Phase 4: スコアアタック進行・リザルト・Xシェア実装
- [x] `App.tsx` にタイトル → プレイ → ステージ結果 → 最終リザルトの状態遷移とスコア計算ロジック（KO基本点・残弾ボーナス・BUG BONUS・サーマルペナルティ）を実装
- [x] `components/TitleScreen.tsx` を実装（モデル初期化ローディング含む）
- [x] `components/StageClearModal.tsx` にビフォー・アフターの16×16比較とスコア内訳表示を実装
- [x] `components/FinalResult.tsx` に総合スコア・ランク・全問サムネイル一覧・X（Twitter）シェアボタン（Web Intent URL生成）を実装

## Phase 5: 仕上げ・動作確認・デプロイ
- [x] PCおよびスマホ幅でのレイアウト・操作性の最終調整
- [x] `npm run build` および TypeScript の型チェックでエラーがゼロであることを確認
- [ ] Vercel へデプロイし、本番環境で音声再生・推論速度・Xシェアリンクの動作を確認
