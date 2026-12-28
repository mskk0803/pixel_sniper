# Agents.md - PIXEL SNIPER 
## プロジェクト概要
16×16のドット絵に対して、ブラウザ内で動作する数理モデル（PCA × PLS-DA）が「何の絵か」を判定するスコアアタック型スナイプパズルゲーム。
プレイヤーは色選びなしの「クリック一発（狙撃）」でAIの急所ピクセルを撃ち抜き、限られた弾数でAIの確信度（HP）を叩き落とす。

## 技術スタック
- **フレームワーク:** React + TypeScript (Vite)
- **スタイリング:** CSS Modules または Tailwind CSS（外部CDNへの依存は禁止）
- **数理計算:** 純粋なTypeScript（外部MLライブラリ・LLM APIは一切使用しない）
- **オーディオ:** Web Audio API（外部音声ファイルなし、すべてシンセサイズ生成）
- **デプロイ:** Vercel（完全フロントエンド完結・バックエンド/DBなし）

## ディレクトリ構成方針
1ファイルへの詰め込みを禁止し、以下の責務分離を厳守すること。

```text
src/
├── engine/          # PCA・PLS-DAの純粋な数理計算ロジック（UI非依存）
│   ├── math.ts      # 行列計算・Softmax・正規化（ゼロ除算/NaNガード必須）
│   ├── features.ts  # 16x16画像からの特徴量抽出（シルエット＋エッジ＋RGB）
│   └── model.ts     # データ拡張・学習・推論・急所スコア（サーマル）算出
├── data/            # 16x16ドット絵テンプレート・カラーパレット定義
│   └── sprites.ts
├── audio/           # Web Audio APIによるSE合成（銃声・クリティカル・KO等）
│   └── sound.ts
├── components/      # UIコンポーネント
│   ├── TitleScreen.tsx
│   ├── GameBoard.tsx       # 16x16キャンバス・クロスヘア・弾痕・エフェクト
│   ├── StatusPanel.tsx     # AI確信度（遅延HPバー）・残弾・スコア
│   ├── StageClearModal.tsx # ステージクリア時のビフォー・アフター演出
│   └── FinalResult.tsx     # スコアアタック総合結果・Xシェアボタン
├── types/           # 型定義
│   └── game.ts
└── App.tsx          # 画面遷移・スコアアタック状態管理
```
