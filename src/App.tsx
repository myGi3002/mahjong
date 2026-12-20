// src/App.tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Launcher from './pages/Launcher';
import AdminExport from './pages/AdminExport';
import Dashboard from './pages/Dashboard';
import PlayerDetail from './pages/PlayerDetail';
import RoundPrepare from './pages/RoundPrepare';
import RoundTables from './pages/RoundTables';
import ScoreInput from './pages/ScoreInput';
import Settings from './pages/Settings';
import TournamentDashboard from './pages/TournamentDashboard';
import TournamentRoundPrepare from './pages/TournamentRoundPrepare';
import TournamentBracket from './pages/TournamentBracket';
import ErrorBoundary from './components/common/ErrorBoundary';
import './styles/global.css';

function App() {
    return (
        <BrowserRouter basename={import.meta.env.BASE_URL}>
            <div className="container">
                <ErrorBoundary>
                    <Routes>
                        {/* ── 通常モード・紅白戦モード ── */}
                        <Route path="/" element={<Launcher />} />
                        <Route path="/admin/export" element={<AdminExport />} />
                        <Route path="/t/:filename/dashboard" element={<Dashboard />} />
                        <Route path="/t/:filename/player/:playerId" element={<PlayerDetail />} />
                        <Route path="/t/:filename/round/prepare" element={<RoundPrepare />} />
                        <Route path="/t/:filename/round/:roundNum" element={<RoundTables />} />
                        <Route path="/t/:filename/round/:roundNum/table/:tableId" element={<ScoreInput />} />
                        <Route path="/t/:filename/settings" element={<Settings />} />

                        {/* ── トーナメントモード ── */}
                        {/* ダッシュボード（プレイヤー登録・対局進行） */}
                        <Route path="/t/:filename/tournament" element={<TournamentDashboard />} />

                        {/* 卓組み確認画面（各ステージ開始前） */}
                        <Route path="/t/:filename/tournament/prepare" element={<TournamentRoundPrepare />} />

                        {/* トーナメント表 */}
                        <Route path="/t/:filename/tournament/bracket" element={<TournamentBracket />} />

                        {/* 点数入力（既存ScoreInputをstageNum付きURLで流用） */}
                        <Route
                            path="/t/:filename/tournament/stage/:stageNum/round/:roundNum/table/:tableId"
                            element={<ScoreInput />}
                        />
                    </Routes>
                </ErrorBoundary>
            </div>
        </BrowserRouter>
    );
}

export default App;
