from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import UserMiniSerializer
from apps.contacts.models import BlockedUser, Contact, ContactRequest
from apps.privacy.services import can_see_profile_picture


class ContactSerializer(serializers.ModelSerializer):
    contact = UserMiniSerializer(read_only=True)

    class Meta:
        model = Contact
        fields = ["id", "contact", "nickname", "created_at"]


class ContactRequestSerializer(serializers.ModelSerializer):
    from_user = UserMiniSerializer(read_only=True)
    to_user = UserMiniSerializer(read_only=True)

    class Meta:
        model = ContactRequest
        fields = ["id", "from_user", "to_user", "message", "status", "created_at", "responded_at"]


class SendContactRequestSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=32)
    message = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class RespondContactRequestSerializer(serializers.Serializer):
    ACTION_ACCEPT = "accept"
    ACTION_REJECT = "reject"
    action = serializers.ChoiceField(choices=[ACTION_ACCEPT, ACTION_REJECT])


class BlockSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=32)


class UserSearchResultSerializer(serializers.Serializer):
    """Search results with privacy-aware profile preview."""

    id = serializers.IntegerField()
    username = serializers.CharField()
    full_name = serializers.CharField()
    avatar = serializers.SerializerMethodField()
    is_verified = serializers.BooleanField()
    is_contact = serializers.BooleanField()
    request_sent = serializers.BooleanField()
    request_received = serializers.BooleanField()
    is_blocked = serializers.BooleanField()

    def get_avatar(self, obj):
        if obj.get("is_blocked"):
            return None
        profile = getattr(obj["user"], "profile", None)
        if profile and profile.avatar:
            viewer = self.context.get("request").user
            from apps.privacy.services import can_see_profile_picture

            if not can_see_profile_picture(viewer, obj["user"]):
                return None
            request = self.context.get("request")
            url = profile.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None
