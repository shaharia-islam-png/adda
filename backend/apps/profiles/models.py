from django.db import models

from apps.accounts.models import User


class UserProfile(models.Model):
    """Public-facing profile data (avatar, bio). Identity fields live on User."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    avatar = models.ImageField(
        upload_to="avatars/%Y/%m/",
        blank=True,
        null=True,
        help_text="Profile picture (JPG/PNG/WebP, max 5 MB).",
    )
    bio = models.CharField(max_length=280, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "User profile"
        verbose_name_plural = "User profiles"

    def __str__(self):
        return f"Profile of {self.user.username}"

    @property
    def avatar_url(self) -> str | None:
        return self.avatar.url if self.avatar else None
