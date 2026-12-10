import { useEffect, useMemo, useRef, useState } from "react";
import { MessageBubble } from "./MessageBubble.jsx";
import EmptyState, { Skeleton } from "../common/EmptyState.jsx";
import { MessagesSquare } from "lucide-react";
import { formatFullTimestamp } from "../../constants/index.js";
import Avatar from "../common/Avatar.jsx";

function DateSeparator({ label }) {
  return (
    <div className="my-3 flex justify-center">
      <span className="rounded-full bg-sand px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-muted">
        {label}
      </span>
    </div>
  );
}

function dateLabel(iso) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { month: "long", day: "numeric", year: date.getFullYear() !== today.getFullYear() ? "numeric" : undefined });
}

/**
 * Messenger-style seen tracking: for each conversation member (except us)
 * find the newest of OUR messages they have seen, so a small avatar row can
 * drop under exactly that message — like Messenger's read receipts.
 */
function buildSeenMap(messages, currentUserId) {
  const seenBy = new Map(); // viewer user object -> message id
  for (const message of messages) {
    if (message.sender?.id !== currentUserId) continue;
    const recipients = message.receipts?.recipients;
    if (!recipients) continue;
    for (const [uid, status] of Object.entries(recipients)) {
      if (status !== "seen") continue;
      const id = Number(uid);
      const current = seenBy.get(id);
      if (!current || message.created_at >= current.created_at) seenBy.set(id, message);
    }
  }
  return seenBy;
}

export function MessageList({
  messages,
  currentUserId,
  conversation,
  loadingMore,
  hasMore,
  onLoadOlder,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onPin,
  onRetry,
  highlightId,
}) {
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const [copied, setCopied] = useState(false);

  // Scroll to bottom on first paint and on new messages when already near bottom.
  useEffect(() => {
    if (stickToBottomRef.current) {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
    stickToBottomRef.current = nearBottom;
    if (element.scrollTop < 80 && hasMore && !loadingMore) {
      const previousHeight = element.scrollHeight;
      onLoadOlder?.();
      requestAnimationFrame(() => {
        element.scrollTop = element.scrollHeight - previousHeight + element.scrollTop;
      });
    }
  };

  // Viewers (everyone but us) with avatar info for the "Seen" rows.
  const viewers = useMemo(() => {
    if (conversation?.is_group) {
      return (conversation.members || [])
        .map((member) => member.user)
        .filter((u) => u && u.id !== currentUserId);
    }
    return conversation?.other_user && conversation.other_user.id !== currentUserId
      ? [conversation.other_user]
      : [];
  }, [conversation, currentUserId]);

  const seenBy = useMemo(() => buildSeenMap(messages, currentUserId), [messages, currentUserId]);

  // Group messages by day.
  const rendered = [];
  let lastDate = null;
  for (const message of messages) {
    const label = dateLabel(message.created_at);
    if (label !== lastDate) {
      rendered.push({ kind: "date", label, key: `date-${label}-${message.id}` });
      lastDate = label;
    }
    const seenViewers = viewers.filter((v) => seenBy.get(v.id)?.id === message.id);
    rendered.push({ kind: "message", message, seenViewers, key: message.id });
  }

  if (messages.length === 0) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto" onScroll={handleScroll}>
        <EmptyState
          icon={<MessagesSquare size={28} />}
          title="No messages yet"
          description="Say hello — messages are end-to-end with typing indicators, receipts and reactions."
        />
      </div>
    );
  }

  return (
    <div ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
      {hasMore && (
        <div className="mb-2 flex justify-center">
          {loadingMore ? (
            <span className="text-xs text-muted">Loading earlier messages…</span>
          ) : (
            <button onClick={onLoadOlder} className="rounded-full bg-surface px-4 py-1.5 text-xs font-bold text-lime-700 shadow-soft hover:bg-mint-100">
              Load earlier messages
            </button>
          )}
        </div>
      )}

      {rendered.map((entry) =>
        entry.kind === "date" ? (
          <DateSeparator key={entry.key} label={entry.label} />
        ) : (
          <div key={entry.key}>
            <MessageBubble
              message={entry.message}
              isOwn={entry.message.sender?.id === currentUserId}
              isGroupAdmin={false}
              highlight={entry.message.id === highlightId}
              onReply={onReply}
              onEdit={onEdit}
              onDelete={onDelete}
              onReact={onReact}
              onPin={onPin}
              onRetry={onRetry}
              onCopied={() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              }}
            />
            {/* Messenger-style: viewer avatars drop under the message they last saw */}
            {entry.seenViewers.length > 0 && (
              <div className="-mt-1 mb-1.5 flex items-center justify-end gap-1.5 pr-1">
                <span className="text-[10px] font-bold text-muted">Seen</span>
                <span className="flex -space-x-1.5">
                  {entry.seenViewers.slice(0, 4).map((viewer) => (
                    <span
                      key={viewer.id}
                      className="flex h-[18px] w-[18px] items-center justify-center overflow-hidden rounded-full ring-2 ring-white"
                      title={`Seen by ${viewer.full_name || viewer.username}`}
                    >
                      <Avatar user={viewer} name={viewer.full_name || viewer.username} src={viewer.avatar} size={18} />
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
        )
      )}

      {copied && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 -translate-x-1/2 rounded-lg bg-olive-800 px-3 py-1.5 text-xs font-bold text-mint-100 shadow-panel">
          Copied to clipboard
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}

export { formatFullTimestamp };
