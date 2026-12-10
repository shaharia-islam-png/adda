import { useEffect, useState } from "react";
import Modal from "../common/Modal.jsx";
import Avatar from "../common/Avatar.jsx";
import Button from "../common/Button.jsx";
import { useConversations } from "../../context/ConversationsContext.jsx";
import { messageService } from "../../services/conversations.js";
import { useToast } from "../../context/ToastContext.jsx";
import { apiErrorMessage } from "../../api/client.js";

export default function ForwardModal({ message, open, onClose }) {
  const { conversations } = useConversations();
  const [selected, setSelected] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (open) setSelected([]);
  }, [open]);

  if (!open || !message) return null;

  const toggle = (id) =>
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  const submit = async () => {
    if (!selected.length) return;
    setSubmitting(true);
    try {
      const result = await messageService.forward(message.id, selected);
      toast.success(result.detail || "Message forwarded.");
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not forward the message."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Forward message"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} loading={submitting} disabled={!selected.length}>
            Forward to {selected.length || ""} chat{selected.length === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <div className="max-h-72 space-y-1 overflow-y-auto">
        {conversations.length === 0 && <p className="py-4 text-center text-sm text-muted">No conversations yet.</p>}
        {conversations.map((conversation) => (
          <label
            key={conversation.id}
            className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-sand"
          >
            <input
              type="checkbox"
              checked={selected.includes(conversation.id)}
              onChange={() => toggle(conversation.id)}
              className="h-4 w-4 rounded border-line accent-lime-500"
            />
            <Avatar name={conversation.title} src={conversation.avatar} size={38} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-olive-800">{conversation.title}</p>
              <p className="text-xs text-muted">{conversation.is_group ? "Group" : conversation.other_user?.username ? `@${conversation.other_user.username}` : "Chat"}</p>
            </div>
          </label>
        ))}
      </div>
    </Modal>
  );
}
