"""Message models: messages, attachments links, reactions, receipts."""
from __future__ import annotations

import uuid

from django.db import models
from django.utils import timezone

from apps.accounts.models import User
from apps.attachments.models import Attachment
from apps.conversations.models import Conversation


class Message(models.Model):
    TYPE_TEXT = "text"
    TYPE_IMAGE = "image"
    TYPE_VIDEO = "video"
    TYPE_VOICE = "voice"
    TYPE_FILE = "file"
    TYPE_STICKER = "sticker"
    TYPE_GIF = "gif"
    TYPE_STORY_REPLY = "story_reply"
    TYPE_SYSTEM = "system"
    TYPE_CHOICES = [
        (TYPE_TEXT, "Text"), (TYPE_IMAGE, "Image"), (TYPE_VIDEO, "Video"),
        (TYPE_VOICE, "Voice"), (TYPE_FILE, "File"), (TYPE_STICKER, "Sticker"),
        (TYPE_GIF, "GIF"), (TYPE_STORY_REPLY, "Story reply"), (TYPE_SYSTEM, "System"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name="messages")
    type = models.CharField(max_length=12, choices=TYPE_CHOICES, default=TYPE_TEXT)
    content = models.TextField(blank=True)
    reply_to = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="replies"
    )
    story = models.ForeignKey("stories.Story", null=True, blank=True, on_delete=models.SET_NULL, related_name="replies")
    forwarded_from_name = models.CharField(max_length=80, blank=True)
    client_id = models.UUIDField(null=True, blank=True, help_text="Client-generated id for send acknowledgements/dedup.")
    # Disappearing messages
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    # Lifecycle
    is_edited = models.BooleanField(default=False)
    edited_at = models.DateTimeField(null=True, blank=True)
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    is_pinned = models.BooleanField(default=False)
    pinned_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["conversation", "created_at"]),
            models.Index(fields=["conversation", "is_deleted"]),
            models.Index(fields=["sender", "created_at"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["conversation", "sender", "client_id"], name="uniq_message_client_id"
            )
        ]

    def __str__(self):
        return f"{self.sender.username} in {self.conversation_id}: {self.preview_text()[:40]}"

    def preview_text(self) -> str:
        if self.is_deleted:
            return "This message was deleted."
        if self.type == self.TYPE_STICKER:
            return "Sticker"
        if self.type == self.TYPE_GIF:
            return "GIF"
        if self.type == self.TYPE_VOICE:
            return "Voice message"
        if self.type == self.TYPE_IMAGE:
            return "Photo"
        if self.type == self.TYPE_VIDEO:
            return "Video"
        if self.type == self.TYPE_FILE:
            return "File"
        if self.type == self.TYPE_STORY_REPLY:
            return "Story reply"
        return self.content or ""

    def soft_delete(self):
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.content = ""
        self.save(update_fields=["is_deleted", "deleted_at", "content"])
        for link in self.attachment_links.select_related("attachment"):
            link.attachment.file.delete(save=False)
            link.attachment.delete()
            link.delete()


class MessageAttachment(models.Model):
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="attachment_links")
    attachment = models.ForeignKey(Attachment, on_delete=models.CASCADE, related_name="message_links")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["message", "attachment"], name="uniq_message_attachment")]


class MessageReaction(models.Model):
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="reactions")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="message_reactions")
    emoji = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["message", "user"], name="uniq_reaction_per_user")]

    def __str__(self):
        return f"{self.user.username} reacted {self.emoji}"


class MessageReceipt(models.Model):
    STATUS_SENT = "sent"
    STATUS_DELIVERED = "delivered"
    STATUS_SEEN = "seen"
    STATUS_CHOICES = [(STATUS_SENT, "Sent"), (STATUS_DELIVERED, "Delivered"), (STATUS_SEEN, "Seen")]

    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="receipts")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="message_receipts")
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_SENT)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["message", "user"], name="uniq_receipt_per_user")]
        indexes = [models.Index(fields=["message", "status"])]
