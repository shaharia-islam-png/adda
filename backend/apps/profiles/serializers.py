from rest_framework import serializers

from apps.accounts.models import User
from apps.privacy.services import (
    can_see_last_seen,
    can_see_online,
    can_see_profile_picture,
)
from apps.profiles.models import UserProfile
from common.utils import validate_image_upload


class OwnProfileSerializer(serializers.Serializer):
    """Validates profile edits for the signed-in user (avatar handled as multipart)."""

    username = serializers.CharField(max_length=32, required=False)
    full_name = serializers.CharField(max_length=80, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, allow_null=True)
    bio = serializers.CharField(max_length=280, required=False, allow_blank=True)
    avatar = serializers.ImageField(required=False, allow_null=True)

    def validate_username(self, value):
        user = self.context["request"].user
        value = value.strip().lower()
        from apps.accounts.models import User as UserModel

        if UserModel.objects.filter(username__iexact=value).exclude(pk=user.pk).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate_phone(self, value):
        user = self.context["request"].user
        if value in (None, ""):
            return None
        from apps.accounts.models import User as UserModel

        if UserModel.objects.filter(phone=value.strip()).exclude(pk=user.pk).exists():
            raise serializers.ValidationError("This phone number is already in use.")
        return value.strip()

    def validate_avatar(self, value):
        if value:
            validate_image_upload(value)
        return value


class PublicProfileSerializer(serializers.ModelSerializer):
    """Viewing another user's profile — respects privacy settings and blocking."""

    username = serializers.CharField(source="user.username", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    is_verified = serializers.BooleanField(source="user.is_verified", read_only=True)
    is_online = serializers.SerializerMethodField()
    last_seen = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = UserProfile
        fields = [
            "username", "full_name", "is_verified", "bio",
            "avatar_url", "is_online", "last_seen",
        ]

    def _viewer(self):
        return self.context.get("viewer")

    def get_avatar_url(self, obj):
        viewer = self._viewer()
        if viewer and not can_see_profile_picture(viewer, obj.user):
            return None
        return obj.avatar_url

    def get_is_online(self, obj):
        viewer = self._viewer()
        if viewer is None or not can_see_online(viewer, obj.user):
            return None
        from asgiref.sync import async_to_sync

        from common.presence import presence

        try:
            return async_to_sync(presence.is_online)(obj.user_id)
        except Exception:
            return None

    def get_last_seen(self, obj):
        viewer = self._viewer()
        if viewer is None:
            return None
        return can_see_last_seen(viewer, obj.user)
