import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { AlertTriangle, Pin, RefreshCw } from "lucide-react";
import { useConversations } from "../../context/ConversationsContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useConversationSocket } from "../../hooks/useConversationSocket.js";
import { conversationService, messageService } from "../../services/conversations.js";
import { apiErrorMessage } from "../../api/client.js";
import ChatHeader from "./ChatHeader.jsx";
import { MessageList } from "./MessageList.jsx";
import MessageComposer from "./MessageComposer.jsx";
import EmptyState from "../common/EmptyState.jsx";
import { Skeleton } from "../common/EmptyState.jsx";
import { MessageCircle } from "lucide-react";

function clientUuid() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function ChatWindow({ conversation }) {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const { upsertFromMessage, markConversationRead, setTyping } = useConversations();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [connected, setConnected] = useState(false);
  const [highlightId, setHighlightId] = useState(null);

  const seenSentRef = useRef(new Set());
  const focusedRef = useRef(true);
  const messagesRef = useRef([]);
  messagesRef.current = messages;
  // Server-side created_at of the newest message we have synced (never the
  // optimistic client clock) — used as the `since` cursor for the poll fallback.
  const lastServerAtRef = useRef(null);

  // ------------------------------------------------------------------
  // History loading
  useEffect(() => {
    if (!conversationId) return;
    let active = true;
    setLoading(true);
    setMessages([]);
    setHasMore(false);
    messageService
      .list(conversationId)
      .then((results) => {
        if (!active) return;
        // API returns newest first — render oldest → newest.
        setMessages([...results].reverse());
        setHasMore(results.length >= 30);
        afterHistoryLoaded();
      })
      .catch((err) => active && setError(apiErrorMessage(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const loadOlder = useCallback(async () => {
    if (loadingMore || !hasMore || messagesRef.current.length === 0) return;
    setLoadingMore(true);
    try {
      const oldest = messagesRef.current[0];
      const older = await messageService.list(conversationId, { before: oldest.created_at });
      setMessages((current) => [...older].reverse().concat(current));
      setHasMore(older.length >= 30);
    } catch {
      /* pagination errors are non-fatal */
    } finally {
      setLoadingMore(false);
    }
  }, [conversationId, hasMore, loadingMore]);

  // ------------------------------------------------------------------
  // Read receipts
  const sendSeen = useCallback(
    (send, ids) => {
      if (!ids.length) return;
      send({ type: "receipt:seen", message_ids: ids });
      seenSentRef.current = new Set([...seenSentRef.current, ...ids]);
      conversationService.markRead(conversationId).catch(() => {});
      markConversationRead(conversationId);
    },
    [conversationId, markConversationRead]
  );

  const afterHistoryLoaded = useCallback(() => {
    conversationService.markRead(conversationId).catch(() => {});
    markConversationRead(conversationId);
  }, [conversationId, markConversationRead]);

  useEffect(() => {
    focusedRef.current = document.hasFocus();
    const onFocus = () => {
      focusedRef.current = true;
    };
    const onBlur = () => {
      focusedRef.current = false;
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // ------------------------------------------------------------------
  // WebSocket events
  const handleSend = useCallback(
    async (payload) => {
      // WS-first with REST fallback so a dropped socket never blocks sending.
      try {
        return await messageService.send(conversationId, payload);
      } catch (err) {
        throw new Error(apiErrorMessage(err, "Message failed to send."));
      }
    },
    [conversationId]
  );

  const onEvent = useCallback(
    (event, send) => {
      const own = event.message?.sender?.id === user?.id;
      switch (event.type) {
        case "ready": {
          setConnected(true);
          // Catch up: everything created after our newest loaded message.
          const newest = messagesRef.current[messagesRef.current.length - 1];
          if (newest) {
            messageService
              .list(conversationId, { since: newest.created_at })
              .then((results) => {
                if (results.length) {
                  setMessages((current) => {
                    const known = new Set(current.map((m) => m.id));
                    // API returns newest first — reverse so additions are oldest → newest.
                    const additions = [...results].reverse().filter((m) => !known.has(m.id));
                    return [...current, ...additions];
                  });
                }
              })
              .catch(() => {});
          }
          // Mark everything visible as seen once connected.
          const unseen = messagesRef.current
            .filter((m) => !m.sender || m.sender.id !== user?.id)
            .filter((m) => m.my_receipt !== "seen" && !seenSentRef.current.has(m.id))
            .map((m) => m.id);
          sendSeen(send, unseen);
          break;
        }
        case "message:new": {
          const message = event.message;
          const t = message.created_at;
          if (t && (!lastServerAtRef.current || t > lastServerAtRef.current)) lastServerAtRef.current = t;
          setMessages((current) => {
            if (current.some((m) => m.id === message.id)) return current;
            // Replace optimistic copy if the ids match.
            const optimisticIndex = message.client_id
              ? current.findIndex((m) => m.client_id === message.client_id)
              : -1;
            if (optimisticIndex >= 0) {
              const next = [...current];
              next[optimisticIndex] = message;
              return next;
            }
            return [...current, message];
          });
          upsertFromMessage(message);
          if (!own) {
            send({ type: "receipt:delivered", message_ids: [message.id] });
            if (focusedRef.current && !message.conversation_disappearing) {
              sendSeen(send, [message.id]);
            }
          }
          break;
        }
        case "message:ack": {
          if (event.message) {
            const t = event.message.created_at;
            if (t && (!lastServerAtRef.current || t > lastServerAtRef.current)) lastServerAtRef.current = t;
            setMessages((current) => {
              const index = event.client_id
                ? current.findIndex((m) => m.client_id === event.client_id)
                : current.findIndex((m) => m.id === event.message.id);
              if (index >= 0) {
                const next = [...current];
                next[index] = event.message;
                return next;
              }
              return current.some((m) => m.id === event.message.id) ? current : [...current, event.message];
            });
          }
          break;
        }
        case "message:updated": {
          setMessages((current) => current.map((m) => (m.id === event.message.id ? event.message : m)));
          break;
        }
        case "message:deleted": {
          setMessages((current) =>
            current.map((m) => (m.id === event.message_id ? { ...m, is_deleted: true, content: "" } : m))
          );
          break;
        }
        case "message:pinned": {
          setMessages((current) =>
            current.map((m) => (m.id === event.message_id ? { ...m, is_pinned: event.is_pinned } : m))
          );
          break;
        }
        case "receipt:update": {
          if (event.user_id === user?.id) break;
          setMessages((current) =>
            current.map((m) => {
              if (!event.message_ids.includes(m.id)) return m;
              const receipts = m.receipts || {};
              const recipients = { ...(receipts.recipients || {}), [event.user_id]: event.status };
              const statuses = Object.values(recipients);
              const overall = statuses.every((s) => s === "seen")
                ? "seen"
                : statuses.every((s) => s === "seen" || s === "delivered")
                  ? "delivered"
                  : "sent";
              return {
                ...m,
                receipts: {
                  ...receipts,
                  recipients,
                  overall,
                  seen_count: statuses.filter((s) => s === "seen").length,
                  delivered_count: statuses.filter((s) => s !== "sent").length,
                },
              };
            })
          );
          break;
        }
        case "typing": {
          setTyping(event.conversation_id || conversationId, event.user_id, event.name, event.is_typing);
          break;
        }
        case "error": {
          if (event.client_id) {
            setMessages((current) =>
              current.map((m) => (m.client_id === event.client_id ? { ...m, status: "failed" } : m))
            );
          }
          console.warn("Chat WS error:", event.detail);
          break;
        }
        default:
          break;
      }
    },
    [conversationId, user, upsertFromMessage, sendSeen, setTyping]
  );

  const socketRef = useConversationSocket(conversationId, { onEvent });

  // Focus → mark seen
  useEffect(() => {
    const onVisible = () => {
      if (!document.hasFocus() || !socketRef.current) return;
      const send = (payload) => {
        if (socketRef.current.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify(payload));
        return socketRef.current.readyState === WebSocket.OPEN;
      };
      const unseen = messagesRef.current
        .filter((m) => m.sender && m.sender.id !== user?.id && m.my_receipt !== "seen" && !seenSentRef.current.has(m.id))
        .map((m) => m.id);
      sendSeen(send, unseen);
    };
    window.addEventListener("focus", onVisible);
    return () => window.removeEventListener("focus", onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // ------------------------------------------------------------------
  // Actions (WS with REST fallback)
  const wsSend = useCallback((payload) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
      return true;
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // ------------------------------------------------------------------
  // Safety-net sync (polling fallback)
  // Live delivery normally arrives over the WebSocket, but if the socket
  // cannot connect or dies silently (firewall, WSGI fallback, proxy hiccup),
  // this keeps the open conversation in sync so messages are never lost.
  const mergeIncoming = useCallback(
    (incoming) => {
      if (!incoming.length) return;
      setMessages((current) => {
        const next = [...current];
        const known = new Set(current.map((m) => m.id));
        const additions = [];
        for (const m of incoming) {
          if (known.has(m.id)) continue;
          const optimisticIndex = m.client_id ? next.findIndex((n) => n.client_id === m.client_id) : -1;
          if (optimisticIndex >= 0) {
            next[optimisticIndex] = m; // replace our optimistic copy with the saved one
          } else {
            additions.push(m);
          }
          known.add(m.id);
        }
        if (!additions.length) return next;
        return [...next, ...additions];
      });
      const newestAt = incoming[incoming.length - 1]?.created_at;
      if (newestAt && (!lastServerAtRef.current || newestAt > lastServerAtRef.current)) {
        lastServerAtRef.current = newestAt;
      }
      incoming.forEach((m) => {
        if (m.sender && m.sender.id !== user?.id) upsertFromMessage(m);
      });
      const unseen = incoming
        .filter((m) => m.sender && m.sender.id !== user?.id && !seenSentRef.current.has(m.id))
        .map((m) => m.id);
      if (unseen.length) sendSeen(wsSend, unseen);
    },
    [user, upsertFromMessage, sendSeen, wsSend]
  );

  useEffect(() => {
    if (!conversationId) return undefined;
    const interval = setInterval(async () => {
      if (!document.hasFocus()) return;
      try {
        const since = lastServerAtRef.current;
        const results = await messageService.list(conversationId, since ? { since } : {});
        // API returns newest first — reverse to oldest → newest before merging.
        mergeIncoming([...results].reverse());
      } catch {
        /* polling errors are non-fatal */
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [conversationId, mergeIncoming]);

  const sendMessage = useCallback(
    async ({ type = "text", content = "", attachment_ids = [] }) => {
      const client_id = clientUuid();
      const optimistic = {
        id: client_id,
        client_id,
        type,
        content,
        attachments: (attachment_ids || []).map((id, index) => ({ id, pending: true, index })),
        sender: user,
        created_at: new Date().toISOString(),
        status: "sending",
        receipts: null,
        reactions: [],
        is_deleted: false,
        is_edited: false,
        reply_to: replyTo
          ? { id: replyTo.id, sender_name: replyTo.sender?.full_name || replyTo.sender?.username, type: replyTo.type, snippet: replyTo.content }
          : null,
        attachment_links: undefined,
      };
      setMessages((current) => [...current, optimistic]);
      const payload = {
        type: "message:send",
        message_type: type,
        content,
        attachment_ids,
        client_id,
        reply_to_id: replyTo?.id || undefined,
      };
      const restPayload = {
        type,
        content,
        attachment_ids,
        client_id,
        reply_to_id: replyTo?.id || undefined,
      };
      setReplyTo(null);

      if (wsSend(payload)) return;

      // REST fallback
      try {
        const saved = await handleSend(restPayload);
        setMessages((current) => current.map((m) => (m.client_id === client_id ? saved : m)));
        upsertFromMessage(saved);
      } catch (err) {
        setMessages((current) =>
          current.map((m) => (m.client_id === client_id ? { ...m, status: "failed", error: err.message } : m))
        );
      }
    },
    [user, replyTo, wsSend, handleSend, upsertFromMessage]
  );

  const retryMessage = useCallback(
    async (message) => {
      setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, status: "sending" } : m)));
      try {
        const saved = await handleSend({
          type: message.type,
          content: message.content,
          attachment_ids: (message.attachments || []).map((a) => a.id),
          client_id: message.client_id,
          reply_to_id: message.reply_to?.id,
        });
        setMessages((current) => current.map((m) => (m.id === message.id ? saved : m)));
      } catch (err) {
        setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, status: "failed" } : m)));
        console.warn("Retry failed:", err.message);
      }
    },
    [handleSend]
  );

  const editMessage = useCallback(
    async (message, content) => {
      if (wsSend({ type: "message:edit", message_id: message.id, content })) {
        setEditing(null);
        return;
      }
      try {
        const saved = await messageService.edit(message.id, content);
        setMessages((current) => current.map((m) => (m.id === saved.id ? saved : m)));
        setEditing(null);
      } catch (err) {
        console.warn(apiErrorMessage(err));
      }
    },
    [wsSend]
  );

  const deleteMessage = useCallback(
    async (message) => {
      setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, is_deleted: true } : m)));
      if (wsSend({ type: "message:delete", message_id: message.id })) return;
      try {
        await messageService.delete(message.id);
      } catch (err) {
        console.warn(apiErrorMessage(err));
      }
    },
    [wsSend]
  );

  const react = useCallback(
    async (message, emoji) => {
      const has = (message.reactions || []).some((r) => r.user_ids.includes(user?.id) && r.emoji === emoji);
      const mineExists = (message.reactions || []).some((r) => r.user_ids.includes(user?.id));
      const optimistic = has
        ? (message.reactions || [])
            .map((r) =>
              r.emoji === emoji ? { ...r, user_ids: r.user_ids.filter((id) => id !== user?.id), count: r.count - 1 } : r
            )
            .filter((r) => r.count > 0)
        : mineExists
          ? (message.reactions || []).map((r) =>
              r.user_ids.includes(user?.id)
                ? { ...r, emoji, user_ids: r.user_ids }
                : r
            )
          : [...(message.reactions || []), { emoji, count: 1, user_ids: [user?.id] }];
      setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, reactions: optimistic } : m)));
      try {
        if (has) {
          wsSend({ type: "reaction:remove", message_id: message.id }) || (await messageService.unreact(message.id));
        } else {
          if (!wsSend({ type: "reaction:add", message_id: message.id, emoji })) {
            await messageService.react(message.id, emoji);
          }
        }
      } catch (err) {
        console.warn(apiErrorMessage(err));
      }
    },
    [user, wsSend]
  );

  const togglePin = useCallback(
    async (message) => {
      if (wsSend({ type: "message:pin", message_id: message.id, pinned: !message.is_pinned })) return;
      try {
        message.is_pinned ? await messageService.unpin(message.id) : await messageService.pin(message.id);
        setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, is_pinned: !message.is_pinned } : m)));
      } catch (err) {
        console.warn(apiErrorMessage(err));
      }
    },
    [wsSend]
  );

  const emitTyping = useCallback(
    (isTyping) => {
      wsSend({ type: "typing", is_typing: isTyping });
    },
    [wsSend]
  );

  const pinned = useMemo(() => messages.filter((m) => m.is_pinned && !m.is_deleted), [messages]);

  if (!conversationId) {
    return (
      <EmptyState
        icon={<MessageCircle size={28} />}
        title="Select a conversation"
        description="Pick a chat from the list, or start a new one with the + button."
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-mint-200">
      <ChatHeader conversation={conversation} typing={undefined} />

      {pinned.length > 0 && (
        <div className="flex items-center gap-2 border-b border-line bg-surface/80 px-4 py-1.5 text-xs text-muted">
          <Pin size={13} className="text-lime-500" />
          <span className="font-bold text-olive-700">{pinned.length} pinned</span>
          <button
            onClick={() => {
              setHighlightId(pinned[pinned.length - 1].id);
              setTimeout(() => setHighlightId(null), 2000);
            }}
            className="truncate text-lime-600 hover:underline"
          >
            {pinned[pinned.length - 1].content?.slice(0, 60) || "View pinned message"}
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex-1 space-y-4 p-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className={`flex ${i % 2 ? "justify-end" : ""}`}>
              <Skeleton className={`h-12 ${i % 2 ? "w-56" : "w-64"} rounded-bubble`} />
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={<AlertTriangle size={26} />}
          title="Couldn't load messages"
          description={error}
          action={<button className="btn-primary" onClick={() => window.location.reload()}>Reload</button>}
        />
      ) : (
        <MessageList
          messages={messages}
          currentUserId={user?.id}
          conversation={conversation}
          loadingMore={loadingMore}
          hasMore={hasMore}
          onLoadOlder={loadOlder}
          onReply={setReplyTo}
          onEdit={(message) => setEditing(message)}
          onDelete={deleteMessage}
          onReact={react}
          onPin={togglePin}
          onRetry={retryMessage}
          highlightId={highlightId}
        />
      )}

      <MessageComposer
        key={conversationId}
        conversation={conversation}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
        onSubmitEdit={editMessage}
        onSend={sendMessage}
        onTyping={emitTyping}
      />
    </div>
  );
}