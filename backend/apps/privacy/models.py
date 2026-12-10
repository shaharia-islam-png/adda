from django.db import models

from apps.accounts.models import User

VISIBILITY_CHOICES = [
    ("everyone", "Everyone"),
    ("contacts", "My contacts"),
    ("nobody", "Nobody"),
]


class UserPrivacySettings(models.Model):
    """
    Practical privacy controls. Blocked users are always excluded (contacts app),
    regardless of these settings.
    """

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="privacy_settings")
    online_status_visibility = models.CharField(max_length=10, choices=VISIBILITY_CHOICES, default="contacts")
    last_seen_visibility = models.CharField(max_length=10, choices=VISIBILITY_CHOICES, default="contacts")
    profile_picture_visibility = models.CharField(max_length=10, choices=VISIBILITY_CHOICES, default="everyone")
    story_visibility = models.CharField(max_length=10, choices=VISIBILITY_CHOICES, default="contacts")
    read_receipts_enabled = models.BooleanField(
        default=True, help_text="If off, others will not see whether you read their messages (and you will not see theirs)."
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Privacy settings"
        verbose_name_plural = "Privacy settings"

    def __str__(self):
        return f"Privacy settings of {self.user.username}"
