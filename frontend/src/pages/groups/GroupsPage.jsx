import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Camera,
  Crown,
  Link2,
  LogOut,
  MessageCircle,
  Pencil,
  Trash2,
  UserPlus,
  Users,
  X,
  Shield,
  ShieldOff,
} from "lucide-react";
import { groupService, contactService } from "../../services/api.js";
import { conversationService } from "../../services/conversations.js";
import Avatar from "../../components/common/Avatar.jsx";
import Button from "../../components/common/Button.jsx";
import Modal from "../../components/common/Modal.jsx";
import Input from "../../components/common/Input.jsx";
import EmptyState, { Skeleton } from "../../components/common/EmptyState.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useConversations } from "../../context/ConversationsContext.jsx";
import { apiErrorMessage } from "../../api/client.js";

function normalizeSearchUsers(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.users)) return data.users;
  return [];
}

export default function GroupsPage() {
  const [groups, setGroups] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [openInfoId, setOpenInfoId] = useState(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { addOrUpdateConversation } = useConversations();

  const load = () =>
    groupService
      .list()
      .then((data) => setGroups(Array.isArray(data) ? data : data?.results || []))
      .catch(() => setGroups([]));

  useEffect(() => {
    load();
    // Invite links: /join/<code> lands here — auto-join then open the chat.
    const path = window.location.pathname;
    const code = path.startsWith("/join/") ? path.split("/join/")[1] : null;
    if (code) {
      groupService
        .joinByCode(code)
        .then((conversation) => {
          toast.success("You joined the group!");
          addOrUpdateConversation(conversation);
          navigate(`/app/chat/${conversation.id}`);
        })
        .catch((err) => toast.error(apiErrorMessage(err, "Invalid or expired invite link.")));
    } else if (params.get("open")) {
      setOpenInfoId(params.get("open"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openChat = async (group) => {
    try {
      await conversationService.startDirect(group.other_user?.username || "").catch(() => null);
    } catch {
      /* direct open not needed for groups */
    }
    navigate(`/app/chat/${group.id}`);
  };

  if (!groups) {
    return (
      <div className="space-y-3 p-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line bg-mint-100 px-4 py-3">
        <h1 className="text-lg font-black text-olive-700">Groups</h1>
        <Button onClick={() => setCreateOpen(true)} className="px-3 py-2 text-xs">
          <UserPlus size={15} /> New group
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {groups.length === 0 ? (
          <EmptyState
            icon={<Users size={28} />}
            title="No groups yet"
            description="Create a group for your team, family or weekend plans — or join one with an invite link."
            action={<Button onClick={() => setCreateOpen(true)}>Create your first group</Button>}
          />
        ) : (
          groups.map((group) => (
            <div key={group.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <Avatar name={group.title} src={group.avatar} size={44} />
              <button onClick={() => openChat(group)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-bold text-olive-800">{group.title}</p>
                <p className="truncate text-xs text-muted">
                  {group.member_count} members ·{" "}
                  {group.description ||
                    (group.my_role === "owner"
                      ? "You are the owner"
                      : group.my_role === "admin"
                      ? "You are an admin"
                      : "Member")}
                </p>
              </button>
              <Button variant="primary" className="px-3 py-1.5 text-xs" onClick={() => openChat(group)}>
                <MessageCircle size={14} /> Open
              </Button>
              <button
                onClick={() => setOpenInfoId(group.id)}
                className="rounded-xl p-2 text-muted hover:bg-sand hover:text-olive-700"
                aria-label={`Manage ${group.title}`}
                title="Group info & settings"
              >
                <Pencil size={16} />
              </button>
            </div>
          ))
        )}
      </div>

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(g) => {
          setGroups((c) => [g, ...(c || [])]);
        }}
      />
      {openInfoId && (
        <GroupInfoPanel
          conversationId={openInfoId}
          onClose={() => setOpenInfoId(null)}
          onChanged={load}
          onDeleted={() => {
            setOpenInfoId(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function CreateGroupModal({ open, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberUsernames, setMemberUsernames] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [contacts, setContacts] = useState([]);
  const [searchedUsers, setSearchedUsers] = useState([]);
  const [searching, setSearching] = useState(false);
  const [avatar, setAvatar] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      contactService
        .list()
        .then((data) => setContacts(Array.isArray(data) ? data : data?.results || []))
        .catch(() => setContacts([]));
    } else {
      setName("");
      setDescription("");
      setMemberUsernames([]);
      setSearchQuery("");
      setSearchedUsers([]);
      setAvatar(null);
      setAvatarPreview(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const q = searchQuery.trim();
    if (!q) {
      setSearchedUsers([]);
      setSearching(false);
      return undefined;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      contactService
        .search(q)
        .then((data) => {
          if (!active) return;
          setSearchedUsers(normalizeSearchUsers(data));
        })
        .catch(() => {
          if (active) setSearchedUsers([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, searchQuery]);

  const candidateUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const contactUsers = contacts.map((c) => c.contact).filter(Boolean);

    if (!q) {
      return contactUsers.filter((u) => u.username && u.username !== user?.username);
    }

    const merged = new Map();
    for (const u of [...searchedUsers, ...contactUsers]) {
      if (!u?.username || u.username === user?.username) continue;
      const fullName = (u.full_name || "").toLowerCase();
      const username = (u.username || "").toLowerCase();
      if (fullName.includes(q) || username.includes(q)) {
        merged.set(u.username, u);
      }
    }
    return Array.from(merged.values());
  }, [contacts, searchedUsers, searchQuery, user?.username]);

  const toggleMember = (username, checked) => {
    setMemberUsernames((current) =>
      checked ? (current.includes(username) ? current : [...current, username]) : current.filter((u) => u !== username)
    );
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatar(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const clearAvatar = () => {
    setAvatar(null);
    setAvatarPreview(null);
  };

  const submit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const group = await groupService.create({
        name: name.trim(),
        description: description.trim(),
        memberUsernames,
        avatar,
      });
      toast.success(`Group “${group.title}” created!`);
      onCreated?.(group);
      onClose();
      navigate(`/app/chat/${group.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not create the group."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a group"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={submitting} disabled={!name.trim()}>
            Create group
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Optional Group Photo */}
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-mint-50 p-3">
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-line bg-surface">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Group preview" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-olive-700">
                <Avatar name={name || "Group"} size={56} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-olive-800">Group photo (optional)</p>
            <p className="text-[11px] text-muted">Choose a photo for your group icon</p>
            <div className="mt-1.5 flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-lime-500 px-3 py-1 text-xs font-bold text-white transition hover:opacity-95">
                <Camera size={13} /> {avatarPreview ? "Change photo" : "Add photo"}
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </label>
              {avatarPreview && (
                <button
                  type="button"
                  onClick={clearAvatar}
                  className="rounded-xl border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-muted hover:text-red-600"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <Input
          label="Group name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Weekend Trip 🏔️"
        />
        <Input
          label="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What's this group about?"
        />
        <div>
          <p className="field-label">Members (search any user or pick from contacts)</p>
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all users by name or @username…"
            className="field-input mb-2"
          />

          {memberUsernames.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {memberUsernames.map((uname) => (
                <span
                  key={uname}
                  className="inline-flex items-center gap-1 rounded-full bg-mint-100 px-2.5 py-1 text-xs font-bold text-olive-800"
                >
                  @{uname}
                  <button
                    type="button"
                    onClick={() => toggleMember(uname, false)}
                    className="rounded-full p-0.5 hover:bg-sand"
                    aria-label={`Remove ${uname}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-line p-1">
            {searching ? (
              <p className="p-3 text-center text-xs text-muted">Searching users…</p>
            ) : candidateUsers.length === 0 ? (
              <p className="p-3 text-center text-xs text-muted">
                {searchQuery.trim() ? "No users found." : "Type a name or @username to search all users."}
              </p>
            ) : (
              candidateUsers.map((candidate) => {
                const isSelected = memberUsernames.includes(candidate.username);
                return (
                  <label
                    key={candidate.id ?? candidate.username}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-mint-100"
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => toggleMember(candidate.username, e.target.checked)}
                      className="h-4 w-4 rounded border-line accent-lime-500"
                    />
                    <Avatar user={candidate} size={30} />
                    <span className="truncate text-sm font-semibold text-olive-800">
                      {candidate.full_name || candidate.username}
                    </span>
                    <span className="text-xs text-muted">@{candidate.username}</span>
                  </label>
                );
              })
            )}
          </div>
          <p className="mt-1.5 text-xs text-muted">{memberUsernames.length} member(s) selected</p>
        </div>
      </div>
    </Modal>
  );
}

function GroupInfoPanel({ conversationId, onClose, onChanged, onDeleted }) {
  const [group, setGroup] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const { user } = useAuth();
  const toast = useToast();
  const { removeConversation } = useConversations();
  const navigate = useNavigate();

  const load = () =>
    groupService
      .detail(conversationId)
      .then((data) => {
        setGroup(data);
        setName(data.title);
        setDescription(data.description || "");
        setAvatarFile(null);
        setAvatarPreview(null);
      })
      .catch((err) => toast.error(apiErrorMessage(err, "Could not load group details.")));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  if (!group) return null;

  const amOwner = group.my_role === "owner";
  const amAdmin = amOwner || group.my_role === "admin";

  const saveInfo = async () => {
    try {
      const payload = { name: name.trim(), description };
      if (avatarFile) payload.avatar = avatarFile;
      await groupService.update(conversationId, payload);
      toast.success("Group updated.");
      load();
      onChanged?.();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const setRole = async (userId, role) => {
    try {
      await groupService.setRole(conversationId, userId, role);
      toast.success(role === "admin" ? "Promoted to admin." : "Demoted to member.");
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const removeMember = async (userId, username, self = false) => {
    try {
      await groupService.removeMember(conversationId, userId);
      if (self) {
        toast.success("You left the group.");
        removeConversation(conversationId);
        onDeleted?.();
        navigate("/app/chat");
      } else {
        toast.success(`${username} removed.`);
        load();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const copyInvite = async () => {
    try {
      const data = await groupService.regenerateInvite(conversationId);
      const url = data.invite_url || `${window.location.origin}/join/${data.invite_code}`;
      setInviteUrl(url);
      await navigator.clipboard?.writeText(url);
      toast.success("New invite link copied to clipboard!");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const deleteGroup = async () => {
    if (!window.confirm(`Delete “${group.title}” permanently? This cannot be undone.`)) return;
    try {
      await groupService.remove(conversationId);
      toast.success("Group deleted.");
      removeConversation(conversationId);
      onDeleted?.();
      navigate("/app/chat");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  return (
    <Modal open onClose={onClose} title="Group info" size="lg">
      <div className="mb-4 flex items-center gap-4">
        <Avatar name={group.title} src={avatarPreview || group.avatar} size={64} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-black text-olive-800">{group.title}</p>
          <p className="text-xs text-muted">
            {group.member_count} members · created by {group.created_by?.full_name || group.created_by?.username || "unknown"}
          </p>
          {amAdmin && (
            <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-mint-50 px-2.5 py-1 text-xs font-bold text-olive-800 hover:border-lime-500">
              <Camera size={13} /> Change group photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setAvatarFile(file);
                    setAvatarPreview(URL.createObjectURL(file));
                  }
                }}
              />
            </label>
          )}
        </div>
      </div>

      {amAdmin && (
        <div className="mb-4 rounded-2xl border border-line bg-mint-50 p-3">
          <Input label="Group name" value={name} onChange={(e) => setName(e.target.value)} className="mb-3" />
          <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="mb-3" />
          <Button onClick={saveInfo} className="px-3 py-1.5 text-xs">
            <Pencil size={13} /> Save changes
          </Button>
        </div>
      )}

      {amAdmin && (
        <div className="mb-4 rounded-2xl border border-line bg-mint-50 p-3">
          <p className="field-label">Invite link</p>
          <Button onClick={copyInvite} variant="secondary" className="px-3 py-1.5 text-xs">
            <Link2 size={14} /> Generate & copy invite link
          </Button>
          {inviteUrl && <p className="mt-2 break-all text-xs text-muted">{inviteUrl}</p>}
        </div>
      )}

      <div className="mb-3 flex items-center justify-between">
        <p className="field-label !mb-0">Members ({group.members?.length || 0})</p>
        {amAdmin && (
          <button onClick={() => setAddOpen(true)} className="flex items-center gap-1 text-xs font-bold text-lime-600 hover:underline">
            <UserPlus size={14} /> Add members
          </button>
        )}
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-line p-1">
        {(group.members || []).map((member) => (
          <div key={member.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-mint-100">
            <Avatar user={member.user} size={34} showOnlineDot isOnline={member.is_online} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-olive-800">
                {member.user.full_name || member.user.username}
                {member.user.id === user?.id && <span className="ml-1 text-[10px] text-muted">(you)</span>}
              </p>
              <p className="text-[10px] text-muted">@{member.user.username}</p>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-muted">
              {member.role === "owner" && <Crown size={11} className="text-lime-500" />}
              {member.role === "admin" && <Shield size={11} />}
              {member.role}
            </span>
            {amOwner && member.role !== "owner" && (
              <button
                onClick={() => setRole(member.user.id, member.role === "admin" ? "member" : "admin")}
                className="rounded-lg p-1.5 text-muted hover:text-lime-600"
                title={member.role === "admin" ? "Demote to member" : "Promote to admin"}
                aria-label={`Change role of ${member.user.username}`}
              >
                {member.role === "admin" ? <ShieldOff size={15} /> : <Shield size={15} />}
              </button>
            )}
            {(amAdmin || member.user.id === user?.id) && member.role !== "owner" && (
              <button
                onClick={() => removeMember(member.user.id, member.user.username, member.user.id === user?.id)}
                className="rounded-lg p-1.5 text-muted hover:text-red-600"
                title={member.user.id === user?.id ? "Leave group" : "Remove from group"}
                aria-label={member.user.id === user?.id ? "Leave group" : `Remove ${member.user.username}`}
              >
                {member.user.id === user?.id ? <LogOut size={15} /> : <X size={15} />}
              </button>
            )}
          </div>
        ))}
      </div>

      {amOwner && (
        <div className="mt-4 border-t border-line pt-3">
          <button
            onClick={deleteGroup}
            className="flex items-center gap-2 text-sm font-bold text-red-600 hover:underline"
          >
            <Trash2 size={15} /> Delete this group
          </button>
        </div>
      )}

      {addOpen && (
        <AddMembersModal
          conversationId={conversationId}
          existing={group.members?.map((m) => m.user.username) || []}
          onClose={() => setAddOpen(false)}
          onAdded={() => {
            setAddOpen(false);
            load();
          }}
        />
      )}
    </Modal>
  );
}

function AddMembersModal({ conversationId, existing, onClose, onAdded }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [adding, setAdding] = useState(null);
  const toast = useToast();

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setResults([]);
      return undefined;
    }
    let active = true;
    contactService
      .search(q)
      .then((data) => active && setResults(normalizeSearchUsers(data)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [query]);

  const add = async (result) => {
    setAdding(result.id);
    try {
      await groupService.addMembers(conversationId, [result.username]);
      toast.success(`@${result.username} added.`);
      onAdded?.();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setAdding(null);
    }
  };

  return (
    <Modal open onClose={onClose} title="Add members" size="md">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or username…"
        className="field-input mb-3"
        autoFocus
      />
      <div className="max-h-60 space-y-1 overflow-y-auto">
        {results.length === 0 && query.trim().length >= 1 && (
          <p className="text-center text-sm text-muted">No users found.</p>
        )}
        {results.map((result) => {
          const already = existing.includes(result.username);
          return (
            <div key={result.id ?? result.username} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-mint-100">
              <Avatar name={result.full_name} src={result.avatar} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-olive-800">{result.full_name || result.username}</p>
                <p className="text-xs text-muted">@{result.username}</p>
              </div>
              {already ? (
                <span className="text-xs font-bold text-olive-700">Member ✓</span>
              ) : (
                <Button className="px-3 py-1.5 text-xs" loading={adding === result.id} onClick={() => add(result)}>
                  Add
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}