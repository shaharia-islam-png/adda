import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "./AuthLayout.jsx";
import Input from "../../components/common/Input.jsx";
import Button from "../../components/common/Button.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { apiErrorMessage } from "../../api/client.js";

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ identifier: "", password: "", rememberMe: false });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!form.identifier.trim()) next.identifier = "Username or email is required.";
    if (!form.password) next.password = "Password is required.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setServerError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      await login(form.identifier.trim(), form.password, form.rememberMe);
      toast.success("Welcome back!");
      navigate(location.state?.from || "/app/chat", { replace: true });
    } catch (error) {
      setServerError(apiErrorMessage(error, "Could not sign you in."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your username or email."
      footer={
        <>
          New to ADDA? <Link to="/signup" className="font-bold text-lime-600 hover:underline">Create an account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
            {serverError}
          </div>
        )}
        <Input
          label="Username or email"
          placeholder="you@example.com"
          autoComplete="username"
          value={form.identifier}
          error={errors.identifier}
          onChange={(e) => setForm({ ...form, identifier: e.target.value })}
        />
        <Input
          label="Password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          value={form.password}
          error={errors.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <div className="flex items-center justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={form.rememberMe}
              onChange={(e) => setForm({ ...form, rememberMe: e.target.checked })}
              className="h-4 w-4 rounded border-line accent-lime-500"
            />
            Remember me
          </label>
          <Link to="/forgot-password" className="text-sm font-semibold text-lime-600 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={submitting} className="w-full py-3">
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
