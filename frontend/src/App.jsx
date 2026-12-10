import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import PublicOnlyRoute from "./routes/PublicOnlyRoute.jsx";
import SecretCodeLockGate from "./components/auth/SecretCodeLockGate.jsx";
import AppLayout from "./components/layout/AppLayout.jsx";
import LandingPage from "./pages/landing/LandingPage.jsx";
import LoginPage from "./pages/auth/LoginPage.jsx";
import SignUpPage from "./pages/auth/SignUpPage.jsx";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage.jsx";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage.jsx";
import DashboardPage from "./pages/dashboard/DashboardPage.jsx";
import ChatPage from "./pages/chat/ChatPage.jsx";
import ContactsPage from "./pages/contacts/ContactsPage.jsx";
import GroupsPage from "./pages/groups/GroupsPage.jsx";
import StoriesPage from "./pages/stories/StoriesPage.jsx";
import SettingsPage from "./pages/settings/SettingsPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import FullScreenLoader from "./components/common/FullScreenLoader.jsx";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <FullScreenLoader label="Connecting to ADDA…" />;

  return (
    <Routes>
      <Route
        path="/"
        element={user ? <Navigate to="/app" replace /> : <LandingPage />}
      />

      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicOnlyRoute>
            <SignUpPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <PublicOnlyRoute>
            <ForgotPasswordPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/reset-password"
        element={
          <PublicOnlyRoute>
            <ResetPasswordPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Main application (protected + 5-digit ADDA secret code lock on re-entry) */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <SecretCodeLockGate>
              <AppLayout />
            </SecretCodeLockGate>
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="chat" element={<DashboardPage />} />
        <Route path="chat/:conversationId" element={<ChatPage />} />
        <Route path="contacts" element={<ContactsPage />} />
        <Route path="groups" element={<GroupsPage />} />
        <Route path="stories" element={<StoriesPage />} />
        <Route path="settings/:section?" element={<SettingsPage />} />
      </Route>

      <Route path="/join/:code" element={<GroupsPage />} />
      <Route path="/404" element={<NotFoundPage />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}