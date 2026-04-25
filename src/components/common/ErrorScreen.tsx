// src/components/common/ErrorScreen.tsx
import { Link } from 'react-router-dom';

/** ErrorScreen のprops */
interface ErrorScreenProps {
    message?: string;   // 省略した場合はデフォルトメッセージを表示
}

const ErrorScreen = ({ message = 'データが見つかりませんでした。' }: ErrorScreenProps) => {
    return (
        <div className="error-screen">
            <h2>エラーが発生しました</h2>
            <p>{message}</p>
            <Link to="/" className="btn-secondary">トップに戻る</Link>
        </div>
    );
};

export default ErrorScreen;
