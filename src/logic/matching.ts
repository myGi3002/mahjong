// src/logic/matching.ts
// 麻雀大会の卓組み自動生成（4人打ち・複数回戦）。
//
// 方針
//  1. 抜け番を先に確定する（円環スライディングウィンドウ。全員がちょうど targetGames 回打つ）
//     回戦ごとの卓数は「均等」と「前詰め」の2通りを試し、重複が少ない方を採用する
//  2. 「誰と誰が同卓するか」だけを焼きなまし法＋差分計算で最適化する（座席は考えない）
//  3. 卓組みが決まった後、座席（東南西北）を二部グラフの辺彩色で厳密に割り当てる
//     → 4回戦なら全員が東南西北をちょうど1回ずつ経験する（König の定理により常に解が存在）
//
// 座席の条件をペナルティから外したことで、目的関数は「同卓の重複」（紅白戦では＋チーム構成）だけになり、
// 2つの条件が邪魔し合って局所解に詰まる問題がなくなった。

import type { Player, Round, Table } from '../types';

// =============================================================================
// 公開型
// =============================================================================

export interface MatchingOptions {
    /** 1回の焼きなましの試行回数 */
    iterations?: number;
    /** 焼きなましのやり直し回数 */
    restarts?: number;
    /** 乱数シード（同じシード・同じ入力なら同じ卓組みになる）。省略時はランダム */
    seed?: number;
    /** 紅白戦: 各卓のチーム構成を紅2白2に近づける */
    teamMode?: boolean;
}

export interface MatchingStats {
    /** 2回以上同卓したペアの数 */
    repeatPairs: number;
    /** 同じ2人の最大同卓回数 */
    maxMeet: number;
    /** 紅白戦: 紅2白2になっていない卓の数（teamMode でないときは 0） */
    teamPenalty: number;
    /** 全員の座席（東南西北）の回数の差が1以下になっているか */
    seatBalanced: boolean;
    /** 使った乱数シード（同じ卓組みを再現するときに使う） */
    seed: number;
    /** 同卓の重複が人数的に避けられない場合の理由 */
    lowerBoundNote?: string;
}

export interface MatchingResult {
    rounds: Round[];
    stats: MatchingStats;
}

// =============================================================================
// 定数
// =============================================================================

/** 1卓あたりの座席数（東南西北） */
const SEATS_PER_TABLE = 4;

const DEFAULT_ITERATIONS = 50000;
const DEFAULT_RESTARTS = 20;

/** 同卓重複の重み */
const W_MEET = 1000;
/** 紅白戦のチーム構成の重み */
const W_TEAM = 300;

// =============================================================================
// 乱数（シード付き）
// =============================================================================

const mulberry32 = (seed: number) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

const shuffle = <T,>(arr: T[], rnd: () => number): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
};

/** 同卓回数 m のペアのコスト。m(m-1)/2 なので、3回同卓を2回同卓2組より重く罰する */
const meetCost = (m: number): number => (m * (m - 1)) / 2;

// =============================================================================
// 1. 抜け番の確定
// =============================================================================

/**
 * 各回戦の卓数の配分の候補を返す。回戦数と総卓数はどの候補でも同じ。
 *
 * - 1回戦あたりの最大卓数 C = min(maxTables, floor(N / 4))
 * - 総卓数 T = ceil(N × 対局数 / 4)、回戦数 R = ceil(T / C)
 * - 均等: 各回戦の卓数の差が1以下（例: 17人4局 → 4-4-3-3-3）
 * - 前詰め: 最初の R-1 回戦は C 卓、最終回戦のみ余り（例: 17人4局 → 4-4-4-4-1）
 *
 * 配分によって重複の最小値が変わる（17人なら均等で0組、前詰めで2組）。
 * どちらが良いかは人数次第なので、両方で解いて良い方を採用する。均等を先に並べ、同点なら均等を選ぶ
 * （最終回戦で大勢が待つだけ、という状況を避けられるため）。
 */
const candidateLayouts = (n: number, maxTables: number, targetGames: number): number[][] => {
    const tablesPerFullRound = Math.min(maxTables, Math.floor(n / SEATS_PER_TABLE));
    if (tablesPerFullRound <= 0) return [];

    const totalTables = Math.ceil((n * targetGames) / SEATS_PER_TABLE);
    if (totalTables <= 0) return [];

    const roundCount = Math.ceil(totalTables / tablesPerFullRound);

    const base = Math.floor(totalTables / roundCount);
    const extra = totalTables % roundCount;
    const balanced = Array.from({ length: roundCount }, (_, r) => base + (r < extra ? 1 : 0));

    const frontLoaded = Array.from({ length: roundCount }, (_, r) =>
        Math.min(tablesPerFullRound, totalTables - r * tablesPerFullRound)
    );

    const same = balanced.every((t, r) => t === frontLoaded[r]);
    return same ? [balanced] : [balanced, frontLoaded];
};

/**
 * 卓数の配分 layout に従って、各回戦の参加者（プレイヤーの index）を決める。
 *
 * 抜け番はプレイヤーを円環とみなしてポインタ位置から連続で選び、選んだ分だけポインタを進める。
 * 窓が重ならず隙間なく周回するので、全員がちょうど targetGames 回打つ。
 *
 * 対局回数の検証に失敗した場合（理論上は起きない）は null を返す。
 */
const assignParticipants = (
    n: number,
    layout: number[],
    targetGames: number,
    rnd: () => number
): { playing: number[][]; resting: number[][] } | null => {
    const circle = shuffle([...Array(n).keys()], rnd);
    const games = new Array<number>(n).fill(0);
    const playing: number[][] = [];
    const resting: number[][] = [];

    let pointer = 0;
    for (const tableCount of layout) {
        const restCount = n - tableCount * SEATS_PER_TABLE;

        const rest: number[] = [];
        for (let i = 0; i < restCount; i++) rest.push(circle[(pointer + i) % n]);
        pointer = (pointer + restCount) % n;

        const restSet = new Set(rest);
        const play = [...Array(n).keys()].filter(i => !restSet.has(i));
        play.forEach(i => games[i]++);
        playing.push(play);
        resting.push(rest);
    }

    if (!games.every(g => g === targetGames)) return null;
    return { playing, resting };
};

// =============================================================================
// 2. 卓組みの最適化（焼きなまし法＋差分計算）
// =============================================================================

/**
 * 「誰と誰が同卓するか」だけを最適化する。座席は考えない。
 * 同一回戦の別の卓にいる2人を入れ替える操作で探索し、コストの変化は
 * 入れ替えた2人に関係するペアだけを見る差分計算で求める（1回あたり定数時間）。
 */
const solveGroups = (
    n: number,
    playing: number[][],
    teamOf: number[],
    iterations: number,
    teamMode: boolean,
    rnd: () => number
): { groups: number[][][]; cost: number } => {
    const meet = new Int32Array(n * n);
    const groups: number[][][] = playing.map(ps => {
        const s = shuffle([...ps], rnd);
        const g: number[][] = [];
        for (let i = 0; i < s.length; i += SEATS_PER_TABLE) g.push(s.slice(i, i + SEATS_PER_TABLE));
        return g;
    });

    for (const g of groups)
        for (const t of g)
            for (let a = 0; a < 4; a++)
                for (let b = a + 1; b < 4; b++) {
                    meet[t[a] * n + t[b]]++;
                    meet[t[b] * n + t[a]]++;
                }

    /** 紅2白2からのズレ（チーム未設定のプレイヤーは数えない） */
    const teamCost = (t: number[]): number => {
        if (!teamMode) return 0;
        let red = 0, white = 0;
        for (const p of t) {
            if (teamOf[p] === 0) red++;
            else if (teamOf[p] === 1) white++;
        }
        return Math.abs(red - 2) + Math.abs(white - 2);
    };

    let cost = 0;
    for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) cost += W_MEET * meetCost(meet[i * n + j]);
    for (const g of groups) for (const t of g) cost += W_TEAM * teamCost(t);

    /** 卓Aの ia 番目と卓Bの ib 番目を入れ替えたときのコスト変化 */
    const delta = (A: number[], ia: number, B: number[], ib: number): number => {
        const a = A[ia], b = B[ib];
        let d = 0;
        for (let k = 0; k < 4; k++) {
            if (k !== ia) {
                const x = A[k];
                d -= meet[a * n + x] - 1; // a が A から抜ける: C(m)→C(m-1) で -(m-1)
                d += meet[b * n + x];     // b が A に入る:   C(m)→C(m+1) で +m
            }
            if (k !== ib) {
                const y = B[k];
                d -= meet[b * n + y] - 1;
                d += meet[a * n + y];
            }
        }
        d *= W_MEET;
        if (teamMode) {
            const before = teamCost(A) + teamCost(B);
            A[ia] = b; B[ib] = a;
            const after = teamCost(A) + teamCost(B);
            A[ia] = a; B[ib] = b;
            d += W_TEAM * (after - before);
        }
        return d;
    };

    const applySwap = (A: number[], ia: number, B: number[], ib: number) => {
        const a = A[ia], b = B[ib];
        for (let k = 0; k < 4; k++) {
            if (k !== ia) {
                const x = A[k];
                meet[a * n + x]--; meet[x * n + a]--;
                meet[b * n + x]++; meet[x * n + b]++;
            }
            if (k !== ib) {
                const y = B[k];
                meet[b * n + y]--; meet[y * n + b]--;
                meet[a * n + y]++; meet[y * n + a]++;
            }
        }
        A[ia] = b; B[ib] = a;
    };

    const snapshot = () => groups.map(g => g.map(t => [...t]));
    let best = cost;
    let bestGroups = snapshot();

    // 2卓以上ある回戦がなければ入れ替えようがない
    const swappableRounds = groups.map((g, r) => (g.length >= 2 ? r : -1)).filter(r => r >= 0);
    if (swappableRounds.length === 0) return { groups: bestGroups, cost: best };

    const T0 = W_MEET * 2;
    const T1 = W_MEET * 0.02;

    for (let it = 0; it < iterations && best > 0; it++) {
        const r = swappableRounds[Math.floor(rnd() * swappableRounds.length)];
        const g = groups[r];
        const ta = Math.floor(rnd() * g.length);
        let tb = Math.floor(rnd() * (g.length - 1));
        if (tb >= ta) tb++;
        const ia = Math.floor(rnd() * 4);
        const ib = Math.floor(rnd() * 4);

        const d = delta(g[ta], ia, g[tb], ib);
        const temp = T0 * Math.pow(T1 / T0, it / iterations);
        if (d <= 0 || rnd() < Math.exp(-d / temp)) {
            applySwap(g[ta], ia, g[tb], ib);
            cost += d;
            if (cost < best) {
                best = cost;
                bestGroups = snapshot();
            }
        }
    }
    return { groups: bestGroups, cost: best };
};

// =============================================================================
// 3. 座席割り当て（二部グラフの辺彩色）
// =============================================================================

/**
 * 頂点: プレイヤー と 卓(回戦×卓)。辺: 「そのプレイヤーがその卓に座る」。色 = 風（0:東 1:南 2:西 3:北）。
 * 卓の中で風が重ならず、プレイヤーの中でも風が重ならないように4色で塗る。
 *
 * 5局以上打つ人は次数が4を超えるので、プレイヤーを「4局ずつの塊」に分けた頂点にする。
 * すると各頂点の次数は4以下になり、König の定理により必ず4色で塗れる。
 * 塊の中では風が重ならないので、全体でも各風の回数の差は1以下になる。
 *
 * 辺を1本ずつ足し、色がぶつかったら交互パス（Kempe chain）を反転して空ける。探索はいらない。
 *
 * @returns winds[r][t][k] = groups[r][t][k] の風
 */
const assignWinds = (n: number, groups: number[][][]): number[][][] => {
    // プレイヤー p の何局目かを数えて、塊の頂点番号を決める
    const gameIdx = new Array<number>(n).fill(0);
    const chunkVertex = new Map<string, number>();
    let V = 0;
    const playerVertex = (p: number): number => {
        const key = `${p}:${Math.floor(gameIdx[p]++ / SEATS_PER_TABLE)}`;
        let v = chunkVertex.get(key);
        if (v === undefined) {
            v = V++;
            chunkVertex.set(key, v);
        }
        return v;
    };

    // 先にプレイヤー側の頂点番号を確定させる（回戦順に数える）
    const edgePlayerVertex: number[][][] = groups.map(g => g.map(t => t.map(p => playerVertex(p))));
    const tableBase = V;
    let tableCount = 0;
    groups.forEach(g => (tableCount += g.length));
    const totalV = tableBase + tableCount;

    // at[v][c] = 色 c の辺でつながる相手頂点（なければ -1）
    const at: number[][] = Array.from({ length: totalV }, () => [-1, -1, -1, -1]);
    const free = (v: number): number => at[v].findIndex(x => x < 0);

    let tv = tableBase;
    groups.forEach((g, r) =>
        g.forEach((table, t) => {
            table.forEach((_, k) => {
                const u = edgePlayerVertex[r][t][k];
                const a = free(u);
                const b = free(tv);
                if (at[tv][a] >= 0) {
                    // 卓側で色 a が使用中 → 卓から始まる a/b 交互パスの色を入れ替えて a を空ける。
                    // 二部グラフなのでこのパスが u に届くことはなく、u 側の a は空いたまま。
                    const path: number[] = [tv];
                    let cur = tv;
                    let c = a;
                    while (at[cur][c] >= 0) {
                        cur = at[cur][c];
                        path.push(cur);
                        c = c === a ? b : a;
                    }
                    const edges: [number, number, number][] = [];
                    let col = a;
                    for (let i = 0; i + 1 < path.length; i++) {
                        edges.push([path[i], path[i + 1], col]);
                        col = col === a ? b : a;
                    }
                    for (const [x, y, cc] of edges) { at[x][cc] = -1; at[y][cc] = -1; }
                    for (const [x, y, cc] of edges) {
                        const nc = cc === a ? b : a;
                        at[x][nc] = y; at[y][nc] = x;
                    }
                }
                at[u][a] = tv;
                at[tv][a] = u;
            });
            tv++;
        })
    );

    tv = tableBase;
    return groups.map((g, r) =>
        g.map((table, t) => {
            const v = tv++;
            return table.map((_, k) => at[v].indexOf(edgePlayerVertex[r][t][k]));
        })
    );
};

// =============================================================================
// メイン関数
// =============================================================================

/**
 * 最適化された卓組みスケジュールを生成する。
 *
 * @param players              - 参加プレイヤーの配列
 * @param maxTables            - 使用できる最大卓数
 * @param targetGamesPerPerson - 1人あたりの対局数
 * @param options              - 焼きなましの設定・乱数シード・紅白戦モード
 * @returns 卓組み（player_ids[0] が東家）と統計情報。生成できない場合 rounds は空配列
 */
export const generateOptimizedMultiRounds = (
    players: Player[],
    maxTables: number,
    targetGamesPerPerson: number | string,
    options: MatchingOptions = {}
): MatchingResult => {
    const seed = options.seed ?? Math.floor(Math.random() * 0x7fffffff);
    const emptyStats: MatchingStats = { repeatPairs: 0, maxMeet: 0, teamPenalty: 0, seatBalanced: true, seed };
    const targetGames = Number(targetGamesPerPerson) || 1;
    const n = players?.length ?? 0;
    if (n < SEATS_PER_TABLE) return { rounds: [], stats: emptyStats };

    const rnd = mulberry32(seed);
    const teamMode = !!options.teamMode;
    const teamOf = players.map(p => (p.team === 'red' ? 0 : p.team === 'white' ? 1 : -1));

    const iterations = options.iterations ?? DEFAULT_ITERATIONS;
    const restarts = options.restarts ?? DEFAULT_RESTARTS;

    // 卓数の配分の候補ごとに 1.抜け番の確定 → 2.卓組みの最適化 を行い、コストが最小のものを採用する
    let best: { groups: number[][][]; cost: number; resting: number[][] } | null = null;
    for (const layout of candidateLayouts(n, maxTables, targetGames)) {
        const schedule = assignParticipants(n, layout, targetGames, rnd);
        if (!schedule) continue;

        for (let k = 0; k < restarts; k++) {
            const res = solveGroups(n, schedule.playing, teamOf, iterations, teamMode, rnd);
            if (!best || res.cost < best.cost) best = { ...res, resting: schedule.resting };
            if (best.cost === 0) break;
        }
        if (best?.cost === 0) break;
    }
    if (!best) return { rounds: [], stats: emptyStats };
    const groups = best.groups;
    const resting = best.resting;

    // 3. 座席の割り当て
    const winds = assignWinds(n, groups);

    // 結果の組み立て
    const rounds: Round[] = groups.map((g, r) => ({
        round_number: r + 1,
        tables: g.map((table, t): Table => {
            const ids = new Array<number>(SEATS_PER_TABLE);
            table.forEach((p, k) => { ids[winds[r][t][k]] = players[p].id; });
            return {
                table_id: t + 1,
                player_ids: ids,
                scores: [0, 0, 0, 0],
                points: [0, 0, 0, 0],
                is_recorded: false,
            };
        }),
        resting_player_ids: resting[r].map(i => players[i].id),
    }));

    return { rounds, stats: computeStats(rounds, players, groups, teamOf, teamMode, targetGames, seed) };
};

// =============================================================================
// 統計
// =============================================================================

const computeStats = (
    rounds: Round[],
    players: Player[],
    groups: number[][][],
    teamOf: number[],
    teamMode: boolean,
    targetGames: number,
    seed: number
): MatchingStats => {
    const n = players.length;
    const meet = new Map<string, number>();
    const seatCounts = new Map<number, number[]>(players.map(p => [p.id, [0, 0, 0, 0]]));

    for (const rd of rounds)
        for (const tb of rd.tables) {
            tb.player_ids.forEach((id, w) => { seatCounts.get(id)![w]++; });
            for (let a = 0; a < 4; a++)
                for (let b = a + 1; b < 4; b++) {
                    const x = tb.player_ids[a], y = tb.player_ids[b];
                    const key = x < y ? `${x}-${y}` : `${y}-${x}`;
                    meet.set(key, (meet.get(key) ?? 0) + 1);
                }
        }

    const counts = [...meet.values()];
    const seatBalanced = [...seatCounts.values()].every(c => Math.max(...c) - Math.min(...c) <= 1);

    let teamPenalty = 0;
    if (teamMode)
        for (const g of groups)
            for (const t of g) {
                const red = t.filter(p => teamOf[p] === 0).length;
                const white = t.filter(p => teamOf[p] === 1).length;
                if (red !== 2 || white !== 2) teamPenalty++;
            }

    // 1人あたり 3×対局数 人と当たる。それが自分以外の人数を超えると重複は避けられない
    const opponentsNeeded = 3 * targetGames;
    const lowerBoundNote =
        opponentsNeeded > n - 1
            ? `${n}人で${targetGames}局打つと、1人あたり延べ${opponentsNeeded}人と当たります。自分以外の参加者は${n - 1}人しかいないため、同卓の重複は避けられません。`
            : undefined;

    return {
        repeatPairs: counts.filter(m => m >= 2).length,
        maxMeet: counts.length ? Math.max(...counts) : 0,
        teamPenalty,
        seatBalanced,
        seed,
        lowerBoundNote,
    };
};
