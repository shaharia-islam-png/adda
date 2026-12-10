import { useCallback } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import SidebarNav, { MobileNav } from "../navigation/SidebarNav.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { ConversationsProvider } from "../../context/ConversationsContext.jsx";
import { CallProvider } from "../../context/CallContext.jsx";
import NotificationBell from "../notifications/NotificationBell.jsx";
import CallOverlay from "../call/CallOverlay.jsx";

export default function AppLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = useCallback(async () => {
    await logout();
    navigate("/login");
  }, [logout, navigate]);

  return (
    <ConversationsProvider>
      <CallProvider>
        <div className="flex h-full flex-col bg-paper md:flex-row">
          <div className="hidden md:block">
            <SidebarNav onLogout={handleLogout} />
          </div>

          <div className="relative flex min-h-0 flex-1 flex-col">
            <Outlet />
            <MobileNav />
          </div>

          <NotificationBell variant="float" />
          <CallOverlay />
        </div>
      </CallProvider>
    </ConversationsProvider>
  );
}