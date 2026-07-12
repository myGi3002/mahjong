// src/pages/PlayerDetail.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import PinLockModal from '../components/common/PinLockModal';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';
import styles from '../styles/pages/PlayerDetail.module.css';

/** 対戦履歴の1件分 */
interface HistoryEntry {
    round_number: number;
    table_id: number;
    rank: number;
    score: number;
    opponents: number[];
}

const PlayerDetail = () => {
    const { filename, playerId } = useParams<{ filename: string; playerId: string }>();
    const navigate = useNavigate();
    const { tournament: data, loading } = useTournament(filename);
    const { isUnlocked, showModal, requestUnlock, attemptUnlock, closeModal } = usePinGuard(data, filename);
    const [editName, setEditName] = useState<string>('');
    const pid = parseInt(playerId!);

    // 名前編集欄は、このプレイヤーのデータを最初に読み込んだときだけセットする
    const seededPidRef = useRef<number | null>(null);

    useEffect(() => {
        if (!data || seededPidRef.current === pid) return;
        const p = data.players.find(p => p.id === pid);
        if (p) {
            seededPidRef.current = pid;
            setEditName(p.name);
        }
    }, [data, pid]);

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    const player = data.players.find(p => p.id === pid);
    if (!player) return <ErrorScreen message="プレイヤーデータが見つかりませんでした。" />;

    const playerMap = Object.fromEntries(data.players.map(p => [p.id, p]));

    // 成績集計
    const ranks = [0, 0, 0, 0];
    const history: HistoryEntry[] = [];

    data.rounds.forEach(round => {
        round.tables.forEach(table => {
            if (table.player_ids.includes(pid) && table.is_recorded) {
                const myIdx = table.player_ids.indexOf(pid);
                const myScore = table.points[myIdx];
                const rank = table.points.filter(s => s > myScore).length + 1;
                ranks[rank - 1]++;
                history.push({
                    round_number: round.round_number,
                    table_id: table.table_id,
                    rank,
                    score: myScore,
                    opponents: table.player_ids.filter(id => id !== pid),
                });
            }
        });
    });

    const handleUpdateName = async () => {
        try {
            await StorageService.updatePlayerName(filename!, pid, editName);
            alert('名前を更新しました');
            navigate(`/t/${filename}/dashboard`);
        } catch (err) {
            console.error(err);
            alert('更新に失敗しました。');
        }
    };

    const handleUpdateClick = () => {
        if (isUnlocked) {
            handleUpdateName();
        } else {
            requestUnlock();
        }
    };

    return (
        <div>
            <h1 className="page-title">プレイヤー詳細</h1>

            {/* 名前変更 */}
            <div className="card">
                <h3>プレイヤー情報</h3>
                <div className="inline-form">
                    <input
                        type="text"
                        value={editName}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditName(e.target.value)}
                    />
                    <button onClick={handleUpdateClick} className="btn-primary add-btn">更新</button>
                </div>
            </div>

            {/* 着順分布 */}
            <div className="card">
                <h3>着順分布</h3>
                <div className={styles.rankDist}>
                    {ranks.map((count, i) => (
                        <div key={i} className={styles.rankBox}>
                            <div className={styles.rankLabel}>{i + 1}位</div>
                            <div className={styles.rankValue}>{count}回</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* 対戦履歴 */}
            <div className="card">
                <h3>対戦履歴</h3>
                <table className={styles.historyTable}>
                    <thead>
                        <tr>
                            <th>回戦</th>
                            <th>着順</th>
                            <th>スコア</th>
                            <th>同卓プレイヤー</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.map((h, i) => (
                            <tr key={i}>
                                <td>{h.round_number}</td>
                                <td>
                                    <span className={`${styles.rankBadge} ${styles[`r${h.rank}`]}`}>
                                        {h.rank}
                                    </span>
                                </td>
                                <td>{h.score > 0 ? `+${h.score}` : h.score}</td>
                                <td>
                                    {h.opponents.map((oid, idx) => (
                                        <span key={oid}>
                                            <Link to={`/t/${filename}/player/${oid}`} className={styles.oppLink}>
                                                {playerMap[oid]?.name}
                                            </Link>
                                            {idx < h.opponents.length - 1 && ', '}
                                        </span>
                                    ))}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="footer-controls">
                <Link to={`/t/${filename}/dashboard`} className="btn-secondary">ダッシュボードに戻る</Link>
            </div>

            {showModal && (
                <PinLockModal
                    variant="inline"
                    onSubmit={attemptUnlock}
                    onSuccess={handleUpdateName}
                    onCancel={closeModal}
                />
            )}
        </div>
    );
};

export default PlayerDetail;
