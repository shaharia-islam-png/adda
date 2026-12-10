from __future__ import annotations

from celery import shared_task

from apps.stories.tasks import expire_stories as _expire


@shared_task
def expire_stories():
    return _expire()
