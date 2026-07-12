// src/components/dashboard/RoundProgressGrid.tsx
import type { MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from '../../styles/components/dashboard/RoundProgressGrid.module.css';
import type { Round } from '../../types';

/** RoundProgressGrid のprops */
interface RoundProgressGridProps {
    rounds: Round[];
    filename: string;
}

/**
 * ダッシュボードの対局進行状況グリッド。
 * 各回戦ブロック全体（個別の卓ボタンを除く）をタップすると回戦の卓一覧画面へ遷移する。
 */
const RoundProgressGrid = ({ rounds, filename }: RoundProgressGridProps) => {
    const navigate = useNavigate();

    return (
        <div className={styles.grid}>
            {rounds.map(round => {
                const isRoundFinished = round.tables.every(table => table.is_recorded);
                return (
                    <div
                        key={round.round_number}
                        className={`${styles.roundBlock} ${isRoundFinished ? styles.roundBlockFinished : ''}`}
                        onClick={() => navigate(`/t/${filename}/round/${round.round_number}`)}
                    >
                        <p className={`${styles.roundLinkTitle} ${isRoundFinished ? styles.roundLinkTitleFinished : ''}`}>
                            {round.round_number}回戦
                            {isRoundFinished && <span className={styles.finishedMark}> ✅</span>}
                        </p>
                        <div className={styles.tableBtns}>
                            {round.tables.map(table => (
                                <Link
                                    key={table.table_id}
                                    to={`/t/${filename}/round/${round.round_number}/table/${table.table_id}`}
                                    className={`${styles.tableBtn} ${table.is_recorded ? styles.tableBtnRecorded : ''}`}
                                    onClick={(e: MouseEvent) => e.stopPropagation()}
                                >
                                    {table.table_id}卓 {table.is_recorded ? '✅' : '📝'}
                                </Link>
                            ))}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

export default RoundProgressGrid;
