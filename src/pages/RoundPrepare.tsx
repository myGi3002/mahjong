// src/pages/RoundPrepare.tsx
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import PinLockModal from '../components/common/PinLockModal';
import { generateOptimizedMultiRounds } from '../logic/matching';
import html2canvas from 'html2canvas';
import AlertCard from '../components/common/AlertCard';
import LoadingScreen from '../components/common/LoadingScreen';
import styles from '../styles/pages/RoundPrepare.module.css';
import type { Tournament, Round, Player } from '../types';

// 編集中だけ使うローカル型。空席を null で表現できるよう Table とは別に持つ。
type DraftTable = { table_id: number; seats: (number | null)[] };
type DraftRound = { round_number: number; tables: DraftTable[] };

const WINDS = ['東', '南', '西', '北'];

/** generateOptimizedMultiRounds の結果を編集可能な下書きグリッドへ変換する。
 *  卓数が足りず抜け番の帳尻合わせに追加回戦が必要な場合、結果の回戦数は
 *  max_games（1人あたりの対局数）より多くなり得るため、回戦数・卓数は
 *  常に result の実際の内容に合わせる（max_games を上限として打ち切らない）。 */
const mapAlgorithmResultToDraft = (
    result: Round[],
    fallbackTableCount: number
): DraftRound[] =>
    result.map((src, ri) => {
        const tableCount = src.tables.length || fallbackTableCount;
        return {
            round_number: ri + 1,
            tables: Array.from({ length: tableCount }, (_, ti) => {
                const srcPlayerIds = src.tables[ti]?.player_ids ?? [];
                const seats: (number | null)[] = [null, null, null, null];
                srcPlayerIds.slice(0, 4).forEach((pid, i) => { seats[i] = pid; });
                return { table_id: ti + 1, seats };
            }),
        };
    });

const getSeatedIds = (round: DraftRound): Set<number> =>
    new Set(round.tables.flatMap(t => t.seats).filter((x): x is number => x !== null));

const getPoolIds = (players: Player[], round: DraftRound): number[] => {
    const seatedIds = getSeatedIds(round);
    return players.map(p => p.id).filter(id => !seatedIds.has(id));
};

const isRoundComplete = (round: DraftRound): boolean =>
    round.tables.every(t => t.seats.every(s => s !== null));

/** 確定保存用に DraftRound[] を Round[] へ変換する（全ラウンド完了が前提）。 */
const draftToRounds = (draftRounds: DraftRound[], players: Player[]): Round[] =>
    draftRounds.map(r => ({
        round_number: r.round_number,
        tables: r.tables.map(t => ({
            table_id: t.table_id,
            player_ids: t.seats as number[],
            scores: [0, 0, 0, 0],
            points: [0, 0, 0, 0],
            is_recorded: false,
        })),
        resting_player_ids: getPoolIds(players, r),
    }));

const RoundPrepare = () => {
    const { filename } = useParams<{ filename: string }>();
    const navigate = useNavigate();
    const exportRef = useRef<HTMLDivElement>(null);
    const { tournament, loading } = useTournament(filename);
    const { isUnlocked, showModal, requestUnlock, attemptUnlock, closeModal } = usePinGuard(tournament, filename);
    const [draftRounds, setDraftRounds] = useState<DraftRound[]>([]);
    const [activeRoundIdx, setActiveRoundIdx] = useState(0);
    const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
    const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
    /** 人数的に同卓の重複が避けられない場合の理由（アルゴリズムが返す） */
    const [matchingNote, setMatchingNote] = useState<string | undefined>(undefined);

    /** 編集操作（再構成・開始）を実行する前にPINロックを確認する */
    const guard = (action: () => void) => {
        if (isUnlocked) {
            action();
            return;
        }
        setPendingAction(() => action);
        requestUnlock();
    };

    const handleModalSuccess = () => {
        pendingAction?.();
        setPendingAction(null);
    };

    // 他端末の更新で上書きされないよう、初期生成は初回ロード時にだけ行う
    const seededRef = useRef(false);

    const runRandomFill = (tData: Tournament, targetGames: number) => {
        const { rounds, stats } = generateOptimizedMultiRounds(
            tData.players,
            tData.tournament_info.max_tables,
            targetGames,
            { teamMode: tData.tournament_info.mode === 'kouhaku' }
        );
        setDraftRounds(mapAlgorithmResultToDraft(rounds, tData.tournament_info.max_tables));
        setMatchingNote(stats.lowerBoundNote);
        setSelectedPlayerId(null);
    };

    const handleExportImage = async () => {
        const element = exportRef.current;
        if (!element || !tournament) return;
        element.style.display = 'block';
        const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff' });
        element.style.display = 'none';
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const link = document.createElement('a');
        link.download = `${tournament.tournament_info.name}_対戦表.jpg`;
        link.href = dataUrl;
        link.click();
    };

    useEffect(() => {
        if (!tournament || seededRef.current) return;
        seededRef.current = true;
        const defaultCount = parseInt(tournament.tournament_info.max_games) || 4;
        runRandomFill(tournament, defaultCount);
    }, [tournament]);

    const handleRandomFill = () => {
        if (!tournament) return;
        if (!window.confirm('現在の配置を上書きしてランダムに卓組みを決めます。よろしいですか？')) return;
        const targetGames = parseInt(tournament.tournament_info.max_games) || 4;
        runRandomFill(tournament, targetGames);
    };

    const handleSelectPoolChip = (pid: number) => {
        setSelectedPlayerId(prev => (prev === pid ? null : pid));
    };

    const handleSeatTap = (tableIdx: number, seatIdx: number) => {
        setDraftRounds(prev => prev.map((round, ri) => {
            if (ri !== activeRoundIdx) return round;
            const currentSeatValue = round.tables[tableIdx].seats[seatIdx];

            if (selectedPlayerId == null) {
                if (currentSeatValue == null) return round;
                // 何も選択していない状態で埋まっている席をタップ → 持ち上げる
                setSelectedPlayerId(currentSeatValue);
                return {
                    ...round,
                    tables: round.tables.map((t, ti) => ti !== tableIdx ? t : {
                        ...t,
                        seats: t.seats.map((s, si) => si !== seatIdx ? s : null),
                    }),
                };
            }

            // 選択中のプレイヤーを配置する（空席・埋まっている席のどちらでも同じ処理）
            const placingId = selectedPlayerId;
            setSelectedPlayerId(null);
            return {
                ...round,
                tables: round.tables.map((t, ti) => ti !== tableIdx ? t : {
                    ...t,
                    seats: t.seats.map((s, si) => si !== seatIdx ? s : placingId),
                }),
            };
        }));
    };

    const handleTabClick = (idx: number) => {
        setActiveRoundIdx(idx);
        setSelectedPlayerId(null);
    };

    const handleStart = async () => {
        if (!tournament || !draftRounds.every(isRoundComplete)) return;
        if (!window.confirm('この組み合わせで対局を開始すると、組み合わせや参加者の変更はできなくなります。よろしいですか？')) return;
        try {
            await StorageService.saveAllRounds(filename!, draftToRounds(draftRounds, tournament.players));
            navigate(`/t/${filename}/dashboard`);
        } catch (err) {
            console.error(err);
            alert('保存に失敗しました。');
        }
    };

    const getValidationWarnings = (): string[] => {
        const seatBiasMap: Record<number, number[]> = {};
        const opponentMap: Record<number, number[]> = {};
        const warnings: string[] = [];

        draftRounds.forEach(round => {
            round.tables.forEach(table => {
                table.seats.forEach((pid, seatIdx) => {
                    if (pid == null) return;
                    if (!seatBiasMap[pid]) seatBiasMap[pid] = [0, 0, 0, 0];
                    seatBiasMap[pid][seatIdx]++;
                    if (!opponentMap[pid]) opponentMap[pid] = [];
                    opponentMap[pid].push(...table.seats.filter((id): id is number => id !== null && id !== pid));
                });
            });
        });

        Object.entries(seatBiasMap).forEach(([pid, counts]) => {
            counts.forEach((count, windIdx) => {
                if (count >= 3) {
                    warnings.push(`${playerMap[Number(pid)]?.name || '不明'} さんが ${WINDS[windIdx]}家 を ${count}回 担当しています`);
                }
            });
        });

        const reportedPairs = new Set<string>();
        Object.entries(opponentMap).forEach(([pid, opponents]) => {
            const counts: Record<number, number> = {};
            opponents.forEach(oid => { counts[oid] = (counts[oid] || 0) + 1; });
            Object.entries(counts).forEach(([oid, count]) => {
                if (count >= 2) {
                    const pairKey = [pid, oid].sort().join('-');
                    if (!reportedPairs.has(pairKey)) {
                        warnings.push(`${playerMap[Number(pid)]?.name || '不明'} さんと ${playerMap[Number(oid)]?.name || '不明'} さんが ${count}回 同卓しています`);
                        reportedPairs.add(pairKey);
                    }
                }
            });
        });

        return warnings;
    };

    if (loading || !tournament) return <LoadingScreen />;

    const playerMap = Object.fromEntries(tournament.players.map((p: Player) => [p.id, p]));
    const isStarted = tournament.rounds.length > 0;
    const validationWarnings = !isStarted ? getValidationWarnings() : [];
    const allRoundsComplete = draftRounds.length > 0 && draftRounds.every(isRoundComplete);
    const activeRound = draftRounds[activeRoundIdx];

    return (
        <div className={styles.page}>
            <h1 className="page-title">{isStarted ? '卓組み' : '卓組み案'}</h1>

            {/* 大会開始前のみ：手動編集グリッド */}
            {!isStarted && (
                <>
                    <AlertCard
                        title="⚠️ 組み合わせの重複"
                        messages={validationWarnings}
                        footer={matchingNote
                            ? `※${matchingNote}`
                            : '※人数や対局数の条件により、回避できない場合があります。気になる場合は「ランダムに卓組みを決める」を押して、より良い組み合わせを探してください。'}
                    />
                    <button
                        className="btn-outline"
                        onClick={() => guard(handleRandomFill)}
                        style={{ marginBottom: '25px' }}
                    >
                        🔀 ランダムに卓組みを決める
                    </button>

                    {/* ラウンドタブ */}
                    <div className={styles.selectorTabs}>
                        {draftRounds.map((round, idx) => {
                            const complete = isRoundComplete(round);
                            return (
                                <button
                                    key={round.round_number}
                                    className={`${styles.tabBtn} ${activeRoundIdx === idx ? styles.tabBtnActive : ''} ${complete ? styles.tabBtnComplete : ''}`}
                                    onClick={() => handleTabClick(idx)}
                                >
                                    {round.round_number}回戦{complete && ' ✅'}
                                </button>
                            );
                        })}
                    </div>

                    {activeRound && (
                        <div className={styles.roundCard}>
                            <p className="hint-text small">
                                タップして選択し、席をタップして配置します。席が埋まると残った人は自動的に抜け番になります。
                            </p>

                            {/* 未配置・抜け番プール */}
                            <div className={styles.poolRow}>
                                {getPoolIds(tournament.players, activeRound).map(pid => (
                                    <button
                                        key={pid}
                                        className={`${styles.playerChip} ${selectedPlayerId === pid ? styles.playerChipSelected : ''}`}
                                        onClick={() => handleSelectPoolChip(pid)}
                                    >
                                        {playerMap[pid]?.name || '不明'}
                                    </button>
                                ))}
                            </div>

                            {/* 卓グリッド */}
                            <div className={styles.previewTablesGrid}>
                                {activeRound.tables.map((table, tableIdx) => (
                                    <div key={table.table_id} className={styles.tableMiniCard}>
                                        <div className={styles.tableMiniHeader}>{table.table_id}卓</div>
                                        <div className={styles.playerNamesList}>
                                            {table.seats.map((pid, seatIdx) => (
                                                <div
                                                    key={seatIdx}
                                                    className={`${styles.playerTagRow} ${styles.seatRowTappable} ${pid == null ? styles.seatRowEmpty : ''}`}
                                                    onClick={() => handleSeatTap(tableIdx, seatIdx)}
                                                >
                                                    <span className={styles.miniWind}>{WINDS[seatIdx]}</span>
                                                    <span className={styles.miniName}>
                                                        {pid == null ? '（未配置）' : (playerMap[pid]?.name || '不明')}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* 大会開始後：読み取り専用の卓組み表示 */}
            {isStarted && tournament.rounds.map(round => (
                <div key={round.round_number} className={styles.roundCard}>
                    <h3 className={styles.roundNumberTitle}>{round.round_number} 回戦</h3>
                    <div className={styles.previewTablesGrid}>
                        {round.tables.map(table => (
                            <div key={table.table_id} className={styles.tableMiniCard}>
                                <div className={styles.tableMiniHeader}>{table.table_id}卓</div>
                                <div className={styles.playerNamesList}>
                                    {table.player_ids.map((pid, i) => (
                                        <div key={pid} className={styles.playerTagRow}>
                                            <span className={styles.miniWind}>{WINDS[i]}</span>
                                            <span className={styles.miniName}>{playerMap[pid]?.name || '不明'}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                    {round.resting_player_ids?.length > 0 && (
                        <div className={styles.restingInfo}>
                            <span>抜け番: </span>
                            {round.resting_player_ids.map(pid => playerMap[pid]?.name).join(', ')}
                        </div>
                    )}
                </div>
            ))}

            {/* 画像出力ボタン */}
            {(isStarted || allRoundsComplete) && (
                <div className="card">
                    <button onClick={handleExportImage} className="btn-primary">
                        📸 卓組みを画像で出力
                    </button>
                </div>
            )}

            {/* stickyフッター */}
            <div className={styles.stickyFooter}>
                {!isStarted ? (
                    <>
                        {!allRoundsComplete && (
                            <p className="hint-text small">すべての卓に4人を配置すると開始できます。</p>
                        )}
                        <button className="btn-primary" onClick={() => guard(handleStart)} disabled={!allRoundsComplete}>
                            この組み合わせで対局を開始する！
                        </button>
                        <button
                            className="btn-outline"
                            onClick={() => navigate(`/t/${filename}/dashboard`)}
                        >
                            もどる
                        </button>
                    </>
                ) : (
                    <button className="btn-secondary" onClick={() => navigate(`/t/${filename}/dashboard`)}>
                        ダッシュボードに戻る
                    </button>
                )}
            </div>

            {/* 画像出力専用の隠しレイアウト */}
            <div ref={exportRef} className={styles.imageExportUi} style={{ display: 'none' }}>
                <div className={styles.exportHeader}>
                    <h1>{tournament.tournament_info.name} - 対戦表</h1>
                    <p>全 {isStarted ? tournament.rounds.length : draftRounds.length} 回戦 / 参加者 {tournament.players.length} 名</p>
                </div>
                {(isStarted ? tournament.rounds : draftToRounds(draftRounds, tournament.players)).map(round => (
                    <div key={round.round_number} className={styles.exportRoundSection}>
                        <h2 className={styles.exportRoundTitle}>{round.round_number} 回戦</h2>
                        <table className={styles.exportTable}>
                            <thead>
                                <tr><th>卓</th><th>東家</th><th>南家</th><th>西家</th><th>北家</th></tr>
                            </thead>
                            <tbody>
                                {round.tables.map(table => (
                                    <tr key={table.table_id}>
                                        <td className={styles.exportTableNum}>{table.table_id}</td>
                                        {table.player_ids.map(pid => (
                                            <td key={pid} className={styles.exportPlayerName}>
                                                {playerMap[pid]?.name || '-'}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {round.resting_player_ids?.length > 0 && (
                            <div className={styles.exportResting}>
                                抜け番：{round.resting_player_ids.map(pid => playerMap[pid]?.name).join(', ')}
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {showModal && (
                <PinLockModal
                    variant="inline"
                    onSubmit={attemptUnlock}
                    onSuccess={handleModalSuccess}
                    onCancel={() => { closeModal(); setPendingAction(null); }}
                />
            )}
        </div>
    );
};

export default RoundPrepare;
