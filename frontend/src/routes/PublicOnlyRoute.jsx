import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import FullScreenLoader from "../components/common/FullScreenLoader.jsx";

export default function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader label="Loading ADDA…" />;
  if (user) return <Navigate to="/app/chat" replace />;
  return children;
}
