import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../../context/SocketContext.jsx";
import { notificationService } from "../../services/api.js";
import { formatFullTimestamp } from "../../constants/index.js";

const TYPE_STYLES = {
  missed_call: { bg: "bg-red-100 text-red-700", label: "Missed Call" },
  call_missed: { bg: "bg-red-100 text-red-700", label: "Missed Call" },
  story_reaction: { bg: "bg-peri-100 text-olive-800", label: "Story" },
  story_reply: { bg: "bg-peri-100 text-olive-800", label: "Story" },
  story: { bg: "bg-peri-100 text-olive-800", label: "Story" },
  mention: { bg: "bg-peri-200 text-olive-800", label: "Mention" },
  contact_request: { bg: "bg-mint-200 text-olive-800", label: "Contact" },
  group_invite: { bg: "bg-mint-200 text-olive-800", label: "Group" },
};

function getNotificationBadge(item) {
  const rawType = String(item?.type || item?.notification_type || "").toLowerCase();
  if (TYPE_STYLES[rawType]) return TYPE_STYLES[rawType];
  if (rawType.startsWith("story")) return TYPE_STYLES.story;
  if (rawType.includes("missed")) return TYPE_STYLES.missed_call;
  return { bg: "bg-sand text-olive-800", label: "Update" };
}

export default function NotificationBell({ variant = "float" }) {
  const { unreadCount, setUnreadCount } = useSocket();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    notificationService
      .list()
      .then((items) => {
        if (!active) return;
        const list = Array.isArray(items) ? items : items?.results || [];
        setNotifications(list);
      })
      .catch(() => {
        if (active) setNotifications([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onClickAway = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickAway);
    return () => {
      active = false;
      document.removeEventListener("mousedown", onClickAway);
    };
  }, [open]);

  const markAll = async () => {
    await notificationService.markAllRead().catch(() => {});
    setUnreadCount(0);
    setNotifications((current) => current.map((n) => ({ ...n, is_read: true })));
  };

  const clearAll = async () => {
    await notificationService.clearAll().catch(() => {});
    setNotifications([]);
    setUnreadCount(0);
  };

  const markOne = async (notification) => {
    if (!notification.is_read) {
      await notificationService.markRead([notification.id]).catch(() => {});
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((current) =>
        current.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n))
      );
    }

    const targetConv = notification.data?.conversation_id;
    const rawType = String(notification.type || "").toLowerCase();
    setOpen(false);

    if (rawType.startsWith("story")) {
      navigate("/app/stories");
    } else if (targetConv) {
      navigate(`/app/chat/${targetConv}`);
    }
  };

  const button = (
    <button
      type="button"
      onClick={() => setOpen((s) => !s)}
      className={`relative flex h-10 w-10 items-center justify-center rounded-2xl transition ${
        variant === "inline"
          ? "text-mint-100/70 hover:bg-olive-700 hover:text-mint-100"
          : "border border-line bg-surface text-olive-800 shadow-soft hover:bg-mint-50"
      }`}
      aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ""}`}
    >
      <Bell size={19} />
      {unreadCount > 0 && (
        <span
          className={`absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
            variant === "inline"
              ? "bg-lime-500 text-olive-900 ring-2 ring-olive-800"
              : "bg-olive-600 text-white ring-2 ring-white"
          }`}
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );

  if (variant === "inline") {
    return (
      <div ref={panelRef} className="relative">
        {button}
        {open && (
          <div className="absolute bottom-0 left-12 z-50 w-[min(84vw,340px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
            <PanelBody
              loading={loading}
              notifications={notifications}
              onMarkOne={markOne}
              onMarkAll={markAll}
              onClearAll={clearAll}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={panelRef} className="fixed bottom-16 left-3 z-40 md:hidden">
      {button}
      {open && (
        <div className="absolute bottom-12 left-0 w-[min(90vw,340px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
          <PanelBody
            loading={loading}
            notifications={notifications}
            onMarkOne={markOne}
            onMarkAll={markAll}
            onClearAll={clearAll}
          />
        </div>
      )}
    </div>
  );
}

function PanelBody({ loading, notifications, onMarkOne, onMarkAll, onClearAll }) {
  return (
    <>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h3 className="text-sm font-bold text-olive-700">Notifications</h3>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onMarkAll}
            title="Mark all as read"
            className="rounded-lg p-1.5 text-muted hover:bg-sand"
          >
            <CheckCheck size={16} />
          </button>
          <button
            type="button"
            onClick={onClearAll}
            title="Clear all"
            className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="max-h-80 overflow-y-auto">
        {loading ? (
          <p className="p-4 text-sm text-muted">Loading…</p>
        ) : notifications.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">No notifications yet.</p>
        ) : (
          notifications.map((notification) => {
            const style = getNotificationBadge(notification);
            return (
              <button
                type="button"
                key={notification.id}
                onClick={() => onMarkOne(notification)}
                className={`flex w-full items-start gap-3 border-b border-line/60 px-4 py-3 text-left transition hover:bg-mint-50 ${
                  !notification.is_read ? "bg-mint-100/60" : ""
                }`}
              >
                <span
                  className={`mt-0.5 shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${style.bg}`}
                >
                  {style.label}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-olive-900">{notification.title}</span>
                  {notification.body && <span className="block text-xs text-muted">{notification.body}</span>}
                  <span className="block text-[10px] text-muted/70">
                    {formatFullTimestamp(notification.created_at)}
                  </span>
                </span>
                {!notification.is_read && <span className="mt-1.5 h-2 w-2 rounded-full bg-lime-500" />}
              </button>
            );
          })
        )}
      </div>
    </>
  );
}