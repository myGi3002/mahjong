// src/pages/ScoreInput.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { StorageService } from '../services/StorageService';
import { useTournament } from '../hooks/useTournament';
import { usePinGuard } from '../hooks/usePinGuard';
import PinLockModal from '../components/common/PinLockModal';
import LoadingScreen from '../components/common/LoadingScreen';
import ErrorScreen from '../components/common/ErrorScreen';
import styles from '../styles/pages/ScoreInput.module.css';
import type { Table } from '../types';

const ScoreInput = () => {
    // トーナメントモード用に stageNum も取得（通常モードでは undefined）
    const { filename, stageNum, roundNum, tableId } = useParams<{
        filename: string;
        stageNum?: string;
        roundNum: string;
        tableId: string;
    }>();
    const navigate = useNavigate();
    const isTournament = stageNum !== undefined;

    const { tournament: data, loading } = useTournament(filename);
    const { isUnlocked, attemptUnlock } = usePinGuard(data, filename);
    const [scores, setScores] = useState<(number | string)[]>(['', '', '', '']);
    const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

    // 入力途中のスコアは、他端末の更新で上書きされないよう
    // 同じ卓（filename・stageNum・roundNum・tableId）を最初に読み込んだときだけセットする
    const seededKeyRef = useRef<string | null>(null);

    useEffect(() => {
        const key = `${filename}-${stageNum}-${roundNum}-${tableId}`;
        if (!data || seededKeyRef.current === key) return;
        seededKeyRef.current = key;

        const table = isTournament
            ? data.stages?.[Number(stageNum) - 1]
                ?.rounds[Number(roundNum) - 1]
                ?.tables.find(t => t.table_id === Number(tableId))
            : data.rounds[Number(roundNum) - 1]
                ?.tables.find(t => t.table_id === Number(tableId));

        setScores(table?.is_recorded ? table.scores.map(s => s / 100) : ['', '', '', '']);
    }, [data, filename, stageNum, roundNum, tableId, isTournament]);

    if (loading) return <LoadingScreen />;
    if (!data) return <ErrorScreen message="大会データが見つかりませんでした。" />;

    if (!isUnlocked) {
        return <PinLockModal variant="fullpage" onSubmit={attemptUnlock} />;
    }

    // 卓データを取得
    const table: Table | undefined = isTournament
        ? data.stages?.[Number(stageNum) - 1]
            ?.rounds[Number(roundNum) - 1]
            ?.tables.find(t => t.table_id === Number(tableId))
        : data.rounds[Number(roundNum) - 1]
            ?.tables.find(t => t.table_id === Number(tableId));

    if (!table) return <ErrorScreen message="卓データが見つかりませんでした。" />;

    const playerIds = table.player_ids;
    const playerMap = Object.fromEntries(data.players.map(p => [p.id, p]));
    const settings = data.tournament_info.settings;
    const targetTotal = settings.start_pts * 4;

    const handleInput = (idx: number, val: string) => {
        const newScores = [...scores];
        newScores[idx] = val;
        const filled = newScores.filter((s, i) => i !== 3 && s !== '');
        if (filled.length === 3) {
            const sum = filled.reduce((acc: number, s) => acc + Number(s), 0);
            newScores[3] = targetTotal - sum;
        }
        setScores(newScores);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (i < 3) {
                inputRefs.current[i + 1]?.focus();
            } else {
                inputRefs.current[i]?.blur();
            }
        }
    };

    const handleSave = async () => {
        try {
            if (isTournament) {
                // トーナメントモード：submitTournamentScore を使用
                await StorageService.submitTournamentScore(
                    filename!,
                    parseInt(stageNum!),
                    parseInt(roundNum!),
                    parseInt(tableId!),
                    scores.map(s => Number(s) * 100),
                );
                // 保存後はトーナメントダッシュボードに戻る
                navigate(`/t/${filename}/tournament`);
            } else {
                // 通常モード：従来通り
                await StorageService.submitScore(
                    filename!,
                    parseInt(roundNum!),
                    parseInt(tableId!),
                    scores.map(s => Number(s) * 100),
                );
                navigate(`/t/${filename}/round/${roundNum}`);
            }
        } catch (err) {
            console.error(err);
            alert('保存に失敗しました。');
        }
    };

    const handleToggleSign = (i: number) => {
        const currentVal = scores[i];
        let newVal: string;
        if (currentVal === '' || currentVal === '-') {
            newVal = '-';
        } else {
            newVal = (Number(currentVal) * -1).toString();
        }
        handleInput(i, newVal);
        inputRefs.current[i]?.focus();
    };

    const currentTotal = scores.reduce<number>((a, b) => a + (Number(b) || 0), 0);

    // タイトル表示
    const title = isTournament
        ? `点数入力 (${data.stages?.[Number(stageNum) - 1]?.stage_name} - ${tableId}卓)`
        : `点数入力 (${tableId}卓)`;

    return (
        <div>
            <h1 className="page-title">{title}</h1>
            <div className="card">
                <p className={styles.alertText}>※100点単位で入力（例：30,000点 → 300）</p>
                {scores.map((s, i) => (
                    <div key={i} className={styles.inputRow}>
                        <label>
                            <span className={styles.wind}>{['東', '南', '西', '北'][i]}</span>
                            <span className={styles.playerNameLabel}>
                                {playerMap[playerIds[i]]?.name || '不明'}
                            </span>
                        </label>
                        <div className={styles.scoreInputWrapper}>
                            <input
                                type="number"
                                ref={el => { inputRefs.current[i] = el; }}
                                value={s}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInput(i, e.target.value)}
                                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => handleKeyDown(e, i)}
                                className={styles.largeScoreInput}
                                placeholder="0"
                                enterKeyHint={i < 3 ? 'next' : 'done'}
                                inputMode="decimal"
                            />
                            <button
                                type="button"
                                className={styles.btnToggleSign}
                                onClick={() => handleToggleSign(i)}
                            >
                                ±
                            </button>
                        </div>
                    </div>
                ))}
                <div className={styles.totalDisplay}>合計: {currentTotal} / {targetTotal}</div>
                <button
                    onClick={handleSave}
                    disabled={currentTotal !== targetTotal}
                    className="btn-primary"
                >
                    保存する
                </button>
            </div>
        </div>
    );
};

export default ScoreInput;
