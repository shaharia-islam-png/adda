import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "./AuthLayout.jsx";
import Input from "../../components/common/Input.jsx";
import Button from "../../components/common/Button.jsx";
import { authService } from "../../services/auth.js";
import { apiErrorMessage } from "../../api/client.js";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError("");
    if (!email.trim()) {
      setError("Enter the email address linked to your account.");
      return;
    }
    setSubmitting(true);
    try {
      await authService.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a secure reset link."
      footer={<Link to="/login" className="font-bold text-lime-600 hover:underline">Back to sign in</Link>}
    >
      {sent ? (
        <div className="rounded-2xl border border-olive-100 bg-olive-100/40 p-5 text-center">
          <p className="text-sm font-bold text-olive-800">Check your inbox 📬</p>
          <p className="mt-2 text-sm text-muted">
            If an account exists for <span className="font-semibold text-olive-800">{email}</span>, a password
            reset link is on its way. The link expires in 1 hour.
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
              {error}
            </div>
          )}
          <Input
            label="Email address"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" loading={submitting} className="w-full py-3">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
