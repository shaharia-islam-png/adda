/**
 * ADDA logo: lime rounded square + olive smiley mark, with optional wordmark.
 * Used in the sidebar, landing page, auth screens and loader so the brand
 * stays consistent everywhere.
 */
export function LogoMark({ size = 40, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="18" fill="#bfbd40" />
      <circle cx="23" cy="25" r="5.5" fill="#3a390a" />
      <circle cx="41" cy="25" r="5.5" fill="#3a390a" />
      <path
        d="M19 37c4 6.5 9 9.5 13 9.5s9-3 13-9.5"
        stroke="#3a390a"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function Logo({ size = 38, wordmark = true, dark = false, tagline = false }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      {wordmark && (
        <span className="leading-none">
          <span
            className={`block text-xl font-black tracking-tight ${
              dark ? "text-mint-100" : "text-olive-800"
            }`}
          >
            ADDA
          </span>
          {tagline && (
            <span className={`mt-0.5 block text-[10px] font-semibold ${dark ? "text-mint-200/70" : "text-muted"}`}>
              Connect Beyond Words
            </span>
          )}
        </span>
      )}
    </span>
  );
}
