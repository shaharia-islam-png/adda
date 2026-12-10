"""Story expiration task + management command entrypoint."""
from __future__ import annotations

import logging

from django.utils import timezone

logger = logging.getLogger(__name__)


def expire_stories():
    """Hard-deletes expired stories and their media. Returns deleted count."""
    from apps.stories.models import Story

    expired = Story.objects.filter(expires_at__lte=timezone.now())
    count = 0
    for story in expired.iterator():
        story.delete()
        count += 1
    if count:
        logger.info("Expired %s stories", count)
    return count
