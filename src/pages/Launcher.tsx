// src/pages/Launcher.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { recordRecent } from '../utils/recentTournaments';
import { storePin } from '../utils/pinLock';
import FloatingLabelSelect from '../components/FloatingLabelSelect';
import RecentTournamentSearch from '../components/common/RecentTournamentSearch';
import styles from '../styles/pages/Launcher.module.css';
import { calcTournamentStages } from '../logic/tournament';
import type { MaxGames, TournamentMode } from '../types';

const MAX_GAMES_OPTIONS = [
    { label: 'フリー(ベータ版)', value: 'フリー', tooltip: '対局数を指定せず、途中で自由に人を増やせます' },
    { label: '1局(ベータ版)', value: '1', tooltip: '1人あたり1回対局します' },
    { label: '2局(ベータ版)', value: '2', tooltip: '1人あたり2回対局します' },
    { label: '3局(ベータ版)', value: '3', tooltip: '1人あたり3回対局します' },
    { label: '4戦', value: '4', tooltip: '1人あたり4回対局します' },
];

const MODE_OPTIONS = [
    { label: '通常モード', value: 'normal', tooltip: '個人戦。全員の合計得点でランキングを表示します' },
    { label: '紅白戦モード(ベータ版)', value: 'kouhaku', tooltip: 'チーム戦。紅組・白組に分かれてチーム合計点を競います' },
    { label: 'トーナメント戦(ベータ版)', value: 'tournament', tooltip: '勝ち上がり制。予選→準決勝→決勝と進みます' },
];

/** 大会モードに応じたトップ画面のパスを返す */
const dashboardPathFor = (id: string, mode: TournamentMode): string =>
    mode === 'tournament' ? `/t/${id}/tournament` : `/t/${id}/dashboard`;

const Launcher = () => {
    const [name, setName] = useState<string>('');
    const [pin, setPin] = useState<string>('1234');
    const [maxTables, setMaxTables] = useState<number>(2);
    const [maxGames, setMaxGames] = useState<MaxGames>('4');
    const [mode, setMode] = useState<TournamentMode>('normal');
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [creating, setCreating] = useState(false);

    // 大会IDを入力して開く
    const [openId, setOpenId] = useState<string>('');
    const [openIdError, setOpenIdError] = useState<string>('');
    const [opening, setOpening] = useState(false);

    // トーナメントモード用
    const [totalPlayers, setTotalPlayers] = useState<number>(8);
    const [stagePreview, setStagePreview] = useState<ReturnType<typeof calcTournamentStages>>(null);

    const navigate = useNavigate();

    // トーナメントのステージ構成をリアルタイムプレビュー
    useEffect(() => {
        if (mode !== 'tournament') return;
        const result = calcTournamentStages(totalPlayers, maxTables);
        setStagePreview(result);
    }, [mode, totalPlayers, maxTables]);

    const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (creating) return;
        setCreating(true);
        try {
            let id: string;
            if (mode === 'tournament') {
                if (!stagePreview) {
                    alert('この参加人数・卓数ではトーナメントを構成できません。人数または卓数を変更してください。');
                    return;
                }
                id = await StorageService.createTournamentMode(name, maxTables, stagePreview, totalPlayers, pin);
            } else {
                id = await StorageService.createTournament(name, maxTables, maxGames, mode, pin);
            }
            storePin(id, pin);
            recordRecent({ id, name, mode });
            navigate(dashboardPathFor(id, mode));
        } catch (err) {
            console.error('Create error:', err);
            alert('大会の作成に失敗しました。');
        } finally {
            setCreating(false);
        }
    };

    const handleOpenById = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const id = openId.trim().toUpperCase();
        if (!id) return;
        setOpening(true);
        setOpenIdError('');
        try {
            const data = await StorageService.getTournament(id);
            if (!data) {
                setOpenIdError('大会が見つかりませんでした。IDをご確認ください。');
                return;
            }
            recordRecent({ id, name: data.tournament_info.name, mode: data.tournament_info.mode });
            navigate(dashboardPathFor(id, data.tournament_info.mode));
        } catch (err) {
            console.error('Open error:', err);
            setOpenIdError('大会の取得に失敗しました。');
        } finally {
            setOpening(false);
        }
    };

    return (
        <div className={styles.page}>
            <h1 className="page-title">大会を開く</h1>
            <div className="card">
                <form onSubmit={handleCreate}>
                    <div className="input-group">
                        <label className="simple-label">大会名</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                            placeholder="例：5月部内戦"
                            required
                        />
                    </div>

                    <div className="input-group">
                        <label className="simple-label">使用卓数</label>
                        <input
                            type="number"
                            value={maxTables}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMaxTables(Number(e.target.value))}
                            min="1"
                        />
                    </div>

                    {/* 詳細設定（開閉パネル） */}
                    <div className={styles.advancedPanel}>
                        <button
                            type="button"
                            className={styles.advancedToggle}
                            aria-expanded={showAdvanced}
                            onClick={() => setShowAdvanced(v => !v)}
                        >
                            詳細設定
                            <span className={`${styles.advancedArrow} ${showAdvanced ? styles.advancedArrowOpen : ''}`}>▾</span>
                        </button>
                        {showAdvanced && (
                            <div className={styles.advancedBody}>
                                <div className="input-group">
                                    <label className="simple-label">編集用PIN（4桁）</label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={4}
                                        value={pin}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPin(e.target.value.replace(/\D/g, ''))}
                                        placeholder="例: 1234"
                                        pattern="[0-9]{4}"
                                        required
                                    />
                                    <p className="hint-text small">得点入力・設定変更など、編集操作の前に入力を求めます</p>
                                </div>

                                <FloatingLabelSelect
                                    label="モード選択" name="mode" value={mode}
                                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setMode(e.target.value as TournamentMode)}
                                    options={MODE_OPTIONS}
                                />

                                {mode !== 'tournament' && (
                                    <FloatingLabelSelect
                                        label="一人あたりの対局数" name="max_games" value={maxGames}
                                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setMaxGames(e.target.value as MaxGames)}
                                        options={MAX_GAMES_OPTIONS}
                                    />
                                )}
                            </div>
                        )}
                    </div>

                    {/* トーナメントモード専用設定（常時表示：作成ボタンの活性/非活性に直結するため） */}
                    {mode === 'tournament' && (
                        <>
                            <div className="input-group">
                                <label className="simple-label">参加人数</label>
                                <input
                                    type="number"
                                    value={totalPlayers}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTotalPlayers(Number(e.target.value))}
                                    min="4"
                                    max="40"
                                />
                            </div>

                            {/* ステージ構成プレビュー */}
                            {stagePreview ? (
                                <div className={styles.stagePreview}>
                                    <p className={styles.stagePreviewTitle}>📋 ステージ構成プレビュー</p>
                                    {stagePreview.map(s => (
                                        <div key={s.stage_number} className={styles.stagePreviewRow}>
                                            <span className={styles.stageName}>{s.stage_name}</span>
                                            <span className={styles.stageDetail}>
                                                {s.participant_count}人・{s.table_count}卓・{s.hansou}半荘
                                                {s.seed_count > 0 && ` （シード${s.seed_count}人）`}
                                                {s.wildcard_count > 0 && ` （ワイルドカード${s.wildcard_count}人）`}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className={styles.stagePreviewError}>
                                    ⚠️ この人数・卓数ではトーナメントを構成できません
                                </div>
                            )}
                        </>
                    )}

                    <button
                        type="submit"
                        className="btn-primary"
                        disabled={creating || (mode === 'tournament' && !stagePreview)}
                    >
                        {creating ? '作成中…' : '新しい大会を開始！'}
                    </button>
                </form>
            </div>

            {/* 大会に参加する（最近開いた大会からの選択・ID直接入力を統合） */}
            <div className={styles.joinSection}>
                <h3 className="sub-title">大会に参加する</h3>
                <p className="hint-text small">大会IDまたは大会名で検索するか、直接IDを入力してください</p>
                <form onSubmit={handleOpenById} className="inline-form">
                    <RecentTournamentSearch
                        value={openId}
                        onChange={(v: string) => { setOpenId(v); setOpenIdError(''); }}
                        placeholder="大会IDまたは大会名で検索"
                        maxLength={3}
                        required
                    />
                    <button type="submit" className="btn-primary add-btn" disabled={opening}>
                        {opening ? '確認中…' : '開く'}
                    </button>
                </form>
                {openIdError && <p className={styles.openIdError}>{openIdError}</p>}
            </div>
        </div>
    );
};

export default Launcher;
