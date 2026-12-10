"""Production settings: hardened, PostgreSQL + Redis required."""
import sys

from .base import *  # noqa: F401,F403
from .base import env_bool

DEBUG = False

SECRET_KEY = env("DJANGO_SECRET_KEY", "")  # noqa: F405
if not SECRET_KEY:
    sys.stderr.write("FATAL: DJANGO_SECRET_KEY must be set in production.\n")
    sys.exit(1)

if env("DB_ENGINE", "postgresql") != "postgresql":  # noqa: F405
    sys.stderr.write("FATAL: production requires DB_ENGINE=postgresql.\n")
    sys.exit(1)

if env("CHANNEL_LAYER", "redis") != "redis":  # noqa: F405
    sys.stderr.write(
        "FATAL: production requires CHANNEL_LAYER=redis "
        "(in-memory layer breaks multi-worker real-time messaging).\n"
    )
    sys.exit(1)

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "")  # noqa: F405
if not ALLOWED_HOSTS:
    sys.stderr.write("FATAL: DJANGO_ALLOWED_HOSTS must be set in production.\n")
    sys.exit(1)

# HTTPS security
SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_SAMESITE = "Lax"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "")  # noqa: F405
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "")  # noqa: F405

if not CORS_ALLOWED_ORIGINS:
    sys.stderr.write("WARNING: CORS_ALLOWED_ORIGINS is empty in production.\n")

# Never render debug pages on errors
ALLOW_ANONYMOUS_ADMIN = False
