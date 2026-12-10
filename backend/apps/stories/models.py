"""Stories / status updates with configurable expiry (default 24h)."""
from __future__ import annotations

import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.accounts.models import User
from apps.attachments.models import Attachment


class Story(models.Model):
    TYPE_IMAGE = "image"
    TYPE_VIDEO = "video"
    TYPE_TEXT = "text"
    TYPE_CHOICES = [(TYPE_IMAGE, "Image"), (TYPE_VIDEO, "Video"), (TYPE_TEXT, "Text")]

    VISIBILITY_CONTACTS = "contacts"
    VISIBILITY_PUBLIC = "public"
    VISIBILITY_SELECTED = "selected"
    VISIBILITY_CHOICES = [
        (VISIBILITY_CONTACTS, "My contacts"),
        (VISIBILITY_PUBLIC, "Everyone"),
        (VISIBILITY_SELECTED, "Selected people"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="stories")
    type = models.CharField(max_length=6, choices=TYPE_CHOICES, default=TYPE_TEXT)
    media = models.ForeignKey(
        Attachment, null=True, blank=True, on_delete=models.SET_NULL, related_name="stories"
    )
    text = models.CharField(max_length=300, blank=True)
    caption = models.CharField(max_length=300, blank=True)
    songs = models.JSONField(default=list, blank=True, help_text="Optional list of song tracks on the story.")
    background = models.CharField(
        max_length=20, blank=True, default="#57560f", help_text="Text-story background token."
    )
    visibility = models.CharField(
        max_length=10, choices=VISIBILITY_CHOICES, default=VISIBILITY_CONTACTS
    )
    allowed_users = models.ManyToManyField(
        User,
        blank=True,
        related_name="stories_shared_with",
        help_text="Only used when visibility=selected.",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "expires_at"])]

    def __str__(self):
        return f"{self.user.username} story ({self.type})"

    @property
    def is_expired(self) -> bool:
        return self.expires_at <= timezone.now()

    @staticmethod
    def default_expiry() -> models.DateTimeField:
        hours = getattr(settings, "STORY_DEFAULT_EXPIRY_HOURS", 24)
        return timezone.now() + timedelta(hours=hours)

    def delete(self, *args, **kwargs):
        if self.media:
            self.media.file.delete(save=False)
            self.media.delete()
        return super().delete(*args, **kwargs)


class StoryView(models.Model):
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="views")
    viewer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="story_views")
    viewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["story", "viewer"], name="uniq_story_view")]


class StoryReaction(models.Model):
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="reactions")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="story_reactions")
    emoji = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)