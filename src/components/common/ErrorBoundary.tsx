// src/components/common/ErrorBoundary.tsx
import React from 'react';
import ErrorScreen from './ErrorScreen';

/** ErrorBoundary のstate */
interface ErrorBoundaryState {
    hasError: boolean;
    errorMessage: string;
}

/** ErrorBoundary のprops */
interface ErrorBoundaryProps {
    children: React.ReactNode;
}

/**
 * Error Boundary コンポーネント。
 * 子コンポーネントで予期しないエラーが発生したとき、
 * アプリ全体がクラッシュする代わりに ErrorScreen を表示する。
 *
 * 注意：Error Boundary は React の仕様上、クラスコンポーネントでしか実装できない。
 * 通常の関数コンポーネントとは書き方が異なる。
 */
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {

    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = {
            hasError: false,
            errorMessage: '',
        };
    }

    /**
     * 子コンポーネントのレンダリング中にエラーが発生したとき自動で呼ばれる。
     * 戻り値でstateを更新することでエラー状態に切り替える。
     */
    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return {
            hasError: true,
            errorMessage: error.message,
        };
    }

    /**
     * エラーの詳細情報を受け取る。ログ送信などに使える。
     * getDerivedStateFromError とは別に呼ばれる。
     */
    componentDidCatch(error: Error, info: React.ErrorInfo): void {
        console.error('[ErrorBoundary] キャッチしたエラー:', error);
        console.error('[ErrorBoundary] コンポーネントスタック:', info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            return (
                <ErrorScreen
                    message={`予期しないエラーが発生しました。${this.state.errorMessage}`}
                />
            );
        }
        // エラーがなければ子コンポーネントをそのまま表示する
        return this.props.children;
    }
}

export default ErrorBoundary;
