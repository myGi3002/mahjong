// src/hooks/useRankingImageExport.ts
import { useEffect, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import type { Tournament } from '../types';

interface UseRankingImageExportResult {
    exportRef: React.RefObject<HTMLDivElement | null>;
    exportTournament: Tournament | null;
    busy: boolean;
    trigger: (tournament: Tournament) => void;
}

/**
 * ランキング画像のhtml2canvasキャプチャ処理。
 * trigger()を呼ぶと隠しレイアウト（RankingExportLayout）が描画され、
 * 描画完了後に自動でキャプチャ・ダウンロードする。
 */
export const useRankingImageExport = (): UseRankingImageExportResult => {
    const [exportTournament, setExportTournament] = useState<Tournament | null>(null);
    const [busy, setBusy] = useState(false);
    const exportRef = useRef<HTMLDivElement>(null);
    const pendingCaptureRef = useRef(false);

    const trigger = (tournament: Tournament) => {
        pendingCaptureRef.current = true;
        setBusy(true);
        setExportTournament(tournament);
    };

    // exportTournamentがセットされ隠しレイアウトが描画された後に画像化する
    useEffect(() => {
        if (!pendingCaptureRef.current || !exportTournament) return;
        pendingCaptureRef.current = false;
        const capture = async () => {
            const element = exportRef.current;
            if (!element) {
                setBusy(false);
                return;
            }
            element.style.display = 'block';
            const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff' });
            element.style.display = 'none';
            const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
            const link = document.createElement('a');
            link.download = `${exportTournament.tournament_info.name}_ランキング.jpg`;
            link.href = dataUrl;
            link.click();
            setBusy(false);
            setExportTournament(null);
        };
        requestAnimationFrame(() => requestAnimationFrame(capture));
    }, [exportTournament]);

    return { exportRef, exportTournament, busy, trigger };
};
