// src/App.tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Launcher from './pages/Launcher';
import Dashboard from './pages/Dashboard';
import PlayerDetail from './pages/PlayerDetail';
import RoundPrepare from './pages/RoundPrepare';
import RoundTables from './pages/RoundTables';
import ScoreInput from './pages/ScoreInput';
import Settings from './pages/Settings';
import ErrorBoundary from './components/common/ErrorBoundary';
import './styles/global.css';

function App() {
    return (
        <BrowserRouter>
            <div className="container">
                {/* ErrorBoundary でルート全体を囲む。
                    どのページでも予期しないエラーが起きたとき、
                    アプリ全体が真っ白になる代わりに ErrorScreen を表示する。 */}
                <ErrorBoundary>
                    <Routes>
                        <Route path="/" element={<Launcher />} />
                        <Route path="/t/:filename/dashboard" element={<Dashboard />} />
                        <Route path="/t/:filename/player/:playerId" element={<PlayerDetail />} />
                        <Route path="/t/:filename/round/prepare" element={<RoundPrepare />} />
                        <Route path="/t/:filename/round/:roundNum" element={<RoundTables />} />
                        <Route path="/t/:filename/round/:roundNum/table/:tableId" element={<ScoreInput />} />
                        <Route path="/t/:filename/settings" element={<Settings />} />
                    </Routes>
                </ErrorBoundary>
            </div>
        </BrowserRouter>
    );
}

export default App;
