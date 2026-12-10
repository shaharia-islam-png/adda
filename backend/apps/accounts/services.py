"""Auth-related email delivery (verification, password reset).

Uses Django's email backend — `console` in development prints the email,
SMTP in production. No external email vendor SDK is required.
"""
from __future__ import annotations

import logging

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)

BRAND = "ADDA"


def _send(subject: str, body: str, recipient: str) -> bool:
    try:
        send_mail(
            subject=f"{subject} — {BRAND}",
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient],
            fail_silently=False,
        )
        return True
    except Exception:
        logger.exception("Failed to send email to %s", recipient)
        return False


def send_verification_email(user, verification_link: str) -> bool:
    body = (
        f"Hi {user.display_name},\n\n"
        "Welcome to ADDA — Connect Beyond Words.\n\n"
        "Please confirm your email address by opening the link below:\n"
        f"{verification_link}\n\n"
        "The link expires in 48 hours. If you did not create an ADDA account, you can ignore this email.\n"
    )
    return _send("Verify your email", body, user.email)


def send_password_reset_email(user, reset_link: str) -> bool:
    body = (
        f"Hi {user.display_name},\n\n"
        "We received a request to reset your ADDA password.\n"
        f"Open the link below to choose a new password:\n"
        f"{reset_link}\n\n"
        "The link expires in 1 hour and can be used once. "
        "If you did not request this, you can safely ignore this email — your password stays unchanged.\n"
    )
    return _send("Reset your password", body, user.email)
