from django.db import models

from apps.accounts.models import User

NOTIFICATION_TYPES = [
    ("message", "New message"),
    ("call", "Incoming call"),
    ("missed_call", "Missed call"),
    ("group_invite", "Group invitation"),
    ("contact_request", "Contact request"),
    ("story_reaction", "Story reaction"),
    ("story_reply", "Story reply"),
    ("mention", "Mention"),
]


class Notification(models.Model):
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications", db_index=True)
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="notifications_sent")
    type = models.CharField(max_length=20, choices=NOTIFICATION_TYPES)
    title = models.CharField(max_length=140)
    body = models.CharField(max_length=280, blank=True)
    data = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["recipient", "is_read"])]

    def mark_read(self):
        if not self.is_read:
            from django.utils import timezone

            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=["is_read", "read_at"])


class UserNotificationSettings(models.Model):
    """Per-type notification preferences. Push (browser) is delivered when the user grants permission."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="notification_settings")
    message_notifications = models.BooleanField(default=True)
    call_notifications = models.BooleanField(default=True)
    request_notifications = models.BooleanField(default=True)
    story_notifications = models.BooleanField(default=True)
    mention_notifications = models.BooleanField(default=True)
    group_notifications = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    def allows(self, notification_type: str) -> bool:
        mapping = {
            "message": self.message_notifications,
            "call": self.call_notifications,
            "missed_call": self.call_notifications,
            "group_invite": self.group_notifications,
            "contact_request": self.request_notifications,
            "story_reaction": self.story_notifications,
            "story_reply": self.story_notifications,
            "mention": self.mention_notifications,
        }
        return mapping.get(notification_type, True)

    def __str__(self):
        return f"Notification settings of {self.user.username}"
