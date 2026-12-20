import { Route, Routes } from "react-router";
import { GameDetailPage } from "./routes/GameDetailPage";
import { GameFormPage } from "./routes/GameFormPage";
import { GameListPage } from "./routes/GameListPage";
import { Layout } from "./routes/Layout";
import { LoginPage } from "./routes/LoginPage";
import { RequireAuth } from "./routes/RequireAuth";
import { DisplayPage } from "./scoreboard/Display";
import { History, NewRoom, ScoreHome } from "./scoreboard/Home";
import { ResultPage, RoomPage } from "./scoreboard/Room";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/score/rooms/:id/display" element={<DisplayPage />} />
        <Route element={<Layout />}>
          <Route path="/" element={<GameListPage />} />
          <Route path="/score" element={<ScoreHome />} />
          <Route path="/score/new" element={<NewRoom />} />
          <Route path="/score/rooms/:id" element={<RoomPage />} />
          <Route path="/score/results" element={<History />} />
          <Route path="/score/results/:id" element={<ResultPage />} />
          <Route path="/games/new" element={<GameFormPage mode="create" />} />
          <Route path="/games/:id" element={<GameDetailPage />} />
          <Route path="/games/:id/edit" element={<GameFormPage mode="edit" />} />
        </Route>
      </Route>
    </Routes>
  );
}
