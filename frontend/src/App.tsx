import { Routes, Route, Navigate } from "react-router-dom";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { Landing } from "./pages/Landing";
import { Dashboard } from "./pages/Dashboard";
import { SparringSetup } from "./pages/SparringSetup";
import { SparringSessionPage } from "./pages/SparringSessionPage";
import { Scouting } from "./pages/Scouting";
import { GameReview } from "./pages/GameReview";
import { PuzzleTrainer } from "./pages/PuzzleTrainer";
import { OpeningExplorer } from "./pages/OpeningExplorer";
import { StudyPlan } from "./pages/StudyPlan";
import { AnalysisBoard } from "./pages/AnalysisBoard";
import { Settings } from "./pages/Settings";
import { ProtectedRoute } from "./components/ProtectedRoute";

function App() {
  return (
    <Routes>
      <Route path="/landing" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/sparring" element={<SparringSetup />} />
        <Route path="/sparring/:sessionId" element={<SparringSessionPage />} />
        <Route path="/scouting" element={<Scouting />} />
        <Route path="/puzzles" element={<PuzzleTrainer />} />
        <Route path="/openings" element={<OpeningExplorer />} />
        <Route path="/study" element={<StudyPlan />} />
        <Route path="/analysis" element={<AnalysisBoard />} />
        <Route path="/games/:gameId" element={<GameReview />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
