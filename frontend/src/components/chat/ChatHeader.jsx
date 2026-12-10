import { useEffect, useState } from "react";
import { Phone, UserCheck, UserPlus, Users, Video, X } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import Avatar from "../common/Avatar.jsx";
import { useCall } from "../../context/CallContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { contactService, storyService } from "../../services/api.js";
import { apiErrorMessage } from "../../api/client.js";
import { formatFullTimestamp } from "../../constants/index.js";

function UserDetailModal({ peer, isPeer, onPeerUpdated, onClose }) {
  const [peerStatus, setPeerStatus] = useState(
    isPeer ? "peer" : peer?.request_sent ? "sent" : peer?.request_received ? "received" : "none"
  );
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    setPeerStatus(isPeer ? "peer" : peer?.request_sent ? "sent" : peer?.request_received ? "received" : "none");
  }, [peer, isPeer]);

  if (!peer) return null;

  const displayName = peer.full_name || peer.name || peer.username || "User";
  const statusText = peer.is_online
    ? "Online"
    : peer.last_seen
    ? `Last seen ${formatFullTimestamp(peer.last_seen)}`
    : "Offline";

  const handleAddPeer = async () => {
    if (!peer.username || loading) return;
    setLoading(true);
    try {
      await contactService.sendRequest(peer.username);
      setPeerStatus("sent");
      toast.success(`Peer request sent to @${peer.username}.`);
      onPeerUpdated?.();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send peer request."));
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptPeer = async () => {
    if (!peer.username || loading) return;
    setLoading(true);
    try {
      const reqs = await contactService.requests();
      const match = (reqs?.incoming || []).find(
        (r) => r.from_user?.username === peer.username || r.from_user?.id === peer.id
      );
      if (match) {
        await contactService.respond(match.id, "accept");
        setPeerStatus("peer");
        toast.success(`You and @${peer.username} are now peers! 🫂`);
        onPeerUpdated?.();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not accept peer request."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-olive-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h3 className="text-base font-bold">User Details</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-muted transition hover:bg-sand hover:text-olive-800"
            aria-label="Close user details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <Avatar
            user={peer}
            name={displayName}
            src={peer.avatar ?? peer.avatar_url}
            size={84}
            showOnlineDot
            isOnline={peer.is_online}
          />
          <h4 className="mt-3 flex items-center gap-1.5 text-lg font-bold text-olive-800">
            <span>{displayName}</span>
            {peerStatus === "peer" && <span title="Peer">🫂</span>}
          </h4>
          <p className="mt-0.5 text-xs font-medium text-muted">{statusText}</p>

          {peer.username && (
            <div className="mt-3">
              {peerStatus === "peer" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-mint-200 px-3.5 py-1.5 text-xs font-bold text-olive-800">
                  <UserCheck size={14} /> Peer 🫂
                </span>
              ) : peerStatus === "sent" ? (
                <span className="inline-flex items-center rounded-full bg-sand px-3.5 py-1.5 text-xs font-semibold text-muted">
                  Peer request sent
                </span>
              ) : peerStatus === "received" ? (
                <button
                  type="button"
                  onClick={handleAcceptPeer}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-lime-500 px-4 py-2 text-xs font-bold text-white shadow-soft transition hover:opacity-95 disabled:opacity-60"
                >
                  <UserCheck size={14} /> {loading ? "Accepting…" : "Accept Peer"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAddPeer}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-lime-500 px-4 py-2 text-xs font-bold text-white shadow-soft transition hover:opacity-95 disabled:opacity-60"
                >
                  <UserPlus size={14} /> {loading ? "Sending…" : "Add Peer"}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 space-y-2.5 rounded-2xl border border-line bg-paper p-3.5 text-xs">
          {peer.username && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Username</span>
              <span className="font-semibold text-olive-800">@{peer.username}</span>
            </div>
          )}
          {peer.email && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Email</span>
              <span className="truncate font-semibold text-olive-800">{peer.email}</span>
            </div>
          )}
          {peer.bio && (
            <div className="pt-1">
              <span className="block text-muted">Bio</span>
              <p className="mt-1 text-olive-800">{peer.bio}</p>
            </div>
          )}
          {!peer.username && !peer.email && !peer.bio && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Status</span>
              <span className="font-semibold text-olive-800">{statusText}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChatHeader({ conversation, typing }) {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { startCall } = useCall();
  const toast = useToast();
  const [showUserDetail, setShowUserDetail] = useState(false);
  const [isPeer, setIsPeer] = useState(false);
  const [hasUnseenStory, setHasUnseenStory] = useState(false);

  const peer = conversation?.other_user;
  const isGroup = conversation?.is_group;

  const refreshPeerAndStory = async () => {
    if (!peer || isGroup) return;
    try {
      const contacts = await contactService.list();
      const list = Array.isArray(contacts) ? contacts : contacts?.results || [];
      const found = list.some(
        (c) => c.contact?.id === peer.id || (peer.username && c.contact?.username === peer.username)
      );
      setIsPeer(found);
    } catch {
      setIsPeer(false);
    }

    try {
      const feed = await storyService.feed();
      const items = Array.isArray(feed) ? feed : feed?.results || [];
      const entry = items.find((item) => item.user?.id === peer.id);
      setHasUnseenStory(Boolean(entry && !entry.all_viewed));
    } catch {
      setHasUnseenStory(false);
    }
  };

  useEffect(() => {
    refreshPeerAndStory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peer?.id, isGroup]);

  if (!conversation) return null;
  const typingNames = Object.values(typing || {});

  const call = async (callType) => {
    const result = await startCall(peer, conversationId, callType);
    if (!result.ok) toast.error(result.error);
  };

  const handleProfileClick = () => {
    if (isGroup) {
      navigate(`/app/groups?open=${conversationId}`);
      return;
    }
    if (!isGroup && hasUnseenStory && peer?.id) {
      navigate(`/app/stories?user=${peer.id}`);
      return;
    }
    if (peer) {
      setShowUserDetail(true);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2.5 sm:gap-3 md:px-5">
        <button
          type="button"
          onClick={() => navigate("/app/chat")}
          className="shrink-0 rounded-xl p-2 text-muted hover:bg-sand md:hidden"
          aria-label="Back to chats"
        >
          ←
        </button>

        <button
          type="button"
          onClick={handleProfileClick}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 text-left transition hover:bg-sand/60 sm:gap-3"
          title={
            isGroup
              ? "Open group info"
              : hasUnseenStory
              ? "View story"
              : "View user details"
          }
        >
          <span
            className={`inline-flex shrink-0 items-center justify-center rounded-full ${
              !isGroup && hasUnseenStory ? "ring-[2.5px] ring-[#3a390a] ring-offset-2 ring-offset-surface" : ""
            }`}
          >
            <Avatar
              user={peer}
              name={conversation.title}
              src={conversation.avatar}
              size={40}
              showOnlineDot={!isGroup}
              isOnline={peer?.is_online}
            />
          </span>

          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-bold text-olive-800">
              {isGroup && <Users size={14} className="shrink-0 text-lime-500" />}
              <span className="truncate">{conversation.title}</span>
              {!isGroup && isPeer && (
                <span className="shrink-0 text-sm" title="Peer">
                  🫂
                </span>
              )}
            </p>
            <p className="truncate text-xs text-muted">
              {typingNames.length > 0 ? (
                <span className="font-semibold text-olive-700">
                  {typingNames.slice(0, 2).join(", ")} {typingNames.length === 1 ? "is" : "are"} typing…
                </span>
              ) : isGroup ? (
                `${conversation.member_count} members · ${conversation.member_count}`
              ) : peer?.is_online ? (
                <span className="font-semibold text-olive-700">Online</span>
              ) : peer?.last_seen ? (
                `Last seen ${formatFullTimestamp(peer.last_seen)}`
              ) : (
                ""
              )}
            </p>
          </div>
        </button>

        {!isGroup && peer && (
          <div className="flex shrink-0 flex-nowrap items-center gap-1">
            <button
              type="button"
              onClick={() => call("audio")}
              className="shrink-0 rounded-xl p-2 text-muted transition hover:bg-sand hover:text-olive-800"
              aria-label="Start voice call"
              title="Voice call"
            >
              <Phone size={18} />
            </button>
            <button
              type="button"
              onClick={() => call("video")}
              className="shrink-0 rounded-xl p-2 text-muted transition hover:bg-sand hover:text-olive-800"
              aria-label="Start video call"
              title="Video call"
            >
              <Video size={19} />
            </button>
          </div>
        )}

        {conversation.disappearing_duration ? (
          <span
            className="hidden shrink-0 rounded-full bg-mint-200 px-3 py-1 text-[10px] font-bold text-olive-700 sm:inline"
            title="Disappearing messages are on"
          >
            ⏳ Disappearing:{" "}
            {conversation.disappearing_duration >= 3600
              ? `${Math.round(conversation.disappearing_duration / 3600)}h`
              : `${conversation.disappearing_duration}s`}
          </span>
        ) : null}
      </div>

      {!isGroup && showUserDetail && (
        <UserDetailModal
          peer={peer}
          isPeer={isPeer}
          onPeerUpdated={refreshPeerAndStory}
          onClose={() => setShowUserDetail(false)}
        />
      )}
    </>
  );
}