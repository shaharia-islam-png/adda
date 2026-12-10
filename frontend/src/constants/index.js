/**
 * Shared frontend constants.
 * Colors are defined once in tailwind.config.js; this file documents the
 * canonical hex values and holds non-color app constants.
 */

export const BRAND = {
  name: "ADDA",
  tagline: "Connect Beyond Words.",
};

export const COLORS = {
  warmCocoa: "#3a390a",
  terracotta: "#bfbd40",
  warmCream: "#e6fccf",
  seaDeepGreen: "#57560f", // incoming bubbles only
  softBlue: "#adaeeb", // outgoing bubbles only
};

export const EMOJI_GROUPS = [
  { name: "Smileys & People", icon: "😀", emojis: ["😀","😃","😄","😁","😆","😅","😂","🤣","😊","😇","🙂","😉","😍","🥰","😘","😗","😋","😜","🤪","🤨","🧐","🤓","😎","🥳","😏","😌","😔","😪","🤤","😴","😷","🤒","🤕","🥴","🤢","🥵","🥶","😵","🤯","🤠","🥺","😢","😭","😤","😠","😡","🤬","💀","👋","🤚","✋","👌","✌️","🤞","🤟","🤘","👏","🙌","🤝","🙏","💪"] },
  { name: "Gestures & Hearts", icon: "❤️", emojis: ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","💗","💖","💘","💝","💯","💥","✨","⭐","🌟","💫","🔥","🎉","🎊","🎈","🎁","🏆","🥇","🎯","🚀","⚡","🌈","☀️","🌙","⏰","📅","📍"] },
  { name: "Animals & Food", icon: "🐶", emojis: ["🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐔","🐧","🐦","🦄","🐝","🐢","🐙","🦋","🐬","🍕","🍔","🍟","🌮","🌯","🍿","🍩","🍪","🎂","🍰","🍫","🍬","🍭","🍦","☕","🍵","🥤"] },
  { name: "Activity & Objects", icon: "⚽", emojis: ["⚽","🏀","🏈","⚾","🎾","🏐","🏓","🏸","🥊","🎮","🎲","🎸","🎵","🎧","🎤","🎬","📱","💻","⌨️","🖥️","🖨️","💾","📷","🎥","📞","☎️","📺","📻","⏳","⌛","🔋","💡","🔑","🔒","🔓","🧸","✂️","🛒","🎁","🧧"] },
  { name: "Travel & Weather", icon: "🚗", emojis: ["🚗","🚕","🚙","🚌","🚎","🏎️","🚓","🚑","🚒","🚚","🚛","🛴","🚲","🛵","✈️","🚀","🛸","🚁","⛵","🚤","🛳️","🚂","🗺️","🏝️","🏔️","🌋","🗻","🏕️","🏠","🏢","🏦","🏥","🏫","🌆","🌃","🌉"] },
];

export const STICKERS = [
  "🎉","😂","❤️","🔥","👏","🥳","😍","🤣","🙌","💯","✨","🚀","🍕","☕","🎬","🎵","⭐","🌈","🐶","🐱","🦄","🏆","💪","😎",
];

export const AVATAR_PALETTE = [
  "#57560f", "#bfbd40", "#3a390a", "#6b6c1e", "#a44f33", "#3f180b", "#833e27", "#043227",
];

export const MESSAGE_MAX_LENGTH = 8000;

export const CALL_STATUS = {
  IDLE: "idle",
  OUTGOING: "outgoing",
  INCOMING: "incoming",
  CONNECTING: "connecting",
  ACTIVE: "active",
  ENDED: "ended",
};

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function formatFullTimestamp(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString([], {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
