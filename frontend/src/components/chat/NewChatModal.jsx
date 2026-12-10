import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { UserSearch } from "lucide-react";
import Modal from "../common/Modal.jsx";
import Button from "../common/Button.jsx";
import Avatar from "../common/Avatar.jsx";
import { contactService } from "../../services/api.js";
import { conversationService } from "../../services/conversations.js";
import { useConversations } from "../../context/ConversationsContext.jsx";
import { useDebounce } from "../../hooks/index.js";
import { apiErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";

/** Search by username / exact email and open a direct conversation. */
export default function NewChatModal({ open, onClose }) {
  const [query, setQuery] = useState("");
  const debounced = useDebounce(query, 350);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [starting, setStarting] = useState(null);
  const [error, setError] = useState("");
  const { addOrUpdateConversation, refresh } = useConversations();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const q = debounced.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    let active = true;
    setSearching(true);
    setError("");
    contactService
      .search(q)
      .then((data) => active && setResults(data))
      .catch((err) => active && setError(apiErrorMessage(err)))
      .finally(() => active && setSearching(false));
    return () => {
      active = false;
    };
  }, [debounced, open]);

  const start = async (result) => {
    setStarting(result.id);
    try {
      const conversation = await conversationService.startDirect(result.username);
      addOrUpdateConversation(conversation);
      refresh();
      onClose();
      setQuery("");
      navigate(`/app/chat/${conversation.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not start the conversation."));
    } finally {
      setStarting(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Start a conversation" size="md">
      <div className="relative mb-3">
        <UserSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by username or exact email"
          className="field-input pl-9"
          aria-label="Search users"
        />
      </div>
      {error && <p className="field-error mb-2">{error}</p>}
      <div className="max-h-72 space-y-1 overflow-y-auto">
        {searching && <p className="py-4 text-center text-sm text-muted">Searching…</p>}
        {!searching && results.length === 0 && debounced.trim().length >= 2 && (
          <p className="py-4 text-center text-sm text-muted">No users found for “{debounced}”.</p>
        )}
        {!searching && debounced.trim().length < 2 && (
          <p className="py-4 text-center text-sm text-muted">
            Type at least 2 characters — search by username, or an exact email address.
          </p>
        )}
        {results.map((result) => (
          <div key={result.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-sand">
            <Avatar name={result.full_name} src={result.avatar} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-olive-800">
                {result.full_name || result.username}
                {result.is_verified && <span title="Verified"> ✓</span>}
              </p>
              <p className="truncate text-xs text-muted">@{result.username}</p>
            </div>
            {result.is_contact || result.is_blocked ? (
              <span className="text-xs font-semibold text-muted">{result.is_contact ? "Contact" : "Blocked"}</span>
            ) : (
              <Button
                variant="primary"
                className="px-3 py-1.5 text-xs"
                loading={starting === result.id}
                disabled={result.request_sent}
                onClick={() => start(result)}
              >
                {result.request_sent ? "Request pending" : "Message"}
              </Button>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}
