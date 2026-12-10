"""WebSocket URL routing."""
from django.urls import re_path

from apps.accounts.consumers import UserConsumer
from apps.messages.consumers import ChatConsumer

websocket_urlpatterns = [
    # Per-user socket: notifications + presence.
    re_path(r"^ws/user/$", UserConsumer.as_asgi()),
    # Per-conversation socket: live messages, typing, receipts, reactions.
    re_path(r"^ws/chat/(?P<conversation_id>[0-9a-f-]{36})/$", ChatConsumer.as_asgi()),
]
