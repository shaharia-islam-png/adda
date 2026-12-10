"""WSGI entrypoint (only used if Channels/ASGI is unavailable — ASGI is primary)."""
import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

application = get_wsgi_application()
