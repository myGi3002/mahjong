// src/components/common/RankingExportLayout.tsx
import type { Tournament } from '../../types';
import styles from '../../styles/components/common/RankingExportLayout.module.css';

interface RankingExportLayoutProps {
    exportRef: React.RefObject<HTMLDivElement | null>;
    tournament: Tournament | null;
}

/** ランキング画像出力用の隠しレイアウト。html2canvasでキャプチャされるまでdisplay:noneのまま */
const RankingExportLayout = ({ exportRef, tournament }: RankingExportLayoutProps) => (
    <div ref={exportRef} className={styles.rankingExportUi} style={{ display: 'none' }}>
        {tournament && (
            <>
                <div className={styles.rankingExportHeader}>
                    <h1>{tournament.tournament_info.name}</h1>
                    <p>ランキング</p>
                </div>
                <div className={styles.rankingExportList}>
                    {[...tournament.players]
                        .sort((a, b) => (b.total_score ?? 0) - (a.total_score ?? 0))
                        .map((p, i) => (
                            <div
                                key={p.id}
                                className={`${styles.rankingCard} ${i === 0 ? styles.rankingCardGold : i === 1 ? styles.rankingCardSilver : i === 2 ? styles.rankingCardBronze : ''}`}
                            >
                                <span className={styles.rankingCardRank}>{i + 1}位</span>
                                <span className={styles.rankingCardName}>{p.name}</span>
                                <span className={styles.rankingCardScore}>
                                    {(p.total_score ?? 0) > 0 ? '+' : ''}{(p.total_score ?? 0).toFixed(1)}
                                </span>
                            </div>
                        ))}
                </div>
            </>
        )}
    </div>
);

export default RankingExportLayout;
