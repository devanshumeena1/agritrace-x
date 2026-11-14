
import { Routes, Route, Navigate } from "react-router-dom";
import TracePage from "./pages/TracePage";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/trace/APPLE001" replace />} />
      <Route path="/trace/:batchId" element={<TracePage />} />
      <Route path="*" element={<h2>404 - Page Not Found</h2>} />
    </Routes>
  );
}

export default App;
