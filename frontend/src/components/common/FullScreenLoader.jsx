import { LogoMark } from "./Logo.jsx";

export default function FullScreenLoader({ label = "Loading…" }) {
  return (
    <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-4">
      <LogoMark size={56} />
      <div className="relative h-10 w-10">
        <div className="absolute inset-0 animate-spin rounded-full border-4 border-mint-300 border-t-lime-500" />
      </div>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="text-xs font-semibold text-muted/70">ADDA · Connect Beyond Words</p>
    </div>
  );
}
