import { forwardRef, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, Clock, Copy, CornerUpLeft, Flag, Forward, Pencil, Pin, RotateCcw, SmilePlus, Trash2 } from "lucide-react";
import Avatar from "../common/Avatar.jsx";
import { formatTime, formatFullTimestamp } from "../../constants/index.js";

const QUICK_REACTIONS = ["❤️", "😂", "👍", "😮", "😢", "🔥"];

function VoicePlayer({ attachment, isOwn }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const duration =
    attachment.duration && Number.isFinite(attachment.duration) ? attachment.duration : null;

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
  };

  return (
    <div className="flex items-center gap-2.5" style={{ minWidth: 180 }}>
      <button
        type="button"
        onClick={toggle}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          isOwn ? "bg-olive-600/15 text-olive-700" : "bg-white/20 text-white"
        }`}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
      >
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="flex-1">
        <div
          className={`h-2 w-full overflow-hidden rounded-full ${isOwn ? "bg-olive-600/15" : "bg-white/20"}`}
          role="progressbar"
          aria-valuenow={Math.round(progress * 100)}
        >
          <div
            className={`h-full rounded-full ${isOwn ? "bg-olive-700" : "bg-white"}`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <span className={`mt-1 block text-[10px] font-semibold ${isOwn ? "text-olive-700/70" : "text-white/70"}`}>
          🎤 {duration ? `${Math.floor(duration / 60)}:${String(Math.round(duration % 60)).padStart(2, "0")}` : "Voice"}
        </span>
      </div>
      <audio
        ref={audioRef}
        src={attachment.url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(e) => {
          const audio = e.target;
          const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
          if (total) setProgress(Math.min(1, audio.currentTime / total));
        }}
      />
    </div>
  );
}

function ReceiptIcon({ message, isOwn }) {
  if (!isOwn) return null;
  if (message.status === "sending") return <Clock size={13} className="opacity-60" aria-label="Sending" />;
  if (message.status === "failed") return <RotateCcw size={13} className="text-red-500" aria-label="Failed" />;
  const overall = message.receipts?.overall || "sent";
  if (overall === "seen") return <CheckCheck size={15} className="text-olive-700" aria-label="Seen" />;
  if (overall === "delivered") return <CheckCheck size={15} className="opacity-70" aria-label="Delivered" />;
  return <Check size={14} className="opacity-70" aria-label="Sent" />;
}

function AttachmentGrid({ message, isOwn }) {
  const attachments = message.attachments || (message.attachment_links || []).map((l) => ({ ...l.attachment, pending: l.pending }));
  if (!attachments?.length) return null;
  return (
    <div className="space-y-2">
      {attachments.map((attachment) => {
        if (attachment.pending) {
          return (
            <div key={attachment.id || attachment.index} className="flex h-28 w-44 items-center justify-center rounded-xl bg-black/10 text-xs">
              Uploading…
            </div>
          );
        }
        const kind = attachment.kind;
        if (kind === "image") {
          return (
            <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer">
              <img
                src={attachment.url}
                alt={attachment.name || "Image"}
                className="max-h-64 max-w-[260px] rounded-xl object-cover"
                loading="lazy"
              />
            </a>
          );
        }
        if (kind === "video") {
          return (
            <video
              key={attachment.id}
              src={attachment.url}
              controls
              className="max-h-64 max-w-[280px] rounded-xl"
              preload="metadata"
            />
          );
        }
        if (kind === "voice") {
          return <VoicePlayer key={attachment.id} attachment={attachment} isOwn={isOwn} />;
        }
        return (
          <a
            key={attachment.id}
            href={attachment.url}
            target="_blank"
            rel="noreferrer"
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 ${
              isOwn ? "bg-olive-600/10" : "bg-white/15"
            }`}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-lime-500 text-sm font-black text-white">
              {(attachment.name || "?").split(".").pop().slice(0, 3).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block max-w-[160px] truncate text-xs font-bold">{attachment.name}</span>
              <span className="block text-[10px] opacity-70">
                {attachment.size ? `${(attachment.size / 1024).toFixed(0)} KB` : attachment.mime}
              </span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

export const MessageBubble = forwardRef(function MessageBubble(
  { message, isOwn, highlight, onReply, onEdit, onDelete, onReact, onPin, onRetry },
  ref
) {
  const [showReactions, setShowReactions] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  useEffect(() => {
    const close = () => {
      setShowReactions(false);
      setShowMenu(false);
    };
    if (showReactions || showMenu) {
      window.addEventListener("click", close, { once: true });
      return () => window.removeEventListener("click", close);
    }
    return undefined;
  }, [showReactions, showMenu]);

  if (message.type === "system") {
    return (
      <div className="my-2 flex justify-center" ref={ref}>
        <span className="rounded-full bg-sand px-3 py-1 text-[11px] font-semibold text-muted">
          {message.content}
        </span>
      </div>
    );
  }

  if (message.type === "sticker") {
    return (
      <div className={`my-1 flex ${isOwn ? "justify-end" : "justify-start"}`} ref={ref}>
        <span className="text-6xl leading-none drop-shadow" title="Sticker" role="img" aria-label="Sticker">
          {message.content}
        </span>
      </div>
    );
  }

  const canEdit = isOwn && (message.type === "text" || message.type === "story_reply") && !message.is_deleted;

  return (
    <div
      ref={ref}
      className={`group relative my-1.5 flex items-end gap-2 ${isOwn ? "justify-end" : "justify-start"}`}
      id={`message-${message.id}`}
    >
      {!isOwn && (
        <Avatar name={message.sender?.full_name || message.sender?.username} src={message.sender?.avatar} size={28} className="mb-4" />
      )}

      <div className={`max-w-[86%] md:max-w-[70%] ${isOwn ? "items-end" : "items-start"} flex flex-col`}>
        <div
          className={`relative rounded-bubble px-3.5 py-2.5 shadow-soft transition ${
            highlight ? "ring-2 ring-lime-400" : ""
          } ${isOwn ? "bubble-out rounded-tr-md" : "bubble-in rounded-tl-md"}`}
          title={formatFullTimestamp(message.created_at)}
        >
          {!isOwn && <p className="mb-1 text-[11px] font-black text-white/80">{message.sender?.full_name || message.sender?.username}</p>}

          {message.forwarded_from_name && (
            <p className={`mb-1 text-[10px] font-bold italic ${isOwn ? "text-olive-700/60" : "text-white/60"}`}>
              <Forward size={11} className="mr-1 inline" /> Forwarded from {message.forwarded_from_name}
            </p>
          )}

          {message.reply_to && !message.is_deleted && (
            <div className={`mb-2 rounded-lg border-l-2 px-2.5 py-1.5 ${isOwn ? "border-olive-600/50 bg-olive-600/10" : "border-white/50 bg-white/10"}`}>
              <p className="text-[10px] font-black opacity-80">{message.reply_to.sender_name}</p>
              <p className="truncate text-xs opacity-90">{message.reply_to.snippet}</p>
            </div>
          )}

          {message.is_deleted ? (
            <p className={`flex items-center gap-1.5 text-sm italic ${isOwn ? "text-olive-700/60" : "text-white/60"}`}>
              <Trash2 size={13} /> This message was deleted.
            </p>
          ) : (
            <>
              <AttachmentGrid message={message} isOwn={isOwn} />
              {message.type === "gif" && (
                <img src={message.content} alt="GIF" className="max-h-64 rounded-xl" loading="lazy" />
              )}
              {message.type === "story_reply" && message.story_id && (
                <p className={`mb-1 text-[10px] font-bold ${isOwn ? "text-olive-700/70" : "text-white/70"}`}>
                  ↩️ Replying to a story
                </p>
              )}
              {message.content && message.type !== "gif" && (
                <p className={`whitespace-pre-wrap break-words ${isOwn ? "msg-text-md" : "msg-text-md"}`}>{message.content}</p>
              )}
              {message.is_edited && (
                <p className={`mt-0.5 text-[10px] italic ${isOwn ? "text-olive-700/60" : "text-white/60"}`}>edited</p>
              )}
            </>
          )}

          <div className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${isOwn ? "text-olive-700/70" : "text-white/70"}`}>
            {message.is_pinned && <Pin size={11} aria-label="Pinned" />}
            <span>{formatTime(message.created_at)}</span>
            <ReceiptIcon message={message} isOwn={isOwn} />
          </div>
        </div>

        {/* Reactions row */}
        {(message.reactions || []).length > 0 && (
          <div className={`mt-0.5 flex gap-1 ${isOwn ? "justify-end" : "justify-start"}`}>
            {message.reactions.map((reaction) => (
              <button
                type="button"
                key={reaction.emoji}
                onClick={() => onReact?.(message, reaction.emoji)}
                className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] shadow-soft transition ${
                  reaction.user_ids.includes(message.my_reaction) || reaction.user_ids.length
                    ? "bg-surface"
                    : "bg-surface"
                } hover:scale-105`}
                title={`${reaction.count} reaction(s)`}
              >
                <span role="img" aria-label={`Reaction ${reaction.emoji}`}>{reaction.emoji}</span>
                <span className="font-bold text-olive-700">{reaction.count}</span>
              </button>
            ))}
          </div>
        )}

        {/* Action row (hover / long-press) */}
        {!message.is_deleted && (
          <div
            className={`mt-0.5 flex gap-0.5 opacity-0 transition group-hover:opacity-100 ${
              isOwn ? "flex-row-reverse" : ""
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowReactions((s) => !s);
              }}
              className="rounded-lg bg-surface p-1.5 text-muted shadow-soft hover:text-lime-500"
              aria-label="React to this message"
            >
              <SmilePlus size={14} />
            </button>
            <button
              type="button"
              onClick={() => onReply?.(message)}
              className="rounded-lg bg-surface p-1.5 text-muted shadow-soft hover:text-lime-500"
              aria-label="Reply to this message"
            >
              <CornerUpLeft size={14} />
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit?.(message)}
                className="rounded-lg bg-surface p-1.5 text-muted shadow-soft hover:text-lime-500"
                aria-label="Edit this message"
              >
                <Pencil size={14} />
              </button>
            )}
            {message.status === "failed" ? (
              <button
                type="button"
                onClick={() => onRetry?.(message)}
                className="rounded-lg bg-surface p-1.5 text-red-500 shadow-soft"
                aria-label="Retry sending"
              >
                <RotateCcw size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowMenu((s) => !s)}
                className="rounded-lg bg-surface p-1.5 text-muted shadow-soft hover:text-lime-500"
                aria-label="More actions"
              >
                <Flag size={14} />
              </button>
            )}
          </div>
        )}

        {/* Quick reactions popup */}
        {showReactions && (
          <div
            className={`absolute z-30 -top-9 flex gap-1 rounded-full bg-surface px-2 py-1.5 shadow-panel ${isOwn ? "right-2" : "left-10"}`}
            onClick={(e) => e.stopPropagation()}
          >
            {QUICK_REACTIONS.map((emoji) => (
              <button
                type="button"
                key={emoji}
                onClick={() => {
                  onReact?.(message, emoji);
                  setShowReactions(false);
                }}
                className="text-lg transition hover:scale-125"
                aria-label={`React with ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* More menu popup */}
        {showMenu && (
          <div
            className={`absolute z-30 -top-2 w-44 overflow-hidden rounded-xl bg-surface py-1 shadow-panel ${isOwn ? "right-2" : "left-10"}`}
            onClick={(e) => e.stopPropagation()}
          >
            {message.content && message.type !== "gif" && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(message.content).catch(() => {});
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-olive-800 hover:bg-mint-100"
              >
                <Copy size={14} /> Copy text
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onPin?.(message);
                setShowMenu(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-olive-800 hover:bg-mint-100"
            >
              <Pin size={14} /> {message.is_pinned ? "Unpin" : "Pin"}
            </button>
            {(isOwn || message.sender?.id === undefined) && (
              <button
                type="button"
                onClick={() => {
                  onDelete?.(message);
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
              >
                <Trash2 size={14} /> Delete
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});