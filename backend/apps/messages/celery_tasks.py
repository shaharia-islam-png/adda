from __future__ import annotations

from celery import shared_task

from apps.messages.tasks import purge_disappearing_messages as _purge


@shared_task
def purge_disappearing_messages():
    return _purge()
