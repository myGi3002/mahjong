// src/pages/AdminExport.tsx
import { useState } from 'react';
import { StorageService } from '../services/StorageService';
import TournamentIdAutocomplete from '../components/common/TournamentIdAutocomplete';
import RankingExportLayout from '../components/common/RankingExportLayout';
import { useRankingImageExport } from '../hooks/useRankingImageExport';
import styles from '../styles/pages/AdminExport.module.css';

/** 任意の大会IDを指定してJSON・ランキング画像をエクスポートする管理用ページ */
const AdminExport = () => {
    const [exportId, setExportId] = useState('');
    const [fetchBusy, setFetchBusy] = useState(false);
    const { exportRef, exportTournament, busy, trigger } = useRankingImageExport();

    const handleExportJson = async () => {
        const id = exportId.trim().toUpperCase();
        if (!id) return;
        setFetchBusy(true);
        try {
            const ok = await StorageService.exportJSON(id);
            if (!ok) alert('大会が見つかりませんでした。IDをご確認ください。');
        } catch (err) {
            console.error('Export error:', err);
            alert('エクスポートに失敗しました。');
        } finally {
            setFetchBusy(false);
        }
    };

    const handleExportRankingImage = async () => {
        const id = exportId.trim().toUpperCase();
        if (!id) return;
        setFetchBusy(true);
        try {
            const data = await StorageService.getTournament(id);
            if (!data) {
                alert('大会が見つかりませんでした。IDをご確認ください。');
                return;
            }
            if (data.tournament_info.mode === 'tournament') {
                alert('トーナメントモードは画像出力に対応していません。JSON出力をご利用ください。');
                return;
            }
            trigger(data);
        } catch (err) {
            console.error('Export error:', err);
            alert('エクスポートに失敗しました。');
        } finally {
            setFetchBusy(false);
        }
    };

    const busyState = fetchBusy || busy;

    return (
        <div className={styles.page}>
            <h1 className="page-title">大会データのエクスポート</h1>
            <div className="card">
                <p className="hint-text small">大会IDを指定して、JSONまたはランキング画像をダウンロードできます</p>
                <div className="input-group">
                    <TournamentIdAutocomplete
                        value={exportId}
                        onChange={setExportId}
                        placeholder="大会IDまたは大会名で検索"
                        maxLength={3}
                    />
                </div>
                <div className={styles.exportButtonRow}>
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={handleExportRankingImage}
                        disabled={!exportId.trim() || busyState}
                    >
                        ランキング画像をダウンロード
                    </button>
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={handleExportJson}
                        disabled={!exportId.trim() || busyState}
                    >
                        json(バックアップ用)
                    </button>
                </div>
            </div>

            <RankingExportLayout exportRef={exportRef} tournament={exportTournament} />
        </div>
    );
};

export default AdminExport;
