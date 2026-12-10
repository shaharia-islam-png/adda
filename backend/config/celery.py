"""Celery application: background tasks (story expiration, disappearing-message purge)."""
from __future__ import annotations

import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

app = Celery("adda")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    "expire-stories": {
        "task": "stories.tasks.expire_stories",
        "schedule": crontab(minute="*/10"),
    },
    "purge-disappearing-messages": {
        "task": "messages.tasks.purge_disappearing_messages",
        "schedule": crontab(minute="*/5"),
    },
}
