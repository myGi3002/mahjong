# 麻雀大会マネージャー

麻雀大会の参加者登録・卓組み生成・点数入力・ランキング管理をブラウザ上で完結できるWebアプリです。
大会データはFirebase Firestoreにリアルタイム同期されるため、参加者は共有された3桁の大会IDとURLを開くだけで、
複数端末から同じ大会の進行状況をリアルタイムに閲覧・入力できます。サーバーサイドの実装は不要です。

---

## 技術スタック

| 項目 | 内容 |
|------|------|
| フレームワーク | React 19 |
| 言語 | TypeScript |
| ビルドツール | Vite（rolldown-vite） |
| ルーティング | React Router v7 |
| データ保存 | Firebase Firestore（リアルタイム同期） |
| ホスティング | Firebase Hosting |
| スタイル | CSS Modules + global.css |
| その他ライブラリ | html2canvas（対戦表・ランキングの画像出力） |

---

## 機能一覧

- 3つの大会モード
  - **通常モード**：個人戦。全員の合計得点でランキング表示
  - **紅白戦モード(ベータ版)**：チーム戦。紅組・白組に分かれてチーム合計点を競う
  - **トーナメント戦(ベータ版)**：予選→準決勝→決勝と勝ち上がるステージ制。シード・ワイルドカードに対応
- 大会は3桁の共有ID（`ABC` のような、アルファベットのみで紛らわしい文字（O/I/L）を除いた形式）で管理され、URLを知っている人なら誰でも閲覧できる
- ホーム画面のID入力欄はフォーカス/ホバーで最近開いた大会の候補を表示し、入力に応じて絞り込まれる
- 編集操作（参加者登録・点数入力・設定変更など）は4桁の編集用PINで保護。一度PINを解除した端末は再入力不要
- 大会ダッシュボードに大会ID（常時公開）・編集用PIN（解除済み端末のみ）・大会確認URLのコピー機能（解除済み＝管理者のみ）を表示
- 参加者の登録・名前変更
- 卓組みの自動生成（焼きなまし法で同卓重複を回避し、座席は辺彩色で東南西北を均等に割り当て）
- 点数入力（3人分入力で4人目を自動計算、±ボタンで符号反転）
- ウマ・オカ・持ち点・返し点の設定（沈みウマは浮き人数×着順で細かく設定可能）
- プレイヤー別の着順分布・対戦履歴
- 対戦表・卓組みのJPEG画像出力（html2canvas使用、スマホ・LINE共有向け）
- 大会IDを指定したデータエクスポート（現在開いていない大会もFirestoreから直接取得可能）
  - 生JSON（完全バックアップ用）
  - ランキング画像（JPEG。通常/紅白戦モードのみ対応）
- 大会終了後は全端末がPINなしで編集可能になる（大会後の記録閲覧・修正を容易にするため）

---

## ディレクトリ構成

```
src/
├── App.tsx                      # ルーティング定義
├── main.tsx                     # Reactエントリーポイント
│
├── types/
│   └── index.ts                 # プロジェクト全体の型定義
│
├── pages/                       # 各画面のコンポーネント
│   ├── Launcher.tsx             # ホーム（大会の作成・参加・エクスポート）
│   ├── Dashboard.tsx            # 大会ダッシュボード（通常/紅白戦モード）
│   ├── RoundPrepare.tsx         # 卓組みプレビュー・確定（通常/紅白戦モード）
│   ├── RoundTables.tsx          # ラウンド卓一覧（通常/紅白戦モード）
│   ├── ScoreInput.tsx           # 点数入力（全モード共通）
│   ├── PlayerDetail.tsx         # プレイヤー詳細（通常/紅白戦モード）
│   ├── Settings.tsx             # 詳細設定
│   ├── TournamentDashboard.tsx  # 大会ダッシュボード（トーナメント戦モード）
│   ├── TournamentRoundPrepare.tsx # ステージごとの卓組み確認（トーナメント戦モード）
│   └── TournamentBracket.tsx    # トーナメント表（勝ち上がり状況の可視化）
│
├── components/                  # 再利用可能なUIコンポーネント
│   ├── FloatingLabelSelect.tsx  # フローティングラベル付きセレクトボックス
│   ├── common/
│   │   ├── AlertCard.tsx        # 警告カード（汎用）
│   │   ├── ErrorScreen.tsx      # エラー画面（大会が見つからない場合など）
│   │   ├── LoadingScreen.tsx    # ローディング画面
│   │   ├── ErrorBoundary.tsx    # Reactエラーバウンダリ
│   │   └── PinLockModal.tsx     # 編集用PIN入力モーダル
│   └── dashboard/               # Dashboard専用コンポーネント
│       ├── RoundProgressGrid.tsx  # 対局進行状況グリッド
│       ├── PlayerRegisterForm.tsx # 参加者登録フォーム
│       └── RankingTable.tsx       # ランキングテーブル（紅白戦UI含む）
│
├── hooks/
│   ├── useTournament.ts         # 大会データをFirestoreからリアルタイム購読するフック
│   └── usePinGuard.ts           # 編集操作をPINでガードする共通フック
│
├── services/
│   ├── firebase.ts              # Firebaseアプリの初期化（Firestore接続）
│   └── StorageService.ts        # Firestoreとのやり取りをまとめたサービス層
│
├── logic/
│   ├── matching.ts              # 卓組み最適化アルゴリズム（通常/紅白戦モード）
│   ├── calc.ts                  # 点数計算・スコア再集計
│   └── tournament.ts            # トーナメント戦のステージ自動計算・勝ち上がり判定
│
├── utils/
│   ├── shortId.ts               # 紛らわしい文字を除いた共有用大会IDの生成
│   ├── pinLock.ts               # この端末が解除済みかどうかをlocalStorageで管理
│   └── recentTournaments.ts     # 「最近開いた大会」のローカル履歴（id・名前・モードのみ）
│
└── styles/
    ├── global.css               # 変数・body・共通コンポーネント（App.tsxでimport）
    ├── components/
    │   ├── FloatingLabelSelect.module.css
    │   └── common/
    │       ├── AlertCard.module.css
    │       └── PinLockModal.module.css
    └── pages/
        ├── Launcher.module.css
        ├── RoundPrepare.module.css
        ├── RoundTables.module.css
        ├── ScoreInput.module.css
        ├── PlayerDetail.module.css
        └── Settings.module.css
```

---

## URL設計

大会の共有ID（`:filename`）をURLに含めることで、参加者はブックマークやURLの共有だけで自分の大会にアクセスできます。

| URL | 画面 | 備考 |
|-----|------|------|
| `/` | Launcher（大会の作成・参加・エクスポート） | |
| `/t/:filename/dashboard` | Dashboard（大会トップ） | 通常/紅白戦モード |
| `/t/:filename/player/:playerId` | PlayerDetail（プレイヤー詳細） | 通常/紅白戦モード |
| `/t/:filename/round/prepare` | RoundPrepare（卓組みプレビュー） | 通常/紅白戦モード |
| `/t/:filename/round/:roundNum` | RoundTables（ラウンド卓一覧） | 通常/紅白戦モード |
| `/t/:filename/round/:roundNum/table/:tableId` | ScoreInput（点数入力） | 通常/紅白戦モード |
| `/t/:filename/settings` | Settings（詳細設定） | |
| `/t/:filename/tournament` | TournamentDashboard（大会トップ） | トーナメント戦モード |
| `/t/:filename/tournament/prepare` | TournamentRoundPrepare（卓組み確認） | トーナメント戦モード |
| `/t/:filename/tournament/bracket` | TournamentBracket（トーナメント表） | トーナメント戦モード |
| `/t/:filename/tournament/stage/:stageNum/round/:roundNum/table/:tableId` | ScoreInput（点数入力） | トーナメント戦モード |

---

## データ構造

Firestoreの `tournaments` コレクションに、大会IDをドキュメントIDとして1大会1ドキュメントで保存します。

```json
{
  "tournament_info": {
    "name": "大会名",
    "max_tables": 2,
    "max_games": "4",
    "mode": "normal",
    "settings": {
      "uma_type": "10-30",
      "start_pts": 250,
      "return_pts": 300,
      "shizumi_uma": {
        "1": [12, -1, -3, -8],
        "2": [8, 4, -4, -8],
        "3": [8, 3, 1, -12]
      }
    },
    "tournament_config": null
  },
  "players": [
    { "id": 1, "name": "山田", "total_score": 42.3, "games_played": 3, "team": "red" }
  ],
  "rounds": [
    {
      "round_number": 1,
      "resting_player_ids": [5],
      "tables": [
        {
          "table_id": 1,
          "player_ids": [1, 2, 3, 4],
          "scores": [35000, 28000, 22000, 15000],
          "points": [42.3, 12.1, -10.5, -43.9],
          "is_recorded": true
        }
      ]
    }
  ],
  "stages": [],
  "editPin": "1234",
  "status": "ongoing"
}
```

### 主なフィールド説明

| フィールド | 説明 |
|-----------|------|
| `scores` | 素点（実際の点棒の数。例：35,000点 → 35000） |
| `points` | 順位点（ウマ・オカ込みの最終得点。`calc.ts` が計算） |
| `is_recorded` | `true` になると「入力済み」扱いになりスコアに反映される |
| `total_score` | 全対局の `points` の合計（保存のたびに再計算） |
| `games_played` | 消化局数（`is_recorded` な卓の数） |
| `tournament_config` | トーナメント戦モードのみ使用。ステージ構成・現在ステージ番号を保持 |
| `stages` | トーナメント戦モードのみ使用。ステージごとの対局データ（`rounds` の代わり） |
| `editPin` | 編集用の4桁PIN（平文。誤操作防止が目的でセキュリティ境界ではない） |
| `status` | `ongoing` または `finished`。`finished` になるとPINチェックを行わない |

---

## 各ファイルの役割

### `types/index.ts`
プロジェクト全体で使うデータ型の定義ファイルです。
Firestoreに保存されるドキュメントの構造と一致しています。

主な型：`Tournament`・`Player`・`Round`・`Table`・`Stage`・`StageConfig`・`TournamentSettings`・`UmaType`・`TournamentMode`・`MaxGames`・`Team`

---

### `App.tsx`
React Router を使ったルーティングの定義ファイルです。`global.css` のimportと `ErrorBoundary` での全画面ラップもここで行います。

---

### `pages/Launcher.tsx`
アプリのホーム画面です。以下の機能を持ちます。

- **新規作成**（最上部・主要な導線）：大会名・編集用PIN・使用卓数・対局数・モード（通常/紅白戦(ベータ版)/トーナメント戦(ベータ版)）を設定して新規大会を作成
- **大会に参加する**（新規作成より視覚的にセカンダリな導線）：主催者から共有された大会IDを入力して既存の大会に参加
- **最近開いた大会**：この端末で開いた大会の履歴から再度アクセス（⋮メニューから一覧非表示も可能）
- **大会データのエクスポート**：大会IDを指定し、現在開いていない大会も含めてFirestoreから直接取得してJSON形式、または通常/紅白戦モード限定でランキング画像（JPEG）としてダウンロード

---

### `pages/Dashboard.tsx`
通常/紅白戦モードの大会の中心となる画面です。データ取得・更新のロジックを担当し、表示は各コンポーネントに委譲します。

- タイトル直下に大会ID（常時表示）・編集用PIN（この端末が解除済みの場合のみ）・大会確認URLのコピー機能（解除済み＝管理者のみ）を表示
- `RoundProgressGrid`：対局の進行状況（卓ごとの入力済み/未入力）
- `PlayerRegisterForm`：参加者の追加（大会開始後はロック）
- `RankingTable`：現在のランキング（`total_score` 降順）・紅白戦UI
- 編集操作（参加者登録・チーム操作・大会終了）は `usePinGuard` でガードされ、未解除の場合は `PinLockModal` を表示

---

### `pages/RoundPrepare.tsx`
通常/紅白戦モードの卓組みのプレビューと確定を行う画面です。

- `matching.ts` を使って最適化された卓組みを生成・表示
- 座席（東南西北）の偏りや同卓回数の重複を `AlertCard` で警告
- 「再構成」ボタンで別の組み合わせを試せる
- 対局開始後は編集不可（確認のみ、「ダッシュボードに戻る」ボタンを表示）
- 対戦表をJPEG画像として出力できる（html2canvas使用）

---

### `pages/RoundTables.tsx`
通常/紅白戦モードのラウンドごとの卓一覧画面です。

- 回戦切り替えタブと左右ナビゲーション
- 各卓の座席・プレイヤー名・入力済みスコアを表示
- 卓をタップするとScoreInput画面へ遷移

---

### `pages/ScoreInput.tsx`
1卓分の点数を入力する画面です（通常/紅白戦/トーナメント戦の全モード共通、URLのパラメータで判別）。

- 100点単位で入力（例：30,000点 → 300）
- 3人分入力すると4人目を自動計算（合計が `start_pts × 4` になるよう）
- `±` ボタンで符号反転
- エンターキーで次の入力欄へ自動フォーカス
- 合計が規定点数と一致しないと保存できない

> **注意**：入力欄は100点単位だが、保存時には `×100` した値（素点そのまま）を渡す

---

### `pages/PlayerDetail.tsx`
通常/紅白戦モードのプレイヤーごとの詳細画面です。

- 名前の変更（PINガードあり）
- 着順分布（1〜4位それぞれの回数）
- 対戦履歴（回戦・着順・スコア・同卓プレイヤー）

---

### `pages/Settings.tsx`
大会の詳細設定画面です。設定保存時に `runRecalculation()` が走り、全スコアが再計算されます。全モード共通の画面で、PIN未解除の場合はフルページのPIN入力を要求します。

- ウマ設定（5-10 / 10-20 / 10-30 / 20-30 / 沈みウマ）
- 沈みウマの詳細設定（浮き人数×着順）
- 持ち点・返し点の設定
- 画面下部に編集用PINを表示（この端末が解除済みの場合のみ）

---

### `pages/TournamentDashboard.tsx`
トーナメント戦モードの大会の中心となる画面です。Dashboard.tsxのトーナメント戦版にあたり、以下を担当します。

- タイトル直下に大会ID・編集用PIN・大会確認URLのコピー機能を表示（Dashboard.tsxと同様）
- ステージ進捗バー（予選→準決勝→決勝の各ステージの完了状況）
- 大会開始前：参加者登録、ステージ構成プレビュー
- 大会進行中：対局進行（卓ごとの入力状況）、シードプレイヤー表示、現在のステージランキング、次ステージへの進出操作

---

### `pages/TournamentRoundPrepare.tsx`
トーナメント戦モードの、各ステージ開始前の卓組み確認画面です。

- `tournament.ts` の `generateNextStageRounds` で前ステージの勝ち上がり結果から次ステージの卓組みを生成（同卓回避ロジック付き）
- シードプレイヤー・前ステージの結果（勝ち上がり／ワイルドカード）を表示
- 「再構成」ボタンで組み合わせを再生成
- 確定すると `confirmStageRounds()` でFirestoreに保存し、トーナメントダッシュボードへ遷移

---

### `pages/TournamentBracket.tsx`
トーナメント戦モードのトーナメント表画面です。全ステージの卓組み・勝ち上がり状況を横スクロールの表形式で可視化し、現在対局中の卓からはScoreInput画面へ遷移できます。

---

### `components/FloatingLabelSelect.tsx`
フローティングラベル付きのセレクトボックスコンポーネントです。
選択状態になるとラベルが上に移動するアニメーション付きUIを提供します。
`Launcher.tsx`（対局数・モード選択）と `Settings.tsx`（ウマ設定）で使用しています。

```tsx
<FloatingLabelSelect
  label="ラベル名"
  name="field_name"
  value={value}
  onChange={(e) => setValue(e.target.value as SomeType)}
  options={[{ label: '表示名', value: '値' }]}
/>
```

---

### `components/common/AlertCard.tsx`
警告・注意事項を表示する汎用カードコンポーネントです。
`messages` が空の場合は何も表示しません。
現在は `RoundPrepare.tsx` の重複・偏り警告で使用しています。

### `components/common/ErrorScreen.tsx`
大会データが見つからない場合などに表示するエラー画面です。「ホームに戻る」ボタンでLauncherに戻れます。

### `components/common/LoadingScreen.tsx`
Firestoreからのデータ取得中に表示するローディング画面です。

### `components/common/ErrorBoundary.tsx`
予期しないレンダリングエラーが起きた際に、アプリ全体がクラッシュしないよう捕捉するReactエラーバウンダリです。`App.tsx` で全ルートをラップしています。

### `components/common/PinLockModal.tsx`
編集用PIN（4桁）の入力を求めるモーダルです。`variant="fullpage"`（ページ全体を置き換え）と `variant="inline"`（半透明オーバーレイ）の2種類の表示形式があります。

---

### `components/dashboard/RoundProgressGrid.tsx`
ダッシュボードの対局進行状況グリッドです。
各回戦の卓ボタンを横スクロールで表示します。

### `components/dashboard/PlayerRegisterForm.tsx`
参加者登録フォームです。
大会開始後（`roundCount > 0` かつフリーでない）はロックされます。

### `components/dashboard/RankingTable.tsx`
ランキングテーブルです。紅白戦モードのスコアバー・シャッフルボタン・チームバッジも含みます。

---

### `hooks/useTournament.ts`
大会データをFirestoreからリアルタイム購読する共通フックです。`onSnapshot` を使うため、誰かが編集を保存すると、このフックを使う全ての画面が自動的に最新状態へ更新されます。

### `hooks/usePinGuard.ts`
編集操作をPINでガードするための共通フックです。`status === 'finished'` の場合、または端末が過去にこの大会の正しいPINを入力したことがある場合は、自動的に解除済み扱いになります。

---

### `services/firebase.ts`
Firebaseアプリを初期化し、Firestoreインスタンスをエクスポートします。設定値は環境変数（`VITE_FIREBASE_*`）から読み込みます。

### `services/StorageService.ts`
Firestoreへのデータ操作をすべてまとめたサービス層です。

**重要な設計方針：保存は必ずトランザクション（`withTransaction`）を経由する。**
複数端末が同時に別の卓を編集するケースを想定し、常に最新のドキュメントを読んでから更新することで上書き事故を防ぎます。通常/紅白戦モードでは保存のたびに `runRecalculation()` を通すため、どのメソッドで保存してもスコアが最新の状態になります。

| メソッド | 説明 |
|---------|------|
| `getTournament(id)` | 指定した大会データを取得（存在しない/形式不正の場合は `null`） |
| `saveTournament(id, data)` | `runRecalculation()` を通してからFirestoreに保存 |
| `createTournament(name, maxTables, maxGames, mode, editPin)` | 通常/紅白戦モードの大会を作成し、共有IDを返す |
| `createTournamentMode(name, maxTables, stages, totalPlayers, editPin)` | トーナメント戦モードの大会を作成し、共有IDを返す |
| `startTournamentFirstStage(id)` | トーナメントの1ステージ目を開始（参加者登録完了後） |
| `submitTournamentScore(id, stageNum, roundNum, tableId, rawScores)` | トーナメント戦の点数を保存 |
| `advanceStage(id)` | ステージ完了後、勝ち上がりを確定して次ステージへ進める |
| `confirmStageRounds(id, stageRounds, seedPlayerIds)` | 卓組み確認画面で確定した内容を現ステージのデータとして保存 |
| `addPlayer(id, playerName)` | プレイヤーを追加（IDは既存の最大値+1） |
| `togglePlayerTeam(id, playerId)` | red / white を切り替え |
| `shuffleTeams(id)` | プレイヤーをランダムに並べてred/whiteを交互に割り当て |
| `updatePlayerName(id, playerId, newName)` | プレイヤー名を変更 |
| `saveAllRounds(id, newRounds)` | 卓組みを全ラウンド一括保存（既存ラウンドに追記） |
| `submitScore(id, roundNum, tableId, rawScores)` | 素点を保存して `is_recorded = true` にする |
| `updateSettings(id, newSettings)` | 設定を更新（全スコアが再計算される） |
| `finishTournament(id)` | 大会を終了状態にする（以後PINなしで編集可能） |
| `exportJSON(id)` | 大会データをJSONファイルとしてダウンロード（成功可否を返す） |
| `deleteTournament(id)` | Firestoreのドキュメントを削除 |

---

### `logic/calc.ts`
素点から順位点を計算し、全対局を再集計するモジュールです。

#### `calculatePoints(rawScores: number[], settings: TournamentSettings): number[]`
1卓分の素点配列を受け取り、順位点の配列を返します。

計算の流れ：
1. **オカの計算**：`(返し点 - 持ち点) × 4 ÷ 10` を1位に加算
2. **ウマの決定**：`uma_type` に応じた順位ボーナスを決定（沈みウマは浮き人数で分岐）
3. **素点の変換**：`(素点 - 返し点×100) ÷ 1000` で持ち点基準の増減に変換
4. **順位付けと得点確定**：同点の場合は該当する順位点の平均を配分

#### `runRecalculation(data: Tournament): Tournament`
大会データ全体を受け取り、全ラウンド・全卓を再集計します。
全プレイヤーのスコアをリセットしてから `is_recorded === true` の卓だけを対象に再計算します。

---

### `logic/matching.ts`
通常/紅白戦モードの卓組みを自動生成する最適化アルゴリズムです。

#### `generateOptimizedMultiRounds(players, maxTables, targetGamesPerPerson, options?): { rounds, stats }`
卓組みを3段階で生成します。座席の条件はペナルティで探さず、卓組みが決まった後に数学的に割り当てます。

処理の流れ：
1. **抜け番の確定**：円環スライディングウィンドウ方式。全員がちょうど `targetGamesPerPerson` 回打つ。回戦ごとの卓数は「均等」（例：17人4局なら 4-4-3-3-3）と「前詰め」（4-4-4-4-1）の2通りで解き、重複が少ない方を採用する（同点なら均等）。回戦数と総卓数はどちらも同じ
2. **卓組みの最適化**：「誰と誰が同卓するか」だけを**焼きなまし法（Simulated Annealing）**で最適化。同一回戦内の2人を入れ替え、コストの変化は入れ替えた2人に関係するペアだけを差分計算する（1回あたり定数時間）。5万回×最大20回やり直し、コスト0で打ち切り
3. **座席の割り当て**：二部グラフ（プレイヤー × 卓）の辺彩色で東南西北を割り当てる。König の定理により必ず解があり、交互パスの反転で探索なしに求まる。4局なら全員が東南西北を1回ずつ、5局以上でも各風の回数の差は1以下

コスト：

| 条件 | コスト |
|------|-----------|
| 同じ2人が m 回同卓する | 1000 × m(m−1)/2（3回同卓は2回同卓2組より重い） |
| 紅白戦で卓が紅2白2からずれる | 300 × ずれ（`teamMode` のときのみ） |

`options`：`seed`（同じシードなら同じ卓組みになる）、`teamMode`（紅白戦モードで有効）、`iterations`、`restarts`。

`stats` には重複ペア数・最大同卓回数・座席が均等かどうか・使ったシードのほか、人数的に重複が避けられない場合（例：12人以下で4局。1人あたり延べ12人と当たる必要がある）は `lowerBoundNote` に理由が入り、卓組み画面の警告に表示されます。

---

### `logic/tournament.ts`
トーナメント戦モードのステージ自動計算・勝ち上がり判定ロジックです。

#### `calcTournamentStages(totalPlayers, maxTables): StageConfig[] | null`
総参加人数と最大卓数から、予選〜決勝までのステージ構成（各ステージの卓数・参加人数・シード人数・ワイルドカード人数・半荘数）を自動計算します。決勝は必ず1卓4人、シードは1〜2回戦目までに限り発生します。構成不可能な場合は `null` を返します。

#### `calcAdvancement(stage, config): { advanced, wildcard }`
ステージの全対局終了後、各卓の上位者（確定勝ち上がり）と、全卓合算スコア上位者（ワイルドカード）を判定します。

#### `generateNextStageRounds(nextStagePlayers, prevStage, tableCount, hansou): Round[]`
前ステージの結果から次ステージの卓組みを生成します。前ステージで同卓だったペアを可能な限り回避します。

#### `calcStageScores(stage): Map<number, number>` / `isStageComplete(stage): boolean`
ステージ内の合計得点集計、および全卓の入力完了判定を行うユーティリティです。

---

### `utils/shortId.ts`
紛らわしい文字（`O`/`I`/`L`）を除いたアルファベットの文字セットから、人が手入力しやすい3桁の共有用大会IDを生成します。

### `utils/pinLock.ts`
この端末がどの大会のPINを解除済みかを、真偽値ではなくPINの値そのものでlocalStorageに保存するユーティリティです。値そのものを保存することで、Dashboard・Settings画面での「編集用PIN: XXXX」再表示にも使えます。

### `utils/recentTournaments.ts`
この端末で作成・参加した大会のローカル履歴です。大会データ自体はFirestoreで誰でもURLから閲覧できるため、ここではLauncher画面の「最近開いた大会」表示のために、id・名前・モードだけを保持します。

---

## Firebase設定

このアプリはFirestore（データ保存）とHosting（配信）を使用します。

### 必要な環境変数

`.env` に以下を設定してください（`.env.example` を参照）。

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

### 主要な設定ファイル

| ファイル | 役割 |
|---------|------|
| `.firebaserc` | デプロイ先のFirebaseプロジェクトIDを指定 |
| `firebase.json` | Hosting（公開ディレクトリ・SPAリライト・キャッシュヘッダー）とFirestore（ルールファイルの場所）の設定 |
| `firestore.rules` | `tournaments` コレクションへの読み書きを許可するルール。アクセス制御はFirestoreの認証ではなく、共有ID＋4桁の編集用PINで行う設計 |

`firebase.json` の Hosting 設定では、SPA向けに全パスを `index.html` へリライトしつつ、キャッシュヘッダーを以下のように分離しています。

- `index.html`（および `/` へのアクセス）：`no-cache, no-store, must-revalidate` — 再デプロイのたびに変わるファイル名を常に最新のものに保つため
- `/assets/**`（ビルドで生成されるハッシュ付きJS/CSS）：`public, max-age=31536000, immutable` — ファイル名にコンテンツハッシュが含まれるため、安全に長期キャッシュできる

### デプロイ

```bash
npm run build
firebase deploy --only hosting
```

---

## セットアップ

```bash
# 依存パッケージのインストール
npm install

# .envを作成し、Firebaseプロジェクトの設定値を入力
cp .env.example .env

# 開発サーバーの起動
npm run dev

# ビルド
npm run build

# 型チェック
npx tsc --noEmit

# Lint
npm run lint
```
