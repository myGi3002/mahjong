// src/pages/TournamentBracket.tsx
import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTournament } from '../hooks/useTournament';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';
import { calcStageScores } from '../logic/tournament';
import type { Stage, StageConfig } from '../types';

// =============================================================================
// サブコンポーネント
// =============================================================================

/** 1卓分のカード */
const TableCard = ({
    tableId,
    playerIds,
    points,
    isRecorded,
    playerMap,
    linkTo,
}: {
    tableId: number;
    playerIds: number[];
    points: number[];
    isRecorded: boolean;
    playerMap: Record<number, { name: string }>;
    linkTo?: string;
}) => {
    const content = (
        <div style={{
            border: `2px solid ${isRecorded ? 'var(--success)' : 'var(--border)'}`,
            borderRadius: '8px',
            overflow: 'hidden',
            background: isRecorded ? 'var(--success-light)' : 'white',
            minWidth: '130px',
            cursor: linkTo ? 'pointer' : 'default',
            transition: 'box-shadow 0.2s',
        }}>
            {/* 卓ヘッダー */}
            <div style={{
                background: isRecorded ? 'var(--success)' : 'var(--surface-dark)',
                color: isRecorded ? 'white' : 'var(--text-base)',
                padding: '4px 8px',
                fontSize: '0.8em',
                fontWeight: 'bold',
                textAlign: 'center',
            }}>
                {tableId}卓 {isRecorded ? '✅' : '📝'}
            </div>
            {/* プレイヤーリスト */}
            <div style={{ padding: '6px 8px' }}>
                {playerIds.map((pid, i) => (
                    <div key={pid} style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '3px 0',
                        borderBottom: i < playerIds.length - 1 ? '1px solid var(--border-light)' : 'none',
                        fontSize: '0.85em',
                        gap: '8px',
                    }}>
                        <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                            {['東', '南', '西', '北'][i]}
                        </span>
                        <span style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            flex: 1,
                        }}>
                            {playerMap[pid]?.name || '不明'}
                        </span>
                        {isRecorded && (
                            <span style={{
                                color: points[i] >= 0 ? 'var(--primary)' : 'var(--danger)',
                                fontWeight: 'bold',
                                flexShrink: 0,
                            }}>
                                {points[i] > 0 ? '+' : ''}{points[i].toFixed(1)}
                            </span>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );

    if (linkTo) {
        return (
            <Link to={linkTo} style={{ textDecoration: 'none', display: 'block' }}>
                {content}
            </Link>
        );
    }
    return content;
};

/** 1ステージ分のカラム */
const StageColumn = ({
    stage,
    stageConfig,
    stageIdx,
    filename,
    playerMap,
    isCurrentStage,
    isCompleted,
}: {
    stage: Stage | null;
    stageConfig: StageConfig;
    stageIdx: number;
    filename: string;
    playerMap: Record<number, { name: string }>;
    isCurrentStage: boolean;
    isCompleted: boolean;
}) => {
    const stageScores = stage ? calcStageScores(stage) : new Map<number, number>();

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            minWidth: '180px',
            flex: '0 0 auto',
        }}>
            {/* ステージ名ヘッダー */}
            <div style={{
                padding: '8px 16px',
                borderRadius: '20px',
                background: isCompleted ? 'var(--success)' : isCurrentStage ? 'var(--primary)' : '#eee',
                color: isCompleted || isCurrentStage ? 'white' : 'var(--text-muted)',
                fontWeight: 'bold',
                fontSize: '0.95em',
                marginBottom: '20px',
                whiteSpace: 'nowrap',
            }}>
                {isCompleted ? '✅ ' : isCurrentStage ? '▶ ' : ''}{stageConfig.stage_name}
            </div>

            {/* ステージが未開始の場合 */}
            {!stage && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9em', marginTop: '20px' }}>
                    未開始
                </div>
            )}

            {/* シードプレイヤー */}
            {stage && stage.seed_player_ids.length > 0 && (
                <div style={{ marginBottom: '12px', width: '100%' }}>
                    {stage.seed_player_ids.map(pid => (
                        <div key={pid} style={{
                            padding: '6px 10px',
                            background: 'var(--primary-light)',
                            color: 'var(--primary)',
                            borderRadius: '6px',
                            fontSize: '0.85em',
                            fontWeight: 'bold',
                            marginBottom: '4px',
                            textAlign: 'center',
                        }}>
                            🌟 {playerMap[pid]?.name || '不明'}（シード）
                        </div>
                    ))}
                </div>
            )}

            {/* 各半荘の卓組み */}
            {stage && stage.rounds.map(round => (
                <div key={round.round_number} style={{ width: '100%', marginBottom: '16px' }}>
                    <div style={{
                        fontSize: '0.8em',
                        color: 'var(--text-muted)',
                        marginBottom: '6px',
                        textAlign: 'center',
                    }}>
                        {round.round_number}半荘
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {round.tables.map(table => (
                            <TableCard
                                key={table.table_id}
                                tableId={table.table_id}
                                playerIds={table.player_ids}
                                points={table.points}
                                isRecorded={table.is_recorded}
                                playerMap={playerMap}
                                linkTo={isCurrentStage && !table.is_recorded
                                    ? `/t/${filename}/tournament/stage/${stageIdx + 1}/round/${round.round_number}/table/${table.table_id}`
                                    : undefined
                                }
                            />
                        ))}
                    </div>
                </div>
            ))}

            {/* ステージ完了後の勝ち上がり者 */}
            {stage && isCompleted && (
                <div style={{ width: '100%', marginTop: '8px' }}>
                    <div style={{
                        fontSize: '0.8em',
                        color: 'var(--text-muted)',
                        marginBottom: '6px',
                        textAlign: 'center',
                    }}>
                        勝ち上がり
                    </div>
                    {[...stage.advanced_player_ids, ...stage.wildcard_player_ids].map(pid => {
                        const isWildcard = stage.wildcard_player_ids.includes(pid);
                        const score = stageScores.get(pid);
                        return (
                            <div key={pid} style={{
                                padding: '5px 10px',
                                background: isWildcard ? '#fff3e0' : 'var(--success-light)',
                                color: isWildcard ? '#e65100' : 'var(--success-text)',
                                borderRadius: '6px',
                                fontSize: '0.85em',
                                fontWeight: 'bold',
                                marginBottom: '4px',
                                display: 'flex',
                                justifyContent: 'space-between',
                            }}>
                                <span>{isWildcard ? '🃏 ' : '✅ '}{playerMap[pid]?.name || '不明'}</span>
                                {score !== undefined && (
                                    <span style={{ opacity: 0.8 }}>
                                        {score > 0 ? '+' : ''}{score.toFixed(1)}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

// =============================================================================
// メインコンポーネント
// =============================================================================

const TournamentBracket = () => {
    const { filename } = useParams<{ filename: string }>();
    const { tournament: data, loading } = useTournament(filename);

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    const config = data.tournament_info.tournament_config;
    if (!config) return <ErrorScreen message="トーナメント設定が見つかりませんでした。" />;

    const stages = data.stages ?? [];
    const currentStageIdx = config.current_stage_index;
    const playerMap = Object.fromEntries(data.players.map(p => [p.id, p]));

    // 決勝完了後の優勝者
    const finalStage = stages[stages.length - 1];
    const isFinalComplete = finalStage?.is_completed;
    const finalScores = finalStage ? calcStageScores(finalStage) : new Map<number, number>();
    const winner = isFinalComplete
        ? [...finalScores.entries()].sort((a, b) => b[1] - a[1])[0]
        : null;

    return (
        <div>
            <h1 className="page-title">🏆 トーナメント表</h1>
            <p className="hint-text">{data.tournament_info.name}</p>

            {/* 優勝者表示 */}
            {winner && (
                <div className="card" style={{
                    textAlign: 'center',
                    background: 'linear-gradient(135deg, var(--primary-light), #fff)',
                    border: '2px solid var(--primary)',
                }}>
                    <div style={{ fontSize: '2em' }}>🥇</div>
                    <h2 style={{ color: 'var(--primary)', margin: '5px 0' }}>
                        優勝：{playerMap[winner[0]]?.name || '不明'}
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        決勝得点：{winner[1] > 0 ? '+' : ''}{winner[1].toFixed(1)}点
                    </p>
                </div>
            )}

            {/* トーナメント表本体（横スクロール） */}
            <div style={{
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch' as const,
                paddingBottom: '20px',
            }}>
                <div style={{
                    display: 'flex',
                    gap: '40px',
                    alignItems: 'flex-start',
                    padding: '10px 5px',
                    minWidth: 'max-content',
                    position: 'relative',
                }}>
                    {config.stages.map((stageConfig, idx) => {
                        const stage = stages[idx] ?? null;
                        const isCurrentStage = idx === currentStageIdx && !stage?.is_completed;
                        const isCompleted = stage?.is_completed ?? false;

                        return (
                            <React.Fragment key={stageConfig.stage_number}>
                                <StageColumn
                                    stage={stage}
                                    stageConfig={stageConfig}
                                    stageIdx={idx}
                                    filename={filename!}
                                    playerMap={playerMap as Record<number, { name: string }>}
                                    isCurrentStage={isCurrentStage}
                                    isCompleted={isCompleted}
                                />
                                {/* ステージ間の矢印 */}
                                {idx < config.stages.length - 1 && (
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        paddingTop: '60px',
                                        color: 'var(--text-muted)',
                                        fontSize: '1.5em',
                                        flexShrink: 0,
                                    }}>
                                        →
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}
                </div>
            </div>

            {/* フッター */}
            <div className="footer-controls">
                <Link
                    to={`/t/${filename}/tournament`}
                    className="btn-secondary"
                    style={{ textAlign: 'center' }}
                >
                    ダッシュボードに戻る
                </Link>
            </div>
        </div>
    );
};

export default TournamentBracket;
