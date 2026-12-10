import { AVATAR_PALETTE } from "../../constants/index.js";

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export default function Avatar({ user, name, src, size = 40, showOnlineDot = false, isOnline = false, className = "" }) {
  const display = name || user?.full_name || user?.username || "?";
  const source = src ?? user?.avatar ?? null;
  const initials = display
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const color = AVATAR_PALETTE[hashString(display) % AVATAR_PALETTE.length];
  const badgeSize = Math.max(14, Math.round(size * 0.36));

  return (
    <div className={`relative inline-flex shrink-0 ${className}`} style={{ width: size, height: size }}>
      {source ? (
        <img
          src={source}
          alt={display}
          className="h-full w-full rounded-full object-cover"
          style={{ width: size, height: size }}
          loading="lazy"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center rounded-full font-semibold text-white"
          style={{ width: size, height: size, backgroundColor: color, fontSize: Math.max(10, size * 0.38) }}
          aria-hidden
        >
          {initials || "?"}
        </div>
      )}
      {showOnlineDot && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-surface shadow-sm leading-none"
          style={{ width: badgeSize, height: badgeSize, fontSize: Math.max(10, Math.round(badgeSize * 0.78)) }}
          title={isOnline ? "Online" : "Offline"}
          role="img"
          aria-label={isOnline ? "Online" : "Offline"}
        >
          {isOnline ? "😄" : "😴"}
        </span>
      )}
    </div>
  );
}