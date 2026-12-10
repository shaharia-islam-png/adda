import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Bell, Globe, Lock, Monitor, Palette, ShieldCheck, Trash2, UserCog, LogOut, Check,
} from "lucide-react";
import { settingsService, notificationService } from "../../services/api.js";
import { authService } from "../../services/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Avatar from "../../components/common/Avatar.jsx";
import Button from "../../components/common/Button.jsx";
import Input from "../../components/common/Input.jsx";
import Modal from "../../components/common/Modal.jsx";
import { apiErrorMessage } from "../../api/client.js";
import { formatFullTimestamp } from "../../constants/index.js";

const SECTIONS = [
  { id: "account", label: "Account", icon: UserCog },
  { id: "privacy", label: "Privacy", icon: Lock },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "language", label: "Language", icon: Globe },
  { id: "sessions", label: "Active sessions", icon: Monitor },
  { id: "blocked", label: "Blocked users", icon: Ban },
];

function Ban() {
  return <span aria-hidden>🚫</span>;
}

export default function SettingsPage() {
  const { section = "account" } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();
  const toast = useToast();
  const [unverifiedBanner, setUnverifiedBanner] = useState(false);

  useEffect(() => {
    if (user && !user.is_verified) setUnverifiedBanner(true);
  }, [user]);

  const active = SECTIONS.find((s) => s.id === section) || SECTIONS[0];

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Section nav */}
      <div className="hidden w-60 shrink-0 flex-col border-r border-line bg-mint-100 p-4 md:flex">
        <h1 className="mb-4 text-lg font-black text-olive-700">Settings</h1>
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => navigate(`/app/settings/${id}`)}
            className={`mb-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              active.id === id ? "bg-lime-500 text-white shadow-soft" : "text-muted hover:bg-sand hover:text-olive-700"
            }`}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
        <button
          onClick={async () => {
            await logout();
            navigate("/login");
          }}
          className="mt-auto flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          <LogOut size={17} /> Sign out
        </button>
      </div>

      {/* Mobile section nav */}
      <div className="flex min-h-0 w-full flex-col md:hidden">
        <div className="border-b border-line bg-mint-100 px-4 pb-2 pt-3">
          <h1 className="text-lg font-black text-olive-700">Settings</h1>
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {SECTIONS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => navigate(`/app/settings/${id}`)}
                className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold ${
                  active.id === id ? "bg-lime-500 text-white" : "bg-surface text-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SectionBody section={active.id} />
        </div>
      </div>

      {/* Desktop body */}
      <div className="hidden min-h-0 flex-1 overflow-y-auto md:block">
        <div className="mx-auto max-w-2xl p-6">
          {unverifiedBanner && (
            <div className="mb-4 rounded-2xl border border-lime-200 bg-lime-50 p-4 text-sm">
              <p className="font-bold text-olive-800">Your email isn't verified yet.</p>
              <p className="mt-1 text-muted">
                Verify from the link we emailed you, or resend it below.
              </p>
              <Button
                variant="secondary"
                className="mt-2 px-3 py-1.5 text-xs"
                onClick={async () => {
                  try {
                    await authService.resendVerification(user.email);
                    toast.success("Verification email sent.");
                  } catch (err) {
                    toast.error(apiErrorMessage(err));
                  }
                }}
              >
                Resend verification email
              </Button>
            </div>
          )}
          <SectionBody section={active.id} />
        </div>
      </div>
    </div>
  );
}

function SectionBody({ section }) {
  switch (section) {
    case "account":
      return <AccountSection />;
    case "privacy":
      return <PrivacySection />;
    case "security":
      return <SecuritySection />;
    case "notifications":
      return <NotificationsSection />;
    case "appearance":
      return <AppearanceSection />;
    case "language":
      return <LanguageSection />;
    case "sessions":
      return <SessionsSection />;
    case "blocked":
      return <BlockedSection />;
    default:
      return <AccountSection />;
  }
}

/* ---------------- Account ---------------- */
function AccountSection() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: "", username: "", phone: "", bio: "" });
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        full_name: user.full_name || "",
        username: user.username || "",
        phone: user.phone || "",
        bio: user.bio || "",
      });
      setAvatarPreview(user.avatar);
    }
  }, [user]);

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form };
      if (avatarFile) payload.avatar = avatarFile;
      await settingsService.updateProfile(payload);
      await refreshUser();
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2 className="mb-5 text-xl font-black text-olive-700">Account & profile</h2>
      <div className="card p-5">
        <div className="mb-5 flex items-center gap-4">
          <label className="relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-line bg-mint-100 hover:border-lime-400">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Avatar" className="h-full w-full object-cover" />
            ) : (
              <Avatar name={form.full_name || user?.username} size={80} />
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  if (file.size > 5 * 1024 * 1024) {
                    toast.error("Profile pictures must be smaller than 5 MB.");
                    return;
                  }
                  setAvatarFile(file);
                  setAvatarPreview(URL.createObjectURL(file));
                }
              }}
            />
          </label>
          <div>
            <p className="text-sm font-black text-olive-800">{user?.full_name || user?.username}</p>
            <p className="text-xs text-muted">
              {user?.email} {user?.is_verified ? "· verified ✓" : "· not verified"}
            </p>
            <p className="text-[11px] text-muted">Member since {formatFullTimestamp(user?.date_joined)}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <Input label="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <Input label="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value.slice(0, 280) })} />
        </div>
        <Button onClick={save} loading={saving} className="mt-5">
          Save profile
        </Button>
      </div>
    </div>
  );
}

/* ---------------- Privacy ---------------- */
function PrivacySection() {
  const [settings, setSettings] = useState(null);
  const toast = useToast();

  useEffect(() => {
    settingsService
      .privacy()
      .then(setSettings)
      .catch((err) => toast.error(apiErrorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!settings) return <p className="text-sm text-muted">Loading privacy settings…</p>;

  const rows = [
    { key: "online_status_visibility", label: "Online status", help: "Who can see when you're online." },
    { key: "last_seen_visibility", label: "Last seen", help: "Who can see the time of your last visit." },
    { key: "profile_picture_visibility", label: "Profile picture", help: "Who can see your photo." },
    { key: "story_visibility", label: "Stories (default)", help: "Default audience for new stories." },
  ];

  const update = async (key, value) => {
    setSettings((current) => ({ ...current, [key]: value }));
    try {
      await settingsService.updatePrivacy({ [key]: value });
      toast.success("Privacy setting saved.");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  return (
    <div>
      <h2 className="mb-1 text-xl font-black text-olive-700">Privacy</h2>
      <p className="mb-5 text-sm text-muted">
        These controls restrict what other users can see and do. Blocked users are always excluded —
        manage them in the “Blocked users” section.
      </p>
      <div className="card divide-y divide-line">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-bold text-olive-800">{row.label}</p>
              <p className="text-xs text-muted">{row.help}</p>
            </div>
            <select
              value={settings[row.key]}
              onChange={(e) => update(row.key, e.target.value)}
              className="field-input !w-40"
              aria-label={row.label}
            >
              <option value="everyone">Everyone</option>
              <option value="contacts">My contacts</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 p-4">
          <div>
            <p className="text-sm font-bold text-olive-800">Read receipts</p>
            <p className="text-xs text-muted">Turn off to hide when you've read messages (you also won't see others').</p>
          </div>
          <label className="inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={settings.read_receipts_enabled}
              onChange={(e) => update("read_receipts_enabled", e.target.checked)}
              className="h-5 w-5 rounded border-line accent-lime-500"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Security ---------------- */
function SecuritySection() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [passwords, setPasswords] = useState({ current_password: "", new_password: "", new_password_confirm: "" });
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");

  const changePassword = async () => {
    if (passwords.new_password !== passwords.new_password_confirm) {
      toast.error("New passwords do not match.");
      return;
    }
    if (passwords.new_password.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    setSaving(true);
    try {
      await authService.changePassword(passwords);
      toast.success("Password updated. Other sessions were signed out.");
      setPasswords({ current_password: "", new_password: "", new_password_confirm: "" });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = async () => {
    try {
      await authService.deleteAccount(deletePassword);
      toast.success("Your account has been deleted.");
      await logout();
      navigate("/");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  return (
    <div>
      <h2 className="mb-5 text-xl font-black text-olive-700">Security</h2>

      <div className="card mb-5 p-5">
        <h3 className="mb-4 text-sm font-black text-olive-800">Change password</h3>
        <div className="grid gap-4">
          <Input label="Current password" type="password" value={passwords.current_password} onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })} />
          <Input label="New password" type="password" value={passwords.new_password} onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })} hint="At least 8 characters." />
          <Input label="Confirm new password" type="password" value={passwords.new_password_confirm} onChange={(e) => setPasswords({ ...passwords, new_password_confirm: e.target.value })} />
        </div>
        <Button onClick={changePassword} loading={saving} className="mt-4">
          Update password
        </Button>
      </div>

      <div className="card mb-5 p-5">
        <h3 className="mb-2 text-sm font-black text-olive-800">Session security</h3>
        <p className="text-sm text-muted">
          Signed in as <span className="font-bold text-olive-800">{user?.username}</span>. Sessions are
          HttpOnly cookies protected with CSRF checks. Manage or revoke devices in “Active sessions”.
        </p>
      </div>

      <div className="card border-red-200 p-5">
        <h3 className="mb-2 text-sm font-black text-red-600">Danger zone</h3>
        <p className="mb-3 text-sm text-muted">
          Deleting your account removes your profile and personal data. Conversations you sent keep
          working for others, attributed to a deleted account.
        </p>
        <Button variant="danger" onClick={() => setDeleteOpen(true)}>
          <Trash2 size={15} /> Delete my account
        </Button>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete account permanently?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={deleteAccount}>Delete forever</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-muted">
          This action is irreversible. Enter your password to confirm.
        </p>
        <Input label="Your password" type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
      </Modal>
    </div>
  );
}

/* ---------------- Notifications ---------------- */
function NotificationsSection() {
  const [settings, setSettings] = useState(null);
  const [browserEnabled, setBrowserEnabled] = useState(false);
  const toast = useToast();

  useEffect(() => {
    notificationService
      .settings()
      .then(setSettings)
      .catch(() => {});
    if (typeof Notification !== "undefined") {
      setBrowserEnabled(Notification.permission === "granted");
    }
  }, []);

  if (!settings) return <p className="text-sm text-muted">Loading notification settings…</p>;

  const toggle = async (key, value) => {
    setSettings((current) => ({ ...current, [key]: value }));
    try {
      await notificationService.updateSettings({ [key]: value });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const rows = [
    { key: "request_notifications", label: "Contact requests" },
    { key: "request_notifications", label: "Contact requests" },
    { key: "story_notifications", label: "Story reactions & replies" },
    { key: "mention_notifications", label: "Mentions" },
    { key: "group_notifications", label: "Group invitations" },
  ];

  const enableBrowser = async () => {
    if (typeof Notification === "undefined") {
      toast.error("This browser doesn't support notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    setBrowserEnabled(permission === "granted");
    if (permission === "granted") toast.success("Browser notifications enabled.");
  };

  return (
    <div>
      <h2 className="mb-1 text-xl font-black text-olive-700">Notifications</h2>
      <p className="mb-5 text-sm text-muted">
        Real-time notifications arrive over your live WebSocket connection while ADDA is open.
      </p>
      <div className="card divide-y divide-line">
        {rows.map((row) => (
          <label key={row.key} className="flex cursor-pointer items-center justify-between gap-4 p-4">
            <span className="text-sm font-bold text-olive-800">{row.label}</span>
            <input
              type="checkbox"
              checked={settings[row.key]}
              onChange={(e) => toggle(row.key, e.target.checked)}
              className="h-5 w-5 rounded border-line accent-lime-500"
            />
          </label>
        ))}
        <div className="flex items-center justify-between gap-4 p-4">
          <div>
            <p className="text-sm font-bold text-olive-800">Browser push (in-app sessions)</p>
            <p className="text-xs text-muted">
              {browserEnabled
                ? "Enabled — you'll see desktop notifications even when this tab is in the background."
                : "Show desktop notifications when ADDA is open in the background."}
            </p>
          </div>
          {!browserEnabled && (
            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={enableBrowser}>
              Enable
            </Button>
          )}
          {browserEnabled && <Check size={18} className="text-olive-600" />}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Appearance ---------------- */
function AppearanceSection() {
  const [textSize, setTextSize] = useState(() => localStorage.getItem("adda_msg_size") || "md");
  const [density, setDensity] = useState(() => localStorage.getItem("adda_density") || "cozy");

  useEffect(() => {
    localStorage.setItem("adda_msg_size", textSize);
    document.documentElement.setAttribute("data-msg-size", textSize);
  }, [textSize]);

  useEffect(() => {
    localStorage.setItem("adda_density", density);
  }, [density]);

  return (
    <div>
      <h2 className="mb-1 text-xl font-black text-olive-700">Appearance</h2>
      <p className="mb-5 text-sm text-muted">
        ADDA uses its warm cream theme. Fine-tune message reading on this device.
      </p>
      <div className="card mb-4 p-4">
        <p className="mb-3 text-sm font-bold text-olive-800">Message text size</p>
        <div className="flex gap-2">
          {[
            { id: "sm", label: "Small" },
            { id: "md", label: "Medium" },
            { id: "lg", label: "Large" },
          ].map((option) => (
            <button
              key={option.id}
              onClick={() => setTextSize(option.id)}
              className={`flex-1 rounded-xl px-3 py-2 text-sm font-bold transition ${
                textSize === option.id ? "bg-lime-500 text-white" : "bg-mint-100 text-muted"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="card p-4">
        <p className="mb-3 text-sm font-bold text-olive-800">Chat density</p>
        <div className="flex gap-2">
          {[
            { id: "cozy", label: "Cozy" },
            { id: "compact", label: "Compact" },
          ].map((option) => (
            <button
              key={option.id}
              onClick={() => setDensity(option.id)}
              className={`flex-1 rounded-xl px-3 py-2 text-sm font-bold transition ${
                density === option.id ? "bg-lime-500 text-white" : "bg-mint-100 text-muted"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Language ---------------- */
function LanguageSection() {
  return (
    <div>
      <h2 className="mb-1 text-xl font-black text-olive-700">Language</h2>
      <p className="mb-5 text-sm text-muted">Interface language for ADDA on this device.</p>
      <div className="card p-4">
        <select defaultValue="en" className="field-input !w-60" aria-label="Interface language">
          <option value="en">English</option>
        </select>
        <p className="mt-3 text-xs text-muted">
          Additional translations are planned. Version 1 ships with English only — this keeps the
          interface honest instead of machine-translated.
        </p>
      </div>
    </div>
  );
}

/* ---------------- Sessions ---------------- */
function SessionsSection() {
  const [sessions, setSessions] = useState(null);
  const toast = useToast();

  const load = () =>
    authService
      .sessions()
      .then(setSessions)
      .catch(() => setSessions([]));

  useEffect(() => {
    load();
  }, []);

  if (!sessions) return <p className="text-sm text-muted">Loading sessions…</p>;

  return (
    <div>
      <h2 className="mb-1 text-xl font-black text-olive-700">Active sessions</h2>
      <p className="mb-5 text-sm text-muted">Devices currently signed in to your account.</p>
      <div className="card divide-y divide-line">
        {sessions.map((session) => (
          <div key={session.id} className="flex items-center gap-3 p-4">
            <Monitor size={18} className="text-muted" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-olive-800">
                {session.device}
                {session.is_current && <span className="ml-2 rounded-full bg-olive-100 px-2 py-0.5 text-[10px] font-black text-olive-700">THIS DEVICE</span>}
              </p>
              <p className="text-xs text-muted">
                {session.ip_address || "unknown IP"} · last active {formatFullTimestamp(session.last_activity)}
              </p>
            </div>
            {!session.is_current && (
              <Button
                variant="ghost"
                className="px-3 py-1.5 text-xs"
                onClick={async () => {
                  try {
                    await authService.revokeSession(session.session_key);
                    toast.success("Session signed out.");
                    load();
                  } catch (err) {
                    toast.error(apiErrorMessage(err));
                  }
                }}
              >
                Sign out
              </Button>
            )}
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        className="mt-4"
        onClick={async () => {
          try {
            await authService.logoutAll();
            toast.success("Signed out from all other devices.");
            load();
          } catch (err) {
            toast.error(apiErrorMessage(err));
          }
        }}
      >
        Sign out everywhere else
      </Button>
    </div>
  );
}

/* ---------------- Blocked ---------------- */
function BlockedSection() {
  const [blocked, setBlocked] = useState(null);
  const toast = useToast();

  const load = () =>
    settingsService &&
    import("../../services/api.js").then(({ contactService }) =>
      contactService
        .blocked()
        .then(setBlocked)
        .catch(() => setBlocked([]))
    );

  useEffect(() => {
    load();
  }, []);

  if (!blocked) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div>
      <h2 className="mb-1 text-xl font-black text-olive-700">Blocked users</h2>
      <p className="mb-5 text-sm text-muted">
        Blocked users can't message you, call you, see your profile, or find you in search.
      </p>
      <div className="card divide-y divide-line">
        {blocked.length === 0 && <p className="p-6 text-center text-sm text-muted">You haven't blocked anyone.</p>}
        {blocked.map((entry) => (
          <div key={entry.id} className="flex items-center gap-3 p-4">
            <Avatar user={entry.user} size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-olive-800">{entry.user.full_name || entry.user.username}</p>
              <p className="text-xs text-muted">@{entry.user.username}</p>
            </div>
            <Button
              variant="ghost"
              className="px-3 py-1.5 text-xs"
              onClick={async () => {
                try {
                  const { contactService } = await import("../../services/api.js");
                  await contactService.unblock(entry.user.username);
                  toast.success(`@${entry.user.username} unblocked.`);
                  load();
                } catch (err) {
                  toast.error(apiErrorMessage(err));
                }
                }}
            >
              Unblock
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
