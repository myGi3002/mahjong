// src/hooks/useTournament.ts
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import type { Tournament } from '../types';

interface UseTournamentResult {
    tournament: Tournament | null;
    loading: boolean;
    error: string | null;
}

/**
 * 大会データをFirestoreからリアルタイム購読する共通フック。
 * 誰かが編集を保存すると、このフックを使う全ての画面が自動的に更新される。
 */
export const useTournament = (id: string | undefined): UseTournamentResult => {
    const [tournament, setTournament] = useState<Tournament | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!id) return;
        setLoading(true);
        const unsubscribe = onSnapshot(
            doc(db, 'tournaments', id),
            (snap) => {
                setTournament(snap.exists() ? (snap.data() as Tournament) : null);
                setLoading(false);
            },
            (err) => {
                setError(err.message);
                setLoading(false);
            },
        );
        return unsubscribe;
    }, [id]);

    return { tournament, loading, error };
};
