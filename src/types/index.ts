// src/types/index.ts
// このプロジェクト全体で使うデータ型の定義。
// localStorageに保存されるJSONの構造と一致させている。

// =============================================================================
// ユニオン型
// =============================================================================

/** ウマの種類 */
export type UmaType = '5-10' | '10-20' | '10-30' | '20-30' | 'shizumi';

/** 大会モード */
export type TournamentMode = 'normal' | 'kouhaku' | 'tournament';

/** チーム */
export type Team = 'red' | 'white';

/** 対局数設定（フリーまたは数値文字列） */
export type MaxGames = 'フリー' | '1' | '2' | '3' | '4';

// =============================================================================
// 設定
// =============================================================================

export type ShizumiUma = {
    [floatingCount: string]: [number, number, number, number];
};

export interface TournamentSettings {
    uma_type: UmaType;
    start_pts: number;
    return_pts: number;
    shizumi_uma: ShizumiUma;
}

// =============================================================================
// トーナメントモード専用の型
// =============================================================================

/**
 * トーナメント全体の設定。
 * calcTournamentStages() で自動計算されて保存される。
 */
export interface TournamentConfig {
    total_players: number;
    stages: StageConfig[];
    current_stage_index: number;    // 現在進行中のステージ（0始まり）
}

/**
 * 1ステージ分の構成情報（アルゴリズムで自動生成）。
 */
export interface StageConfig {
    stage_number: number;           // 1始まり
    stage_name: string;             // "予選" "準決勝" "決勝"
    table_count: number;            // 卓数
    participant_count: number;      // このステージの参加人数
    seed_count: number;             // シード人数（1回戦に入れない人数）
    advance_per_table: number;      // 各卓の確定勝ち上がり人数
    wildcard_count: number;         // ワイルドカード人数
    hansou: number;                 // 半荘数（決勝=1、それ以外=2がデフォルト）
    next_stage_count: number;       // 次ステージの参加人数
}

/**
 * 1ステージ分の対局データ。
 */
export interface Stage {
    stage_number: number;
    stage_name: string;
    /** このステージの全ラウンド（半荘数分） */
    rounds: Round[];
    /** シードプレイヤーID（このステージに参加しない人） */
    seed_player_ids: number[];
    /** 確定勝ち上がりプレイヤーID（ステージ完了後に確定） */
    advanced_player_ids: number[];
    /** ワイルドカード勝ち上がりプレイヤーID */
    wildcard_player_ids: number[];
    /** ステージが完了しているか */
    is_completed: boolean;
}

// =============================================================================
// 大会情報
// =============================================================================

export interface TournamentInfo {
    name: string;
    max_tables: number;
    max_games: MaxGames;
    mode: TournamentMode;
    settings: TournamentSettings;
    /** トーナメントモードの設定（mode === 'tournament' のときのみ使用） */
    tournament_config?: TournamentConfig;
}

// =============================================================================
// プレイヤー
// =============================================================================

export interface Player {
    id: number;
    name: string;
    total_score: number;
    games_played: number;
    team: Team;
    /** トーナメントモード：現在ステージでの合計得点（ステージ開始時にリセット） */
    stage_score?: number;
    /** トーナメントモード：到達した最高ステージ番号 */
    current_stage?: number;
}

// =============================================================================
// 卓・ラウンド
// =============================================================================

export interface Table {
    table_id: number;
    player_ids: number[];
    scores: number[];
    points: number[];
    is_recorded: boolean;
}

export interface Round {
    round_number: number;
    tables: Table[];
    resting_player_ids: number[];
}

// =============================================================================
// 大会全体
// =============================================================================

export interface Tournament {
    tournament_info: TournamentInfo;
    players: Player[];
    /** 通常モード・紅白戦モード用のラウンドデータ */
    rounds: Round[];
    /** トーナメントモード用のステージデータ */
    stages?: Stage[];
    /** 編集用4桁PIN（平文。誤操作防止が目的でセキュリティ境界ではない） */
    editPin: string;
    /** 大会の進行状態。'finished' になるとPINチェックを行わない */
    status: 'ongoing' | 'finished';
}

// =============================================================================
// コンポーネントのprops
// =============================================================================

export interface WithFilename {
    filename: string;
}
