// src/pages/RoundTables.tsx
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useTournament } from '../hooks/useTournament';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';
import styles from '../styles/pages/RoundTables.module.css';

const RoundTables = () => {
    const { filename, roundNum } = useParams<{ filename: string; roundNum: string }>();
    const navigate = useNavigate();
    const { tournament: data, loading } = useTournament(filename);

    const rNum = parseInt(roundNum!);
    const rIdx = rNum - 1;

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    if (!data.rounds[rIdx]) {
        return <ErrorScreen message={`${rNum} 回戦のデータが見つかりません。`} />;
    }

    const round = data.rounds[rIdx];
    const playerMap = Object.fromEntries(data.players.map(p => [p.id, p]));

    return (
        <div>
            {/* 回戦タブ */}
            <div className={styles.selectorTabs}>
                {data.rounds.map(r => (
                    <button
                        key={r.round_number}
                        className={`${styles.tabBtn} ${rNum === r.round_number ? styles.tabBtnActive : ''}`}
                        onClick={() => navigate(`/t/${filename}/round/${r.round_number}`)}
                    >
                        {r.round_number}回戦
                    </button>
                ))}
            </div>

            {/* ナビゲーション */}
            <div className={styles.roundNav}>
                <button
                    onClick={() => navigate(`/t/${filename}/round/${rNum - 1}`)}
                    disabled={rNum <= 1}
                    className={styles.navArrow}
                >◀</button>
                <h1 className={styles.roundTitle}>{rNum} 回戦</h1>
                <button
                    onClick={() => navigate(`/t/${filename}/round/${rNum + 1}`)}
                    disabled={rNum >= data.rounds.length}
                    className={styles.navArrow}
                >▶</button>
            </div>

            <p className="hint-text">卓をタップすると点数入力できます</p>

            {/* 卓グリッド */}
            <div className={styles.tablesGrid}>
                {round.tables.map(table => (
                    <Link
                        key={table.table_id}
                        to={`/t/${filename}/round/${rNum}/table/${table.table_id}`}
                        className={styles.tableCardLink}
                    >
                        <div className={`${styles.tableCard} ${table.is_recorded ? styles.tableCardRecorded : ''}`}>
                            <div className={styles.tableHeader}>
                                {table.table_id}卓 {table.is_recorded && '✅'}
                            </div>
                            <div className={styles.seatList}>
                                {table.player_ids.map((pid, i) => (
                                    <div key={pid} className={styles.seatRow}>
                                        <span className={styles.wind}>{['東', '南', '西', '北'][i]}</span>
                                        <span className={styles.playerName}>{playerMap[pid]?.name || '不明'}</span>
                                        {table.is_recorded && (
                                            <span className={styles.playerScore}>{table.points[i]}</span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Link>
                ))}
            </div>

            {/* フッター */}
            <div className="footer-controls">
                <Link to={`/t/${filename}/dashboard`} className="btn-secondary">ダッシュボードに戻る</Link>
            </div>
        </div>
    );
};

export default RoundTables;
