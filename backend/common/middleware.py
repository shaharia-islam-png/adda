"""ASGI middleware: JWT auth for WebSocket clients + REST activity tracking."""
from __future__ import annotations

import logging

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.conf import settings

logger = logging.getLogger(__name__)


def _origin_allowed(origin: str) -> bool:
    from urllib.parse import urlsplit

    from django.http.request import is_same_domain

    host = urlsplit(origin).hostname or ""
    allowed = settings.ALLOWED_HOSTS + [
        urlsplit(item).hostname or item for item in settings.CSRF_TRUSTED_ORIGINS
    ]
    return any(is_same_domain(host, pattern) for pattern in allowed)


class NativeClientOriginValidator(BaseMiddleware):
    """
    WebSocket origin policy:

    - Browser clients always send an Origin header → validated strictly against
      ALLOWED_HOSTS / CSRF_TRUSTED_ORIGINS (same protection as
      channels' AllowedHostsOriginValidator).
    - Native clients (future Android/Windows apps, test harnesses) send no
      Origin header → allowed to proceed; they must still authenticate via
      JWT/session in the layers below, and unauthenticated sockets are closed
      with 4401 by the consumers themselves.
    """

    async def __call__(self, scope, receive, send):
        headers = dict(scope.get("headers") or [])
        origin_header = headers.get(b"origin")
        if origin_header:
            origin = origin_header.decode("latin-1").strip()
            if origin.lower() != "null" and not _origin_allowed(origin):
                logger.warning("Rejected websocket from disallowed origin: %s", origin)
                await send({"type": "websocket.close", "code": 4403})
                return
        return await super().__call__(scope, receive, send)


@database_sync_to_async
def _user_from_token(token: str):
    from rest_framework_simplejwt.exceptions import TokenError
    from rest_framework_simplejwt.tokens import AccessToken

    from django.contrib.auth import get_user_model

    try:
        validated = AccessToken(token)
    except TokenError:
        return None
    try:
        User = get_user_model()
        return User.objects.filter(pk=validated["user_id"], is_active=True).first()
    except (KeyError, User.DoesNotExist):
        return None


class JWTSessionMiddleware(BaseMiddleware):
    """
    WebSocket authentication.

    Browser clients are authenticated via the session cookie
    (AuthMiddlewareStack, wrapped around this middleware). Native clients
    (future Android/Windows apps) pass a JWT access token either in the
    `Authorization: Bearer <token>` header or `?token=<token>` query param.
    """

    async def __call__(self, scope, receive, send):
        token = None
        headers = dict(scope.get("headers") or [])
        auth_header = headers.get(b"authorization", b"").decode("latin-1")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
        if not token:
            query = (scope.get("query_string") or b"").decode("utf-8")
            for part in query.split("&"):
                if part.startswith("token="):
                    token = part[6:]
                    break

        if token:
            user = await _user_from_token(token)
            if user is not None:
                scope["user"] = user

        return await super().__call__(scope, receive, send)


class UserActivityMiddleware:
    """Updates `last_activity` on the current UserSession at most once per minute."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        try:
            user = getattr(request, "user", None)
            if user is not None and user.is_authenticated and request.session.session_key:
                from apps.accounts.models import UserSession
                from django.utils import timezone
                from datetime import timedelta

                session = UserSession.objects.filter(
                    session_key=request.session.session_key
                ).first()
                if session is not None:
                    now = timezone.now()
                    if session.last_activity < now - timedelta(minutes=1):
                        UserSession.objects.filter(pk=session.pk).update(last_activity=now)
        except Exception:  # never break a request because of activity tracking
            logger.debug("UserActivityMiddleware skipped", exc_info=True)
        return response
