from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import UserMiniSerializer
from apps.conversations.serializers import ConversationSerializer
from apps.groups.models import Group
from common.utils import validate_image_upload


class GroupDetailSerializer(ConversationSerializer):
    """Conversation view enriched with group info."""

    group_id = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    invite_code = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ["group_id", "description", "invite_code", "created_by"]

    def get_group_id(self, obj):
        group = getattr(obj, "group", None)
        return group.pk if group else None

    def get_description(self, obj):
        group = getattr(obj, "group", None)
        return group.description if group else ""

    def get_invite_code(self, obj):
        group = getattr(obj, "group", None)
        membership = self._membership(obj)
        if group and membership and membership.is_admin_or_owner():
            return group.invite_code
        return None

    def get_created_by(self, obj):
        if obj.created_by is None:
            return None
        return UserMiniSerializer(obj.created_by, context=self.context).data


class CreateGroupSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80, min_length=1)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    member_usernames = serializers.ListField(
        child=serializers.CharField(max_length=32), required=False, default=list, max_length=200
    )
    avatar = serializers.ImageField(required=False, allow_null=True)

    def validate_avatar(self, value):
        if value:
            validate_image_upload(value)
        return value


class UpdateGroupSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80, required=False)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True)
    avatar = serializers.ImageField(required=False, allow_null=True)

    def validate_avatar(self, value):
        if value:
            validate_image_upload(value)
        return value


class AddMembersSerializer(serializers.Serializer):
    usernames = serializers.ListField(child=serializers.CharField(max_length=32), max_length=200)


class RoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=["admin", "member"])
