// src/services/StorageService.ts
import { doc, getDoc, getDocs, collection, setDoc, deleteDoc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { runRecalculation, calculatePoints } from '../logic/calc';
import { generateNextStageRounds, calcAdvancement } from '../logic/tournament';
import { generateShortId } from '../utils/shortId';
import type {
    Tournament, TournamentMode, TournamentSettings,
    MaxGames, Round, Table, StageConfig, Stage, Player,
} from '../types';

const COLLECTION = 'tournaments';

// =============================================================================
// バリデーション
// =============================================================================

const isValidTournament = (data: unknown): data is Tournament => {
    if (typeof data !== 'object' || data === null) return false;
    const d = data as Record<string, unknown>;
    return (
        typeof d.tournament_info === 'object' && d.tournament_info !== null &&
        Array.isArray(d.players) &&
        Array.isArray(d.rounds)
    );
};

// =============================================================================
// 共有ID生成（衝突チェック付き）
// =============================================================================

const generateUniqueId = async (): Promise<string> => {
    for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateShortId();
        const snap = await getDoc(doc(db, COLLECTION, candidate));
        if (!snap.exists()) return candidate;
    }
    throw new Error('共有IDの生成に失敗しました。もう一度お試しください。');
};

// =============================================================================
// トランザクション共通ヘルパー
// =============================================================================

/**
 * 現在のドキュメントを読み、mutate() の結果を書き戻す。
 * 複数端末が同時に別の卓を編集するケースを想定し、
 * 全ての書き込みメソッドはこのトランザクション経由で行う。
 */
const withTransaction = (
    id: string,
    mutate: (data: Tournament) => Tournament,
): Promise<Tournament> => {
    const ref = doc(db, COLLECTION, id);
    return runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error(`大会「${id}」が見つかりません。`);
        const current = snap.data() as Tournament;
        const next = mutate(current);
        const finalData = current.tournament_info.mode === 'tournament'
            ? next
            : runRecalculation(next);
        tx.set(ref, finalData);
        return finalData;
    });
};

const defaultSettings = (): TournamentSettings => ({
    uma_type: '10-30',
    start_pts: 250,
    return_pts: 300,
    shizumi_uma: {
        '1': [12, -1, -3, -8],
        '2': [8, 4, -4, -8],
        '3': [8, 3, 1, -12],
    },
});

// =============================================================================
// StorageService
// =============================================================================

export const StorageService = {

    getTournament: async (id: string): Promise<Tournament | null> => {
        try {
            const snap = await getDoc(doc(db, COLLECTION, id));
            if (!snap.exists()) return null;
            const data = snap.data();
            if (!isValidTournament(data)) {
                console.warn(`[StorageService] 大会「${id}」のデータ形式が不正です。`);
                return null;
            }
            return data;
        } catch (e) {
            console.error(`[StorageService] 大会「${id}」の取得に失敗しました。`, e);
            return null;
        }
    },

    saveTournament: async (id: string, data: Tournament): Promise<Tournament> => {
        try {
            const updated = data.tournament_info.mode === 'tournament'
                ? data
                : runRecalculation(data);
            await setDoc(doc(db, COLLECTION, id), updated);
            return updated;
        } catch (e) {
            console.error(`[StorageService] 大会「${id}」の保存に失敗しました。`, e);
            return data;
        }
    },

    /** 通常モード・紅白戦モードの大会作成 */
    createTournament: async (
        name: string,
        maxTables: number,
        maxGames: MaxGames,
        mode: TournamentMode,
        editPin: string,
    ): Promise<string> => {
        const id = await generateUniqueId();
        const data: Tournament = {
            tournament_info: {
                name,
                max_tables: maxTables,
                max_games: maxGames,
                mode,
                settings: defaultSettings(),
            },
            players: [],
            rounds: [],
            editPin,
            status: 'ongoing',
        };
        await setDoc(doc(db, COLLECTION, id), data);
        return id;
    },

    /**
     * トーナメントモードの大会作成。
     * calcTournamentStages() で生成したステージ構成を受け取って保存する。
     */
    createTournamentMode: async (
        name: string,
        maxTables: number,
        stages: StageConfig[],
        totalPlayers: number,
        editPin: string,
    ): Promise<string> => {
        const id = await generateUniqueId();
        const data: Tournament = {
            tournament_info: {
                name,
                max_tables: maxTables,
                max_games: 'フリー',    // トーナメントでは使わない
                mode: 'tournament',
                settings: defaultSettings(),
                tournament_config: {
                    total_players: totalPlayers,
                    stages,
                    current_stage_index: 0,
                },
            },
            players: [],
            rounds: [],
            stages: [],
            editPin,
            status: 'ongoing',
        };
        await setDoc(doc(db, COLLECTION, id), data);
        return id;
    },

    /**
     * トーナメントの最初のステージを開始する。
     * 参加者登録が完了したあとに呼ぶ。
     */
    startTournamentFirstStage: (id: string): Promise<Tournament> =>
        withTransaction(id, (data) => {
            if (data.tournament_info.mode !== 'tournament') return data;
            const config = data.tournament_info.tournament_config;
            if (!config || config.stages.length === 0) return data;

            const firstConfig = config.stages[0];
            const allPlayerIds = data.players.map(p => p.id);
            const seedCount = firstConfig.seed_count;

            const shuffled = [...allPlayerIds].sort(() => Math.random() - 0.5);
            const seedIds = shuffled.slice(0, seedCount);
            const participants = shuffled.slice(seedCount);

            const rounds = generateNextStageRounds(
                participants,
                null,
                firstConfig.table_count,
                firstConfig.hansou,
            );

            const firstStage: Stage = {
                stage_number: 1,
                stage_name: firstConfig.stage_name,
                rounds,
                seed_player_ids: seedIds,
                advanced_player_ids: [],
                wildcard_player_ids: [],
                is_completed: false,
            };

            return { ...data, stages: [firstStage] };
        }),

    /**
     * トーナメントの点数を保存する。
     * stageNum・roundNum・tableId を使って該当の卓を特定する。
     */
    submitTournamentScore: (
        id: string,
        stageNum: number,
        roundNum: number,
        tableId: number,
        rawScores: number[],
    ): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const stages = [...(data.stages ?? [])];
            const stage = { ...stages[stageNum - 1] };
            const rounds = [...stage.rounds];
            const round = { ...rounds[roundNum - 1] };
            let found = false;
            round.tables = round.tables.map(t => {
                if (t.table_id !== tableId) return t;
                found = true;
                return {
                    ...t,
                    scores: rawScores,
                    points: calculatePoints(rawScores, data.tournament_info.settings),
                    is_recorded: true,
                };
            });
            if (!found) throw new Error(`tableId ${tableId} が見つかりません`);
            rounds[roundNum - 1] = round;
            stage.rounds = rounds;
            stages[stageNum - 1] = stage;
            return { ...data, stages };
        }),

    saveAllRounds: (id: string, newRounds: Round[]): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const startNum = data.rounds.length;
            const adjustedRounds = newRounds.map((r, i) => ({
                ...r,
                round_number: startNum + i + 1,
            }));
            return { ...data, rounds: [...data.rounds, ...adjustedRounds] };
        }),

    addPlayer: (id: string, playerName: string): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const newId = data.players.length > 0
                ? Math.max(...data.players.map(p => p.id)) + 1
                : 1;
            const newPlayer: Player = {
                id: newId,
                name: playerName,
                total_score: 0,
                games_played: 0,
                team: 'white',
            };
            return { ...data, players: [...data.players, newPlayer] };
        }),

    togglePlayerTeam: (id: string, playerId: number): Promise<Tournament> =>
        withTransaction(id, (data) => ({
            ...data,
            players: data.players.map((p): Player =>
                p.id === playerId ? { ...p, team: p.team === 'red' ? 'white' : 'red' } : p
            ),
        })),

    /** 大会開始前のプレイヤー削除（rounds/tablesにIDが参照されていない前提） */
    removePlayer: (id: string, playerId: number): Promise<Tournament> =>
        withTransaction(id, (data) => ({
            ...data,
            players: data.players.filter(p => p.id !== playerId),
        })),

    shuffleTeams: (id: string): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const shuffled = [...data.players].sort(() => Math.random() - 0.5);
            return {
                ...data,
                players: data.players.map((p): Player => {
                    const index = shuffled.findIndex(s => s.id === p.id);
                    return { ...p, team: index % 2 === 0 ? 'red' : 'white' };
                }),
            };
        }),

    updatePlayerName: (id: string, playerId: number, newName: string): Promise<Tournament> =>
        withTransaction(id, (data) => ({
            ...data,
            players: data.players.map(p =>
                p.id === playerId ? { ...p, name: newName } : p
            ),
        })),

    startRound: async (id: string, tables: Table[], restingPlayerIds: number[]): Promise<number> => {
        let newRoundNumber = 0;
        await withTransaction(id, (data) => {
            newRoundNumber = data.rounds.length + 1;
            const newRound: Round = {
                round_number: newRoundNumber,
                tables,
                resting_player_ids: restingPlayerIds,
            };
            return { ...data, rounds: [...data.rounds, newRound] };
        });
        return newRoundNumber;
    },

    submitScore: (
        id: string,
        roundNum: number,
        tableId: number,
        rawScores: number[]
    ): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const rounds = [...data.rounds];
            const round = { ...rounds[roundNum - 1] };
            let found = false;
            round.tables = round.tables.map(t => {
                if (t.table_id !== tableId) return t;
                found = true;
                return { ...t, scores: rawScores, is_recorded: true };
            });
            if (!found) throw new Error(`tableId ${tableId} が見つかりません`);
            rounds[roundNum - 1] = round;
            return { ...data, rounds };
        }),

    updateSettings: (id: string, newSettings: TournamentSettings): Promise<Tournament> =>
        withTransaction(id, (data) => ({
            ...data,
            tournament_info: { ...data.tournament_info, settings: newSettings },
        })),

    /** 大会を終了状態にする。以後、全端末がPINなしで編集できるようになる */
    finishTournament: (id: string): Promise<Tournament> =>
        withTransaction(id, (data) => ({ ...data, status: 'finished' })),

    /**
     * ステージ完了後、勝ち上がりを確定して次ステージへ進める
     * （TournamentDashboard の「次のステージへ」ボタン用）。
     */
    advanceStage: (id: string): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const config = data.tournament_info.tournament_config;
            const stages = data.stages ?? [];
            if (!config) return data;
            const currentStageIdx = config.current_stage_index;
            const currentStage = stages[currentStageIdx];
            const currentStageConfig = config.stages[currentStageIdx];
            if (!currentStage || !currentStageConfig) return data;

            const { advanced, wildcard } = calcAdvancement(currentStage, currentStageConfig);

            const updatedStages = [...stages];
            updatedStages[currentStageIdx] = {
                ...currentStage,
                advanced_player_ids: advanced,
                wildcard_player_ids: wildcard,
                is_completed: true,
            };

            return {
                ...data,
                stages: updatedStages,
                tournament_info: {
                    ...data.tournament_info,
                    tournament_config: {
                        ...config,
                        current_stage_index: currentStageIdx + 1,
                    },
                },
            };
        }),

    /**
     * 卓組み確認画面（TournamentRoundPrepare）で確定した内容を、
     * 現在のステージのデータとして保存する。
     */
    confirmStageRounds: (
        id: string,
        stageRounds: Round[],
        seedPlayerIds: number[],
    ): Promise<Tournament> =>
        withTransaction(id, (data) => {
            const config = data.tournament_info.tournament_config;
            const stages = data.stages ?? [];
            if (!config) return data;
            const stageIdx = config.current_stage_index;
            const stageConfig = config.stages[stageIdx];

            const newStage: Stage = {
                stage_number: stageConfig.stage_number,
                stage_name: stageConfig.stage_name,
                rounds: stageRounds,
                seed_player_ids: seedPlayerIds,
                advanced_player_ids: [],
                wildcard_player_ids: [],
                is_completed: false,
            };

            const updatedStages = [...stages];
            updatedStages[stageIdx] = newStage;

            return { ...data, stages: updatedStages };
        }),

    /** 大会検索用に、全大会のID・大会名だけを取得する */
    listTournamentSummaries: async (): Promise<{ id: string; name: string }[]> => {
        try {
            const snap = await getDocs(collection(db, COLLECTION));
            return snap.docs.map(d => ({
                id: d.id,
                name: (d.data() as Tournament).tournament_info?.name ?? '',
            }));
        } catch (e) {
            console.error('[StorageService] 大会一覧の取得に失敗しました。', e);
            return [];
        }
    },

    exportJSON: async (id: string): Promise<boolean> => {
        const data = await StorageService.getTournament(id);
        if (!data) return false;
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${data.tournament_info.name || id}.json`;
        a.click();
        return true;
    },

    deleteTournament: async (id: string): Promise<void> => {
        await deleteDoc(doc(db, COLLECTION, id));
    },
};
