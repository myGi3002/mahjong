// src/hooks/usePinGuard.ts
import { useState } from 'react';
import { getStoredPin, storePin } from '../utils/pinLock';
import type { Tournament } from '../types';

/**
 * 大会の編集操作をPINでガードするための共通フック。
 * status === 'finished' の場合は常に解除済み扱いになる。
 */
export const usePinGuard = (tournament: Tournament | null, tournamentId: string | undefined) => {
    const [showModal, setShowModal] = useState(false);
    // localStorageの読み取りだけでは値が変わってもReactが再レンダーしてくれないため、
    // 解除成功をstateとしても保持しておく（フルページゲートで特に重要）
    const [manuallyUnlocked, setManuallyUnlocked] = useState(false);

    const correctPin = tournament?.editPin ?? null;
    const finished = tournament?.status === 'finished';
    const storedMatches = correctPin !== null && !!tournamentId && getStoredPin(tournamentId) === correctPin;
    const unlocked = finished || storedMatches || manuallyUnlocked;

    /** 個別アクションゲート用：ロック済みならモーダルを開く、解除済みなら何もしない（呼び出し側でアクションを実行する） */
    const requestUnlock = () => {
        if (!unlocked) setShowModal(true);
    };

    /** PIN入力欄からの送信ハンドラ。正解ならこの端末を解除済みにする */
    const attemptUnlock = (input: string): boolean => {
        if (!tournamentId || correctPin === null || input !== correctPin) return false;
        storePin(tournamentId, input);
        setManuallyUnlocked(true);
        setShowModal(false);
        return true;
    };

    const closeModal = () => setShowModal(false);

    return { isUnlocked: unlocked, showModal, requestUnlock, attemptUnlock, closeModal };
};
