"""
Real-time chat consumer (per conversation).

Events use a `type` field both directions. Database access is wrapped in
`database_sync_to_async` and all authorization is re-checked server-side.
"""
from __future__ import annotations

import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from apps.messages.models import Message
from apps.messages.services import (
    MessageError,
    add_reaction,
    create_message,
    delete_message,
    edit_message,
    mark_delivered,
    mark_conversation_seen,
    remove_reaction,
    set_pinned,
)

logger = logging.getLogger(__name__)


class ChatConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return
        self.user = user
        self.conversation_id = self.scope["url_route"]["kwargs"]["conversation_id"]
        self.group_name = f"chat_{self.conversation_id}"

        membership = await self._get_membership()
        if membership is None:
            await self.close(code=4403)
            return
        self.membership = membership

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "ready", "server_time": await self._now()})

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    # ------------------------------------------------------------------
    async def receive_json(self, content, **kwargs):
        try:
            event_type = content.get("type", "")
            handler = {
                "message:send": self._on_message_send,
                "typing": self._on_typing,
                "receipt:delivered": self._on_receipt_delivered,
                "receipt:seen": self._on_receipt_seen,
                "reaction:add": self._on_reaction_add,
                "reaction:remove": self._on_reaction_remove,
                "message:edit": self._on_message_edit,
                "message:delete": self._on_message_delete,
                "message:pin": self._on_message_pin,
            }.get(event_type)
            if handler is None:
                await self._send_error("unknown_event", f"Unknown event type '{event_type}'.", content.get("client_id"))
                return
            await handler(content)
        except MessageError as exc:
            await self._send_error("message_error", str(exc), content.get("client_id"))
        except Exception:
            logger.exception("ChatConsumer error (conversation=%s)", getattr(self, "conversation_id", "?"))
            await self._send_error("server_error", "Something went wrong processing your request.", content.get("client_id"))

    # ------------------------------------------------------------------
    async def _on_message_send(self, content):
        client_id = content.get("client_id")
        # NOTE: the event type lives in `type`; the message type is `message_type`
        # (defaulting to text) so the two never collide.
        message = await database_sync_to_async(create_message)(
            self.user,
            self.membership.conversation,
            type=content.get("message_type", "text"),
            content=content.get("content", ""),
            attachment_ids=content.get("attachment_ids") or [],
            reply_to_id=content.get("reply_to_id"),
            forwarded_from_name=content.get("forwarded_from_name", ""),
            client_id=client_id,
        )
        serialized = await database_sync_to_async(self._serialize)(message)
        await self.send_json({"type": "message:ack", "client_id": client_id, "message": serialized})
        await self.channel_layer.group_send(self.group_name, {"type": "chat.message.new", "message": serialized})

    async def _on_typing(self, content):
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "chat.typing",
                "user_id": self.user.pk,
                "name": self.user.display_name,
                "is_typing": bool(content.get("is_typing", True)),
            },
        )

    async def _on_receipt_delivered(self, content):
        message_ids = content.get("message_ids") or []
        updated = await database_sync_to_async(mark_delivered)(self.user, message_ids)
        if updated:
            await self.channel_layer.group_send(
                self.group_name,
                {"type": "chat.receipt.update", "message_ids": message_ids, "user_id": self.user.pk, "status": "delivered"},
            )

    async def _on_receipt_seen(self, content):
        message_ids = content.get("message_ids") or []
        enabled = await self._read_receipts_enabled()
        if not enabled:
            return
        await database_sync_to_async(mark_conversation_seen)(self.user, self.membership.conversation)
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "chat.receipt.update", "message_ids": message_ids, "user_id": self.user.pk, "status": "seen"},
        )
        await database_sync_to_async(self._mark_read)()

    async def _on_reaction_add(self, content):
        message = await self._get_message(content.get("message_id"))
        if message is None:
            await self._send_error("not_found", "Message not found.", content.get("client_id"))
            return
        emoji = (content.get("emoji") or "").strip()
        if not emoji or len(emoji) > 16:
            await self._send_error("invalid", "A reaction emoji is required.", content.get("client_id"))
            return
        await database_sync_to_async(add_reaction)(self.user, message, emoji)
        serialized = await database_sync_to_async(self._serialize)(message)
        await self.channel_layer.group_send(self.group_name, {"type": "chat.message.updated", "message": serialized})

    async def _on_reaction_remove(self, content):
        message = await self._get_message(content.get("message_id"))
        if message is None:
            return
        await database_sync_to_async(remove_reaction)(self.user, message)
        serialized = await database_sync_to_async(self._serialize)(message)
        await self.channel_layer.group_send(self.group_name, {"type": "chat.message.updated", "message": serialized})

    async def _on_message_edit(self, content):
        message = await self._get_message(content.get("message_id"))
        if message is None:
            await self._send_error("not_found", "Message not found.", content.get("client_id"))
            return
        await database_sync_to_async(edit_message)(self.user, message, content.get("content"))
        serialized = await database_sync_to_async(self._serialize)(message)
        await self.channel_layer.group_send(self.group_name, {"type": "chat.message.updated", "message": serialized})

    async def _on_message_delete(self, content):
        message = await self._get_message(content.get("message_id"))
        if message is None:
            return
        await database_sync_to_async(delete_message)(self.user, message)
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "chat.message.deleted", "message_id": str(message.pk), "conversation_id": str(self.conversation_id)},
        )

    async def _on_message_pin(self, content):
        message = await self._get_message(content.get("message_id"))
        if message is None:
            return
        pinned = bool(content.get("pinned", True))
        await database_sync_to_async(set_pinned)(self.user, message, pinned)
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "chat.message.pinned", "message_id": str(message.pk), "is_pinned": pinned, "conversation_id": str(self.conversation_id)},
        )

    # ------------------------------------------------------------------
    # Group event handlers (incoming from channel layer)
    async def chat_message_new(self, event):
        await self.send_json({"type": "message:new", "message": event["message"]})

    async def chat_message_updated(self, event):
        await self.send_json({"type": "message:updated", "message": event["message"]})

    async def chat_message_deleted(self, event):
        await self.send_json({**event, "type": "message:deleted"})

    async def chat_message_pinned(self, event):
        await self.send_json({**event, "type": "message:pinned"})

    async def chat_receipt_update(self, event):
        await self.send_json({**event, "type": "receipt:update"})

    async def chat_typing(self, event):
        if event.get("user_id") == self.user.pk:
            return
        await self.send_json({**event, "type": "typing"})

    # ------------------------------------------------------------------
    async def _send_error(self, code: str, detail: str, client_id=None):
        await self.send_json({"type": "error", "code": code, "detail": detail, "client_id": client_id})

    @database_sync_to_async
    def _get_membership(self):
        from apps.conversations.models import ConversationMember

        return ConversationMember.objects.filter(
            conversation_id=self.conversation_id, user=self.user, is_active=True
        ).select_related("conversation").first()

    @database_sync_to_async
    def _get_message(self, message_id):
        if not message_id:
            return None
        message = Message.objects.filter(pk=message_id, conversation_id=self.conversation_id).select_related("sender").first()
        return message

    def _serialize(self, message):
        from apps.messages.serializers import MessageSerializer

        from django.test.client import RequestFactory  # build a lightweight context
        request = RequestFactory().get("/")
        request.user = self.user
        return MessageSerializer(message, context={"request": request}).data

    @database_sync_to_async
    def _read_receipts_enabled(self):
        from apps.privacy.services import read_receipts_enabled

        return read_receipts_enabled(self.user)

    @database_sync_to_async
    def _mark_read(self):
        self.membership.mark_read()

    @database_sync_to_async
    def _now(self):
        from django.utils import timezone

        return timezone.now().isoformat()