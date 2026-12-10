import { formatTime } from "../../constants/index.js";
import Avatar from "../common/Avatar.jsx";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:0ms]" />
      <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:120ms]" />
      <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:240ms]" />
    </span>
  );
}

export default function ConversationItem({ conversation, active, typing, presence, onClick }) {
  const isGroup = conversation.is_group;
  const peer = conversation.other_user;
  const isOnline = presence ? presence.is_online : peer?.is_online;

  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
        active ? "bg-lime-500/10 ring-1 ring-lime-300" : "hover:bg-sand/70"
      }`}
    >
      <div className="relative">
        <Avatar
          user={peer}
          name={conversation.title}
          src={conversation.avatar}
          size={46}
          showOnlineDot={!isGroup}
          isOnline={!!isOnline}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-bold text-olive-800">{conversation.title || "Chat"}</p>
          {conversation.last_message && (
            <span className="shrink-0 text-[10px] font-medium text-muted">
              {formatTime(conversation.last_message.created_at)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs text-muted">
            {typing && Object.keys(typing).length > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-olive-700">
                <TypingDots /> {Object.values(typing)[0]} is typing…
              </span>
            ) : conversation.last_message ? (
              <>
                {isGroup && !conversation.last_message.is_deleted && (
                  <span className="font-semibold text-olive-700">
                    {conversation.last_message.sender_id === peer?.id || !peer ? "" : `${conversation.last_message.sender_name}: `}
                  </span>
                )}
                {conversation.last_message.is_deleted ? (
                  <span className="italic">Message deleted</span>
                ) : (
                  conversation.last_message.snippet
                )}
              </>
            ) : (
              "Say hello 👋"
            )}
          </p>
          {conversation.unread_count > 0 && (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-lime-500 px-1.5 text-[10px] font-bold text-white">
              {conversation.unread_count > 99 ? "99+" : conversation.unread_count}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
