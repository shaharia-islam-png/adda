"""Group profile model. Membership + roles live on ConversationMember."""
from __future__ import annotations

import secrets

from django.db import models

from apps.accounts.models import User
from apps.attachments.models import Attachment
from apps.conversations.models import Conversation


def generate_invite_code() -> str:
    return secrets.token_urlsafe(6)[:10].replace("-", "a").replace("_", "b").lower()


class Group(models.Model):
    """Group-specific metadata, 1:1 with a group conversation."""

    conversation = models.OneToOneField(Conversation, on_delete=models.CASCADE, related_name="group")
    name = models.CharField(max_length=80)
    avatar = models.ForeignKey(
        Attachment, null=True, blank=True, on_delete=models.SET_NULL, related_name="group_avatars"
    )
    description = models.CharField(max_length=300, blank=True)
    invite_code = models.CharField(max_length=12, unique=True, null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Group"
        verbose_name_plural = "Groups"

    def __str__(self):
        return self.name

    def regenerate_invite_code(self):
        self.invite_code = generate_invite_code()
        self.save(update_fields=["invite_code"])
        return self.invite_code
