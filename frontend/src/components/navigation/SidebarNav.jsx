import { MessageCircle, Users, Bookmark, Settings, LogOut } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useSocket } from "../../context/SocketContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import Avatar from "../common/Avatar.jsx";
import { LogoMark } from "../common/Logo.jsx";
import NotificationBell from "../notifications/NotificationBell.jsx";

const NAV_ITEMS = [
  { to: "/app/chat", label: "Chats", icon: MessageCircle },
  { to: "/app/groups", label: "Groups", icon: Users },
  { to: "/app/stories", label: "Stories", icon: Bookmark },
  { to: "/app/contacts", label: "Contacts", icon: Users },
];

export default function SidebarNav({ onLogout }) {
  const { unreadCount } = useSocket();
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <nav className="flex h-full w-[72px] flex-col items-center gap-1 bg-olive-800 py-4">
      <NavLink to="/app/chat" className="mb-3" aria-label="ADDA home">
        <LogoMark size={44} />
      </NavLink>

      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          title={label}
          className={({ isActive }) =>
            `group relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
              isActive
                ? "bg-lime-500 text-olive-900 shadow-soft"
                : "text-mint-100/70 hover:bg-olive-700 hover:text-mint-100"
            }`
          }
        >
          <Icon size={21} />
          {to === "/app/chat" && unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-lime-500 px-1 text-[10px] font-bold text-olive-900 ring-2 ring-olive-800">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
          <span className="pointer-events-none absolute left-14 z-40 hidden whitespace-nowrap rounded-lg bg-olive-900 px-2 py-1 text-xs font-medium text-mint-100 group-hover:block">
            {label}
          </span>
        </NavLink>
      ))}

      <div className="mt-auto flex flex-col items-center gap-1">
        {/* Notifications — right above the profile avatar, Messenger-style */}
        <NotificationBell variant="inline" />
        <NavLink
          to="/app/settings"
          title="Settings"
          className={({ isActive }) =>
            `flex h-11 w-11 items-center justify-center rounded-2xl transition ${
              isActive ? "bg-lime-500 text-olive-900" : "text-mint-100/70 hover:bg-olive-700 hover:text-mint-100"
            }`
          }
        >
          <Settings size={21} />
        </NavLink>
        <button
          onClick={onLogout}
          title="Sign out"
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-mint-100/70 transition hover:bg-red-50 hover:text-red-600"
        >
          <LogOut size={20} />
        </button>
        {user && (
          <NavLink to="/app/settings/account" title="Your profile" className="mt-1">
            <Avatar user={user} name={user.full_name || user.username} src={user.avatar} size={40} showOnlineDot isOnline />
          </NavLink>
        )}
      </div>
    </nav>
  );
}

export function MobileNav() {
  const { unreadCount } = useSocket();
  return (
    <nav className="flex w-full items-center justify-around border-t border-line bg-mint-100 px-2 py-1.5 md:hidden">
      {[...NAV_ITEMS, { to: "/app/settings", label: "Settings", icon: Settings }].map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          aria-label={label}
          className={({ isActive }) =>
            `relative flex h-10 w-14 flex-col items-center justify-center rounded-xl text-[10px] font-medium transition ${
              isActive ? "bg-lime-500 text-olive-900" : "text-muted"
            }`
          }
        >
          <Icon size={19} />
          <span>{label}</span>
          {to === "/app/chat" && unreadCount > 0 && (
            <span className="absolute right-1.5 top-0.5 h-2.5 w-2.5 rounded-full bg-olive-600 ring-2 ring-mint-100" />
          )}
        </NavLink>
      ))}
    </nav>
  );
}
