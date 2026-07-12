// src/components/common/PinLockModal.tsx
import React, { useLayoutEffect, useRef, useState } from 'react';
import styles from '../../styles/components/common/PinLockModal.module.css';

/** PinLockModal のprops */
interface PinLockModalProps {
    /** fullpage: ページ本文の代わりに中央表示 / inline: 半透明オーバーレイのモーダル */
    variant: 'fullpage' | 'inline';
    /** PINを検証する。正しければtrueを返す */
    onSubmit: (pin: string) => boolean;
    /** 解除に成功したときに呼ばれる（本来やりたかった操作を続行する） */
    onSuccess?: () => void;
    /** キャンセルボタンを表示する場合に指定（inline用） */
    onCancel?: () => void;
}

/**
 * 編集操作の前に挟むPIN入力画面。
 * AlertCardと同じ「グローバルcardクラス + CSS Module」の流儀で実装。
 */
const PinLockModal = ({ variant, onSubmit, onSuccess, onCancel }: PinLockModalProps) => {
    const [pin, setPin] = useState('');
    const [error, setError] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // autoFocus属性だけだとタイミングによってはソフトキーボードが開かないため、
    // マウント直後に明示的にfocus()を呼んで確実性を上げる。
    // useEffect（ブラウザ描画後に発火）ではボタンクリックからの操作連続性が
    // 途切れてキーボードが開かないことがあるため、描画前に同期発火する
    // useLayoutEffectを使い、クリック操作からできるだけ間を空けずにfocus()する
    // （ページ読み込み時など、直前にユーザー操作がない場合はブラウザの仕様上
    // どの方法でもキーボードは自動表示されない点に注意）
    useLayoutEffect(() => {
        inputRef.current?.focus();
    }, []);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (onSubmit(pin)) {
            setError(false);
            setPin('');
            onSuccess?.();
        } else {
            setError(true);
        }
    };

    const card = (
        <div className={`card ${styles.card}`}>
            <h3 className={styles.title}>🔒 編集にはPINが必要です</h3>
            <form onSubmit={handleSubmit} className={styles.form}>
                <input
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={pin}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setPin(e.target.value.replace(/\D/g, ''));
                        setError(false);
                    }}
                    className={styles.pinInput}
                    placeholder="PIN（4桁）"
                />
                {error && <p className={styles.errorText}>PINが違います</p>}
                <button type="submit" className="btn-primary">解除する</button>
                {onCancel && (
                    <button type="button" className="btn-secondary" onClick={onCancel}>
                        キャンセル
                    </button>
                )}
            </form>
        </div>
    );

    if (variant === 'inline') {
        return <div className={styles.overlay}>{card}</div>;
    }
    return <div className={styles.fullpageWrapper}>{card}</div>;
};

export default PinLockModal;
