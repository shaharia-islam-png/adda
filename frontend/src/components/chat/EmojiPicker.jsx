import { useEffect, useRef, useState } from "react";
import { EMOJI_GROUPS, STICKERS, MESSAGE_MAX_LENGTH } from "../../constants/index.js";
import { X } from "lucide-react";
import { attachmentService } from "../../services/conversations.js";

/**
 * Tabbed picker: Emoji / Stickers / GIFs.
 * GIFs use the server's Tenor integration when configured; otherwise an
 * explicit "not configured" state is shown (never a broken feature).
 */
export default function EmojiPicker({ open, onClose, onPick, onGif }) {
  const [tab, setTab] = useState("emoji");
  const [activeGroup, setActiveGroup] = useState(0);
  const [gifQuery, setGifQuery] = useState("");
  const [gifs, setGifs] = useState([]);
  const [gifState, setGifState] = useState("idle"); // idle | loading | ready | unconfigured | error
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onClickAway = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) onClose();
    };
    document.addEventListener("mousedown", onClickAway);
    return () => document.removeEventListener("mousedown", onClickAway);
  }, [open, onClose]);

  useEffect(() => {
    if (tab !== "gif" || !gifQuery || gifQuery.length < 2) return;
    let active = true;
    setGifState("loading");
    fetch(`/api/media/gifs/?q=${encodeURIComponent(gifQuery)}`)
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        if (data.available === false || data.unconfigured) {
          setGifState("unconfigured");
          setGifs([]);
        } else {
          setGifState("ready");
          setGifs(data.results || []);
        }
      })
      .catch(() => active && setGifState("error"));
    return () => {
      active = false;
    };
  }, [gifQuery, tab]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      className="absolute bottom-14 left-2 z-40 w-[min(92vw,340px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-panel"
      role="dialog"
      aria-label="Emoji, sticker and GIF picker"
    >
      <div className="flex border-b border-line text-xs font-bold">
        {[
          { id: "emoji", label: "Emoji" },
          { id: "sticker", label: "Stickers" },
          { id: "gif", label: "GIFs" },
        ].map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex-1 px-3 py-2.5 transition ${
              tab === id ? "bg-lime-500 text-white" : "text-muted hover:bg-mint-100"
            }`}
          >
            {label}
          </button>
        ))}
        <button onClick={onClose} className="px-3 text-muted hover:bg-mint-100" aria-label="Close picker">
          <X size={15} />
        </button>
      </div>

      {tab === "emoji" && (
        <div>
          <div className="flex gap-1 overflow-x-auto border-b border-line px-2 py-1.5 scrollbar-none">
            {EMOJI_GROUPS.map((group, index) => (
              <button
                key={group.name}
                onClick={() => setActiveGroup(index)}
                className={`rounded-lg px-2 py-1 text-base transition ${
                  activeGroup === index ? "bg-mint-200" : "hover:bg-mint-100"
                }`}
                title={group.name}
              >
                {group.icon}
              </button>
            ))}
          </div>
          <div className="grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto p-2">
            {EMOJI_GROUPS[activeGroup].emojis.map((emoji) => (
              <button
                key={emoji}
                onClick={() => onPick(emoji)}
                className="rounded-lg p-1 text-xl transition hover:bg-mint-100 hover:scale-110"
                aria-label={`Emoji ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "sticker" && (
        <div className="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto p-3">
          {STICKERS.map((sticker) => (
            <button
              key={sticker}
              onClick={() => onPick(sticker)}
              className="rounded-xl p-2 text-3xl transition hover:scale-110 hover:bg-mint-100"
              aria-label={`Sticker ${sticker}`}
            >
              {sticker}
            </button>
          ))}
        </div>
      )}

      {tab === "gif" && (
        <div className="p-3">
          <input
            value={gifQuery}
            onChange={(e) => setGifQuery(e.target.value)}
            placeholder="Search GIFs…"
            className="field-input mb-2"
            aria-label="Search GIFs"
          />
          {gifState === "loading" && <p className="py-4 text-center text-xs text-muted">Searching GIFs…</p>}
          {gifState === "unconfigured" && (
            <div className="rounded-xl bg-mint-100 p-4 text-center text-xs text-muted">
              <p className="font-bold text-olive-700">GIF search isn't configured</p>
              <p className="mt-1.5">
                GIF search needs a Tenor API key on the server (<code className="text-[10px]">TENOR_API_KEY</code>).
                Emoji and stickers work everywhere.
              </p>
            </div>
          )}
          {gifState === "error" && <p className="py-4 text-center text-xs text-muted">GIF search is unavailable right now.</p>}
          {gifState === "ready" && (
            <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto">
              {gifs.map((gif) => (
                <button
                  key={gif.id}
                  onClick={() => {
                    onGif(gif);
                    onClose();
                  }}
                  className="overflow-hidden rounded-xl border border-line transition hover:ring-2 hover:ring-lime-300"
                >
                  <img src={gif.preview} alt={gif.title || "GIF"} loading="lazy" className="h-28 w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {gifState === "idle" && <p className="py-4 text-center text-xs text-muted">Type to search Tenor GIFs.</p>}
        </div>
      )}
    </div>
  );
}

export { attachmentService, MESSAGE_MAX_LENGTH };
