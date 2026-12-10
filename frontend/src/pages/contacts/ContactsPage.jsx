import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessageCircle, Search, UserPlus, Users, Ban, UserCheck, UserMinus } from "lucide-react";
import { conversationService } from "../../services/conversations.js";
import { contactService } from "../../services/api.js";
import Avatar from "../../components/common/Avatar.jsx";
import Button from "../../components/common/Button.jsx";
import EmptyState, { Skeleton } from "../../components/common/EmptyState.jsx";
import { useDebounce } from "../../hooks/index.js";
import { apiErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { useConversations } from "../../context/ConversationsContext.jsx";
import { useSocket } from "../../context/SocketContext.jsx";

const TABS = [
  { id: "contacts", label: "Peers", icon: Users },
  { id: "requests", label: "Requests", icon: UserCheck },
  { id: "discover", label: "Discover", icon: Search },
];

export default function ContactsPage() {
  const [tab, setTab] = useState("contacts");
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="border-b border-line bg-mint-100 px-4 py-3">
        <h1 className="text-lg font-black text-olive-700">Peers & Contacts</h1>
        <div className="mt-3 flex gap-1.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                tab === id ? "bg-lime-500 text-white shadow-soft" : "bg-surface text-muted hover:text-olive-700"
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "contacts" && <ContactsTab onSwitchTab={setTab} />}
      {tab === "requests" && <RequestsTab onAccepted={() => setTab("contacts")} />}
      {tab === "discover" && <DiscoverTab />}
    </div>
  );
}

function ContactsTab({ onSwitchTab }) {
  const [contacts, setContacts] = useState(null);
  const { presence } = useSocket();
  const toast = useToast();
  const navigate = useNavigate();
  const { addOrUpdateConversation } = useConversations();

  useEffect(() => {
    contactService
      .list()
      .then((data) => setContacts(Array.isArray(data) ? data : data?.results || []))
      .catch(() => setContacts([]));
  }, []);

  const message = async (contact) => {
    try {
      const conversation = await conversationService.startDirect(contact.contact.username);
      addOrUpdateConversation(conversation);
      navigate(`/app/chat/${conversation.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not open the chat."));
    }
  };

  const remove = async (contact) => {
    try {
      await contactService.remove(contact.id);
      setContacts((current) => current.filter((c) => c.id !== contact.id));
      toast.success(`${contact.contact.full_name || contact.contact.username} removed from peers.`);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  if (!contacts) {
    return (
      <div className="space-y-3 p-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    );
  }

  if (contacts.length === 0) {
    return (
      <EmptyState
        icon={<UserPlus size={26} />}
        title="No peers yet"
        description="Use the Discover tab to search for people and send a peer request."
        action={
          <Button variant="primary" onClick={() => onSwitchTab("discover")}>
            <Search size={15} /> Find Peers
          </Button>
        }
      />
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      {contacts.map((contact) => {
        const online = Boolean(presence[contact.contact.id]?.is_online);
        return (
          <div key={contact.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
            <Avatar user={contact.contact} size={44} showOnlineDot isOnline={online} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-olive-800">
                {contact.contact.full_name || contact.contact.username}
              </p>
              <p className="truncate text-xs text-muted">
                @{contact.contact.username} · {online ? "Active now" : "Offline"}
              </p>
            </div>
            <Button variant="primary" className="px-3 py-1.5 text-xs" onClick={() => message(contact)}>
              <MessageCircle size={14} /> Chat
            </Button>
            <button
              type="button"
              onClick={() => remove(contact)}
              className="rounded-xl p-2 text-muted hover:bg-red-50 hover:text-red-600"
              aria-label={`Remove ${contact.contact.username} from peers`}
              title="Remove peer"
            >
              <UserMinus size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function RequestsTab({ onAccepted }) {
  const [requests, setRequests] = useState(null);
  const toast = useToast();

  const load = () =>
    contactService
      .requests()
      .then((data) =>
        setRequests({
          incoming: data?.incoming || [],
          outgoing: data?.outgoing || [],
          accepted: data?.accepted || [],
        })
      )
      .catch(() => setRequests({ incoming: [], outgoing: [], accepted: [] }));

  useEffect(() => {
    load();
  }, []);

  const respond = async (requestId, action) => {
    try {
      await contactService.respond(requestId, action);
      if (action === "accept") {
        toast.success("Peer request accepted! You are now peers.");
        await load();
        onAccepted?.();
      } else {
        toast.success("Peer request rejected.");
        load();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  if (!requests) return <div className="p-6 text-sm text-muted">Loading…</div>;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <h2 className="mb-3 text-xs font-black uppercase tracking-widest text-muted">
        Incoming Peer Requests ({requests.incoming.length})
      </h2>
      {requests.incoming.length === 0 && <p className="mb-6 text-sm text-muted">No incoming peer requests.</p>}
      {requests.incoming.map((request) => (
        <div key={request.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <Avatar user={request.from_user} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-olive-800">
              {request.from_user.full_name || request.from_user.username}
            </p>
            <p className="truncate text-xs text-muted">@{request.from_user.username}</p>
          </div>
          <Button variant="primary" className="px-3 py-1.5 text-xs" onClick={() => respond(request.id, "accept")}>
            Accept Peer
          </Button>
          <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => respond(request.id, "reject")}>
            Reject
          </Button>
        </div>
      ))}

      <h2 className="mb-3 mt-6 text-xs font-black uppercase tracking-widest text-muted">
        Sent Peer Requests ({requests.outgoing.length})
      </h2>
      {requests.outgoing.length === 0 && <p className="text-sm text-muted">No pending peer requests sent.</p>}
      {requests.outgoing.map((request) => (
        <div key={request.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <Avatar user={request.to_user} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-olive-800">
              {request.to_user.full_name || request.to_user.username}
            </p>
            <p className="text-xs text-muted">Pending since {new Date(request.created_at).toLocaleDateString()}</p>
          </div>
          <span className="rounded-full bg-sand px-3 py-1 text-xs font-semibold text-muted">Pending</span>
        </div>
      ))}
    </div>
  );
}

function DiscoverTab() {
  const [query, setQuery] = useState("");
  const debounced = useDebounce(query, 350);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const q = debounced.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    let active = true;
    setLoading(true);
    contactService
      .search(q)
      .then((data) => active && setResults(data))
      .catch((err) => active && toast.error(apiErrorMessage(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const act = async (result, action) => {
    try {
      if (action === "request") {
        await contactService.sendRequest(result.username);
        toast.success(`Peer request sent to @${result.username}.`);
      } else if (action === "accept") {
        const reqs = await contactService.requests();
        const incomingMatch = (reqs?.incoming || []).find(
          (r) => r.from_user?.username === result.username || r.from_user?.id === result.id
        );
        if (incomingMatch) {
          await contactService.respond(incomingMatch.id, "accept");
          toast.success(`You and @${result.username} are now peers!`);
        }
      } else if (action === "block") {
        await contactService.block(result.username);
        toast.success(`@${result.username} blocked.`);
      } else if (action === "unblock") {
        await contactService.unblock(result.username);
        toast.success(`@${result.username} unblocked.`);
      }
      const refreshed = await contactService.search(debounced.trim());
      setResults(refreshed);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, username, or exact email"
          className="field-input pl-9"
          aria-label="Search for people"
        />
      </div>

      {loading && <p className="text-sm text-muted">Searching…</p>}
      {!loading && debounced.trim().length < 2 && (
        <EmptyState
          icon={<Search size={26} />}
          title="Find peers on ADDA"
          description="Search by name, username, or exact email address and send a peer request."
        />
      )}
      {!loading && debounced.trim().length >= 2 && results.length === 0 && (
        <p className="text-sm text-muted">No users found for “{debounced}”.</p>
      )}

      {results.map((result) => (
        <div key={result.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <Avatar name={result.full_name} src={result.avatar} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-olive-800">
              {result.full_name || result.username} {result.is_verified && "✓"}
            </p>
            <p className="truncate text-xs text-muted">@{result.username}</p>
          </div>
          {result.is_blocked ? (
            <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => act(result, "unblock")}>
              Unblock
            </Button>
          ) : result.is_contact ? (
            <span className="rounded-full bg-mint-200 px-3 py-1 text-xs font-bold text-olive-800">Peer ✓</span>
          ) : result.request_sent ? (
            <span className="rounded-full bg-sand px-3 py-1 text-xs font-semibold text-muted">Request sent</span>
          ) : result.request_received ? (
            <Button variant="primary" className="px-3 py-1.5 text-xs" onClick={() => act(result, "accept")}>
              Accept Peer
            </Button>
          ) : (
            <Button variant="primary" className="px-3 py-1.5 text-xs" onClick={() => act(result, "request")}>
              <UserPlus size={14} /> Add Peer
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

export { Ban };