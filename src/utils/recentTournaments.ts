// src/utils/recentTournaments.ts
// この端末で作成・参加した大会のローカル履歴。
// 大会データ自体はFirestoreで全員がURLで見られるため、ここではホーム画面の
// 「最近開いた大会」表示のためだけに、id・名前・モードだけを保持する。
import type { TournamentMode } from '../types';

const KEY = 'mah_recent_tournaments';
const MAX_ENTRIES = 20;

export interface RecentEntry {
    id: string;
    name: string;
    mode: TournamentMode;
}

export const readRecentTournaments = (): RecentEntry[] => {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const recordRecent = (entry: RecentEntry): void => {
    const existing = readRecentTournaments().filter(e => e.id !== entry.id);
    const updated = [entry, ...existing].slice(0, MAX_ENTRIES);
    localStorage.setItem(KEY, JSON.stringify(updated));
};

export const removeRecent = (id: string): void => {
    const updated = readRecentTournaments().filter(e => e.id !== id);
    localStorage.setItem(KEY, JSON.stringify(updated));
};
