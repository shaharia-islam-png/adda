import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import Avatar from "../common/Avatar.jsx";
import { useCall } from "../../context/CallContext.jsx";

// Put your custom ringtone files in frontend/public/sounds/
const CUSTOM_RINGTONES = {
  incoming: "/sounds/Incoming.mp3",
  outgoing: "/sounds/Outgoing.mp3",
};

function CallTimer({ startedAt }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!startedAt) return undefined;
    const interval = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, [startedAt]);
  if (!startedAt) return null;
  const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return <span>{`${minutes}:${String(seconds).padStart(2, "0")}`}</span>;
}

function VideoTile({ stream, muted = false, className = "", mirror = false }) {
  return (
    <video
      autoPlay
      playsInline
      muted={muted}
      ref={(node) => {
        if (node && node.srcObject !== stream) node.srcObject = stream;
      }}
      className={`${className} ${mirror ? "scale-x-[-1]" : ""} object-cover`}
    />
  );
}

function RemoteAudio({ stream }) {
  const audioRef = useRef(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream || null;
    }
    if (stream) {
      el.play().catch(() => {});
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline />;
}

function useCallTone(mode) {
  useEffect(() => {
    if (mode !== "incoming" && mode !== "outgoing") return undefined;

    const customSrc = CUSTOM_RINGTONES[mode];
    let audioEl = null;
    let fallbackCtx = null;
    let fallbackInterval = null;
    let stopped = false;

    const startFallbackTone = () => {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const playBeep = () => {
        if (stopped) return;
        try {
          if (!fallbackCtx) fallbackCtx = new AudioCtx();
          if (fallbackCtx.state === "suspended") fallbackCtx.resume().catch(() => {});

          const now = fallbackCtx.currentTime;
          const osc = fallbackCtx.createOscillator();
          const gain = fallbackCtx.createGain();

          if (mode === "incoming") {
            osc.type = "sine";
            osc.frequency.setValueAtTime(587.33, now);
            osc.frequency.setValueAtTime(783.99, now + 0.18);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            osc.connect(gain);
            gain.connect(fallbackCtx.destination);
            osc.start(now);
            osc.stop(now + 0.44);
          } else {
            osc.type = "sine";
            osc.frequency.setValueAtTime(440, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.04, now + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
            osc.connect(gain);
            gain.connect(fallbackCtx.destination);
            osc.start(now);
            osc.stop(now + 0.37);
          }
        } catch {
          /* ignore autoplay block */
        }
      };

      playBeep();
      fallbackInterval = setInterval(playBeep, mode === "incoming" ? 1600 : 2200);
    };

    if (customSrc) {
      audioEl = new Audio(customSrc);
      audioEl.loop = true;
      audioEl.volume = mode === "incoming" ? 0.9 : 0.5;
      audioEl.play().catch(() => {
        if (!stopped) startFallbackTone();
      });
    } else {
      startFallbackTone();
    }

    return () => {
      stopped = true;
      if (audioEl) {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.src = "";
      }
      if (fallbackInterval) clearInterval(fallbackInterval);
      if (fallbackCtx) {
        fallbackCtx.close().catch(() => {});
      }
    };
  }, [mode]);
}

const iconBtn =
  "flex h-12 w-12 items-center justify-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-white/40";

export default function CallOverlay() {
  const { call, localStream, remoteStream, acceptCall, declineCall, endCall, toggleMute, toggleCamera } = useCall();

  const toneMode = call.status === "incoming" ? "incoming" : call.status === "outgoing" ? "outgoing" : null;
  useCallTone(toneMode);

  if (call.status === "idle") return null;

  const peer = call.peer || {};
  const peerName =
    (typeof peer.name === "string" && peer.name.trim()) ||
    (typeof peer.full_name === "string" && peer.full_name.trim()) ||
    (typeof peer.username === "string" && peer.username.trim()) ||
    (peer.id ? `User #${peer.id}` : "Caller");
  const peerAvatar = peer.avatar ?? peer.avatar_url ?? null;
  const isVideo = call.callType === "video";
  const isRingingIn = call.status === "incoming";
  const isActive = call.status === "active";
  const showLocalVideo = isVideo && localStream && call.status !== "incoming";

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-gradient-to-b from-[#12152e] via-[#1c2050] to-[#0d1024] text-white">
      <RemoteAudio stream={remoteStream} />

      {/* Header */}
      <div className="flex flex-col items-center pt-8 md:pt-10">
        <div className="relative">
          {call.status !== "active" && (
            <>
              <span className="absolute inset-0 animate-ping rounded-full bg-white/10" />
              <span className="absolute -inset-3 animate-pulse rounded-full bg-white/5" />
            </>
          )}
          <Avatar user={peer} name={peerName} src={peerAvatar} size={104} className="relative" />
        </div>
        <h2 className="mt-4 text-xl font-bold tracking-tight md:text-2xl">{peerName}</h2>
        <p className="mt-1 flex items-center gap-2 text-sm text-white/70">
          {isActive ? (
            <CallTimer startedAt={call.startedAt} />
          ) : (
            <>
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/70 [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/70 [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/70 [animation-delay:300ms]" />
              </span>
              {call.message || "Calling…"}
            </>
          )}
        </p>
      </div>

      {/* Media area */}
      {isVideo && (remoteStream || showLocalVideo) ? (
        <div className="relative mx-auto mt-4 w-full max-w-3xl flex-1 px-3 pb-3 md:mt-6">
          {remoteStream ? (
            <VideoTile
              stream={remoteStream}
              className="h-full max-h-[52vh] w-full rounded-3xl bg-black/40 shadow-2xl md:max-h-[56vh]"
            />
          ) : (
            <div className="flex h-full max-h-[52vh] w-full items-center justify-center rounded-3xl bg-black/30 md:max-h-[56vh]">
              <p className="text-sm text-white/60">Waiting for video…</p>
            </div>
          )}
          {showLocalVideo && (
            <div className="absolute bottom-5 right-5 h-32 w-24 overflow-hidden rounded-2xl border border-white/20 bg-black/50 shadow-xl md:h-40 md:w-30">
              <VideoTile stream={localStream} muted className="h-full w-full" mirror />
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          {isVideo && isActive && !remoteStream && <p className="text-sm text-white/60">Waiting for video…</p>}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 pb-10 pt-2 md:gap-6">
        {isRingingIn ? (
          <>
            <button
              type="button"
              onClick={declineCall}
              className={`${iconBtn} rotate-[135deg] bg-red-500 hover:bg-red-400`}
              aria-label="Decline call"
              title="Decline"
            >
              <Phone size={22} />
            </button>
            <button
              type="button"
              onClick={acceptCall}
              className={`${iconBtn} animate-bounce bg-emerald-500 hover:bg-emerald-400`}
              aria-label="Accept call"
              title="Accept"
            >
              {isVideo ? <Video size={24} /> : <Phone size={24} />}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMute}
              className={`${iconBtn} ${call.muted ? "bg-white text-[#1c2050]" : "bg-white/15 hover:bg-white/25"}`}
              aria-label={call.muted ? "Unmute" : "Mute"}
              title={call.muted ? "Unmute" : "Mute"}
            >
              {call.muted ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            {isVideo && localStream && (
              <button
                type="button"
                onClick={toggleCamera}
                className={`${iconBtn} ${call.cameraOff ? "bg-white text-[#1c2050]" : "bg-white/15 hover:bg-white/25"}`}
                aria-label={call.cameraOff ? "Turn camera on" : "Turn camera off"}
                title={call.cameraOff ? "Turn camera on" : "Turn camera off"}
              >
                {call.cameraOff ? <VideoOff size={20} /> : <Video size={20} />}
              </button>
            )}
            <button
              type="button"
              onClick={endCall}
              className={`${iconBtn} bg-red-500 hover:bg-red-400`}
              aria-label="End call"
              title="End call"
            >
              <PhoneOff size={22} />
            </button>
          </>
        )}
      </div>

      {/* Ended flash message */}
      {call.status === "ended" && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center">
          <span className="rounded-full bg-black/50 px-4 py-2 text-sm font-semibold">{call.message}</span>
        </div>
      )}
    </div>
  );
}