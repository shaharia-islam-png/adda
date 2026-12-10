import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext.jsx";
import { notificationService } from "../services/api.js";

/**
 * One persistent WebSocket per user (/ws/user/): notifications, presence and
 * call signaling. Per-conversation sockets are opened by ChatPage (see
 * useConversationSocket hook) using the same auth strategy.
 */
const SocketContext = createContext(null);

function wsUrl() {
  const base = import.meta.env.VITE_WS_BASE || "";
  const proto = window.location.protocol === "https:" ? "wss://" : "ws://";
  return `${base || proto + window.location.host}/ws/user/`;
}

class UserSocket {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
    this.statusListeners = new Set();
    this.reconnectDelay = 1000;
    this.maxDelay = 15000;
    this.manualClose = false;
    this.heartbeat = null;
  }

  on(event, handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(handler);
    return () => this.listeners.get(event)?.delete(handler);
  }

  onStatus(handler) {
    this.statusListeners.add(handler);
    handler(this.socket?.readyState === WebSocket.OPEN ? "connected" : "connecting");
    return () => this.statusListeners.delete(handler);
  }

  emitStatus(status) {
    this.statusListeners.forEach((h) => h(status));
  }

  connect() {
    if (this.socket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(this.socket.readyState)) return;
    this.manualClose = false;
    const socket = new WebSocket(wsUrl());
    this.socket = socket;

    socket.onopen = () => {
      this.reconnectDelay = 1000;
      this.emitStatus("connected");
      this.heartbeat = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "ping" }));
      }, 25000);
    };

    socket.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      const handlers = this.listeners.get(data.type);
      if (handlers) handlers.forEach((h) => h(data));
      const anyHandlers = this.listeners.get("*");
      if (anyHandlers) anyHandlers.forEach((h) => h(data));
    };

    socket.onclose = () => {
      clearInterval(this.heartbeat);
      this.emitStatus("disconnected");
      if (!this.manualClose) {
        setTimeout(() => this.connect(), this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxDelay);
      }
    };

    socket.onerror = () => socket.close();
  }

  send(payload) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  close() {
    this.manualClose = true;
    clearInterval(this.heartbeat);
    this.socket?.close();
    this.socket = null;
    this.emitStatus("disconnected");
  }
}

const userSocket = new UserSocket();

export function SocketProvider({ children }) {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState("idle");
  const [unreadCount, setUnreadCount] = useState(0);
  const [presence, setPresence] = useState({}); // user_id -> {is_online, last_seen}

  // Connect when authenticated, close on logout.
  useEffect(() => {
    if (loading) return;
    if (user) {
      userSocket.connect();
    } else {
      userSocket.close();
    }
    return () => {};
  }, [user, loading]);

  // Unread badge + browser notifications + presence tracking.
  useEffect(() => {
    if (!user) return;
    const refreshUnread = () =>
      notificationService
        .unreadCount()
        .then((count) => setUnreadCount(Number(count) || 0))
        .catch(() => {});
    refreshUnread();

    const offNotification = userSocket.on("notification:new", (event) => {
      setUnreadCount((c) => c + 1);
      const notif = event?.notification || event;
      if (
        notif?.title &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted" &&
        document.hidden
      ) {
        try {
          new Notification(notif.title, {
            body: notif.body || "",
            icon: "/favicon/favicon.svg",
          });
        } catch {
          /* notification failures are non-fatal */
        }
      }
    });

    const offPresence = userSocket.on("presence:update", (event) => {
      setPresence((current) => ({
        ...current,
        [event.user_id]: { is_online: event.is_online, last_seen: event.last_seen },
      }));
    });

    const offStatus = userSocket.onStatus(setStatus);
    const offCallIncoming = userSocket.on("call:incoming", () => refreshUnread());

    const interval = setInterval(refreshUnread, 60000);
    return () => {
      offNotification();
      offPresence();
      offStatus();
      offCallIncoming();
      clearInterval(interval);
    };
  }, [user]);

  const setUnreadCountExternal = useCallback((count) => setUnreadCount(Number(count) || 0), []);

  const value = useMemo(
    () => ({
      socket: userSocket,
      status,
      unreadCount,
      setUnreadCount: setUnreadCountExternal,
      presence,
    }),
    [status, unreadCount, presence, setUnreadCountExternal]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used inside <SocketProvider>");
  return ctx;
}