import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "./AuthLayout.jsx";
import Input from "../../components/common/Input.jsx";
import Button from "../../components/common/Button.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { apiErrorMessage } from "../../api/client.js";

const USERNAME_RE = /^[a-zA-Z0-9_.]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpPage() {
  const { register, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    passwordConfirm: "",
    avatar: null,
    acceptTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(null);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const validate = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = "Full name is required.";
    if (!USERNAME_RE.test(form.username.trim())) {
      next.username = "3–32 characters: letters, numbers, dots or underscores.";
    }
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.phone && !/^\+?[0-9\s-]{6,20}$/.test(form.phone.trim())) {
      next.phone = "Enter a valid phone number or leave it empty.";
    }
    if (form.password.length < 8) next.password = "At least 8 characters.";
    if (form.password !== form.passwordConfirm) next.passwordConfirm = "Passwords do not match.";
    if (!form.acceptTerms) next.acceptTerms = "Please accept the Terms and Conditions.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setServerError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register({
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        full_name: form.fullName.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
        password_confirm: form.passwordConfirm,
        avatar: form.avatar,
        accept_terms: true,
      });
      // Auto sign-in after successful registration.
      await login(form.username.trim().toLowerCase(), form.password, false);
      toast.success("Welcome to ADDA! Check your inbox to verify your email.");
      navigate("/app/chat", { replace: true });
    } catch (error) {
      setServerError(apiErrorMessage(error, "Could not create your account."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join ADDA in under a minute."
      footer={
        <>
          Already have an account? <Link to="/login" className="font-bold text-lime-600 hover:underline">Sign in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
            {serverError}
          </div>
        )}

        <div className="flex items-center gap-4">
          <label className="relative flex h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-line bg-surface transition hover:border-lime-400">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Profile preview" className="h-full w-full object-cover" />
            ) : (
              <span className="text-[10px] font-bold text-muted">Photo</span>
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  if (file.size > 5 * 1024 * 1024) {
                    setErrors((prev) => ({ ...prev, avatar: "Profile pictures must be smaller than 5 MB." }));
                    return;
                  }
                  set("avatar", file);
                  setAvatarPreview(URL.createObjectURL(file));
                  setErrors((prev) => ({ ...prev, avatar: undefined }));
                }
              }}
            />
          </label>
          <div>
            <p className="text-sm font-bold text-olive-700">Profile picture</p>
            <p className="text-xs text-muted">Optional — JPG, PNG or WebP up to 5 MB.</p>
            {errors.avatar && <p className="field-error">{errors.avatar}</p>}
          </div>
        </div>

        <Input
          label="Full name"
          placeholder="Aya Ibrahim"
          autoComplete="name"
          value={form.fullName}
          error={errors.fullName}
          onChange={(e) => set("fullName", e.target.value)}
        />
        <Input
          label="Username"
          placeholder="aya_ibrahim"
          autoComplete="username"
          hint="Your public handle — friends can find you with it."
          value={form.username}
          error={errors.username}
          onChange={(e) => set("username", e.target.value)}
        />
        <Input
          label="Email"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          value={form.email}
          error={errors.email}
          onChange={(e) => set("email", e.target.value)}
        />
        <Input
          label="Phone (optional)"
          type="tel"
          placeholder="+91 98765 43210"
          autoComplete="tel"
          value={form.phone}
          error={errors.phone}
          onChange={(e) => set("phone", e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            error={errors.password}
            onChange={(e) => set("password", e.target.value)}
          />
          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            value={form.passwordConfirm}
            error={errors.passwordConfirm}
            onChange={(e) => set("passwordConfirm", e.target.value)}
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted">
          <input
            type="checkbox"
            checked={form.acceptTerms}
            onChange={(e) => set("acceptTerms", e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-line accent-lime-500"
          />
          <span>
            I agree to the <span className="font-semibold text-olive-700">Terms and Conditions</span> and{" "}
            <span className="font-semibold text-olive-700">Privacy Policy</span> of ADDA.
          </span>
        </label>
        {errors.acceptTerms && <p className="field-error">{errors.acceptTerms}</p>}

        <Button type="submit" loading={submitting} className="w-full py-3">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
