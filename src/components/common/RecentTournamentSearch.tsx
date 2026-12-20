// src/components/common/RecentTournamentSearch.tsx
import React, { useEffect, useRef, useState } from 'react';
import { readRecentTournaments, removeRecent } from '../../utils/recentTournaments';
import type { RecentEntry } from '../../utils/recentTournaments';
import styles from '../../styles/components/common/RecentTournamentSearch.module.css';

interface RecentTournamentSearchProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    maxLength?: number;
    required?: boolean;
}

/**
 * この端末のlocalStorage（最近開いた大会）だけを候補にする検索欄。
 * Firestoreへは一切問い合わせない（全件検索が必要な場合は/admin/exportの
 * TournamentIdAutocompleteを使うこと）。
 */
const RecentTournamentSearch = ({ value, onChange, placeholder, maxLength, required }: RecentTournamentSearchProps) => {
    const [recents, setRecents] = useState<RecentEntry[]>([]);
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    const handleFocus = () => {
        setOpen(true);
        setRecents(readRecentTournaments());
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
        ? recents.filter(r =>
            r.id.toLowerCase().includes(query) ||
            r.name.toLowerCase().includes(query)
        )
        : recents;

    const handleSelect = (r: RecentEntry) => {
        onChange(r.id);
        setOpen(false);
    };

    const handleDelete = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        removeRecent(id);
        setRecents(readRecentTournaments());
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
                    {candidates.length === 0 ? (
                        <div className={styles.emptyState}>
                            {recents.length === 0 ? '最近開いた大会はありません' : '該当する大会がありません'}
                        </div>
                    ) : (
                        candidates.map(c => (
                            <div key={c.id} className={styles.row}>
                                <button
                                    type="button"
                                    className={styles.item}
                                    onClick={() => handleSelect(c)}
                                >
                                    <span className={styles.itemName}>{c.name}</span>
                                    <span className={styles.itemId}>{c.id}</span>
                                </button>
                                <button
                                    type="button"
                                    className={styles.itemDelete}
                                    onClick={(e: React.MouseEvent) => handleDelete(e, c.id)}
                                    aria-label="一覧から削除"
                                >
                                    ✕
                                </button>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

export default RecentTournamentSearch;
