"""Development settings: zero external services required (SQLite + in-memory channels)."""
from .base import *  # noqa: F401,F403
from .base import env, env_bool, env_list

DEBUG = env_bool("DJANGO_DEBUG", True)

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver")

# daphne must be first so `runserver` serves ASGI (HTTP + WebSockets).
INSTALLED_APPS = ["daphne"] + INSTALLED_APPS  # noqa: F405

# Default to SQLite + in-memory channel layer unless explicitly overridden.
if env("DB_ENGINE") is None:
    DATABASES["default"].update(  # noqa: F405
        ENGINE="django.db.backends.sqlite3",
        NAME=str(BASE_DIR / "db.sqlite3"),  # noqa: F405
        USER="",
        PASSWORD="",
        HOST="",
        PORT="",
    )
if env("CHANNEL_LAYER") is None:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}  # noqa: F405

EMAIL_BACKEND = (
    "django.core.mail.backends.console.EmailBackend"
    if env("EMAIL_BACKEND") is None
    else EMAIL_BACKEND
)

STORAGES["staticfiles"] = {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}  # noqa: F405

# Relax security helpers that only make sense over HTTPS in production.
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_SSL_REDIRECT = False
