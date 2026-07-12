// src/pages/TournamentDashboard.tsx
import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import { getStoredPin } from '../utils/pinLock';
import PinLockModal from '../components/common/PinLockModal';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';
import { calcStageScores, isStageComplete } from '../logic/tournament';

const TournamentDashboard = () => {
    const { filename } = useParams<{ filename: string }>();
    const navigate = useNavigate();
    const { tournament: data, loading } = useTournament(filename);
    const { isUnlocked, showModal, requestUnlock, attemptUnlock, closeModal } = usePinGuard(data, filename);
    const [newName, setNewName] = useState('');
    const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
    const [urlCopied, setUrlCopied] = useState(false);

    const handleCopyUrl = () => {
        navigator.clipboard.writeText(window.location.href).then(() => {
            setUrlCopied(true);
            setTimeout(() => setUrlCopied(false), 1500);
        });
    };

    /** 編集操作を実行する前にPINロックを確認する */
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

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    const config = data.tournament_info.tournament_config;
    if (!config) return <ErrorScreen message="トーナメント設定が見つかりませんでした。" />;

    const stages = data.stages ?? [];
    const currentStageIdx = config.current_stage_index;
    const currentStageConfig = config.stages[currentStageIdx];
    const currentStage = stages[currentStageIdx];
    const playerMap = Object.fromEntries(data.players.map(p => [p.id, p]));

    const isNotStarted = stages.length === 0;
    const isPlayersFull = data.players.length >= config.total_players;
    const stageComplete = currentStage ? isStageComplete(currentStage) : false;
    const isFinal = currentStageConfig?.stage_name === '決勝';
    const stageScores = currentStage ? calcStageScores(currentStage) : new Map<number, number>();

    // PIN表示は、ページのロック解除状態とは独立して「この端末が過去に正しいPINを
    // 入力したことがあるか」だけで判定する（大会終了後もこの条件は変わらない）
    const storedPin = filename ? getStoredPin(filename) : null;

    // ==========================================================================
    // ハンドラ
    // ==========================================================================

    const handleAddPlayer = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) return;
        const name = newName.trim();
        guard(() => {
            StorageService.addPlayer(filename!, name).catch(console.error);
            setNewName('');
        });
    };

    /**
     * 「トーナメント開始」または「次のステージへ」ボタン。
     * 卓組み確認画面（TournamentRoundPrepare）に遷移する前に、
     * 2回戦以降は勝ち上がり結果をStorageServiceに保存しておく。
     */
    const handleGoToRoundPrepare = () => {
        guard(async () => {
            try {
                if (!isNotStarted && currentStage && stageComplete) {
                    // 2回戦以降：勝ち上がりを確定してから確認画面へ
                    await StorageService.advanceStage(filename!);
                }
                navigate(`/t/${filename}/tournament/prepare`);
            } catch (err) {
                console.error(err);
                alert('進出処理に失敗しました。');
            }
        });
    };

    const handleFinish = () => {
        if (!window.confirm('大会を終了しますか？終了後は誰でもPINなしで編集できるようになります。')) return;
        guard(() => { StorageService.finishTournament(filename!).catch(console.error); });
    };

    // 優勝者
    const winner = stageComplete && isFinal
        ? [...stageScores.entries()].sort((a, b) => b[1] - a[1])[0]
        : null;

    // ==========================================================================
    // レンダリング
    // ==========================================================================

    return (
        <div>
            <h1 className="page-title">🏆 {data.tournament_info.name}</h1>
            <p className="hint-text" style={{ marginTop: '-10px' }}>
                大会ID: {filename}
                {storedPin && <span style={{ color: 'var(--text-placeholder)' }}> ／ 編集用PIN: {storedPin}</span>}
            </p>
            {isUnlocked && (
                <button
                    className="btn-outline"
                    onClick={handleCopyUrl}
                    style={{ marginBottom: '15px' }}
                >
                    {urlCopied ? 'コピーしました！' : '🔗 大会確認URLをコピー'}
                </button>
            )}

            {/* ステージ進捗バー */}
            <div className="card">
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    {config.stages.map((s, idx) => {
                        const isDone = idx < currentStageIdx ||
                            (idx === currentStageIdx && stageComplete);
                        const isCurrent = idx === currentStageIdx && !stageComplete;
                        return (
                            <div key={s.stage_number} style={{
                                padding: '6px 14px',
                                borderRadius: '20px',
                                background: isDone ? 'var(--success)' : isCurrent ? 'var(--primary)' : '#eee',
                                color: isDone || isCurrent ? 'white' : 'var(--text-muted)',
                                fontSize: '0.9em',
                                fontWeight: 'bold',
                            }}>
                                {isDone ? '✅' : isCurrent ? '▶' : ''} {s.stage_name}
                            </div>
                        );
                    })}
                </div>
                {currentStageConfig && !isNotStarted && (
                    <p className="hint-text" style={{ marginBottom: 0 }}>
                        現在：{currentStageConfig.stage_name}
                        （{currentStageConfig.table_count}卓・{currentStageConfig.hansou}半荘）
                        {currentStageConfig.seed_count > 0 && ` / シード${currentStageConfig.seed_count}人`}
                    </p>
                )}
            </div>

            {/* ========== 大会開始前：プレイヤー登録 ========== */}
            {isNotStarted && (
                <>
                    <div className="card">
                        <h2>参加者登録</h2>
                        <p className="hint-text">
                            {data.players.length} / {config.total_players} 人登録済み
                        </p>
                        {!isPlayersFull && (
                            <form onSubmit={handleAddPlayer} className="inline-form">
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                        setNewName(e.target.value)
                                    }
                                    placeholder="名前を入力"
                                    required
                                />
                                <button type="submit" className="btn-primary add-btn">追加</button>
                            </form>
                        )}
                        {data.players.length > 0 && (
                            <div style={{ marginTop: '15px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                {data.players.map(p => (
                                    <span key={p.id} style={{
                                        padding: '6px 12px',
                                        background: 'var(--surface-dark)',
                                        borderRadius: '20px',
                                        fontSize: '0.9em',
                                    }}>
                                        {p.name}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* ステージ構成プレビュー */}
                    <div className="card">
                        <h2>ステージ構成</h2>
                        {config.stages.map(s => (
                            <div key={s.stage_number} style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                padding: '10px 0',
                                borderBottom: '1px solid var(--border-light)',
                                fontSize: '0.95em',
                            }}>
                                <span style={{ fontWeight: 'bold', color: 'var(--primary)' }}>
                                    {s.stage_name}
                                </span>
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.9em' }}>
                                    {s.participant_count}人・{s.table_count}卓・{s.hansou}半荘
                                    {s.seed_count > 0 && ` / シード${s.seed_count}人`}
                                    {s.wildcard_count > 0 && ` / WC${s.wildcard_count}人`}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="footer-controls">
                        <button
                            className="btn-primary"
                            onClick={handleGoToRoundPrepare}
                            disabled={data.players.length < 4}
                        >
                            {isPlayersFull
                                ? '卓組みを確認して開始 →'
                                : `あと${config.total_players - data.players.length}人必要`}
                        </button>
                        <Link to="/" className="btn-secondary" style={{ textAlign: 'center' }}>
                            ホームに戻る
                        </Link>
                    </div>
                </>
            )}

            {/* ========== 大会進行中 ========== */}
            {!isNotStarted && currentStage && (
                <>
                    {/* 対局進行 */}
                    <div className="card">
                        <h2>{currentStage.stage_name} - 対局進行</h2>
                        <p className="hint-text">卓をタップして点数を入力してください</p>
                        {currentStage.rounds.map(round => (
                            <div key={round.round_number} style={{ marginBottom: '15px' }}>
                                <h3 style={{
                                    color: 'var(--primary)',
                                    fontSize: '1em',
                                    marginBottom: '8px',
                                }}>
                                    {round.round_number} 半荘
                                </h3>
                                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                    {round.tables.map(table => (
                                        <Link
                                            key={table.table_id}
                                            to={`/t/${filename}/tournament/stage/${currentStageIdx + 1}/round/${round.round_number}/table/${table.table_id}`}
                                            style={{
                                                padding: '10px 20px',
                                                borderRadius: '8px',
                                                border: `2px solid ${table.is_recorded ? 'var(--success)' : 'var(--border)'}`,
                                                background: table.is_recorded ? 'var(--success-light)' : 'white',
                                                color: table.is_recorded ? 'var(--success-text)' : 'var(--text-base)',
                                                textDecoration: 'none',
                                                fontWeight: 'bold',
                                            }}
                                        >
                                            {table.table_id}卓 {table.is_recorded ? '✅' : '📝'}
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* シードプレイヤー */}
                    {currentStage.seed_player_ids.length > 0 && (
                        <div className="card">
                            <h2>シードプレイヤー</h2>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                                {currentStage.seed_player_ids.map(pid => (
                                    <span key={pid} style={{
                                        padding: '6px 12px',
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

                    {/* ステージスコアランキング */}
                    {stageScores.size > 0 && (
                        <div className="card">
                            <h2>現在のステージランキング</h2>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr>
                                        {['位', '名前', 'ステージ得点', '状態'].map(h => (
                                            <th key={h} style={{
                                                padding: '10px 8px',
                                                borderBottom: '2px solid #eee',
                                                color: 'var(--primary)',
                                                textAlign: 'center',
                                            }}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {(() => {
                                        const sorted = [...stageScores.entries()]
                                            .sort((a, b) => b[1] - a[1]);
                                        const advCount = currentStageConfig.advance_per_table
                                            * currentStageConfig.table_count;
                                        const wcCount = currentStageConfig.wildcard_count;
                                        return sorted.map(([pid, score], i) => {
                                            const isAdv = i < advCount;
                                            const isWc = !isAdv && i < advCount + wcCount;
                                            return (
                                                <tr key={pid}>
                                                    <td style={{ padding: '10px 8px', textAlign: 'center', borderBottom: '1px solid #f5f5f5' }}>{i + 1}</td>
                                                    <td style={{ padding: '10px 8px', borderBottom: '1px solid #f5f5f5' }}>
                                                        {playerMap[pid]?.name || '不明'}
                                                    </td>
                                                    <td style={{
                                                        padding: '10px 8px',
                                                        textAlign: 'center',
                                                        borderBottom: '1px solid #f5f5f5',
                                                        fontWeight: 'bold',
                                                        color: score >= 0 ? 'var(--primary)' : 'var(--danger)',
                                                    }}>
                                                        {score > 0 ? `+${score.toFixed(1)}` : score.toFixed(1)}
                                                    </td>
                                                    <td style={{
                                                        padding: '10px 8px',
                                                        textAlign: 'center',
                                                        borderBottom: '1px solid #f5f5f5',
                                                        fontSize: '0.85em',
                                                    }}>
                                                        {stageComplete
                                                            ? isAdv ? '✅ 確定' : isWc ? '🃏 WC' : '❌'
                                                            : isAdv ? '↑ 確定圏' : isWc ? '↑ WC圏' : ''}
                                                    </td>
                                                </tr>
                                            );
                                        });
                                    })()}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* フッター */}
                    <div className="footer-controls">
                        {/* 優勝者表示 */}
                        {winner && (
                            <div className="card" style={{
                                textAlign: 'center',
                                background: 'var(--primary-light)',
                                marginBottom: 0,
                            }}>
                                <h2 style={{ color: 'var(--primary)' }}>🎉 大会終了！</h2>
                                <p style={{ fontSize: '1.2em', fontWeight: 'bold' }}>
                                    優勝：{playerMap[winner[0]]?.name || '不明'}
                                    （{winner[1] > 0 ? '+' : ''}{winner[1].toFixed(1)}点）
                                </p>
                            </div>
                        )}

                        {/* 次ステージへ（確認画面経由） */}
                        {stageComplete && !isFinal && (
                            <button className="btn-primary" onClick={handleGoToRoundPrepare}>
                                次のステージの卓組みを確認 →
                            </button>
                        )}

                        {data.status === 'ongoing' && (
                            <button className="btn-outline" onClick={handleFinish}>
                                🏁 大会を終了する
                            </button>
                        )}

                        <div className="action-row">
                            {/* トーナメント表へのリンク */}
                            <Link
                                to={`/t/${filename}/tournament/bracket`}
                                className="btn-outline"
                                style={{ textAlign: 'center', textDecoration: 'none' }}
                            >
                                📊 トーナメント表
                            </Link>
                            <button
                                className="btn-secondary"
                                onClick={() => StorageService.exportJSON(filename!)}
                            >
                                json(バックアップ用)
                            </button>
                            <Link to="/" className="btn-secondary">ホームに戻る</Link>
                        </div>
                    </div>
                </>
            )}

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

export default TournamentDashboard;
