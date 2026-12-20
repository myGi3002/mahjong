// src/pages/Dashboard.tsx
import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import { useRankingImageExport } from '../hooks/useRankingImageExport';
import { getStoredPin } from '../utils/pinLock';
import PinLockModal from '../components/common/PinLockModal';
import RankingExportLayout from '../components/common/RankingExportLayout';
import RoundProgressGrid from '../components/dashboard/RoundProgressGrid';
import PlayerRegisterForm from '../components/dashboard/PlayerRegisterForm';
import RankingTable from '../components/dashboard/RankingTable';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';

const Dashboard = () => {
    const { filename } = useParams<{ filename: string }>();
    const navigate = useNavigate();
    const { tournament: data, loading } = useTournament(filename);
    const { isUnlocked, showModal, requestUnlock, attemptUnlock, closeModal } = usePinGuard(data, filename);
    const { exportRef, exportTournament, busy: exportBusy, trigger } = useRankingImageExport();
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

    const handleRegister = (playerName: string) => {
        guard(() => { StorageService.addPlayer(filename!, playerName).catch(console.error); });
    };

    const handleToggleTeam = (playerId: number) => {
        guard(() => { StorageService.togglePlayerTeam(filename!, playerId).catch(console.error); });
    };

    const handleShuffle = () => {
        guard(() => { StorageService.shuffleTeams(filename!).catch(console.error); });
    };

    const handleFinish = () => {
        if (!window.confirm('大会を終了しますか？終了後は誰でもPINなしで編集できるようになります。')) return;
        guard(() => { StorageService.finishTournament(filename!).catch(console.error); });
    };

    const handleDeletePlayer = (playerId: number, playerName: string) => {
        if (!window.confirm(`${playerName}さんを削除しますか？`)) return;
        guard(() => { StorageService.removePlayer(filename!, playerId).catch(console.error); });
    };

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    const { tournament_info, players, rounds, status } = data;
    const roundCount = rounds.length;

    // PIN表示は、ページのロック解除状態とは独立して「この端末が過去に正しいPINを
    // 入力したことがあるか」だけで判定する（大会終了後もこの条件は変わらない）
    const storedPin = filename ? getStoredPin(filename) : null;

    return (
        <div>
            <h1 className="page-title">{tournament_info.name}</h1>
            <p className="hint-text" style={{ marginTop: '-10px' }}>
                大会ID: {filename}
                {storedPin && <span style={{ color: 'var(--text-placeholder)' }}> ／ 編集用PIN: {storedPin}</span>}
            </p>
            {isUnlocked && (
                <button
                    className="btn-outline"
                    onClick={handleCopyUrl}
                    style={roundCount === 0 ? { marginBottom: '15px', fontSize: '1.1em' } : { marginBottom: '15px' }}
                >
                    {urlCopied ? 'コピーしました！' : roundCount === 0 ? '🔗 大会URLをコピー' : '🔗 大会確認URLをコピー'}
                </button>
            )}

            {/* 進行状況・スコア入力ショートカット */}
            {roundCount > 0 && (
                <div className="card">
                    <h2>スコア入力・確認</h2>
                    <p className="hint-text">卓番号をタップして点数を入力してください</p>
                    <RoundProgressGrid rounds={rounds} filename={filename!} />
                </div>
            )}

            {/* 参加者登録（対局開始後はフリーモード以外は非表示） */}
            {(roundCount === 0 || tournament_info.max_games === 'フリー') && (
                <div className="card">
                    <h2>{roundCount === 0 ? 'プレイヤー登録' : '参加者登録'}</h2>
                    <PlayerRegisterForm
                        maxGames={tournament_info.max_games}
                        roundCount={roundCount}
                        onRegister={handleRegister}
                    />
                </div>
            )}

            {/* ランキング（大会開始前は見出しなし・得点非表示・削除ボタン付き） */}
            <div className="card">
                {roundCount > 0 && <h2>現在のランキング</h2>}
                <RankingTable
                    players={players}
                    rounds={rounds}
                    mode={tournament_info.mode}
                    filename={filename!}
                    onToggleTeam={handleToggleTeam}
                    onShuffle={handleShuffle}
                    hideScores={roundCount === 0}
                    onDeletePlayer={roundCount === 0 ? handleDeletePlayer : undefined}
                />
            </div>

            {/* フッター */}
            <div className="footer-controls">
                {roundCount === 0 ? (
                    <button className="btn-primary" onClick={() => navigate(`/t/${filename}/round/prepare`)}>
                        卓組みを一括生成する
                    </button>
                ) : (
                    <Link to={`/t/${filename}/round/prepare`} className="btn-outline" style={{ textAlign: 'center', textDecoration: 'none' }}>
                        卓組みを確認
                    </Link>
                )}
                {status === 'ongoing' && roundCount > 0 && (
                    <button className="btn-outline" onClick={handleFinish}>
                        🏁 大会を終了する
                    </button>
                )}
                <div className="action-row">
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => trigger(data)}
                        disabled={exportBusy}
                    >
                        ランキング画像をダウンロード
                    </button>
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => StorageService.exportJSON(filename!)}
                    >
                        json(バックアップ用)
                    </button>
                </div>
                <Link to={`/t/${filename}/settings`} className="btn-secondary" style={{ textAlign: 'center' }}>⚙️ 詳細設定</Link>
                <Link to="/" className="btn-secondary" style={{ textAlign: 'center' }}>ホームに戻る</Link>
            </div>

            {showModal && (
                <PinLockModal
                    variant="inline"
                    onSubmit={attemptUnlock}
                    onSuccess={handleModalSuccess}
                    onCancel={() => { closeModal(); setPendingAction(null); }}
                />
            )}

            <RankingExportLayout exportRef={exportRef} tournament={exportTournament} />
        </div>
    );
};

export default Dashboard;
