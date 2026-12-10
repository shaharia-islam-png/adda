import { useEffect, useRef } from "react";

/**
 * Opens a per-conversation WebSocket (ws/chat/<id>/) with session-cookie auth
 * and automatic reconnection (exponential backoff, max 5 tries per session).
 * Handlers live in a ref so re-renders do not tear down the socket.
 */
export function useConversationSocket(conversationId, handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const socketRef = useRef(null);

  useEffect(() => {
    if (!conversationId) return undefined;
    let closed = false;
    let retryTimer = null;
    let attempts = 0;
    let socket = null;

    const send = (payload) => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(payload));
        return true;
      }
      return false;
    };

    const wire = () => {
      socket.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        handlersRef.current?.onEvent?.(data, send);
      };
      socket.onopen = () => {
        attempts = 0;
        handlersRef.current?.onOpen?.(send);
      };
      socket.onclose = () => {
        if (closed) return;
        handlersRef.current?.onClose?.();
        if (attempts < 5) {
          attempts += 1;
          retryTimer = setTimeout(connect, Math.min(1000 * attempts, 5000));
        }
      };
      socket.onerror = () => socket.close();
    };

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss://" : "ws://";
      const base = import.meta.env.VITE_WS_BASE || proto + window.location.host;
      socket = new WebSocket(`${base}/ws/chat/${conversationId}/`);
      socketRef.current = socket;
      wire();
    };

    connect();

    return () => {
      closed = true;
      clearTimeout(retryTimer);
      socket?.close();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  return socketRef;
}