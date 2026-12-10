"""Conversation model — both 1:1 and group chats are conversations."""
from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.accounts.models import User


class Conversation(models.Model):
    TYPE_DIRECT = "direct"
    TYPE_GROUP = "group"
    TYPE_CHOICES = [(TYPE_DIRECT, "Direct"), (TYPE_GROUP, "Group")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation_type = models.CharField(max_length=10, choices=TYPE_CHOICES, default=TYPE_DIRECT)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="conversations_created")
    # Unique key identifying a 1:1 conversation between two specific users.
    direct_key = models.CharField(max_length=64, null=True, blank=True, unique=True, db_index=True)
    disappearing_duration = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Disappearing-message timer for this conversation, in seconds. NULL = off.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["conversation_type"])]

    def __str__(self):
        return f"{self.conversation_type} {self.pk}"

    # ------------------------------------------------------------------
    @property
    def chat_group_name(self) -> str:
        return f"chat_{self.pk}"

    def members_qs(self):
        from apps.accounts.models import User

        return User.objects.filter(conversation_members__conversation=self)

    def member_ids(self) -> list[int]:
        return list(self.members.values_list("user_id", flat=True))


class ConversationMember(models.Model):
    """Membership + per-member state (role, read pointer, mute)."""

    ROLE_MEMBER = "member"
    ROLE_ADMIN = "admin"
    ROLE_OWNER = "owner"
    ROLE_CHOICES = [(ROLE_MEMBER, "Member"), (ROLE_ADMIN, "Admin"), (ROLE_OWNER, "Owner")]

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="conversation_members")
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default=ROLE_MEMBER)
    joined_at = models.DateTimeField(default=timezone.now)
    last_read_at = models.DateTimeField(null=True, blank=True)
    is_muted = models.BooleanField(default=False)
    is_active = models.BooleanField(
        default=True, help_text="False after leaving a group; membership history stays intact."
    )
    left_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["conversation", "user"], name="uniq_conversation_member")]
        indexes = [
            models.Index(fields=["user", "is_active"]),
            models.Index(fields=["conversation"]),
        ]

    def __str__(self):
        return f"{self.user.username} in {self.conversation_id}"

    def is_admin_or_owner(self) -> bool:
        return self.role in (self.ROLE_ADMIN, self.ROLE_OWNER)

    def mark_read(self):
        self.last_read_at = timezone.now()
        self.save(update_fields=["last_read_at"])
