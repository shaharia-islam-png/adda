import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  MessageCircleReply,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { storyService } from "../../services/api.js";
import Avatar from "../../components/common/Avatar.jsx";
import Button from "../../components/common/Button.jsx";
import Modal from "../../components/common/Modal.jsx";
import Input from "../../components/common/Input.jsx";
import EmptyState, { Skeleton } from "../../components/common/EmptyState.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { apiErrorMessage } from "../../api/client.js";
import { formatFullTimestamp } from "../../constants/index.js";

const STORY_DURATION_MS = 20000; // 20 seconds like Facebook Story music clip
const STORY_BACKGROUNDS = ["#57560f", "#bfbd40", "#3a390a", "#6b6c1e", "#adaeeb", "#eef3da"];
const STORY_REACTIONS = ["❤️", "😂", "😮", "👏", "🔥", "🫂"];

const MUSIC_MOODS = [
  { label: "Trending", query: "top hits" },
  { label: "Romantic", query: "romantic love songs" },
  { label: "Chill", query: "chill acoustic" },
  { label: "Lo-Fi", query: "lofi beats" },
  { label: "Bangla", query: "bangla songs" },
  { label: "Hype", query: "workout party hits" },
];

const FALLBACK_TRACKS = [
  {
    id: "fallback-1",
    title: "SoundHelix Track 1",
    artist: "Instrumental Demo",
    cover: "",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
  },
  {
    id: "fallback-2",
    title: "SoundHelix Track 2",
    artist: "Electronic Vibe",
    cover: "",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
  },
  {
    id: "fallback-8",
    title: "SoundHelix Track 8",
    artist: "Chill Groove",
    cover: "",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3",
  },
];

async function searchMusicCatalog(query, signal) {
  const term = (query || "top hits").trim();
  const res = await fetch(
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=25`,
    { signal }
  );
  if (!res.ok) throw new Error("Music search failed");
  const data = await res.json();
  const tracks = (data?.results || [])
    .filter((item) => item.previewUrl)
    .map((item) => ({
      id: String(item.trackId),
      title: item.trackName || "Untitled Track",
      artist: item.artistName || "Unknown Artist",
      cover: item.artworkUrl100 || item.artworkUrl60 || "",
      url: item.previewUrl,
    }));
  return tracks.length > 0 ? tracks : FALLBACK_TRACKS;
}

function groupReactionsByUser(reactions = []) {
  const map = new Map();
  for (const item of reactions) {
    const reactor = item.user || item.reactor || {};
    const key = reactor.id ?? reactor.username ?? item.id;
    if (!map.has(key)) {
      map.set(key, {
        key,
        user: reactor,
        emojis: [],
        lastAt: item.created_at,
      });
    }
    const entry = map.get(key);
    if (item.emoji) entry.emojis.push(item.emoji);
    if (item.created_at) entry.lastAt = item.created_at;
  }
  return Array.from(map.values());
}

export default function StoriesPage() {
  const [feed, setFeed] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewing, setViewing] = useState(null); // { userIndex, storyIndex }
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const load = () =>
    storyService
      .feed()
      .then((data) => setFeed(Array.isArray(data) ? data : data?.results || []))
      .catch(() => setFeed([]));

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const targetUserId = searchParams.get("user");
    if (!targetUserId || !Array.isArray(feed) || feed.length === 0) return;
    const idx = feed.findIndex((entry) => String(entry.user?.id) === String(targetUserId));
    if (idx !== -1) {
      setViewing({ userIndex: idx, storyIndex: 0 });
    }
  }, [feed, searchParams]);

  const closeViewer = () => {
    setViewing(null);
    if (searchParams.get("user")) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("user");
      setSearchParams(nextParams, { replace: true });
    }
    load();
  };

  const appendReaction = (storyId, emoji, actor) => {
    setFeed((current) =>
      current?.map((entry) => ({
        ...entry,
        stories: entry.stories.map((s) => {
          if (s.id !== storyId) return s;
          const prevReactions = Array.isArray(s.reactions) ? s.reactions : [];
          const prevMine = Array.isArray(s.my_reactions)
            ? s.my_reactions
            : s.my_reaction
            ? [s.my_reaction]
            : [];
          const newEntry = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            emoji,
            user: actor,
            created_at: new Date().toISOString(),
          };
          return {
            ...s,
            my_reaction: emoji,
            my_reactions: [...prevMine, emoji],
            reactions: [...prevReactions, newEntry],
            reaction_count: (s.reaction_count ?? prevReactions.length) + 1,
          };
        }),
      }))
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line bg-mint-100 px-4 py-3">
        <h1 className="text-lg font-black text-olive-700">Stories</h1>
        <Button onClick={() => setComposerOpen(true)} className="px-3 py-2 text-xs">
          <Camera size={15} /> Add story
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!feed ? (
          <div className="flex gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-20 shrink-0 rounded-2xl" />
            ))}
          </div>
        ) : feed.length === 0 ? (
          <EmptyState
            icon={<Bookmark size={28} />}
            title="No stories yet"
            description="Share a photo, video or text update. Stories disappear automatically after 24 hours (configurable up to 48h)."
            action={<Button onClick={() => setComposerOpen(true)}>Create your first story</Button>}
          />
        ) : (
          <>
            <div className="mb-6 flex gap-4 overflow-x-auto pb-2 scrollbar-none">
              {feed.map((entry, userIndex) => {
                const isUnseen = !entry.all_viewed;
                return (
                  <button
                    key={entry.user.id}
                    type="button"
                    onClick={() => setViewing({ userIndex, storyIndex: 0 })}
                    className="flex w-20 shrink-0 flex-col items-center gap-1.5"
                  >
                    <span
                      className={`flex h-[72px] w-[72px] items-center justify-center rounded-full p-[3px] transition ${
                        isUnseen ? "bg-[#3a390a] ring-2 ring-[#3a390a]/40" : "bg-line/70"
                      }`}
                    >
                      <span className="flex h-full w-full items-center justify-center rounded-full bg-mint-100 p-[3px]">
                        <Avatar user={entry.user} size={60} />
                      </span>
                    </span>
                    <span className="w-full truncate text-center text-[11px] font-bold text-olive-800">
                      {entry.user.id === user?.id ? "Your story" : entry.user.full_name || entry.user.username}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {feed.map((entry, userIndex) => {
                const stories = entry.stories || [];
                if (stories.length === 0) return null;

                const latestStory = stories[stories.length - 1];
                const totalReacts = stories.reduce(
                  (sum, s) => sum + (s.reaction_count ?? s.reactions?.length ?? 0),
                  0
                );
                const hasSong = Array.isArray(latestStory.songs) && latestStory.songs.length > 0;

                return (
                  <button
                    key={entry.user.id}
                    type="button"
                    onClick={() => setViewing({ userIndex, storyIndex: 0 })}
                    className="relative overflow-hidden rounded-2xl shadow-soft transition hover:scale-[1.02]"
                    style={{
                      backgroundColor:
                        latestStory.type === "text" ? latestStory.background || "#57560f" : "#57560f",
                      aspectRatio: "3/4",
                    }}
                  >
                    {latestStory.type === "text" ? (
                      <div className="flex h-full w-full items-center justify-center p-4 text-center text-sm font-bold text-white">
                        {latestStory.text}
                      </div>
                    ) : latestStory.type === "image" ? (
                      <img
                        src={latestStory.media_url}
                        alt="Story"
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <video
                        src={latestStory.media_url}
                        className="h-full w-full object-cover"
                        muted
                        preload="metadata"
                      />
                    )}

                    <div className="absolute left-2 top-2 flex items-center gap-1.5">
                      {stories.length > 1 && (
                        <span className="rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                          {stories.length} stories
                        </span>
                      )}
                      {hasSong && (
                        <span className="inline-flex max-w-[125px] items-center gap-1 truncate rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                          <Music size={10} className="shrink-0 text-lime-400" />
                          <span className="truncate">{latestStory.songs[0].title}</span>
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/70 to-transparent p-2.5 text-left">
                      <Avatar user={entry.user} size={26} />
                      <span className="truncate text-[11px] font-bold text-white">
                        {entry.user.id === user?.id ? "You" : entry.user.username}
                      </span>
                      {entry.user.id === user?.id && (
                        <span className="ml-auto flex items-center gap-2 text-[10px] font-bold text-white">
                          {totalReacts > 0 && (
                            <span className="flex items-center gap-0.5">
                              <Sparkles size={11} /> {totalReacts}
                            </span>
                          )}
                          {(latestStory.view_count ?? 0) > 0 && (
                            <span className="flex items-center gap-0.5">
                              <Eye size={12} /> {latestStory.view_count}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <StoryComposer open={composerOpen} onClose={() => setComposerOpen(false)} onCreated={() => load()} />

      {viewing && feed?.[viewing.userIndex] && (
        <StoryViewer
          entry={feed[viewing.userIndex]}
          startStoryIndex={viewing.storyIndex}
          onReaction={appendReaction}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}

function FacebookMusicPickerModal({ open, onClose, onSelectTrack }) {
  const [query, setQuery] = useState("");
  const [activeMood, setActiveMood] = useState("Trending");
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customArtist, setCustomArtist] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const previewAudioRef = useRef(null);
  const previewTimeoutRef = useRef(null);
  const toast = useToast();

  const stopPreview = () => {
    clearTimeout(previewTimeoutRef.current);
    previewAudioRef.current?.pause();
    setPlayingId(null);
  };

  useEffect(() => {
    if (!open) {
      stopPreview();
      return undefined;
    }

    const controller = new AbortController();
    const searchTerm = query.trim() || MUSIC_MOODS.find((m) => m.label === activeMood)?.query || "top hits";
    setLoading(true);

    const timer = setTimeout(() => {
      searchMusicCatalog(searchTerm, controller.signal)
        .then((list) => setTracks(list))
        .catch((err) => {
          if (err.name !== "AbortError") setTracks(FALLBACK_TRACKS);
        })
        .finally(() => setLoading(false));
    }, 220);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, query, activeMood]);

  const togglePreview = (track) => {
    const audio = previewAudioRef.current;
    if (!audio || !track?.url) return;

    if (playingId === track.id) {
      stopPreview();
      return;
    }

    clearTimeout(previewTimeoutRef.current);
    audio.src = track.url;
    audio.currentTime = 0;
    audio
      .play()
      .then(() => {
        setPlayingId(track.id);
        previewTimeoutRef.current = setTimeout(() => {
          stopPreview();
        }, STORY_DURATION_MS);
      })
      .catch(() => {
        stopPreview();
        toast.error("Could not play audio preview.");
      });
  };

  const pickTrack = (track) => {
    stopPreview();
    onSelectTrack({
      id: `${track.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: track.title,
      artist: track.artist,
      cover: track.cover || "",
      url: track.url,
    });
    onClose();
  };

  const addCustomLinkTrack = () => {
    if (!customUrl.trim() && !customTitle.trim()) {
      toast.error("Enter a song title or audio URL.");
      return;
    }
    pickTrack({
      id: `custom-${Date.now()}`,
      title: customTitle.trim() || "Custom Track",
      artist: customArtist.trim() || "Audio Link",
      cover: "",
      url: customUrl.trim(),
    });
    setCustomTitle("");
    setCustomArtist("");
    setCustomUrl("");
    setCustomOpen(false);
  };

  const handleUploadLocalAudio = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cleanName = file.name.replace(/\.[^/.]+$/, "");
    pickTrack({
      id: `local-${Date.now()}`,
      title: customTitle.trim() || cleanName || "Uploaded Audio",
      artist: customArtist.trim() || "Device Audio",
      cover: "",
      url: URL.createObjectURL(file),
    });
    setCustomTitle("");
    setCustomArtist("");
  };

  return (
    <Modal open={open} onClose={onClose} title="Music (20s clip)" size="md">
      <audio ref={previewAudioRef} onEnded={stopPreview} />

      <div className="space-y-3">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, artists, moods…"
            className="field-input pl-9 text-xs"
            autoFocus
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {MUSIC_MOODS.map((mood) => {
            const active = !query.trim() && activeMood === mood.label;
            return (
              <button
                key={mood.label}
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveMood(mood.label);
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                  active ? "bg-lime-500 text-white" : "border border-line bg-mint-50 text-olive-800 hover:border-lime-500"
                }`}
              >
                {mood.label}
              </button>
            );
          })}

          <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-olive-800 hover:border-lime-500">
            <Upload size={12} /> File
            <input type="file" accept="audio/*" className="hidden" onChange={handleUploadLocalAudio} />
          </label>

          <button
            type="button"
            onClick={() => setCustomOpen((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-olive-800 hover:border-lime-500"
          >
            <Plus size={12} /> Link
          </button>
        </div>

        {customOpen && (
          <div className="space-y-2 rounded-2xl border border-line bg-mint-50 p-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Song title"
                className="field-input py-1.5 text-xs"
              />
              <input
                value={customArtist}
                onChange={(e) => setCustomArtist(e.target.value)}
                placeholder="Artist name"
                className="field-input py-1.5 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://example.com/song.mp3"
                className="field-input min-w-0 flex-1 py-1.5 text-xs"
              />
              <Button type="button" onClick={addCustomLinkTrack} className="px-3 py-1.5 text-xs">
                Use
              </Button>
            </div>
          </div>
        )}

        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {loading ? (
            <p className="py-8 text-center text-xs font-semibold text-muted">Searching music library…</p>
          ) : tracks.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">No matching songs found.</p>
          ) : (
            tracks.map((track) => {
              const isPlaying = playingId === track.id;
              return (
                <div
                  key={track.id}
                  className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface p-2 transition hover:bg-mint-50"
                >
                  <button
                    type="button"
                    onClick={() => togglePreview(track)}
                    className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-olive-900 text-white"
                    aria-label={isPlaying ? `Pause ${track.title}` : `Preview ${track.title}`}
                  >
                    {track.cover ? (
                      <img src={track.cover} alt={track.title} className="h-full w-full object-cover" />
                    ) : (
                      <Music size={16} />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                      {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => pickTrack(track)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-bold text-olive-800">{track.title}</p>
                    <p className="truncate text-[11px] text-muted">{track.artist} · 20s</p>
                  </button>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => pickTrack(track)}
                    className="px-2.5 py-1 text-[11px]"
                  >
                    Select
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}

function StoryComposer({ open, onClose, onCreated }) {
  const [type, setType] = useState("text");
  const [text, setText] = useState("");
  const [caption, setCaption] = useState("");
  const [song, setSong] = useState(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [background, setBackground] = useState(STORY_BACKGROUNDS[0]);
  const [media, setMedia] = useState(null);
  const [visibility, setVisibility] = useState("contacts");
  const [expiryHours, setExpiryHours] = useState(24);
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  const submit = async () => {
    setSubmitting(true);
    try {
      await storyService.create({
        type,
        media: type === "text" ? null : media,
        text: type === "text" ? text : "",
        caption,
        songs: song ? [song] : [],
        background,
        visibility,
        expiryHours,
      });
      toast.success("Story shared!");
      onCreated?.();
      onClose();
      setText("");
      setCaption("");
      setSong(null);
      setMedia(null);
      setPreview(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not share your story."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title="New story" size="md">
        <div className="space-y-4">
          <div className="flex gap-1.5">
            {[
              { id: "text", label: "Text", icon: Type },
              { id: "image", label: "Photo", icon: Camera },
              { id: "video", label: "Video", icon: Camera },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setType(id);
                  setMedia(null);
                  setPreview(null);
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  type === id ? "bg-lime-500 text-white" : "bg-mint-100 text-muted"
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          <div
            className="relative overflow-hidden rounded-2xl border border-line"
            style={{
              backgroundColor: type === "text" ? background : "#1f2410",
              minHeight: "170px",
            }}
          >
            {type === "text" ? (
              <div className="flex min-h-[170px] items-center justify-center p-6 text-center text-white">
                <p className="text-base font-black">{text || "Preview of your story"}</p>
              </div>
            ) : preview ? (
              type === "image" ? (
                <img src={preview} alt="Preview" className="max-h-56 w-full object-cover" />
              ) : (
                <video src={preview} className="max-h-56 w-full object-cover" muted />
              )
            ) : (
              <label className="flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-1 p-6 text-white/85">
                <Camera size={22} />
                <span className="text-xs font-bold">Tap to choose a {type}</span>
                <input
                  type="file"
                  accept={type === "image" ? "image/*" : "video/*"}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setMedia(file);
                      setPreview(URL.createObjectURL(file));
                    }
                  }}
                />
              </label>
            )}

            {song && (
              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-1.5 text-white backdrop-blur-sm">
                {song.cover ? (
                  <img src={song.cover} alt={song.title} className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <Music size={13} className="text-lime-400" />
                )}
                <div className="max-w-[190px] truncate text-[11px]">
                  <span className="font-bold">{song.title}</span>
                  <span className="ml-1 text-white/70">· {song.artist} · 20s</span>
                </div>
              </div>
            )}

            {type !== "text" && preview && (
              <label className="absolute bottom-2.5 right-2.5 cursor-pointer rounded-full bg-black/65 px-3 py-1 text-[11px] font-bold text-white">
                Change {type}
                <input
                  type="file"
                  accept={type === "image" ? "image/*" : "video/*"}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setMedia(file);
                      setPreview(URL.createObjectURL(file));
                    }
                  }}
                />
              </label>
            )}
          </div>

          {type === "text" && (
            <>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 300))}
                placeholder="What's happening?"
                rows={2}
                className="field-input resize-none"
                aria-label="Story text"
              />
              <div className="flex gap-2">
                {STORY_BACKGROUNDS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setBackground(color)}
                    className={`h-7 w-7 rounded-full border-2 transition ${
                      background === color ? "scale-110 border-olive-700" : "border-line"
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Background ${color}`}
                  />
                ))}
              </div>
            </>
          )}

          <Input
            label="Caption (optional)"
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, 300))}
            placeholder="Add a caption"
          />

          <div className="rounded-2xl border border-line bg-mint-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music size={15} className="text-lime-600" />
                <span className="text-xs font-bold text-olive-800">Music (1 song · 20s)</span>
              </div>
              <button
                type="button"
                onClick={() => setMusicPickerOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-lime-500 px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-95"
              >
                <Music size={13} /> {song ? "Change song" : "Choose song"}
              </button>
            </div>

            {song && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  {song.cover ? (
                    <img src={song.cover} alt={song.title} className="h-7 w-7 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-olive-900 text-white">
                      <Music size={13} />
                    </span>
                  )}
                  <div className="min-w-0 truncate">
                    <p className="truncate font-bold text-olive-800">{song.title}</p>
                    <p className="truncate text-[11px] text-muted">{song.artist} · 20s</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSong(null)}
                  className="shrink-0 rounded-lg p-1 text-muted hover:bg-sand hover:text-olive-800"
                  aria-label="Remove song"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="field-label">Who can see it</p>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="field-input"
                aria-label="Story visibility"
              >
                <option value="contacts">My peers / contacts</option>
                <option value="public">Everyone</option>
              </select>
            </div>
            <div>
              <p className="field-label">Expires after</p>
              <select
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value))}
                className="field-input"
                aria-label="Story expiry"
              >
                <option value={1}>1 hour</option>
                <option value={6}>6 hours</option>
                <option value={12}>12 hours</option>
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
              </select>
            </div>
          </div>

          <Button onClick={submit} loading={submitting} disabled={type === "text" && !text.trim()} className="w-full py-3">
            Share story
          </Button>
        </div>
      </Modal>

      <FacebookMusicPickerModal
        open={musicPickerOpen}
        onClose={() => setMusicPickerOpen(false)}
        onSelectTrack={(track) => setSong(track)}
      />
    </>
  );
}

function StoryViewer({ entry, startStoryIndex, onClose, onReaction }) {
  const { user } = useAuth();
  const [storyIndex, setStoryIndex] = useState(startStoryIndex);
  const [isPlayingSong, setIsPlayingSong] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [viewers, setViewers] = useState(null);
  const [ownerTab, setOwnerTab] = useState("reactions");
  const [replyText, setReplyText] = useState("");
  const [progress, setProgress] = useState(0);
  const toast = useToast();
  const timerRef = useRef(null);
  const songStopTimeoutRef = useRef(null);
  const audioRef = useRef(null);
  const isOwner = entry.user.id === user?.id;
  const story = entry.stories[storyIndex];

  useEffect(() => {
    setStoryIndex(startStoryIndex);
  }, [startStoryIndex, entry?.user?.id]);

  const activeSong = useMemo(() => {
    const raw = Array.isArray(story?.songs) && story.songs.length > 0 ? story.songs[0] : null;
    if (!raw) return null;
    if (raw.url) return raw;
    return { ...raw, url: FALLBACK_TRACKS[0].url };
  }, [story?.songs]);

  useEffect(() => {
    clearTimeout(songStopTimeoutRef.current);
    setIsPlayingSong(Boolean(activeSong?.url));
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    return () => clearTimeout(songStopTimeoutRef.current);
  }, [storyIndex, story?.id, activeSong?.url]);

  useEffect(() => {
    if (!story) return;
    if (!isOwner) storyService.markViewed(story.id).catch(() => {});
    if (isOwner) {
      storyService
        .viewers(story.id)
        .then((data) => setViewers(data))
        .catch(() => setViewers({ count: 0, viewers: [], reactions: [] }));
    }
    setProgress(0);
    if (story.type !== "video") {
      clearInterval(timerRef.current);
      const started = Date.now();
      timerRef.current = setInterval(() => {
        const value = Math.min(1, (Date.now() - started) / STORY_DURATION_MS);
        setProgress(value);
        if (value >= 1) {
          clearInterval(timerRef.current);
          next();
        }
      }, 50);
    }
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyIndex, story?.id]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (!activeSong?.url) {
      clearTimeout(songStopTimeoutRef.current);
      el.pause();
      setIsPlayingSong(false);
      return;
    }
    if (!el.src || el.src !== activeSong.url) {
      el.src = activeSong.url;
      el.currentTime = 0;
    }
    if (isPlayingSong) {
      clearTimeout(songStopTimeoutRef.current);
      el.play()
        .then(() => {
          const remainingMs = Math.max(0, STORY_DURATION_MS - el.currentTime * 1000);
          songStopTimeoutRef.current = setTimeout(() => {
            el.pause();
            setIsPlayingSong(false);
          }, remainingMs);
        })
        .catch(() => {
          setIsPlayingSong(false);
        });
    } else {
      clearTimeout(songStopTimeoutRef.current);
      el.pause();
    }
    return () => clearTimeout(songStopTimeoutRef.current);
  }, [activeSong?.url, isPlayingSong, isMuted]);

  const ownerReactionsRaw = viewers?.reactions ?? story?.reactions ?? [];
  const groupedReactions = useMemo(() => groupReactionsByUser(ownerReactionsRaw), [ownerReactionsRaw]);

  const viewerRows = useMemo(() => {
    const rawViews = Array.isArray(viewers?.viewers) ? viewers.viewers : [];
    const reactionsMap = new Map(groupedReactions.map((g) => [g.key, g]));
    return rawViews.map((v) => {
      const u = v.user || {};
      const key = u.id ?? u.username;
      const matched = reactionsMap.get(key);
      const emojis = Array.isArray(v.reactions) && v.reactions.length > 0 ? v.reactions : matched?.emojis || [];
      return {
        ...v,
        emojis,
        reactionCount: emojis.length,
      };
    });
  }, [viewers?.viewers, groupedReactions]);

  if (!story) return null;

  const togglePlaySong = () => {
    if (!activeSong?.url) {
      toast.error("No playable audio URL on this track.");
      return;
    }
    if (!isPlayingSong && audioRef.current && audioRef.current.currentTime * 1000 >= STORY_DURATION_MS) {
      audioRef.current.currentTime = 0;
    }
    setIsPlayingSong((prev) => !prev);
  };

  const next = () => {
    clearTimeout(songStopTimeoutRef.current);
    audioRef.current?.pause();
    if (storyIndex < entry.stories.length - 1) {
      setStoryIndex((i) => i + 1);
      setViewers(null);
    } else {
      onClose();
    }
  };

  const previous = () => {
    if (storyIndex > 0) {
      clearTimeout(songStopTimeoutRef.current);
      audioRef.current?.pause();
      setStoryIndex((i) => i - 1);
      setViewers(null);
    }
  };

  const react = async (emoji) => {
    onReaction?.(story.id, emoji, user);
    try {
      await storyService.react(story.id, emoji);
      toast.success(`Reacted ${emoji}`);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const reply = async () => {
    if (!replyText.trim()) return;
    try {
      await storyService.reply(story.id, replyText.trim());
      toast.success("Reply sent as a direct message!");
      setReplyText("");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send your reply."));
    }
  };

  const deleteStory = async () => {
    if (!window.confirm("Delete this story?")) return;
    try {
      await storyService.remove(story.id);
      toast.success("Story deleted.");
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const totalReactionsCount = viewers?.reaction_count ?? story.reaction_count ?? ownerReactionsRaw.length;

  return (
    <div className="fixed inset-0 z-[88] flex flex-col bg-olive-900/95 backdrop-blur">
      <audio
        ref={audioRef}
        onEnded={() => {
          clearTimeout(songStopTimeoutRef.current);
          setIsPlayingSong(false);
        }}
      />

      <div className="mx-auto flex w-full max-w-md gap-1 px-4 pt-4">
        {entry.stories.map((s, index) => (
          <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full bg-white transition-[width] duration-100"
              style={{
                width: index < storyIndex ? "100%" : index === storyIndex ? `${progress * 100}%` : "0%",
              }}
            />
          </div>
        ))}
      </div>

      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 py-3 text-white">
        <Avatar user={entry.user} size={38} />
        <div className="flex-1">
          <p className="text-sm font-bold">{isOwner ? "Your story" : entry.user.full_name || entry.user.username}</p>
          <p className="text-[10px] text-white/60">{formatFullTimestamp(story.created_at)}</p>
        </div>
        {isOwner && (
          <>
            <button
              type="button"
              onClick={async () => {
                setOwnerTab("reactions");
                try {
                  const data = await storyService.viewers(story.id);
                  setViewers(data);
                } catch {
                  /* ignore */
                }
              }}
              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold"
              title="Reactions"
            >
              <Sparkles size={13} className="mr-1 inline" /> {totalReactionsCount}
            </button>
            <button
              type="button"
              onClick={async () => {
                setOwnerTab("viewers");
                try {
                  const data = await storyService.viewers(story.id);
                  setViewers(data);
                } catch {
                  /* ignore */
                }
              }}
              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold"
              title="Viewers"
            >
              <Eye size={13} className="mr-1 inline" /> {viewers?.count ?? story.view_count ?? 0}
            </button>
            <button type="button" onClick={deleteStory} className="rounded-lg bg-white/10 p-2" aria-label="Delete story">
              <Trash2 size={15} />
            </button>
          </>
        )}
        <button type="button" onClick={onClose} className="rounded-lg bg-white/10 p-2" aria-label="Close stories">
          <X size={16} />
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-md flex-1 overflow-hidden rounded-3xl bg-black">
        {story.type === "image" && <img src={story.media_url} alt="Story" className="h-full w-full object-contain" />}
        {story.type === "video" && (
          <video
            src={story.media_url}
            className="h-full w-full object-contain"
            autoPlay
            onEnded={next}
            onError={next}
            playsInline
          />
        )}
        {story.type === "text" && (
          <div
            className="flex h-full w-full items-center justify-center p-8 text-center"
            style={{ backgroundColor: story.background }}
          >
            <p className="text-xl font-black text-white">{story.text}</p>
          </div>
        )}

        {activeSong && (
          <div className="absolute left-3 top-3 z-20 flex items-center gap-2 rounded-full bg-black/75 px-3 py-1.5 text-white backdrop-blur-sm">
            {activeSong.cover && (
              <img src={activeSong.cover} alt={activeSong.title} className="h-6 w-6 rounded-full object-cover" />
            )}
            <button
              type="button"
              onClick={togglePlaySong}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-lime-500 text-white"
              aria-label={isPlayingSong ? "Pause song" : "Play song"}
            >
              {isPlayingSong ? <Pause size={12} /> : <Play size={12} />}
            </button>
            <div className="max-w-[165px] truncate text-[11px]">
              <span className="font-bold">{activeSong.title}</span>
              <span className="ml-1 text-white/65">· {activeSong.artist} · 20s</span>
            </div>
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="rounded-full p-1 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label={isMuted ? "Unmute song" : "Mute song"}
            >
              {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
          </div>
        )}

        {storyIndex > 0 && (
          <button
            type="button"
            onClick={previous}
            className="absolute left-2.5 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:scale-105 hover:bg-black/80"
            aria-label="Previous story"
          >
            <ChevronLeft size={20} />
          </button>
        )}

        <button
          type="button"
          onClick={next}
          className="absolute right-2.5 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:scale-105 hover:bg-black/80"
          aria-label="Next story"
        >
          <ChevronRight size={20} />
        </button>

        {story.caption && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 rounded-2xl bg-black/65 px-3.5 py-2 text-center text-xs font-semibold text-white backdrop-blur-sm">
            {story.caption}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-md space-y-2.5 px-4 py-3 text-white">
        {!isOwner ? (
          <>
            <div className="flex items-center justify-around">
              {STORY_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => react(emoji)}
                  className="rounded-full bg-white/10 px-2.5 py-1 text-base transition hover:scale-110 hover:bg-white/20"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && reply()}
                placeholder="Send a reply…"
                className="field-input flex-1 bg-white/10 text-white placeholder:text-white/50"
              />
              <Button type="button" onClick={reply} className="px-3">
                <MessageCircleReply size={16} />
              </Button>
            </div>
          </>
        ) : (
          viewers && (
            <div className="max-h-32 overflow-y-auto rounded-2xl bg-white/10 p-2.5 text-xs">
              {ownerTab === "reactions" ? (
                groupedReactions.length === 0 ? (
                  <p className="text-center text-white/60">No reactions yet.</p>
                ) : (
                  groupedReactions.map((g) => (
                    <div key={g.key} className="flex items-center justify-between py-1">
                      <span className="font-semibold">{g.user.full_name || g.user.username}</span>
                      <span>{g.emojis.join(" ")}</span>
                    </div>
                  ))
                )
              ) : viewerRows.length === 0 ? (
                <p className="text-center text-white/60">No viewers yet.</p>
              ) : (
                viewerRows.map((v, i) => (
                  <div key={v.user?.id ?? i} className="flex items-center justify-between py-1">
                    <span className="font-semibold">{v.user?.full_name || v.user?.username || "User"}</span>
                    <span>{v.emojis.join(" ")}</span>
                  </div>
                ))
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}