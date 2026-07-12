// src/logic/matching.ts
// 山登り法を用いて最適化された卓組みを生成するアルゴリズム。

import type { Player, Round, Table } from '../types';

// =============================================================================
// 内部で使うローカルな型定義（このファイルの中だけで使う）
// =============================================================================

/** スワップの情報（undoSwapで元に戻すために使う） */
interface SwapInfo {
    rIdx: number;   // 対象の回戦インデックス
    t1: number;     // 入れ替え元の卓インデックス
    t2: number;     // 入れ替え先の卓インデックス
    s1: number;     // 入れ替え元の座席インデックス
    s2: number;     // 入れ替え先の座席インデックス
}

/** attemptSwapの戻り値 */
interface SwapResult {
    rounds: Round[];
    swapInfo: SwapInfo | null;
}

// =============================================================================
// メイン関数
// =============================================================================

/** 1回の山登り試行あたりの最大反復回数 */
const MAX_ITERATIONS = 8000;

/** ランダムリスタートの回数 */
const NUM_RESTARTS = 8;

/**
 * 山登り法を用いて最適化された卓組みスケジュールを生成する。
 *
 * スケジューリング（誰がどの回戦に参加/休むか）は createInitialSchedule が
 * 円環スライディングウィンドウ方式で確定し、以降の山登り法では変更しない。
 * 山登り法が最適化するのは、大会全体（全回戦分）の卓・座席割り当てのみ。
 * 異なるランダムな初期状態から複数回実行し、最もペナルティが低い結果を採用する
 * （ランダムリスタート）。
 *
 * @param players             - 参加プレイヤーの配列
 * @param maxTables           - 使用できる最大卓数
 * @param targetGamesPerPerson - 1人あたりの対局数
 * @returns 最適化されたラウンド配列
 */
export const generateOptimizedMultiRounds = (
    players: Player[],
    maxTables: number,
    targetGamesPerPerson: number | string
): Round[] => {
    const targetGames = Number(targetGamesPerPerson) || 1;
    if (!players || players.length < 4) return [];

    let globalBestRounds: Round[] | null = null;
    let globalBestPenalty = Infinity;

    for (let restart = 0; restart < NUM_RESTARTS; restart++) {
        // 1. 初期スケジュールの生成（抜け番ルールだけを厳守。卓・座席はランダム）
        const initialRounds = createInitialSchedule(players, maxTables, targetGames);
        if (!initialRounds) continue;

        let currentRounds = initialRounds;
        let currentPenalty = calculateTotalPenalty(currentRounds, players);
        let bestRounds: Round[] = JSON.parse(JSON.stringify(currentRounds));
        let minPenalty = currentPenalty;

        // 2. 山登り法による最適化（大会全体をまとめて最適化）
        for (let i = 0; i < MAX_ITERATIONS; i++) {
            const { rounds: nextRounds, swapInfo } = attemptSwap(currentRounds);
            const nextPenalty = calculateTotalPenalty(nextRounds, players);

            if (nextPenalty <= currentPenalty) {
                // ペナルティが改善・同等なら採用（同等採用は停滞防止のため）
                currentPenalty = nextPenalty;
                currentRounds = nextRounds;

                if (currentPenalty < minPenalty) {
                    minPenalty = currentPenalty;
                    bestRounds = JSON.parse(JSON.stringify(currentRounds));
                }
            } else {
                // 改悪なら元に戻す
                undoSwap(currentRounds, swapInfo);
            }

            // 理想的な組み合わせが見つかれば終了
            if (minPenalty === 0) break;
        }

        if (minPenalty < globalBestPenalty) {
            globalBestPenalty = minPenalty;
            globalBestRounds = bestRounds;
        }

        // 理想的な組み合わせが見つかっていればリスタートを打ち切る
        if (globalBestPenalty === 0) break;
    }

    return globalBestRounds ?? [];
};

// =============================================================================
// ペナルティ計算
// =============================================================================

/**
 * 同卓回数に応じたペア被りペナルティ。
 * 0〜1回は0、2回以上は (同卓回数 - 1)^2 × 1000。
 * 2乗にすることで、特定の相手とばかり複数回当たることを重く評価する。
 */
const pairPenalty = (count: number): number => {
    if (count <= 1) return 0;
    return (count - 1) ** 2 * 1000;
};

/**
 * 座席への着席回数に応じた座席偏りペナルティ。
 * 0〜2回は0、3回以上は (着席回数 - 2)^2 × 100。
 */
const seatPenalty = (count: number): number => {
    if (count <= 2) return 0;
    return (count - 2) ** 2 * 100;
};

/**
 * スケジュール全体のペナルティを計算する。低いほど良いスケジュール。
 * 大会全体（全回戦を通じた累積）のペア同卓回数・座席着席回数から算出する。
 */
const calculateTotalPenalty = (rounds: Round[], players: Player[]): number => {
    // ペアごとの同卓回数（キー: "小さいID-大きいID"）
    const pairCounts = new Map<string, number>();
    // プレイヤーごとの座席（東南西北）着席回数
    const seatCounts = new Map<number, [number, number, number, number]>(
        players.map(p => [p.id, [0, 0, 0, 0]])
    );

    rounds.forEach(round => {
        round.tables.forEach(table => {
            const ids = table.player_ids;
            ids.forEach((pid, seatIdx) => {
                const seats = seatCounts.get(pid);
                if (seats) seats[seatIdx]++;
            });
            for (let i = 0; i < ids.length; i++) {
                for (let j = i + 1; j < ids.length; j++) {
                    const key = ids[i] < ids[j] ? `${ids[i]}-${ids[j]}` : `${ids[j]}-${ids[i]}`;
                    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
                }
            }
        });
    });

    let penalty = 0;
    pairCounts.forEach(count => {
        penalty += pairPenalty(count);
    });
    seatCounts.forEach(seats => {
        seats.forEach(count => {
            penalty += seatPenalty(count);
        });
    });

    return penalty;
};

// =============================================================================
// 初期スケジュール生成
// =============================================================================

/** 1卓あたりの座席数（東南西北） */
const SEATS_PER_TABLE = 4;

/**
 * 円環スライディングウィンドウ方式で抜け番・初期卓組みを生成する。
 *
 * - 1回戦あたりの実質的な最大卓数 C = min(maxTables, floor(X / 4))
 * - 必要な回戦数 R = ceil(totalTablesNeeded / C)（最初の R-1 回戦は C 卓、最終回戦のみ余り卓数）
 * - 抜け番はプレイヤーを円環リストとみなし、ポインタ位置から連続して選ぶ。
 *   選んだ人数分だけポインタを進めることで、窓が重ならず・隙間なく円環を周回し、
 *   全プレイヤーが必ず同じ回数だけ休み・ちょうど targetGames 回対局することを保証する。
 *
 * 理論上ありえないはずだが、対局回数の検証に失敗した場合は安全弁として null を返す。
 */
const createInitialSchedule = (
    players: Player[],
    maxTables: number,
    targetGames: number
): Round[] | null => {
    const totalPlayers = players.length;

    // 1回戦あたりの実質的な最大卓数
    const tablesPerFullRound = Math.min(maxTables, Math.floor(totalPlayers / SEATS_PER_TABLE));
    if (tablesPerFullRound <= 0) return null;

    // 全員が targetGames 回対局するのに必要な卓数の総数
    const totalTablesNeeded = Math.ceil((totalPlayers * targetGames) / SEATS_PER_TABLE);
    if (totalTablesNeeded <= 0) return null;

    // 必要な回戦数
    const roundCount = Math.ceil(totalTablesNeeded / tablesPerFullRound);

    // 各回戦の卓数（最初の roundCount-1 回戦は tablesPerFullRound 卓、最終回戦のみ余り）
    const tableCountsPerRound: number[] = [];
    let remainingTables = totalTablesNeeded;
    for (let r = 0; r < roundCount; r++) {
        const take = Math.min(tablesPerFullRound, remainingTables);
        tableCountsPerRound.push(take);
        remainingTables -= take;
    }

    // プレイヤーを円環リストとして扱う（初期順序はランダム）
    const circle = [...players].sort(() => Math.random() - 0.5);
    let pointer = 0;

    const gamesPlayedCount = new Map<number, number>(players.map(p => [p.id, 0]));

    // 各回戦の抜け番・参加者を円環スライディングウィンドウで決定し、卓を構成する
    const rounds: Round[] = tableCountsPerRound.map((tableCount, rIdx) => {
        const restCount = totalPlayers - tableCount * SEATS_PER_TABLE;

        const restingIds: number[] = [];
        for (let i = 0; i < restCount; i++) {
            restingIds.push(circle[(pointer + i) % totalPlayers].id);
        }
        pointer = (pointer + restCount) % totalPlayers;

        const restingSet = new Set(restingIds);
        const roundMembers = players
            .filter(p => !restingSet.has(p.id))
            .sort(() => Math.random() - 0.5);

        roundMembers.forEach(p => {
            gamesPlayedCount.set(p.id, (gamesPlayedCount.get(p.id) ?? 0) + 1);
        });

        const tables: Table[] = [];
        for (let t = 0; t < tableCount; t++) {
            const members = roundMembers.slice(t * 4, t * 4 + 4);
            tables.push({
                table_id: t + 1,
                player_ids: members.map(m => m.id),
                scores: [0, 0, 0, 0],
                points: [0, 0, 0, 0],
                is_recorded: false,
            });
        }

        return {
            round_number: rIdx + 1,
            tables,
            resting_player_ids: restingIds,
        };
    });

    // 安全弁：全プレイヤーがちょうど targetGames 回対局しているか検証
    if (!players.every(p => gamesPlayedCount.get(p.id) === targetGames)) return null;

    return rounds;
};

// =============================================================================
// スワップ操作
// =============================================================================

/**
 * 同一回戦内でランダムに2人のプレイヤーを入れ替える。
 * 元に戻せるよう swapInfo を返す。
 */
const attemptSwap = (rounds: Round[]): SwapResult => {
    const rIdx = Math.floor(Math.random() * rounds.length);
    const tables = rounds[rIdx].tables;

    if (tables.length < 1) return { rounds, swapInfo: null };

    let t1 = 0, t2 = 0, s1 = 0, s2 = 0;
    do {
        t1 = Math.floor(Math.random() * tables.length);
        t2 = Math.floor(Math.random() * tables.length);
        s1 = Math.floor(Math.random() * 4);
        s2 = Math.floor(Math.random() * 4);
    } while (t1 === t2 && s1 === s2);

    // 入れ替え実行
    const pid1 = tables[t1].player_ids[s1];
    const pid2 = tables[t2].player_ids[s2];
    tables[t1].player_ids[s1] = pid2;
    tables[t2].player_ids[s2] = pid1;

    return { rounds, swapInfo: { rIdx, t1, t2, s1, s2 } };
};

/**
 * attemptSwap で行った入れ替えを元に戻す。
 */
const undoSwap = (rounds: Round[], swapInfo: SwapInfo | null): void => {
    if (!swapInfo) return;
    const { rIdx, t1, t2, s1, s2 } = swapInfo;
    const tables = rounds[rIdx].tables;

    // 再度入れ替えることで元に戻る
    const pid1 = tables[t1].player_ids[s1];
    const pid2 = tables[t2].player_ids[s2];
    tables[t1].player_ids[s1] = pid2;
    tables[t2].player_ids[s2] = pid1;
};
