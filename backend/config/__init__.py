"""
ADDA project package.

Loads environment defaults early and wires the Celery application so
`@shared_task` decorators resolve correctly.
"""
from __future__ import annotations

import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

try:
    from config.celery import app as celery_app  # noqa: F401
except ImportError:  # Celery is optional for bare local development
    celery_app = None

__all__ = ("celery_app",)
