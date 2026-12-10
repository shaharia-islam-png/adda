import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import ConversationList from "../../components/chat/ConversationList.jsx";
import EmptyState from "../../components/common/EmptyState.jsx";
import { MessageCircle } from "lucide-react";

/** Default landing inside the app: conversation list (desktop shows hint panel). */
export default function DashboardPage() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "ADDA — Chats";
  }, []);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-h-0 w-full flex-col md:w-[340px] md:shrink-0 lg:w-[380px]">
        <ConversationList className="w-full flex-1" />
      </div>
      <div className="hidden min-h-0 flex-1 md:block">
        <EmptyState
          icon={<MessageCircle size={30} />}
          title="Connect Beyond Words"
          description="Pick up a conversation on the left, share a story, or search for someone new."
          action={
            <button onClick={() => navigate("/app/stories")} className="btn-primary">
              Explore stories
            </button>
          }
        />
      </div>
    </div>
  );
}
