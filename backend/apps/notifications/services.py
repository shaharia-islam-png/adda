"""Notification creation + real-time delivery through the user's socket."""
from __future__ import annotations

import logging

import asgiref.sync

logger = logging.getLogger(__name__)

USER_GROUP = "user_{user_id}"


def user_group(user_id) -> str:
    return f"user_{user_id}"


def push_to_user(user_id: int, payload: dict) -> None:
    """Async-safe push. Works from both sync and async contexts."""
    from channels.layers import get_channel_layer

    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    async def _send():
        try:
            await channel_layer.group_send(user_group(user_id), payload)
        except Exception:
            logger.warning("Failed to push to user_%s: %s", user_id, payload.get("type"), exc_info=True)

    import asyncio

    try:
        running = asyncio.get_running_loop()
    except RuntimeError:
        running = None

    if running is not None:
        # Already inside an event loop: schedule without blocking.
        running.create_task(_send())
    else:
        asgiref.sync.async_to_sync(_send)()


def notify(recipient, type: str, title: str, body: str = "", data: dict | None = None, actor=None) -> "Notification | None":
    """Persist a notification and push it in real time if the user allows that type."""
    from apps.notifications.models import Notification, UserNotificationSettings

    # Re-read settings so callers never see stale cached relations.
    settings_obj = UserNotificationSettings.objects.filter(user=recipient).first()
    if settings_obj is not None and not settings_obj.allows(type):
        return None

    notification = Notification.objects.create(
        recipient=recipient,
        actor=actor,
        type=type,
        title=title[:140],
        body=(body or "")[:280],
        data=data or {},
    )
    push_to_user(
        recipient.pk,
        {
            "type": "notification.new",
            "notification": {
                "id": notification.pk,
                "type": notification.type,
                "title": notification.title,
                "body": notification.body,
                "data": notification.data,
                "created_at": notification.created_at.isoformat(),
            },
        },
    )
    return notification
