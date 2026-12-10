import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "./AuthLayout.jsx";
import Button from "../../components/common/Button.jsx";
import { authService } from "../../services/auth.js";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState(token ? "verifying" : "missing");

  useEffect(() => {
    if (!token) return;
    authService
      .verifyEmail(token)
      .then(() => setState("success"))
      .catch(() => setState("error"));
  }, [token]);

  const states = {
    verifying: {
      title: "Verifying your email…",
      body: "Hang tight while we confirm your email address.",
    },
    success: {
      title: "Email verified ✓",
      body: "Your email address is confirmed. You're all set to enjoy ADDA.",
      success: true,
    },
    error: {
      title: "Verification failed",
      body: "This link is invalid or has expired. You can request a fresh verification email from Settings → Account after signing in.",
    },
    missing: {
      title: "Missing verification token",
      body: "Open the verification link from your email inbox.",
    },
  };

  const current = states[state];

  return (
    <AuthLayout title={current.title} subtitle={current.body}>
      <div className="space-y-3">
        {current.success && (
          <div className="rounded-2xl border border-olive-100 bg-olive-100/40 p-5 text-center text-sm font-semibold text-olive-700">
            🎉 Welcome to ADDA — Connect Beyond Words.
          </div>
        )}
        <Link to="/login" className="btn-primary w-full py-3">
          Go to sign in
        </Link>
        {state === "error" && (
          <Button
            variant="secondary"
            className="w-full py-3"
            onClick={async () => {
              const email = window.prompt("Enter your account email to resend the verification link:");
              if (email) await authService.resendVerification(email).catch(() => {});
            }}
          >
            Resend verification email
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
