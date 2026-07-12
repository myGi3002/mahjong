// src/logic/tournament.ts
// トーナメントモードのステージ自動計算・勝ち上がり判定ロジック。

import type { StageConfig, Stage, Round } from '../types';

// =============================================================================
// ステージ名の自動決定
// =============================================================================

/**
 * ステージ番号と総ステージ数からステージ名を決定する。
 * 例：総3ステージの場合 → "予選" "準決勝" "決勝"
 */
const getStageName = (stageNum: number, totalStages: number): string => {
    if (stageNum === totalStages) return '決勝';
    if (stageNum === totalStages - 1) return '準決勝';
    if (stageNum === totalStages - 2) return '準々決勝';
    return `予選${stageNum}回戦`;
};

// =============================================================================
// ステージ構成の自動計算
// =============================================================================

/**
 * 総参加人数と最大卓数からトーナメントのステージ構成を自動計算する。
 *
 * ルール：
 * - シードは参加人数が4の倍数でないときに発生（4で割った余り分）
 * - シードは2回戦まで（3回戦以降はシードなし）
 * - 各ステージで「確定勝ち上がり（各卓上位N人）＋ワイルドカード＋シード」が
 *   次ステージの参加人数になるよう自動調整する
 * - 決勝は必ず1卓（4人）
 *
 * @param totalPlayers 総参加人数
 * @param maxTables 使用できる最大卓数
 * @returns ステージ構成の配列
 */
export const calcTournamentStages = (
    totalPlayers: number,
    maxTables: number
): StageConfig[] | null => {
    if (totalPlayers < 4) return null;

    const stages: Omit<StageConfig, 'stage_name'>[] = [];
    let remaining = totalPlayers;
    let stageNum = 1;
    const MAX_STAGES = 10; // 無限ループ防止

    while (remaining > 4 && stageNum <= MAX_STAGES) {
        // シードは2回戦まで
        const canSeed = stageNum <= 2;
        const seed = canSeed ? remaining % 4 : 0;

        // シードが発生しているのに使えない場合（3回戦以降）
        // → 前ステージのtargetを調整する必要があるが、アルゴリズムで吸収
        if (!canSeed && remaining % 4 !== 0) {
            // 3回戦以降でシードが出る場合は計算不可
            return null;
        }

        const participants = remaining - seed;
        if (participants < 4) return null;

        const tables = Math.min(Math.floor(participants / 4), maxTables);
        if (tables < 1) return null;

        // 次ステージの目標人数を4→8→12...と試して最適値を探す
        let target = 4;
        let found = false;

        while (target <= remaining) {
            const advancePerTable = Math.floor((target - seed) / tables);
            const wildcard = target - seed - advancePerTable * tables;

            // 有効な組み合わせの条件：
            // - 各卓から少なくとも1人は確定勝ち上がり
            // - ワイルドカードは0人以上
            // - ワイルドカードは「各卓で確定勝ち上がりできなかった人の総数」を超えない
            const maxWildcard = tables * (4 - advancePerTable) - 1;

            if (advancePerTable >= 1 && wildcard >= 0 && wildcard <= maxWildcard) {
                found = true;
                break;
            }
            target += 4;
        }

        if (!found) return null;

        const advancePerTable = Math.floor((target - seed) / tables);
        const wildcard = target - seed - advancePerTable * tables;

        // デフォルト半荘数：最終ステージ（決勝）は1、それ以外は2
        // ※決勝かどうかはtarget===4で判定
        const hansou = target === 4 ? 1 : 2;

        stages.push({
            stage_number: stageNum,
            table_count: tables,
            participant_count: participants,
            seed_count: seed,
            advance_per_table: advancePerTable,
            wildcard_count: wildcard,
            hansou,
            next_stage_count: target,
        });

        remaining = target;
        stageNum++;
    }

    // 決勝を追加
    stages.push({
        stage_number: stageNum,
        table_count: 1,
        participant_count: 4,
        seed_count: 0,
        advance_per_table: 4,
        wildcard_count: 0,
        hansou: 1,
        next_stage_count: 0,
    });

    const totalStages = stages.length;

    // ステージ名を付与して返す
    return stages.map(s => ({
        ...s,
        stage_name: getStageName(s.stage_number, totalStages),
    }));
};

// =============================================================================
// 勝ち上がり判定
// =============================================================================

/**
 * ステージの全ラウンドが完了したとき、勝ち上がりプレイヤーを決定する。
 *
 * 勝ち上がりの優先順位：
 * 1. 各卓の上位 advance_per_table 人（確定勝ち上がり）
 * 2. 残りからワイルドカード wildcard_count 人（全卓合算スコア上位）
 *
 * @param stage 対象ステージのデータ
 * @param config このステージのStageConfig
 * @returns 勝ち上がりプレイヤーのID配列 { advanced, wildcard }
 */
export const calcAdvancement = (
    stage: Stage,
    config: StageConfig,
): { advanced: number[]; wildcard: number[] } => {
    const advancedIds = new Set<number>();
    const wildcardCandidates: { id: number; score: number }[] = [];

    stage.rounds.forEach(round => {
        // 各卓のスコアを集計
        const tableScores = new Map<number, number>(); // playerId → ステージ合計得点

        round.tables.forEach(table => {
            if (!table.is_recorded) return;
            table.player_ids.forEach((pid, idx) => {
                const prev = tableScores.get(pid) ?? 0;
                tableScores.set(pid, prev + table.points[idx]);
            });
        });

        // 各卓ごとに確定勝ち上がりを決定
        round.tables.forEach(table => {
            // この卓のプレイヤーをステージ合計点でソート
            const sorted = [...table.player_ids]
                .filter(pid => !stage.seed_player_ids.includes(pid))
                .map(pid => ({ id: pid, score: tableScores.get(pid) ?? 0 }))
                .sort((a, b) => b.score - a.score);

            // 上位 advance_per_table 人を確定勝ち上がり
            sorted.slice(0, config.advance_per_table).forEach(p => {
                advancedIds.add(p.id);
            });

            // 残りをワイルドカード候補に追加
            sorted.slice(config.advance_per_table).forEach(p => {
                if (!advancedIds.has(p.id)) {
                    wildcardCandidates.push(p);
                }
            });
        });
    });

    // ワイルドカード：候補の中からスコア上位 wildcard_count 人
    const wildcardIds = wildcardCandidates
        .sort((a, b) => b.score - a.score)
        .slice(0, config.wildcard_count)
        .map(p => p.id);

    return {
        advanced: Array.from(advancedIds),
        wildcard: wildcardIds,
    };
};

// =============================================================================
// 次ステージの卓組み生成
// =============================================================================

/**
 * 前ステージの結果から次ステージの卓組みを生成する。
 *
 * ルール：
 * - 前ステージで同じ卓だった人は次ステージで同じ卓にしない（同卓回避）
 * - 同卓回避が不可能な場合はランダムにフォールバック
 * - 席順はランダム
 *
 * @param nextStagePlayers 次ステージ参加プレイヤーのID配列
 * @param prevStage 前ステージのデータ（同卓回避に使用）
 * @param tableCount 次ステージの卓数
 * @param hansou 次ステージの半荘数
 * @returns 次ステージのRound配列
 */
export const generateNextStageRounds = (
    nextStagePlayers: number[],
    prevStage: Stage | null,
    tableCount: number,
    hansou: number,
): Round[] => {
    const rounds: Round[] = [];

    // ==========================================================================
    // Step 1: 1半荘目の卓メンバーを決定（同卓回避を考慮してランダム）
    // ==========================================================================

    // 前ステージで同じ卓だったペアを記録（同卓回避用）
    const prevTablemates = new Map<number, Set<number>>();
    if (prevStage) {
        prevStage.rounds.forEach(round => {
            round.tables.forEach(table => {
                table.player_ids.forEach(pid => {
                    if (!prevTablemates.has(pid)) {
                        prevTablemates.set(pid, new Set());
                    }
                    table.player_ids.forEach(other => {
                        if (other !== pid) prevTablemates.get(pid)!.add(other);
                    });
                });
            });
        });
    }

    // 同卓回避を試みる（最大100回試行）
    let baseTables: number[][] = [];
    let bestConflicts = Infinity;

    for (let attempt = 0; attempt < 100; attempt++) {
        const candidate = [...nextStagePlayers].sort(() => Math.random() - 0.5);
        const tables: number[][] = [];

        for (let t = 0; t < tableCount; t++) {
            tables.push(candidate.slice(t * 4, t * 4 + 4));
        }

        let conflicts = 0;
        tables.forEach(table => {
            table.forEach(pid => {
                table.forEach(other => {
                    if (other !== pid && prevTablemates.get(pid)?.has(other)) {
                        conflicts++;
                    }
                });
            });
        });

        if (conflicts < bestConflicts) {
            bestConflicts = conflicts;
            baseTables = tables;
        }

        if (conflicts === 0) break;
    }

    // ==========================================================================
    // Step 2: 各半荘のラウンドを生成
    //   1半荘目：Step1で決めた卓メンバー・ランダムな席順
    //   2半荘目以降：同じ卓メンバーで席順だけシャッフル
    // ==========================================================================

    for (let h = 1; h <= hansou; h++) {
        const round: Round = {
            round_number: h,
            resting_player_ids: [],
            tables: baseTables.map((members, idx) => ({
                table_id: idx + 1,
                // 毎半荘、同じメンバーで席順（東南西北）だけシャッフル
                player_ids: [...members].sort(() => Math.random() - 0.5),
                scores: [],
                points: [],
                is_recorded: false,
            })),
        };

        rounds.push(round);
    }

    return rounds;
};

// =============================================================================
// ステージのスコア集計
// =============================================================================

/**
 * ステージ内の全ラウンドのスコアを合算してプレイヤーごとのステージ得点を返す。
 * ワイルドカード判定にも使用する。
 *
 * @param stage 対象ステージ
 * @returns playerId → ステージ合計得点 のMap
 */
export const calcStageScores = (stage: Stage): Map<number, number> => {
    const scores = new Map<number, number>();

    stage.rounds.forEach(round => {
        round.tables.forEach(table => {
            if (!table.is_recorded) return;
            table.player_ids.forEach((pid, idx) => {
                const prev = scores.get(pid) ?? 0;
                scores.set(pid, prev + table.points[idx]);
            });
        });
    });

    return scores;
};

// =============================================================================
// ユーティリティ
// =============================================================================

/**
 * ステージの全卓の点数入力が完了しているかチェックする。
 */
export const isStageComplete = (stage: Stage): boolean => {
    return stage.rounds.every(round =>
        round.tables.every(table => table.is_recorded)
    );
};

/**
 * 次ステージの参加プレイヤーIDを返す。
 * 確定勝ち上がり + ワイルドカード + 次ステージへのシード
 *
 * @param stage 完了したステージ
 * @param nextStageSeedIds 次ステージのシードプレイヤーID（計算済み）
 */
export const getNextStagePlayers = (stage: Stage): number[] => {
    return [
        ...stage.advanced_player_ids,
        ...stage.wildcard_player_ids,
    ];
};
