"""Account serializers: registration, login, password flows, session listing."""
from __future__ import annotations

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.accounts.models import UserSession
from apps.accounts.tokens import make_email_verification_token
from common.utils import validate_image_upload

User = get_user_model()


class UserMiniSerializer(serializers.ModelSerializer):
    """Lightweight identity used across conversations, messages, stories..."""

    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "full_name", "avatar", "is_verified"]

    def get_avatar(self, obj):
        profile = getattr(obj, "profile", None)
        if profile and profile.avatar:
            request = self.context.get("request")
            url = profile.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    password_confirm = serializers.CharField(write_only=True, trim_whitespace=False)
    avatar = serializers.ImageField(required=False, allow_null=True, write_only=True)
    accept_terms = serializers.BooleanField(write_only=True)

    class Meta:
        model = User
        fields = ["username", "email", "full_name", "phone", "password", "password_confirm", "avatar", "accept_terms"]

    # ------------------------------------------------------------------
    def validate_username(self, value):
        value = value.strip().lower()
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        if attrs.pop("password_confirm") != attrs["password"]:
            raise serializers.ValidationError({"password_confirm": "Passwords do not match."})
        if not attrs.pop("accept_terms"):
            raise serializers.ValidationError({"accept_terms": "You must accept the Terms and Conditions."})
        errors = []
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as exc:
            errors.extend(exc.messages)
        if errors:
            raise serializers.ValidationError({"password": errors})
        return attrs

    def validate_avatar(self, value):
        if value:
            validate_image_upload(value)
        return value

    # ------------------------------------------------------------------
    def create(self, validated_data):
        avatar = validated_data.pop("avatar", None)
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.username = user.username.lower()
        user.email = user.email.lower()
        user.set_password(password)
        user.save()
        if avatar:
            user.profile.avatar.save(avatar.name, avatar, save=True)
        # Defer the actual email send to the view so failures are observable there.
        self.context["verification_token"] = make_email_verification_token(user)
        return user


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text="Username or email.")
    password = serializers.CharField(trim_whitespace=False)
    remember_me = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        identifier = attrs["identifier"].strip().lower()
        password = attrs["password"]
        lookup = "username" if User.objects.filter(username__iexact=identifier).exists() else "email"
        user = User.objects.filter(**{f"{lookup}__iexact": identifier}).first()
        if user is None:
            raise serializers.ValidationError({"detail": "Invalid username/email or password."})
        authed = authenticate(username=user.username, password=password)
        if authed is None:
            raise serializers.ValidationError({"detail": "Invalid username/email or password."})
        if not authed.is_active:
            raise serializers.ValidationError({"detail": "This account has been deactivated."})
        from django.conf import settings

        if getattr(settings, "REQUIRE_EMAIL_VERIFICATION", False) and not authed.is_verified:
            raise serializers.ValidationError(
                {"detail": "Please verify your email address before signing in. Check your inbox for the verification link."}
            )
        attrs["user"] = authed
        return attrs


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField()


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    password_confirm = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password_confirm"):
            raise serializers.ValidationError({"password_confirm": "Passwords do not match."})
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages})
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password_confirm = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Your current password is incorrect.")
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs.pop("new_password_confirm"):
            raise serializers.ValidationError({"new_password_confirm": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"], self.context["request"].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": exc.messages})
        return attrs


class DeleteAccountSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Password is incorrect.")
        return value


class MeSerializer(serializers.ModelSerializer):
    """Full "me" payload: identity + profile + privacy summary in one call."""

    avatar = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    online_status_visibility = serializers.SerializerMethodField()
    last_seen_visibility = serializers.SerializerMethodField()
    profile_picture_visibility = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "full_name", "phone", "is_verified",
            "date_joined", "last_seen_at", "avatar", "bio",
            "online_status_visibility", "last_seen_visibility", "profile_picture_visibility",
        ]

    def get_avatar(self, obj):
        profile = getattr(obj, "profile", None)
        if profile and profile.avatar:
            request = self.context.get("request")
            url = profile.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None

    def get_bio(self, obj):
        profile = getattr(obj, "profile", None)
        return profile.bio if profile else ""

    def _privacy(self, obj):
        return getattr(obj, "privacy_settings", None)

    def get_online_status_visibility(self, obj):
        privacy = self._privacy(obj)
        return privacy.online_status_visibility if privacy else "contacts"

    def get_last_seen_visibility(self, obj):
        privacy = self._privacy(obj)
        return privacy.last_seen_visibility if privacy else "contacts"

    def get_profile_picture_visibility(self, obj):
        privacy = self._privacy(obj)
        return privacy.profile_picture_visibility if privacy else "everyone"


class SessionSerializer(serializers.ModelSerializer):
    is_current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = ["id", "session_key", "ip_address", "device", "user_agent", "created_at", "last_activity", "is_current"]
        read_only_fields = fields

    def get_is_current(self, obj):
        return obj.session_key == self.context["request"].session.session_key
