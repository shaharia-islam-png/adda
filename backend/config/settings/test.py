"""Test settings: fast hashing, in-memory channel layer, quiet logging."""
from .development import *  # noqa: F401,F403
from .development import CHANNEL_LAYERS

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}

CELERY_TASK_ALWAYS_EAGER = True
REQUIRE_EMAIL_VERIFICATION = False

# Speed up tests: skip whitenoise manifest storage
STORAGES["staticfiles"] = {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}  # noqa: F405

# Disable throttling so large test suites don't trip rate limits.
REST_FRAMEWORK = {  # noqa: F405
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_RATES": {
        "anon": "100000/min",
        "user": "100000/min",
        "auth": "100000/min",
        "uploads": "100000/min",
        "search": "100000/min",
    },
}
