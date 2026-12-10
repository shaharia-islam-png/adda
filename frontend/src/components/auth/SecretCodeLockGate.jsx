import { useState } from "react";
import { Lock, Mail, LogOut, Eye, EyeOff } from "lucide-react";
import Button from "../common/Button.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { apiErrorMessage } from "../../api/client.js";

export default function SecretCodeLockGate({ children }) {
  const { user, secretUnlocked, verifySecretCode, resendSecretCode, logout } = useAuth();
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const toast = useToast();

  if (!user || secretUnlocked) {
    return children;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (cleaned.length !== 5) {
      toast.error("Please enter your 5-digit ADDA Secret Code.");
      return;
    }
    setLoading(true);
    try {
      await verifySecretCode(cleaned);
      setCode("");
      setShowCode(false);
      toast.success("ADDA unlocked!");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Invalid ADDA Secret Code."));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      const data = await resendSecretCode();
      toast.success(data?.detail || "A new 5-digit ADDA Secret Code has been sent to your Gmail.");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to resend code."));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99] flex items-center justify-center bg-mint-100 p-4">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 shadow-soft">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-lime-500 text-white shadow-soft">
          <Lock size={25} />
        </div>

        <h2 className="text-center text-xl font-black text-olive-800">ADDA Secret Code</h2>
        <p className="mt-1.5 text-center text-xs leading-relaxed text-muted">
          Welcome back, <span className="font-bold text-olive-800">{user.full_name || user.username}</span>! Enter the
          5-digit <span className="font-bold text-olive-800">ADDA Secret Code</span> sent to your Gmail to continue.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="relative">
            <input
              type={showCode ? "text" : "password"}
              inputMode="numeric"
              maxLength={5}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 5))}
              placeholder="• • • • •"
              className="field-input w-full rounded-2xl border-2 border-line bg-mint-50 py-3.5 pl-4 pr-12 text-center text-2xl font-black tracking-[0.6em] text-olive-800 outline-none focus:border-olive-700"
              autoFocus
            />

            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              aria-label={showCode ? "Hide secret code" : "Show secret code"}
              title={showCode ? "Hide code" : "Show code"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl p-2 text-olive-700 transition hover:bg-mint-100 hover:text-olive-800"
            >
              {showCode ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <Button type="submit" loading={loading} className="w-full py-3">
            Unlock ADDA
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="inline-flex items-center gap-1 font-bold text-olive-700 hover:text-olive-800"
          >
            <Mail size={13} /> {resending ? "Sending..." : "Resend code to Gmail"}
          </button>

          <button
            type="button"
            onClick={() => logout?.()}
            className="inline-flex items-center gap-1 font-bold text-red-600 hover:underline"
          >
            <LogOut size={13} /> Logout
          </button>
        </div>
      </div>
    </div>
  );
}