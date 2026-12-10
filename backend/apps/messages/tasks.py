"""Background tasks for message lifecycle."""
from __future__ import annotations

import logging

from django.utils import timezone

logger = logging.getLogger(__name__)


def purge_disappearing_messages():
    """
    Hard-deletes messages whose disappearing timer has elapsed (expires_at <= now).
    Files are removed with them. Returns the number of purged messages.

    Also called by the `purge_disappearing` management command when Celery beat
    is not running.
    """
    from apps.messages.models import Message

    expired = Message.objects.filter(expires_at__isnull=False, expires_at__lte=timezone.now())
    count = 0
    for message in expired.select_related("conversation").iterator():
        conversation_id = str(message.conversation_id)
        message_id = str(message.pk)
        message.soft_delete()  # removes media files too
        count += 1
        _broadcast_deleted(conversation_id, message_id)
    if count:
        logger.info("Purged %s disappearing messages", count)
    return count


def _broadcast_deleted(conversation_id: str, message_id: str):
    """Notify conversation members so their UI removes the expired message."""
    import asgiref.sync

    from channels.layers import get_channel_layer

    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    async def _send():
        await channel_layer.group_send(
            f"chat_{conversation_id}",
            {"type": "chat.message.deleted", "message_id": message_id, "conversation_id": conversation_id},
        )

    try:
        asgiref.sync.async_to_sync(_send)()
    except Exception:
        logger.debug("Could not broadcast expired message %s", message_id, exc_info=True)
