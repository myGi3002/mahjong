// src/pages/Settings.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import { getStoredPin } from '../utils/pinLock';
import PinLockModal from '../components/common/PinLockModal';
import FloatingLabelSelect from '../components/FloatingLabelSelect';
import LoadingScreen from '../components/common/LoadingScreen';
import styles from '../styles/pages/Settings.module.css';
import type { TournamentSettings } from '../types';

const Settings = () => {
    const { filename } = useParams<{ filename: string }>();
    const navigate = useNavigate();
    const { tournament, loading } = useTournament(filename);
    const { isUnlocked, attemptUnlock } = usePinGuard(tournament, filename);
    const [settings, setSettings] = useState<TournamentSettings>({
        uma_type: '10-30',
        start_pts: 250,
        return_pts: 300,
        shizumi_uma: {
            '1': [12, -1, -3,  -8],
            '2': [ 8,  4, -4,  -8],
            '3': [ 8,  3,  1, -12],
        },
    });

    // 設定フォームは、大会データを最初に読み込んだときだけセットする
    const seededRef = useRef(false);

    useEffect(() => {
        if (!tournament || seededRef.current) return;
        seededRef.current = true;
        setSettings(tournament.tournament_info.settings);
    }, [tournament]);

    const handleSave = async () => {
        try {
            await StorageService.updateSettings(filename!, settings);
            navigate(`/t/${filename}/dashboard`);
        } catch (err) {
            console.error(err);
            alert('保存に失敗しました。');
        }
    };

    const handleShizumiChange = (count: string, rankIdx: number, val: string) => {
        const newShizumi = { ...settings.shizumi_uma };
        if (!newShizumi[count]) newShizumi[count] = [0, 0, 0, 0];
        newShizumi[count][rankIdx] = Number(val);
        setSettings({ ...settings, shizumi_uma: newShizumi });
    };

    if (loading || !tournament) return <LoadingScreen />;

    if (!isUnlocked) {
        return <PinLockModal variant="fullpage" onSubmit={attemptUnlock} />;
    }

    // PIN表示は、ページのロック解除状態とは独立して「この端末が過去に正しいPINを
    // 入力したことがあるか」だけで判定する（大会終了後もこの条件は変わらない）
    const storedPin = filename ? getStoredPin(filename) : null;

    return (
        <div>
            <h1 className="page-title">詳細設定</h1>
            <div className="card">
                {/* ウマ設定 */}
                <FloatingLabelSelect
                    label="ウマ設定"
                    value={settings.uma_type}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                        setSettings({ ...settings, uma_type: e.target.value as TournamentSettings['uma_type'] })
                    }
                    options={[
                        { label: '5-10',    value: '5-10' },
                        { label: '10-20',   value: '10-20' },
                        { label: '10-30',   value: '10-30' },
                        { label: '20-30',   value: '20-30' },
                        { label: '沈みウマ', value: 'shizumi' },
                    ]}
                />

                {/* 沈みウマ詳細設定 */}
                {settings.uma_type === 'shizumi' && (
                    <div className={styles.shizumiContainer}>
                        <h3 className="sub-title">沈みウマ詳細設定</h3>
                        <div className={styles.shizumiFlexWrapper}>
                            {['1', '2', '3'].map(count => (
                                <div key={count} className={styles.shizumiColumn}>
                                    <label className={styles.shizumiLabel}>{count}人浮き</label>
                                    <div className={styles.shizumiGrid}>
                                        {[0, 1, 2, 3].map(i => (
                                            <div key={i} className={styles.shizumiInputGroup}>
                                                <span className={styles.rankLabel}>{i + 1}位</span>
                                                <input
                                                    type="number"
                                                    className={styles.shizumiSmallInput}
                                                    value={settings.shizumi_uma?.[count]?.[i] || 0}
                                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                                        handleShizumiChange(count, i, e.target.value)
                                                    }
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* 持ち点・返し点 */}
                <div className={styles.extraFields}>
                    <div className="input-group">
                        <label className="simple-label">持ち点</label>
                        <input
                            type="number"
                            value={settings.start_pts}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setSettings({ ...settings, start_pts: Number(e.target.value) })
                            }
                        />
                    </div>
                    <div className="input-group">
                        <label className="simple-label">返し点</label>
                        <input
                            type="number"
                            value={settings.return_pts}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setSettings({ ...settings, return_pts: Number(e.target.value) })
                            }
                        />
                    </div>
                </div>

                {/* 保存ボタン */}
                <div className={styles.actionArea}>
                    <button onClick={handleSave} className="btn-primary">
                        設定を保存して再計算
                    </button>
                </div>

                {storedPin && (
                    <p className={styles.pinHint}>編集用PIN: {storedPin}</p>
                )}
            </div>
        </div>
    );
};

export default Settings;
