import { useConversations } from "../../context/ConversationsContext.jsx";
import ConversationList from "../../components/chat/ConversationList.jsx";
import ChatWindow from "../../components/chat/ChatWindow.jsx";
import EmptyState from "../../components/common/EmptyState.jsx";
import { MessageCircle } from "lucide-react";
import { useParams } from "react-router-dom";

/**
 * Chat page: conversation list + chat window.
 * Desktop: list always visible, window beside it.
 * Mobile: list OR window (route decides), never horizontal overflow.
 */
export default function ChatPage() {
  const { conversationId } = useParams();
  const { conversations } = useConversations();
  const conversation = conversations.find((c) => c.id === conversationId);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Conversation list — hidden on mobile when a chat is open */}
      <div className={`min-h-0 w-full flex-col md:flex md:w-[340px] md:shrink-0 lg:w-[380px] ${conversationId ? "hidden" : "flex"}`}>
        <ConversationList className="w-full flex-1" />
      </div>

      {/* Chat window — full screen on mobile, panel on desktop */}
      <div className={`min-h-0 min-w-0 flex-1 flex-col ${conversationId ? "flex" : "hidden md:flex"}`}>
        {conversation ? (
          <ChatWindow key={conversationId} conversation={conversation} />
        ) : conversationId ? (
          <EmptyState
            icon={<MessageCircle size={28} />}
            title="Conversation unavailable"
            description="This conversation doesn't exist or you don't have access to it."
          />
        ) : (
          <EmptyState
            icon={<MessageCircle size={28} />}
            title="Welcome to ADDA 💬"
            description="Select a conversation to start chatting, or create a new one with the + button."
          />
        )}
      </div>
    </div>
  );
}
