import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Paperclip, Send, Smile, X, Pencil } from "lucide-react";
import EmojiPicker from "./EmojiPicker.jsx";
import VoiceRecorder from "./VoiceRecorder.jsx";
import { attachmentService } from "../../services/conversations.js";
import { MESSAGE_MAX_LENGTH } from "../../constants/index.js";
import { apiErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";

const ACCEPT = "image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.xls,.xlsx,.ppt,.pptx";

export default function MessageComposer({
  conversation,
  replyTo,
  onCancelReply,
  editing,
  onCancelEdit,
  onSubmitEdit,
  onSend,
  onTyping,
}) {
  const [text, setText] = useState("");
  const [uploads, setUploads] = useState([]); // [{file, attachmentId?, progress, failed}]
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const typingTimerRef = useRef(null);
  const lastTypingRef = useRef(0);
  const toast = useToast();

  useEffect(() => {
    if (editing) {
      setText(editing.content || "");
      textareaRef.current?.focus();
    }
  }, [editing]);

  const notifyTyping = useCallback(
    (isTyping) => {
      const now = Date.now();
      if (isTyping && now - lastTypingRef.current < 2000) return;
      lastTypingRef.current = now;
      onTyping?.(isTyping);
      if (isTyping) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => onTyping?.(false), 3000);
      }
    },
    [onTyping]
  );

  const onChangeText = (event) => {
    setText(event.target.value.slice(0, MESSAGE_MAX_LENGTH));
    notifyTyping(true);
  };

  const doSend = useCallback(async () => {
    const pending = uploads.filter((u) => !u.attachmentId);
    if (pending.length > 0) return; // wait for uploads
    const content = text.trim();
    const attachmentIds = uploads.map((u) => u.attachmentId).filter(Boolean);
    const hasStickerPayload = uploads.length === 0;
    if (!content && attachmentIds.length === 0) return;

    setSending(true);
    try {
      // Pure emoji-only short messages typed via the sticker tab go as stickers.
      if (!content && hasStickerPayload) return;
      await onSend({
        type: "text",
        content,
        attachment_ids: attachmentIds,
      });
      setText("");
      setUploads([]);
    } catch (err) {
      toast.error(err.message || "Message failed to send.");
    } finally {
      setSending(false);
    }
  }, [uploads, text, onSend, toast]);

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (editing) {
        if (text.trim()) onSubmitEdit?.(editing, text.trim());
        onCancelEdit?.();
      } else {
        doSend();
      }
    }
    if (event.key === "Escape" && (editing || replyTo)) {
      editing ? onCancelEdit?.() : onCancelReply?.();
    }
  };

  const submitEdit = () => {
    if (!text.trim()) return;
    onSubmitEdit?.(editing, text.trim());
    onCancelEdit?.();
  };

  const uploadFile = async (file) => {
    const entry = { file, name: file.name, size: file.size, progress: 0, attachmentId: null, failed: false };
    setUploads((current) => [...current, entry]);
    try {
      const attachment = await attachmentService.upload(file, {
        onProgress: (progress) => {
          setUploads((current) =>
            current.map((u) => (u.file === file ? { ...u, progress } : u))
          );
        },
      });
      setUploads((current) =>
        current.map((u) => (u.file === file ? { ...u, attachmentId: attachment.id, progress: 100 } : u))
      );
    } catch (err) {
      setUploads((current) => current.map((u) => (u.file === file ? { ...u, failed: true } : u)));
      toast.error(apiErrorMessage(err, `Could not upload ${file.name}.`));
    }
  };

  const pickFiles = (fileList) => {
    [...fileList].slice(0, 6).forEach((file) => uploadFile(file));
  };

  const sendVoice = async (blob, seconds) => {
    try {
      const attachment = await attachmentService.upload(new File([blob], `voice-${Date.now()}.webm`, { type: blob.type }), {
        duration: seconds,
      });
      // Voice notes must use the `voice` type — an empty-content `text` message
      // is rejected by the server and the bubble stays stuck at "Uploading…".
      await onSend({ type: "voice", content: "", attachment_ids: [attachment.id] });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send the voice message."));
    }
  };

  const sendSticker = async (emoji) => {
    setPickerOpen(false);
    await onSend({ type: "sticker", content: emoji });
  };

  const sendGif = async (gif) => {
    await onSend({ type: "gif", content: gif.full || gif.preview || gif.url });
  };

  const pendingUploads = uploads.some((u) => !u.attachmentId && !u.failed);

  return (
    <div className="relative border-t border-line bg-surface px-3 py-2.5 md:px-5 md:py-3">
      {/* Reply / edit banners */}
      {replyTo && !editing && (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-mint-100 px-3 py-2">
          <span className="text-lime-500">↩️</span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wide text-lime-600">
              Replying to {replyTo.sender?.full_name || replyTo.sender?.username}
            </p>
            <p className="truncate text-xs text-muted">{replyTo.content || replyTo.preview_text || "Message"}</p>
          </div>
          <button onClick={onCancelReply} className="rounded-lg p-1 text-muted hover:bg-sand" aria-label="Cancel reply">
            <X size={15} />
          </button>
        </div>
      )}
      {editing && (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-mint-100 px-3 py-2">
          <Pencil size={15} className="text-lime-500" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wide text-lime-600">Editing message</p>
            <p className="truncate text-xs text-muted">{editing.content}</p>
          </div>
          <button onClick={onCancelEdit} className="rounded-lg p-1 text-muted hover:bg-sand" aria-label="Cancel editing">
            <X size={15} />
          </button>
          <button onClick={submitEdit} className="btn-primary px-3 py-1.5 text-xs">Save</button>
        </div>
      )}

      {/* Upload previews */}
      {uploads.length > 0 && (
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {uploads.map((upload, index) => (
            <div key={index} className="relative w-24 shrink-0">
              {upload.file.type?.startsWith("image/") ? (
                <img src={URL.createObjectURL(upload.file)} alt={upload.name} className="h-24 w-24 rounded-xl object-cover" />
              ) : upload.file.type?.startsWith("video/") ? (
                <video src={URL.createObjectURL(upload.file)} className="h-24 w-24 rounded-xl object-cover" />
              ) : (
                <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl bg-sand p-1 text-center">
                  <span className="text-lg">📎</span>
                  <span className="w-full truncate text-[9px] font-semibold text-olive-700">{upload.name}</span>
                </div>
              )}
              {!upload.attachmentId && !upload.failed && (
                <div className="absolute inset-x-1 bottom-1 h-1.5 overflow-hidden rounded-full bg-black/30">
                  <div className="h-full bg-lime-500 transition-all" style={{ width: `${upload.progress}%` }} />
                </div>
              )}
              <button
                onClick={() => setUploads((current) => current.filter((_, i) => i !== index))}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-olive-700 text-[10px] text-white"
                aria-label={`Remove ${upload.name}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Composer row */}
      <div className="flex items-end gap-2">
        <div className="relative">
          <button
            onClick={() => setPickerOpen((s) => !s)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-mint-100 hover:text-lime-500"
            aria-label="Open emoji picker"
          >
            <Smile size={21} />
          </button>
          <EmojiPicker
            open={pickerOpen}
            onClose={() => setPickerOpen(false)}
            onPick={(emoji) => {
              // quick emoji appends to text; stickers use the sticker tab handler
              setText((current) => (current + emoji).slice(0, MESSAGE_MAX_LENGTH));
            }}
            onGif={sendGif}
          />
        </div>

        <button
          onClick={() => fileRef.current?.click()}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-mint-100 hover:text-lime-500"
          aria-label="Attach a file"
          title="Attach photos, videos or documents"
        >
          <Paperclip size={20} />
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) pickFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <textarea
          ref={textareaRef}
          value={text}
          onChange={onChangeText}
          onKeyDown={onKeyDown}
          onBlur={() => notifyTyping(false)}
          rows={1}
          placeholder={conversation?.disappearing_duration ? "Message (disappearing)…" : "Write a message…"}
          aria-label="Message"
          className="max-h-32 min-h-[42px] flex-1 resize-none rounded-2xl border border-line bg-mint-50 px-4 py-2.5 text-sm text-olive-800 placeholder:text-muted/60 focus:border-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-200"
        />

        {!recording && !text.trim() && uploads.length === 0 && (
          <button
            onClick={() => setRecording(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-mint-100 hover:text-lime-500"
            aria-label="Record a voice message"
            title="Voice message"
          >
            <Mic size={20} />
          </button>
        )}

        {(recording || text.trim() || uploads.length > 0) && (
          <button
            onClick={editing ? submitEdit : doSend}
            disabled={pendingUploads || sending || (editing ? false : (!text.trim() && uploads.every((u) => !u.attachmentId)))}
            className="btn-primary h-10 w-10 !px-0"
            aria-label={editing ? "Save edit" : "Send message"}
          >
            <Send size={18} />
          </button>
        )}
      </div>

      {recording && (
        <div className="mt-2">
          <VoiceRecorder
            onSend={sendVoice}
            onCancel={() => setRecording(false)}
          />
        </div>
      )}
    </div>
  );
}