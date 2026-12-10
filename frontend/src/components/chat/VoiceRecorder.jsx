import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2, Send } from "lucide-react";
import { formatDuration } from "../../constants/index.js";

/** In-composer voice message recorder (MediaRecorder). */
export default function VoiceRecorder({ onSend, onCancel }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [error, setError] = useState("");
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const cancelRef = useRef(false);

  useEffect(() => () => clearInterval(timerRef.current), []);

  // Auto-start when mounted (the composer's mic button opens this panel).
  useEffect(() => {
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        clearInterval(timerRef.current);
        if (cancelRef.current) {
          setRecording(false);
          setSeconds(0);
          onCancel?.();
          return;
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setPreviewUrl({ blob, seconds, url: URL.createObjectURL(blob) });
        setRecording(false);
      };
      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError("Microphone permission is required to record voice messages.");
    }
  };

  const stop = (cancel = false) => {
    cancelRef.current = cancel;
    recorderRef.current?.stop();
  };

  const send = async () => {
    if (!previewUrl) return;
    await onSend(previewUrl.blob, previewUrl.seconds);
    setPreviewUrl(null);
    setSeconds(0);
  };

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
        {error}
        <button onClick={onCancel} aria-label="Dismiss error">✕</button>
      </div>
    );
  }

  if (previewUrl) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5">
        <span className="flex items-center gap-2 text-sm font-bold text-olive-700">
          🎤 Voice message · {formatDuration(previewUrl.seconds)}
        </span>
        <audio src={previewUrl.url} controls className="h-9 flex-1 max-w-[200px]" />
        <button
          onClick={() => {
            setPreviewUrl(null);
          }}
          className="rounded-lg p-2 text-red-500 hover:bg-red-50"
          aria-label="Discard recording"
        >
          <Trash2 size={17} />
        </button>
        <button onClick={send} className="btn-primary px-3 py-2" aria-label="Send voice message">
          <Send size={16} />
        </button>
      </div>
    );
  }

  if (recording) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5">
        <span className="h-3 w-3 animate-pulse rounded-full bg-red-500" aria-hidden />
        <span className="text-sm font-bold text-red-600">Recording… {formatDuration(seconds)}</span>
        <span className="ml-auto flex gap-2">
          <button onClick={() => stop(true)} className="rounded-lg p-2 text-muted hover:bg-white" aria-label="Cancel recording">
            <Trash2 size={17} />
          </button>
          <button onClick={() => stop(false)} className="btn-primary px-3 py-2" aria-label="Stop recording">
            <Square size={14} /> Stop
          </button>
        </span>
      </div>
    );
  }

  return null;
}

export { Mic };
