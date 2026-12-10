import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MessageSquarePlus, Search } from "lucide-react";
import { useConversations } from "../../context/ConversationsContext.jsx";
import { useSocket } from "../../context/SocketContext.jsx";
import ConversationItem from "./ConversationItem.jsx";
import NewChatModal from "./NewChatModal.jsx";
import EmptyState from "../common/EmptyState.jsx";
import { Skeleton } from "../common/EmptyState.jsx";
import { useDebounce } from "../../hooks/index.js";

export default function ConversationList({ className = "" }) {
  const { conversations, loading, error, typingState } = useConversations();
  const { presence } = useSocket();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 200);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const { conversationId: activeId } = useParams();
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.title || "").toLowerCase().includes(q) ||
        (c.other_user?.username || "").toLowerCase().includes(q) ||
        (c.last_message?.snippet || "").toLowerCase().includes(q)
    );
  }, [conversations, debouncedQuery]);

  const totalTyping = Object.keys(typingState).length;

  return (
    <div className={`flex min-h-0 flex-col border-r border-line bg-mint-100 ${className}`}>
      <div className="flex items-center gap-2 px-4 pb-2 pt-4">
        <h1 className="text-lg font-black text-olive-700">Chats</h1>
        <button
          onClick={() => setNewChatOpen(true)}
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-xl bg-lime-500 text-white shadow-soft transition hover:bg-lime-600"
          aria-label="Start a new conversation"
          title="New conversation"
        >
          <MessageSquarePlus size={18} />
        </button>
      </div>

      <div className="px-4 pb-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations"
            className="field-input pl-9"
            aria-label="Search conversations"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {loading ? (
          <div className="space-y-3 px-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <EmptyState
            title="Couldn't load chats"
            description={error}
            action={<button onClick={() => window.location.reload()} className="btn-primary">Retry</button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<MessageSquarePlus size={26} />}
            title={debouncedQuery ? "No matches" : "No conversations yet"}
            description={
              debouncedQuery
                ? "Try a different search term."
                : "Find someone by their username and say hello — your chats will appear here."
            }
            action={!debouncedQuery && <button onClick={() => setNewChatOpen(true)} className="btn-primary">Start a chat</button>}
          />
        ) : (
          filtered.map((conversation) => (
            <ConversationItem
              key={conversation.id}
              conversation={conversation}
              active={conversation.id === activeId}
              typing={typingState[conversation.id]}
              presence={conversation.other_user ? presence[conversation.other_user.id] : undefined}
              onClick={() => navigate(`/app/chat/${conversation.id}`)}
            />
          ))
        )}
      </div>

      <NewChatModal open={newChatOpen} onClose={() => setNewChatOpen(false)} />
    </div>
  );
}
