"""
Authentication & account management API.

Browser auth: HttpOnly session cookie + CSRF (SessionAuthentication).
Native clients (future Android/Windows): JWT endpoints at /api/auth/token/.
"""
from __future__ import annotations

import logging
import secrets

from django.conf import settings
from django.contrib.auth import get_user_model, login, logout
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.exceptions import PermissionDenied
from django.core.mail import send_mail
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import UserSession
from apps.accounts.serializers import (
    ChangePasswordSerializer,
    DeleteAccountSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    MeSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    ResendVerificationSerializer,
    SessionSerializer,
    VerifyEmailSerializer,
)
from apps.accounts.services import send_password_reset_email, send_verification_email
from apps.accounts.tokens import build_verification_link, read_email_verification_token

logger = logging.getLogger(__name__)
User = get_user_model()

auth_throttle = {"throttle_classes": [ScopedRateThrottle], "throttle_scope": "auth"}


def generate_and_send_adda_secret_code(user) -> bool:
    """Generates a 5-digit ADDA Secret Code, stores its hash, and emails it to the user."""
    code = f"{secrets.randbelow(90000) + 10000}"
    user.adda_secret_code_hash = make_password(code)
    user.save(update_fields=["adda_secret_code_hash"])

    if not user.email:
        return False

    try:
        send_mail(
            subject="আপনার ADDA গোপন কোড (৫ ডিজিট)",
            message=(
                f"আসসালামু আলাইকুম {user.display_name},\n\n"
                f"ADDA প্ল্যাটফর্মে আপনাকে স্বাগতম!\n"
                f"আপনার ব্যক্তিগত নিরাপত্তার জন্য আপনার 'ADDA গোপন কোড' হলো:\n\n"
                f"    {code}\n\n"
                f"পরবর্তীতে লগইন অবস্থায় ADDA-তে প্রবেশ করতে প্রতিবার এই ৫ ডিজিটের গোপন কোডটি লাগবে। "
                f"কোডটি মনে রাখুন এবং কারও সাথে শেয়ার করবেন না।\n\n"
                f"— টিম ADDA"
            ),
            from_email=getattr(settings, "DEFAULT_FROM_EMAIL", None),
            recipient_list=[user.email],
            fail_silently=False,
        )
        return True
    except Exception:
        logger.exception("Failed to send ADDA secret code email to %s", user.email)
        return False


def verify_adda_secret_code(user, raw_code: str) -> bool:
    code = (raw_code or "").strip()
    if len(code) != 5 or not code.isdigit():
        return False
    if not getattr(user, "adda_secret_code_hash", ""):
        return False
    return check_password(code, user.adda_secret_code_hash)


def _client_ip(request) -> str:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "")


def _device_label(request) -> str:
    ua = request.META.get("HTTP_USER_AGENT", "")[:300]
    lower = ua.lower()
    browser = "Browser"
    for name in ("edg", "chrome", "safari", "firefox", "opera"):
        if name in lower:
            browser = {"edg": "Edge", "chrome": "Chrome", "safari": "Safari", "firefox": "Firefox", "opera": "Opera"}[name]
            break
    os_name = "Unknown OS"
    for key, label in (("windows", "Windows"), ("mac", "macOS"), ("linux", "Linux"), ("android", "Android"), ("iphone", "iPhone"), ("ipad", "iPad")):
        if key in lower:
            os_name = label
            break
    return f"{browser} on {os_name}"


class CSRFView(APIView):
    """Ensures the CSRF cookie exists so the SPA can send X-CSRFToken."""

    permission_classes = [AllowAny]

    def get(self, request):
        from django.middleware.csrf import get_token

        return Response({"detail": "CSRF cookie set", "token": get_token(request)})


class RegisterView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user = serializer.save()
            token = serializer.context.get("verification_token")
            link = build_verification_link(user, token)
            email_sent = send_verification_email(user, link)
            secret_code_sent = generate_and_send_adda_secret_code(user)
        data = MeSerializer(user, context={"request": request}).data
        return Response(
            {
                "user": data,
                "email_verification_sent": email_sent,
                "secret_code_sent": secret_code_sent,
                "detail": "Account created. Check your Gmail for your verification link and 5-digit ADDA গোপন কোড.",
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        remember_me = serializer.validated_data.get("remember_me", False)

        if not user.adda_secret_code_hash:
            generate_and_send_adda_secret_code(user)

        login(request, user)
        request.session.set_expiry(settings.SESSION_COOKIE_AGE if remember_me else 0)
        session = UserSession.objects.create(
            user=user,
            session_key=request.session.session_key,
            ip_address=_client_ip(request),
            user_agent=request.META.get("HTTP_USER_AGENT", "")[:300],
            device=_device_label(request),
        )
        return Response(
            {
                "user": MeSerializer(user, context={"request": request}).data,
                "session": SessionSerializer(session, context={"request": request}).data,
            }
        )


class VerifySecretCodeView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [IsAuthenticated]

    def post(self, request):
        code = request.data.get("code", "")
        if verify_adda_secret_code(request.user, code):
            return Response({"unlocked": True, "detail": "ADDA unlocked."})
        return Response(
            {"detail": "ভুল ADDA গোপন কোড! আপনার Gmail চেক করে সঠিক ৫ ডিজিট দিন।"},
            status=status.HTTP_400_BAD_REQUEST,
        )


class ResendSecretCodeView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [IsAuthenticated]

    def post(self, request):
        sent = generate_and_send_adda_secret_code(request.user)
        if not sent:
            return Response(
                {"detail": "এই মুহূর্তে ইমেইল পাঠানো যায়নি, একটু পর আবার চেষ্টা করুন।"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response({"detail": "আপনার Gmail-এ নতুন ৫ ডিজিটের ADDA গোপন কোড পাঠানো হয়েছে।"})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        key = request.session.session_key
        if key:
            UserSession.objects.filter(user=request.user, session_key=key).delete()
        logout(request)
        return Response({"detail": "Signed out."})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(MeSerializer(request.user, context={"request": request}).data)


class VerifyEmailView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, error = read_email_verification_token(serializer.validated_data["token"])
        if error == "expired":
            return Response({"detail": "This verification link has expired. Request a new one."}, status=400)
        if user is None:
            return Response({"detail": "Invalid verification link."}, status=400)
        if user.is_verified:
            return Response({"detail": "Email already verified."})
        user.is_verified = True
        user.verified_at = user.last_seen_at
        user.save(update_fields=["is_verified", "verified_at"])
        return Response({"detail": "Your email address has been verified. Welcome to ADDA!"})


class ResendVerificationView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"].lower()).first()
        # Do not reveal whether the account exists.
        if user and not user.is_verified:
            from apps.accounts.tokens import make_email_verification_token

            link = build_verification_link(user, make_email_verification_token(user))
            send_verification_email(user, link)
        return Response({"detail": "If an unverified account exists for this email, a new verification link has been sent."})


class ForgotPasswordView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            token = default_token_generator.make_token(user)
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?uid={uid}&token={token}"
            send_password_reset_email(user, link)
        # Generic response — prevents account enumeration.
        return Response({"detail": "If an account exists for this email, a password reset link has been sent."})


class ResetPasswordView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(data["uid"])), is_active=True)
        except (User.DoesNotExist, ValueError, TypeError):
            return Response({"detail": "Invalid or expired reset link."}, status=400)
        if not default_token_generator.check_token(user, data["token"]):
            return Response({"detail": "Invalid or expired reset link."}, status=400)
        user.set_password(data["password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Your password has been reset. You can now sign in with the new password."})


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        # Security: invalidate every other session after a password change.
        current_key = request.session.session_key
        UserSession.objects.filter(user=user).exclude(session_key=current_key).delete()
        from django.contrib.sessions.models import Session
        from django.utils import timezone

        Session.objects.filter(expire_date__gt=timezone.now()).exclude(session_key=current_key).delete()
        return Response({"detail": "Password updated. All other sessions have been signed out."})


class SessionListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        sessions = UserSession.objects.filter(user=request.user)
        return Response(SessionSerializer(sessions, many=True, context={"request": request}).data)


class SessionDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, session_key):
        from django.contrib.sessions.models import Session

        target = UserSession.objects.filter(user=request.user, session_key=session_key).first()
        if target is None:
            return Response({"detail": "Session not found."}, status=404)
        Session.objects.filter(session_key=session_key).delete()
        target.delete()
        return Response({"detail": "Session signed out."})


class LogoutAllView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from django.contrib.sessions.models import Session

        current_key = request.session.session_key
        Session.objects.filter(expire_date__gt=timezone_now()).exclude(session_key=current_key).delete()
        UserSession.objects.filter(user=request.user).exclude(session_key=current_key).delete()
        return Response({"detail": "Signed out from all other devices."})


def timezone_now():
    from django.utils import timezone

    return timezone.now()


class DeleteAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = DeleteAccountSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            request.user.anonymize()
            key = request.session.session_key
            UserSession.objects.filter(user=request.user).delete()
            if key:
                from django.contrib.sessions.models import Session

                Session.objects.filter(session_key=key).delete()
        logout(request)
        return Response({"detail": "Your account has been deleted. We're sorry to see you go."})


class JWTTokenView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"
    """
    Token authentication for non-browser clients (future Android/Windows apps).
    Accepts the same identifier field as /api/auth/login/ (username or email).
    """

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": MeSerializer(user, context={"request": request}).data,
            }
        )


class JWTRefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response({"detail": "Refresh token is required."}, status=400)
        try:
            refresh = RefreshToken(refresh_token)
        except TokenError:
            return Response({"detail": "Invalid or expired refresh token."}, status=401)
        return Response({"access": str(refresh.access_token)})