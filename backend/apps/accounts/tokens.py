"""Signed tokens for email verification (single-use semantics via stored flag)."""
from django.core import signing

VERIFY_SALT = "adda.email.verify"
MAX_AGE = 60 * 60 * 48  # 48 hours


def make_email_verification_token(user) -> str:
    return signing.dumps({"uid": user.pk}, salt=VERIFY_SALT)


def read_email_verification_token(token: str):
    from django.contrib.auth import get_user_model

    User = get_user_model()
    try:
        payload = signing.loads(token, salt=VERIFY_SALT, max_age=MAX_AGE)
    except signing.SignatureExpired:
        return None, "expired"
    except signing.BadSignature:
        return None, "invalid"
    user = User.objects.filter(pk=payload.get("uid"), is_active=True).first()
    if user is None:
        return None, "invalid"
    return user, None


def build_verification_link(user, token: str) -> str:
    from django.conf import settings

    return f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?token={token}&uid={user.pk}"
