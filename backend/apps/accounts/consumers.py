"""Per-user WebSocket consumer: presence + real-time notification delivery
+ WebRTC call signaling relay for 1:1 audio/video calls."""
from __future__ import annotations

import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

logger = logging.getLogger(__name__)

# Fields the relay always sets itself — never trusted from the client.
_CALL_RESERVED = {"type", "to_user_id", "from_user_id"}


def _resolve_user_name(user, fallback_payload_name: str | None = None) -> str:
    for candidate in (
        getattr(user, "full_name", None),
        getattr(user, "display_name", None),
        getattr(user, "get_full_name", lambda: None)(),
        getattr(user, "username", None),
        getattr(user, "email", None),
        fallback_payload_name,
    ):
        if isinstance(candidate, str) and candidate.strip():
            return candidate.strip()
    return f"User #{getattr(user, 'pk', '')}".strip()


def _create_call_notification(actor, recipient_id: int, kind: str, call_type: str, reason: str | None = None, conversation_id=None):
    from django.contrib.auth import get_user_model
    from apps.notifications.services import notify

    User = get_user_model()
    recipient = User.objects.filter(pk=recipient_id).first()
    if recipient is None:
        return

    actor_name = _resolve_user_name(actor)
    media_label = "Video call" if call_type == "video" else "Audio call"

    if kind == "decline":
        if reason == "busy":
            title = f"{media_label} busy"
            body = f"{actor_name} was busy on another call."
        else:
            title = f"{media_label} declined"
            body = f"{actor_name} declined your {media_label.lower()}."
    else:
        title = f"Missed {media_label.lower()}"
        body = f"You missed a {media_label.lower()} from {actor_name}."

    notify(
        recipient=recipient,
        type="missed_call",
        title=title,
        body=body,
        data={
            "call_type": call_type,
            "kind": kind,
            "reason": reason or "",
            "conversation_id": conversation_id,
        },
        actor=actor,
    )


class UserConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return
        self.user = user
        self.group_name = f"user_{user.pk}"

        from common.presence import presence

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        is_first = await presence.connect(self.user.pk, self.channel_name)
        await self.accept()
        await self.send_json({"type": "ready", "server_time": await self._now()})

        if is_first:
            await self._broadcast_presence(True)

    async def disconnect(self, code):
        if hasattr(self, "user"):
            from common.presence import presence

            was_last = await presence.disconnect(self.user.pk, self.channel_name)
            if was_last:
                await self._mark_last_seen()
                await self._broadcast_presence(False)

    # ------------------------------------------------------------------
    async def receive_json(self, content, **kwargs):
        event_type = content.get("type", "")
        handler = {
            "ping": self._on_ping,
            # WebRTC signaling (offer/ringing/answer/ice/decline/cancel/end).
            "call:signal": self._on_call_signal,
        }.get(event_type)
        if handler is None:
            await self.send_json({"type": "error", "code": "unknown_event", "detail": f"Unknown event '{event_type}'."})
        else:
            await handler(content)

    async def _on_ping(self, content):
        await self.send_json({"type": "pong", "server_time": await self._now()})

    async def _on_call_signal(self, content):
        """Relay one signaling payload to the target user's personal group."""
        target_id = content.get("to_user_id")
        try:
            target_id = int(target_id)
        except (TypeError, ValueError):
            return
        if target_id == self.user.pk:
            return

        from apps.notifications.services import push_to_user

        kind = str(content.get("kind") or "")
        call_type = str(content.get("call_type") or "video")

        payload = {
            "type": "call.signal",
            "kind": kind,
            "call_id": str(content.get("call_id") or ""),
            "call_type": call_type,
        }
        for key, value in content.items():
            if key not in _CALL_RESERVED and key not in payload:
                payload[key] = value

        payload["from_user_id"] = self.user.pk
        payload["from_name"] = await database_sync_to_async(_resolve_user_name)(
            self.user, content.get("from_name")
        )
        server_avatar = await self._avatar_url()
        payload["from_avatar"] = server_avatar or content.get("from_avatar")
        push_to_user(target_id, payload)

        if kind in ("decline", "cancel"):
            await database_sync_to_async(_create_call_notification)(
                self.user,
                target_id,
                kind,
                call_type,
                content.get("reason"),
                content.get("conversation_id"),
            )

    @database_sync_to_async
    def _avatar_url(self):
        profile = getattr(self.user, "profile", None)
        if profile and profile.avatar:
            try:
                return profile.avatar.url
            except Exception:
                return None
        return None

    # ------------------------------------------------------------------
    # Group event relays (dispatch types are dotted; client types keep colons)
    async def notification_new(self, event):
        await self.send_json({**event, "type": "notification:new"})

    async def presence_update(self, event):
        await self.send_json({**event, "type": "presence:update"})

    async def conversation_update(self, event):
        await self.send_json({**event, "type": "conversation:update"})

    async def call_signal(self, event):
        await self.send_json({**event, "type": "call:event"})

    # ------------------------------------------------------------------
    async def _broadcast_presence(self, is_online: bool):
        contact_ids = await self._contact_ids()
        viewers = await self._users_for(contact_ids)
        for viewer in viewers:
            try:
                allowed = await database_sync_to_async(self._viewer_can_see)(viewer)
            except Exception:
                allowed = False
            if not allowed:
                continue
            from apps.notifications.services import push_to_user

            push_to_user(
                viewer.pk,
                {
                    "type": "presence.update",
                    "user_id": self.user.pk,
                    "is_online": is_online,
                    "last_seen": None,
                },
            )

    def _viewer_can_see(self, viewer):
        from apps.privacy.services import can_see_online

        return can_see_online(viewer, self.user)

    @database_sync_to_async
    def _users_for(self, user_ids):
        from django.contrib.auth import get_user_model

        return list(get_user_model().objects.filter(pk__in=user_ids))

    @database_sync_to_async
    def _contact_ids(self):
        from apps.contacts.services import contact_user_ids

        return contact_user_ids(self.user)

    @database_sync_to_async
    def _mark_last_seen(self):
        self.user.mark_seen()

    @database_sync_to_async
    def _now(self):
        from django.utils import timezone

        return timezone.now().isoformat()