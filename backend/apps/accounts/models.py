"""ADDA custom user model: identity + profile basics live here so every
platform (web, future Android/Windows clients) shares one account record."""
from __future__ import annotations

import re

from django.contrib.auth.models import AbstractUser
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone


class UsernameValidator(RegexValidator):
    regex = r"^[a-zA-Z0-9_.]{3,32}$"
    message = "Usernames are 3–32 characters: letters, numbers, dots or underscores."
    code = "invalid_username"


class User(AbstractUser):
    """
    Single canonical account across all clients.

    username: public handle used for discovery.
    email:    unique, used for login and verification.
    full_name / phone / avatar / bio: exposed through serializers.
    """

    username_validator = UsernameValidator()

    username = models.CharField(
        max_length=32,
        unique=True,
        validators=[username_validator],
        help_text="Public handle (3–32 chars).",
    )
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=20, unique=True, null=True, blank=True)
    adda_secret_code_hash = models.CharField(
        max_length=128,
        blank=True,
        default="",
        help_text="Hashed 5-digit ADDA secret entry code sent on signup.",
    )
    is_verified = models.BooleanField(default=False, help_text="Email address verified.")
    verified_at = models.DateTimeField(null=True, blank=True)
    last_seen_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    REQUIRED_FIELDS = ["email", "full_name"]

    class Meta:
        indexes = [
            models.Index(fields=["email"]),
            models.Index(fields=["username"]),
        ]

    # ------------------------------------------------------------------
    @property
    def display_name(self) -> str:
        return self.full_name or self.username

    def mark_seen(self):
        self.last_seen_at = timezone.now()
        self.save(update_fields=["last_seen_at"])

    def anonymize(self):
        """GDPR-style account deletion: break identity links, deactivate."""
        import uuid

        suffix = uuid.uuid4().hex[:10]
        self.username = f"deleted_{suffix}"
        self.email = f"deleted_{suffix}@deleted.adda.local"
        self.phone = None
        self.full_name = ""
        self.adda_secret_code_hash = ""
        self.is_active = False
        self.set_unusable_password()
        self.save(
            update_fields=[
                "username",
                "email",
                "phone",
                "full_name",
                "adda_secret_code_hash",
                "is_active",
                "password",
            ]
        )

    def __str__(self):
        return f"{self.username} ({self.pk})"


class UserSession(models.Model):
    """Tracks one browser/client session per user for session management UI."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessions")
    session_key = models.CharField(max_length=64, db_index=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    device = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_activity = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-last_activity"]
        constraints = [
            models.UniqueConstraint(fields=["user", "session_key"], name="uniq_user_session_key")
        ]

    @property
    def is_current(self) -> bool:  # informational only
        return False

    def __str__(self):
        return f"{self.user.username} session {self.session_key[:8]}"