import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { conversationService } from "../services/conversations.js";
import { useAuth } from "./AuthContext.jsx";
import { useSocket } from "./SocketContext.jsx";

/**
 * Shared conversation-list state (sidebar + chat windows).
 * Real-time updates arrive from the user socket via `conversation:update`
 * events synthesized here, and from chat windows calling the upsert helpers.
 */
const ConversationsContext = createContext(null);

export function ConversationsProvider({ children }) {
  const { user } = useAuth();
  const { socket, setUnreadCount } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [typingState, setTypingState] = useState({});

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const results = await conversationService.list();
      setConversations(results);
      setError(null);
    } catch (err) {
      setError(err.message || "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Keep the list warm: refresh periodically (cheap) so late catch-ups arrive.
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => refresh(), 45000);
    return () => clearInterval(interval);
  }, [user, refresh]);

  const upsertFromMessage = useCallback(
    (message) => {
      setConversations((current) => {
        const index = current.findIndex((c) => c.id === message.conversation_id);
        const snippet =
          message.type === "text"
            ? message.content
            : message.type === "voice"
              ? "🎤 Voice message"
              : message.type === "image"
                ? "📷 Photo"
                : message.type === "video"
                  ? "📹 Video"
                  : message.type === "file"
                    ? "📎 File"
                    : message.type === "sticker"
                      ? "Sticker"
                      : message.type === "gif"
                        ? "GIF"
                        : message.type === "story_reply"
                          ? "↩️ Story reply"
                          : message.type === "system"
                            ? message.content
                            : "Message";
        const lastMessage = {
          id: message.id,
          sender_id: message.sender?.id,
          sender_name: message.sender?.full_name || message.sender?.username || "",
          type: message.type,
          snippet,
          created_at: message.created_at,
          is_deleted: message.is_deleted,
        };
        if (index === -1) {
          // New conversation (e.g., someone messages us first) — refetch soon.
          refresh();
          return current;
        }
        const target = current[index];
        const updated = {
          ...target,
          last_message: lastMessage,
          unread_count:
            message.sender?.id === user?.id
              ? target.unread_count
              : (target.unread_count || 0) + 1,
        };
        const next = [...current];
        next.splice(index, 1);
        next.unshift(updated);
        return next;
      });
      if (message.sender?.id !== user?.id) {
        setUnreadCount((c) => c + 1);
      }
    },
    [user, refresh, setUnreadCount]
  );

  const markConversationRead = useCallback(
    (conversationId) => {
      setConversations((current) =>
        current.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c))
      );
    },
    []
  );

  const addOrUpdateConversation = useCallback((conversation) => {
    setConversations((current) => {
      const index = current.findIndex((c) => c.id === conversation.id);
      if (index === -1) return [conversation, ...current];
      const next = [...current];
      next[index] = { ...next[index], ...conversation };
      return next;
    });
  }, []);

  const removeConversation = useCallback((conversationId) => {
    setConversations((current) => current.filter((c) => c.id !== conversationId));
  }, []);

  const setTyping = useCallback((conversationId, userId, name, isTyping) => {
    setTypingState((current) => {
      const entry = { ...current[conversationId] } || {};
      if (isTyping) entry[userId] = name;
      else delete entry[userId];
      const next = { ...current };
      if (Object.keys(entry).length === 0) delete next[conversationId];
      else next[conversationId] = entry;
      return next;
    });
    if (isTyping) {
      // auto-expire after 4s of silence
      setTimeout(() => setTyping(conversationId, userId, name, false), 4000);
    }
  }, []);

  const value = useMemo(
    () => ({
      conversations,
      loading,
      error,
      typingState,
      refresh,
      upsertFromMessage,
      markConversationRead,
      addOrUpdateConversation,
      removeConversation,
      setTyping,
    }),
    [conversations, loading, error, typingState, refresh, upsertFromMessage, markConversationRead, addOrUpdateConversation, removeConversation, setTyping]
  );

  return <ConversationsContext.Provider value={value}>{children}</ConversationsContext.Provider>;
}

export function useConversations() {
  const ctx = useContext(ConversationsContext);
  if (!ctx) throw new Error("useConversations must be used inside <ConversationsProvider>");
  return ctx;
}
