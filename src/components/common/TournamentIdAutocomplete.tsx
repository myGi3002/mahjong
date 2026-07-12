// src/components/common/TournamentIdAutocomplete.tsx
import React, { useEffect, useRef, useState } from 'react';
import { StorageService } from '../../services/StorageService';
import styles from '../../styles/components/common/TournamentIdAutocomplete.module.css';

interface TournamentSummary {
    id: string;
    name: string;
}

/** TournamentIdAutocomplete のprops */
interface TournamentIdAutocompleteProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    maxLength?: number;
    required?: boolean;
}

// フォーカスのたびにFirestore全件を取得し直さないよう、モジュール内でキャッシュする
let summariesCache: TournamentSummary[] | null = null;
let summariesPromise: Promise<TournamentSummary[]> | null = null;

const loadSummaries = (): Promise<TournamentSummary[]> => {
    if (summariesCache) return Promise.resolve(summariesCache);
    if (!summariesPromise) {
        summariesPromise = StorageService.listTournamentSummaries().then(list => {
            summariesCache = list;
            return list;
        });
    }
    return summariesPromise;
};

/**
 * 大会ID入力欄。フォーカス時にFirestoreの全大会（ID・大会名）を取得し、
 * 入力に応じて部分一致で絞り込んだ候補をドロップダウン表示する。
 */
const TournamentIdAutocomplete = ({ value, onChange, placeholder, maxLength, required }: TournamentIdAutocompleteProps) => {
    const [summaries, setSummaries] = useState<TournamentSummary[]>(summariesCache ?? []);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    const handleFocus = () => {
        setOpen(true);
        if (summariesCache) {
            setSummaries(summariesCache);
            return;
        }
        setLoading(true);
        loadSummaries().then(list => {
            setSummaries(list);
            setLoading(false);
        });
    };

    // リストの外側をタップ/クリックしたら閉じる
    useEffect(() => {
        if (!open) return;
        const handleOutside = (e: MouseEvent | TouchEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
        };
    }, [open]);

    const query = value.trim().toLowerCase();
    const candidates = query
        ? summaries.filter(s =>
            s.id.toLowerCase().includes(query) ||
            s.name.toLowerCase().includes(query)
        )
        : summaries;

    const handleSelect = (s: TournamentSummary) => {
        onChange(s.id);
        setOpen(false);
    };

    return (
        <div className={styles.wrapper} ref={wrapperRef}>
            <input
                type="text"
                value={value}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
                onFocus={handleFocus}
                placeholder={placeholder ?? '大会IDまたは大会名で検索'}
                maxLength={maxLength}
                required={required}
            />
            {open && (
                <div className={styles.list}>
                    {loading ? (
                        <div className={styles.emptyState}>読み込み中…</div>
                    ) : candidates.length === 0 ? (
                        <div className={styles.emptyState}>該当する大会がありません</div>
                    ) : (
                        candidates.map(c => (
                            <button
                                type="button"
                                key={c.id}
                                className={styles.item}
                                onClick={() => handleSelect(c)}
                            >
                                <span className={styles.itemId}>{c.id}</span>
                                <span className={styles.itemName}>{c.name}</span>
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

export default TournamentIdAutocomplete;
