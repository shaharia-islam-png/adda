import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthContext.jsx";
import { useSocket } from "./SocketContext.jsx";
import { messageService } from "../services/conversations.js";

const CallContext = createContext(null);

const ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
    ],
  },
];
const RING_TIMEOUT_MS = 45000;
const ENDED_RESET_MS = 2600;

const IDLE = "idle";
const INCOMING = "incoming";
const OUTGOING = "outgoing";
const CONNECTING = "connecting";
const ACTIVE = "active";
const ENDED = "ended";

function newCallId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `call-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function normalizeUser(raw, fallbackId = null, fallbackLabel = "User") {
  if (!raw || typeof raw !== "object") {
    return {
      id: fallbackId,
      name: fallbackLabel,
      avatar: null,
    };
  }
  const cleanName =
    (typeof raw.full_name === "string" && raw.full_name.trim()) ||
    (typeof raw.name === "string" && raw.name.trim()) ||
    (typeof raw.username === "string" && raw.username.trim()) ||
    (typeof raw.email === "string" && raw.email.trim()) ||
    fallbackLabel;

  return {
    ...raw,
    id: raw.id ?? raw.user_id ?? fallbackId,
    name: cleanName,
    avatar: raw.avatar ?? raw.avatar_url ?? null,
  };
}

export function CallProvider({ children }) {
  const { user } = useAuth();
  const { socket } = useSocket();

  const [call, setCall] = useState({
    status: IDLE,
    callType: "video",
    callId: null,
    peer: null,
    message: "",
    startedAt: null,
    muted: false,
    cameraOff: false,
  });
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const pendingOfferRef = useRef(null);
  const connectedAtRef = useRef(null);
  const ringTimerRef = useRef(null);
  const endedTimerRef = useRef(null);
  const conversationIdRef = useRef(null);
  const peerRef = useRef(null);
  const callIdRef = useRef(null);
  const callTypeRef = useRef("video");
  const statusRef = useRef(IDLE);

  const setCallState = useCallback((patch) => {
    setCall((current) => ({ ...current, ...patch }));
  }, []);

  const syncStatus = useCallback((status) => {
    statusRef.current = status;
  }, []);

  const stopRingTimer = useCallback(() => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
  }, []);

  const postCallLog = useCallback((text) => {
    const conversationId = conversationIdRef.current;
    if (!conversationId || !text) return;
    messageService
      .send(conversationId, { type: "text", content: text, client_id: newCallId() })
      .catch(() => {});
  }, []);

  const teardownMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {
        /* already closed */
      }
      pcRef.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    pendingCandidatesRef.current = [];
    pendingOfferRef.current = null;
    connectedAtRef.current = null;
    stopRingTimer();
    if (endedTimerRef.current) {
      clearTimeout(endedTimerRef.current);
      endedTimerRef.current = null;
    }
  }, [stopRingTimer]);

  const finish = useCallback(
    (message) => {
      teardownMedia();
      syncStatus(ENDED);
      setCallState({
        status: ENDED,
        message,
        peer: peerRef.current,
        startedAt: null,
        muted: false,
        cameraOff: false,
      });
      endedTimerRef.current = setTimeout(() => {
        endedTimerRef.current = null;
        statusRef.current = IDLE;
        setCall({
          status: IDLE,
          callType: "video",
          callId: null,
          peer: null,
          message: "",
          startedAt: null,
          muted: false,
          cameraOff: false,
        });
      }, ENDED_RESET_MS);
    },
    [setCallState, syncStatus, teardownMedia]
  );

  const sendSignal = useCallback(
    (kind, extra = {}) => {
      const target = peerRef.current;
      if (!socket || !target) return false;
      const myName =
        (typeof user?.full_name === "string" && user.full_name.trim()) ||
        (typeof user?.name === "string" && user.name.trim()) ||
        (typeof user?.username === "string" && user.username.trim()) ||
        null;
      const myAvatar = user?.avatar ?? user?.avatar_url ?? null;

      return socket.send({
        type: "call:signal",
        kind,
        to_user_id: target.id,
        call_id: callIdRef.current,
        call_type: callTypeRef.current,
        ...(myName ? { from_name: myName } : {}),
        ...(myAvatar ? { from_avatar: myAvatar } : {}),
        ...extra,
      });
    },
    [socket, user]
  );

  const getMedia = useCallback(async (callType) => {
    const constraints =
      callType === "video"
        ? { audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } }
        : { audio: true, video: false };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const buildPeer = useCallback(
    (stream) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.onicecandidate = (event) => {
        if (event.candidate) sendSignal("ice", { ice: event.candidate.toJSON() });
      };
      pc.ontrack = (event) => {
        const incomingStream = event.streams?.[0] || new MediaStream([event.track]);
        setRemoteStream(incomingStream);
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected" && statusRef.current !== ACTIVE) {
          connectedAtRef.current = Date.now();
          syncStatus(ACTIVE);
          setCallState({ status: ACTIVE, startedAt: Date.now() });
          stopRingTimer();
        } else if (pc.connectionState === "failed") {
          postCallLog(`📞 ${callTypeRef.current === "video" ? "Video" : "Audio"} call failed to connect`);
          finish("Connection failed.");
        }
      };
      pcRef.current = pc;
      return pc;
    },
    [finish, postCallLog, sendSignal, setCallState, stopRingTimer, syncStatus]
  );

  const flushCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;
    const buffered = pendingCandidatesRef.current;
    pendingCandidatesRef.current = [];
    for (const candidate of buffered) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        /* stale candidate */
      }
    }
  }, []);

  const startCall = useCallback(
    async (peer, conversationId, callType = "video") => {
      if (statusRef.current !== IDLE) {
        return { ok: false, error: "You are already in a call." };
      }
      if (!peer?.id) return { ok: false, error: "No one to call here." };

      const normalizedPeer = normalizeUser(peer, peer.id, "User");
      peerRef.current = normalizedPeer;
      conversationIdRef.current = conversationId || null;
      callIdRef.current = newCallId();
      callTypeRef.current = callType;
      syncStatus(OUTGOING);
      setCallState({
        status: OUTGOING,
        callType,
        callId: callIdRef.current,
        peer: normalizedPeer,
        message: "Calling…",
        startedAt: null,
        muted: false,
        cameraOff: false,
      });

      try {
        const stream = await getMedia(callType);
        const pc = buildPeer(stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal("offer", { sdp: offer.sdp, conversation_id: conversationId || null });
      } catch {
        finish("Could not access your microphone or camera.");
      }

      stopRingTimer();
      ringTimerRef.current = setTimeout(() => {
        if (statusRef.current === OUTGOING) {
          postCallLog(`📞 Missed ${callTypeRef.current === "video" ? "video" : "audio"} call`);
          sendSignal("cancel");
          finish("No answer.");
        }
      }, RING_TIMEOUT_MS);
      return { ok: true };
    },
    [buildPeer, finish, getMedia, postCallLog, sendSignal, setCallState, stopRingTimer, syncStatus]
  );

  const acceptCall = useCallback(async () => {
    if (statusRef.current !== INCOMING || !pendingOfferRef.current) return;
    stopRingTimer();
    syncStatus(CONNECTING);
    setCallState({ status: CONNECTING, message: "Connecting…" });
    try {
      const stream = await getMedia(callTypeRef.current);
      const pc = buildPeer(stream);
      await pc.setRemoteDescription({ type: "offer", sdp: pendingOfferRef.current });
      pendingOfferRef.current = null;
      await flushCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal("answer", { sdp: answer.sdp });
    } catch {
      sendSignal("decline", { reason: "media-error" });
      finish("Could not access your microphone or camera.");
    }
  }, [buildPeer, finish, flushCandidates, getMedia, sendSignal, setCallState, stopRingTimer, syncStatus]);

  const declineCall = useCallback(() => {
    if (statusRef.current !== INCOMING) return;
    stopRingTimer();
    sendSignal("decline", { reason: "declined" });
    teardownMedia();
    statusRef.current = IDLE;
    setCall({
      status: IDLE,
      callType: "video",
      callId: null,
      peer: null,
      message: "",
      startedAt: null,
      muted: false,
      cameraOff: false,
    });
  }, [sendSignal, stopRingTimer, teardownMedia]);

  function durationLabel(status, connectedAt) {
    if (status === ACTIVE && connectedAt) return `Call ended · ${formatDuration(Date.now() - connectedAt)}`;
    return "Call ended.";
  }

  const endCall = useCallback(() => {
    const status = statusRef.current;
    if (status === IDLE) return;
    stopRingTimer();
    const kind = callTypeRef.current === "video" ? "Video" : "Audio";

    if (status === OUTGOING) {
      postCallLog(`📞 Missed ${callTypeRef.current === "video" ? "video" : "audio"} call`);
      sendSignal("cancel");
    } else if (status === INCOMING) {
      sendSignal("cancel");
    } else {
      const duration = connectedAtRef.current ? formatDuration(Date.now() - connectedAtRef.current) : null;
      postCallLog(duration ? `📞 ${kind} call · ${duration}` : `📞 ${kind} call ended`);
      sendSignal("end");
    }
    finish(durationLabel(status, connectedAtRef.current));
  }, [finish, postCallLog, sendSignal, stopRingTimer]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const muted = !call.muted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    setCallState({ muted });
  }, [call.muted, setCallState]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const cameraOff = !call.cameraOff;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = !cameraOff;
    });
    setCallState({ cameraOff });
  }, [call.cameraOff, setCallState]);

  useEffect(() => {
    if (!socket) return undefined;

    const off = socket.on("call:event", (event) => {
      const kind = event.kind;
      const status = statusRef.current;

      if (kind === "offer") {
        const incomingPeer = normalizeUser(
          {
            id: event.from_user_id,
            name: event.from_name,
            full_name: event.from_full_name,
            username: event.from_username,
            avatar: event.from_avatar,
          },
          event.from_user_id,
          event.from_user_id ? `User #${event.from_user_id}` : "Caller"
        );

        if (status !== IDLE) {
          socket.send({
            type: "call:signal",
            kind: "decline",
            to_user_id: incomingPeer.id,
            call_id: event.call_id,
            call_type: event.call_type,
            reason: "busy",
          });
          return;
        }
        peerRef.current = incomingPeer;
        conversationIdRef.current = event.conversation_id || null;
        callIdRef.current = event.call_id;
        callTypeRef.current = event.call_type === "audio" ? "audio" : "video";
        pendingOfferRef.current = event.sdp;
        syncStatus(INCOMING);
        setCallState({
          status: INCOMING,
          callType: callTypeRef.current,
          callId: event.call_id,
          peer: incomingPeer,
          message: `Incoming ${callTypeRef.current === "video" ? "video" : "voice"} call`,
          startedAt: null,
          muted: false,
          cameraOff: false,
        });

        socket.send({
          type: "call:signal",
          kind: "ringing",
          to_user_id: incomingPeer.id,
          call_id: event.call_id,
          call_type: callTypeRef.current,
        });
        return;
      }

      if (kind === "ringing" && status === OUTGOING) {
        setCallState({ message: "Ringing…" });
        return;
      }

      if (kind === "answer" && status === OUTGOING && pcRef.current) {
        stopRingTimer();
        syncStatus(CONNECTING);
        setCallState({ status: CONNECTING, message: "Connecting…" });
        pcRef.current
          .setRemoteDescription({ type: "answer", sdp: event.sdp })
          .then(flushCandidates)
          .catch(() => finish("Call could not be connected."));
        return;
      }

      if (kind === "ice") {
        const candidate = event.ice;
        if (!candidate) return;
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          pc.addIceCandidate(candidate).catch(() => {});
        } else {
          pendingCandidatesRef.current.push(candidate);
        }
        return;
      }

      if (kind === "decline" && status === OUTGOING) {
        const reason = event.reason;
        if (reason === "busy") {
          postCallLog(`📞 ${callTypeRef.current === "video" ? "Video" : "Audio"} call declined (busy)`);
          finish(`${peerRef.current?.name || "They"} is on another call.`);
        } else {
          postCallLog(`📞 ${callTypeRef.current === "video" ? "Video" : "Audio"} call declined`);
          finish("Call declined.");
        }
        return;
      }

      if (kind === "cancel" && (status === INCOMING || status === CONNECTING)) {
        finish("Missed call.");
        return;
      }

      if (kind === "end" && status !== IDLE) {
        const duration = connectedAtRef.current ? formatDuration(Date.now() - connectedAtRef.current) : null;
        finish(duration ? `Call ended · ${duration}` : "Call ended.");
      }
    });

    return off;
  }, [finish, flushCandidates, postCallLog, setCallState, socket, stopRingTimer, syncStatus, user]);

  useEffect(() => {
    if (![OUTGOING, INCOMING, CONNECTING, ACTIVE].includes(call.status)) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [call.status]);

  const value = useMemo(
    () => ({
      call,
      localStream,
      remoteStream,
      startCall,
      acceptCall,
      declineCall,
      endCall,
      toggleMute,
      toggleCamera,
    }),
    [acceptCall, call, declineCall, endCall, localStream, remoteStream, startCall, toggleCamera, toggleMute]
  );

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used inside <CallProvider>");
  return ctx;
}