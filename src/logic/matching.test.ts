// src/logic/matching.test.ts
// 卓組みアルゴリズムのテスト。`npm test` で実行する。

import { describe, it, expect } from 'vitest';
import { generateOptimizedMultiRounds } from './matching';
import type { Player, Round } from '../types';

// -----------------------------------------------------------------------------
// テスト用のヘルパー
// -----------------------------------------------------------------------------

/** n 人のダミー参加者を作る（紅白を交互に割り振る） */
const makePlayers = (n: number): Player[] =>
    Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        name: `P${i + 1}`,
        total_score: 0,
        games_played: 0,
        team: i % 2 === 0 ? 'red' : 'white',
    }));

/** 各プレイヤーの対局数を数える */
const countGames = (rounds: Round[]): Map<number, number> => {
    const games = new Map<number, number>();
    for (const r of rounds)
        for (const t of r.tables)
            for (const id of t.player_ids) games.set(id, (games.get(id) ?? 0) + 1);
    return games;
};

/** 各プレイヤーが東南西北それぞれに何回座ったかを数える */
const countWinds = (rounds: Round[]): Map<number, number[]> => {
    const winds = new Map<number, number[]>();
    for (const r of rounds)
        for (const t of r.tables)
            t.player_ids.forEach((id, w) => {
                const c = winds.get(id) ?? [0, 0, 0, 0];
                c[w]++;
                winds.set(id, c);
            });
    return winds;
};

// -----------------------------------------------------------------------------
// テスト本体
// -----------------------------------------------------------------------------

describe('generateOptimizedMultiRounds', () => {
    // --- 基本的な正しさ（どんな人数でも守られるべきルール） ---

    // it.each で「同じテストを条件だけ変えて何度も回す」ことができる
    it.each([8, 12, 13, 16, 17, 20, 24, 30])('%i人・4局: 卓組みとして正しい形になっている', (n) => {
        const players = makePlayers(n);
        const { rounds } = generateOptimizedMultiRounds(players, 7, 4, { seed: 1 });

        expect(rounds.length).toBeGreaterThan(0);

        for (const round of rounds) {
            // 各卓はちょうど4人
            for (const table of round.tables) expect(table.player_ids).toHaveLength(4);

            // 1つの回戦で、同じ人が2か所に出てこない & 全員がどこか（卓か抜け番）にいる
            const ids = [...round.tables.flatMap(t => t.player_ids), ...round.resting_player_ids];
            expect(new Set(ids).size).toBe(ids.length);
            expect(ids.sort((a, b) => a - b)).toEqual(players.map(p => p.id));
        }

        // 全員がちょうど4局打つ
        const games = countGames(rounds);
        for (const p of players) expect(games.get(p.id)).toBe(4);
    });

    // --- 座席のルール ---

    it.each([8, 16, 20, 30])('%i人・4局: 全員が東南西北をちょうど1回ずつ担当する', (n) => {
        const { rounds, stats } = generateOptimizedMultiRounds(makePlayers(n), 7, 4, { seed: 1 });
        for (const counts of countWinds(rounds).values()) expect(counts).toEqual([1, 1, 1, 1]);
        expect(stats.seatBalanced).toBe(true);
    });

    it('16人・6局: 座席の回数の差は1以下', () => {
        const { rounds } = generateOptimizedMultiRounds(makePlayers(16), 7, 6, { seed: 1 });
        for (const counts of countWinds(rounds).values())
            expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    });

    // --- 同卓の重複 ---

    it.each([16, 20, 24, 28, 40])('%i人・4局: 同じ相手と2回当たらない', (n) => {
        const { stats } = generateOptimizedMultiRounds(makePlayers(n), 10, 4, { seed: 1 });
        expect(stats.repeatPairs).toBe(0);
        expect(stats.maxMeet).toBe(1);
        expect(stats.lowerBoundNote).toBeUndefined();
    });

    it('12人・4局: 重複は避けられないので、その理由が返る', () => {
        const { stats } = generateOptimizedMultiRounds(makePlayers(12), 7, 4, { seed: 1 });
        expect(stats.repeatPairs).toBeGreaterThan(0);
        expect(stats.lowerBoundNote).toContain('避けられません');
    });

    // --- 卓数の配分 ---

    it('17人・4局: 卓を均等に配って（4-4-3-3-3）、重複を0にする', () => {
        const { rounds, stats } = generateOptimizedMultiRounds(makePlayers(17), 7, 4, { seed: 1 });
        expect(rounds.map(r => r.tables.length)).toEqual([4, 4, 3, 3, 3]);
        expect(stats.repeatPairs).toBe(0);
    });

    it('卓数の配分を変えても、回戦数と総卓数は変わらない', () => {
        // 30人・4局・7卓: 総卓数30、回戦数5
        const { rounds } = generateOptimizedMultiRounds(makePlayers(30), 7, 4, { seed: 1 });
        expect(rounds).toHaveLength(5);
        expect(rounds.reduce((sum, r) => sum + r.tables.length, 0)).toBe(30);
        for (const r of rounds) expect(r.tables.length).toBeLessThanOrEqual(7);
    });

    // --- 紅白戦 ---

    it('紅白戦 16人: 全卓が紅2白2になる', () => {
        const players = makePlayers(16);
        const { rounds, stats } = generateOptimizedMultiRounds(players, 7, 4, { seed: 1, teamMode: true });
        const teamOf = new Map(players.map(p => [p.id, p.team]));
        for (const r of rounds)
            for (const t of r.tables) {
                const red = t.player_ids.filter(id => teamOf.get(id) === 'red').length;
                expect(red).toBe(2);
            }
        expect(stats.teamPenalty).toBe(0);
    });

    // --- 再現性 ---

    it('同じシードなら同じ卓組みになる', () => {
        const a = generateOptimizedMultiRounds(makePlayers(20), 7, 4, { seed: 42 });
        const b = generateOptimizedMultiRounds(makePlayers(20), 7, 4, { seed: 42 });
        expect(a.rounds).toEqual(b.rounds);
    });

    // --- 境界値・異常系 ---

    it('4人未満なら空を返す', () => {
        expect(generateOptimizedMultiRounds(makePlayers(3), 7, 4).rounds).toEqual([]);
    });

    it('全員を同じ局数にできない（21人×5局は4で割り切れない）なら空を返す', () => {
        expect(generateOptimizedMultiRounds(makePlayers(21), 7, 5).rounds).toEqual([]);
    });

    // --- 速さ ---

    it('30人・4局が1秒以内に終わる', () => {
        const start = performance.now();
        generateOptimizedMultiRounds(makePlayers(30), 7, 4);
        expect(performance.now() - start).toBeLessThan(1000);
    });
});
