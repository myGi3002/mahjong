// src/utils/pinLock.ts
// この端末がどの大会のPINを解除済みかをlocalStorageで管理する。
// 真偽値ではなくPINそのものを保存することで、Settings画面での再表示にも使う。
const KEY_PREFIX = 'mah_unlocked_';

export const getStoredPin = (tournamentId: string): string | null =>
    localStorage.getItem(KEY_PREFIX + tournamentId);

export const storePin = (tournamentId: string, pin: string): void =>
    localStorage.setItem(KEY_PREFIX + tournamentId, pin);
