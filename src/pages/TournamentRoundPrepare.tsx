// src/pages/TournamentRoundPrepare.tsx
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import PinLockModal from '../components/common/PinLockModal';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';
import { generateNextStageRounds, calcStageScores } from '../logic/tournament';
import type { Tournament, Round } from '../types';

const TournamentRoundPrepare = () => {
    const { filename } = useParams<{ filename: string }>();
    const navigate = useNavigate();
    const { tournament: data, loading } = useTournament(filename);
    const { isUnlocked, attemptUnlock } = usePinGuard(data, filename);
    const [preview, setPreview] = useState<Round[]>([]);

    // 卓組みプレビューは、他端末の更新で上書きされないよう初回ロード時にだけ生成する
    const seededRef = useRef(false);

    const generatePreview = (tData: Tournament) => {
        const cfg = tData.tournament_info.tournament_config;
        if (!cfg) return;
        const stageIdx = cfg.current_stage_index;
        const stageCfg = cfg.stages[stageIdx];
        const stgs = tData.stages ?? [];
        const prev = stgs[stageIdx - 1] ?? null;

        let participants: number[];
        if (stageIdx === 0) {
            const seedCount = stageCfg.seed_count;
            const shuffled = [...tData.players.map(p => p.id)].sort(() => Math.random() - 0.5);
            participants = shuffled.slice(seedCount);
        } else {
            participants = [
                ...( prev?.advanced_player_ids ?? []),
                ...( prev?.wildcard_player_ids ?? []),
            ];
        }

        const rounds = generateNextStageRounds(
            participants,
            prev,
            stageCfg.table_count,
            stageCfg.hansou,
        );
        setPreview(rounds);
    };

    useEffect(() => {
        if (!data || seededRef.current) return;
        seededRef.current = true;
        generatePreview(data);
    }, [data]);

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    if (!isUnlocked) {
        return <PinLockModal variant="fullpage" onSubmit={attemptUnlock} />;
    }

    const config = data.tournament_info.tournament_config;
    if (!config) return <ErrorScreen message="トーナメント設定が見つかりませんでした。" />;

    const stages = data.stages ?? [];
    const currentStageIdx = config.current_stage_index;
    const currentStageConfig = config.stages[currentStageIdx];
    const prevStage = stages[currentStageIdx - 1] ?? null;

    // このステージの参加プレイヤーを取得
    const getSeedPlayerIds = (): number[] => {
        if (currentStageIdx === 0) {
            const seedCount = currentStageConfig.seed_count;
            return data.players.map(p => p.id).slice(0, seedCount);
        }
        return [];
    };

    const handleReshuffle = () => {
        if (data) generatePreview(data);
    };

    const handleConfirm = async () => {
        if (!data || preview.length === 0) return;
        try {
            await StorageService.confirmStageRounds(filename!, preview, getSeedPlayerIds());
            navigate(`/t/${filename}/tournament`);
        } catch (err) {
            console.error(err);
            alert('保存に失敗しました。');
        }
    };

    const playerMap = Object.fromEntries(data.players.map(p => [p.id, p]));
    const seedIds = getSeedPlayerIds();

    // 前ステージのスコアを取得（2回戦以降のランキング表示用）
    const prevStageScores = prevStage ? calcStageScores(prevStage) : null;

    return (
        <div>
            <h1 className="page-title">卓組み確認</h1>

            {/* ステージ情報 */}
            <div className="card">
                <h2>{currentStageConfig.stage_name}</h2>
                <p className="hint-text" style={{ marginBottom: 0 }}>
                    {currentStageConfig.participant_count}人・
                    {currentStageConfig.table_count}卓・
                    {currentStageConfig.hansou}半荘
                    {currentStageConfig.seed_count > 0 &&
                        ` / シード${currentStageConfig.seed_count}人`}
                    {currentStageConfig.wildcard_count > 0 &&
                        ` / ワイルドカード${currentStageConfig.wildcard_count}人`}
                </p>
            </div>

            {/* シードプレイヤー（1回戦のみ） */}
            {seedIds.length > 0 && (
                <div className="card">
                    <h2>シードプレイヤー（次ステージへ自動進出）</h2>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                        {seedIds.map(pid => (
                            <span key={pid} style={{
                                padding: '6px 14px',
                                background: 'var(--primary-light)',
                                color: 'var(--primary)',
                                borderRadius: '20px',
                                fontWeight: 'bold',
                            }}>
                                🌟 {playerMap[pid]?.name || '不明'}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* 前ステージの結果（2回戦以降） */}
            {prevStageScores && prevStage && (
                <div className="card">
                    <h2>{prevStage.stage_name} 結果（勝ち上がり）</h2>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                        {[...prevStage.advanced_player_ids, ...prevStage.wildcard_player_ids].map(pid => {
                            const isWildcard = prevStage.wildcard_player_ids.includes(pid);
                            return (
                                <span key={pid} style={{
                                    padding: '6px 14px',
                                    background: isWildcard ? '#fff3e0' : 'var(--success-light)',
                                    color: isWildcard ? '#e65100' : 'var(--success-text)',
                                    borderRadius: '20px',
                                    fontWeight: 'bold',
                                    fontSize: '0.9em',
                                }}>
                                    {isWildcard ? '🃏' : '✅'} {playerMap[pid]?.name || '不明'}
                                    {prevStageScores.has(pid) && (
                                        <span style={{ marginLeft: '6px', opacity: 0.8 }}>
                                            ({(prevStageScores.get(pid)! > 0 ? '+' : '') + prevStageScores.get(pid)!.toFixed(1)})
                                        </span>
                                    )}
                                </span>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* 卓組みプレビュー */}
            {preview.map(round => (
                <div key={round.round_number} style={{
                    background: 'white',
                    borderRadius: '12px',
                    padding: '20px',
                    marginBottom: '20px',
                    borderLeft: '5px solid var(--primary)',
                    boxShadow: '0 2px 5px rgba(0,0,0,0.05)',
                }}>
                    <h3 style={{ color: 'var(--primary)', marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '10px' }}>
                        {round.round_number} 半荘
                    </h3>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
                        gap: '10px',
                        marginTop: '15px',
                    }}>
                        {round.tables.map(table => (
                            <div key={table.table_id} style={{
                                border: '1px solid #eee',
                                borderRadius: '6px',
                                overflow: 'hidden',
                            }}>
                                <div style={{
                                    background: 'var(--surface-dark)',
                                    fontSize: '0.8em',
                                    textAlign: 'center',
                                    padding: '4px',
                                    fontWeight: 'bold',
                                }}>
                                    {table.table_id}卓
                                </div>
                                <div style={{ padding: '6px 10px' }}>
                                    {table.player_ids.map((pid, i) => (
                                        <div key={pid} style={{
                                            display: 'flex',
                                            gap: '8px',
                                            padding: '2px 0',
                                            borderBottom: i < 3 ? '1px solid var(--border-light)' : 'none',
                                            alignItems: 'center',
                                        }}>
                                            <span style={{
                                                fontSize: '0.9em',
                                                color: 'var(--text-placeholder)',
                                                fontWeight: 'bold',
                                                width: '1.2em',
                                                textAlign: 'center',
                                            }}>
                                                {['東', '南', '西', '北'][i]}
                                            </span>
                                            <span style={{ fontSize: '1em' }}>
                                                {playerMap[pid]?.name || '不明'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}

            {/* フッター */}
            <div className="footer-controls">
                <button className="btn-primary" onClick={handleConfirm}>
                    この内容で開始する！
                </button>
                <button className="btn-outline" onClick={handleReshuffle}>
                    🔀 再構成
                </button>
                <button
                    className="btn-secondary"
                    onClick={() => navigate(`/t/${filename}/tournament`)}
                    style={{ textAlign: 'center' }}
                >
                    ダッシュボードに戻る
                </button>
            </div>
        </div>
    );
};

export default TournamentRoundPrepare;
