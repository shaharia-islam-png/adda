"""
ASGI entrypoint for ADDA.

- HTTP: standard Django application (REST API + admin).
- WebSocket: Channels routing with cookie-session auth, plus JWT-in-query
  support for the future Android (Capacitor) and Windows (Electron) clients.
"""
from __future__ import annotations

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.auth import AuthMiddlewareStack  # noqa: E402

from common.middleware import JWTSessionMiddleware, NativeClientOriginValidator  # noqa: E402
from config.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        "websocket": NativeClientOriginValidator(
            AuthMiddlewareStack(JWTSessionMiddleware(URLRouter(websocket_urlpatterns)))
        ),
    }
)
