"""Conversation serializers with unread counts, last message, presence-aware peer info."""
from __future__ import annotations

from rest_framework import serializers

from apps.accounts.serializers import UserMiniSerializer
from apps.conversations.models import Conversation, ConversationMember
from apps.privacy.services import can_see_online, can_see_last_seen


def _attachment_url(attachment, request=None) -> str | None:
    if attachment is None:
        return None
    file_field = getattr(attachment, "file", None)
    if file_field and getattr(file_field, "name", None):
        try:
            url = file_field.url
        except Exception:
            url = None
        if url:
            return request.build_absolute_uri(url) if request else url
    for attr in ("url", "file_url"):
        val = getattr(attachment, attr, None)
        if isinstance(val, str) and val:
            return request.build_absolute_uri(val) if request else val
    return None


class ConversationMemberSerializer(serializers.ModelSerializer):
    user = UserMiniSerializer(read_only=True)
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = ConversationMember
        fields = ["id", "user", "role", "joined_at", "is_online"]

    def get_is_online(self, obj):
        import asgiref.sync

        from common.presence import presence

        try:
            return asgiref.sync.async_to_sync(presence.is_online)(obj.user_id)
        except Exception:
            return False


class ConversationSerializer(serializers.ModelSerializer):
    id = serializers.CharField()
    is_group = serializers.SerializerMethodField()
    title = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()
    other_user = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()
    muted = serializers.SerializerMethodField()
    members = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id", "conversation_type", "is_group", "title", "avatar", "other_user",
            "last_message", "unread_count", "my_role", "muted", "members",
            "member_count", "disappearing_duration", "created_at", "updated_at",
        ]

    def get_is_group(self, obj):
        return obj.conversation_type == Conversation.TYPE_GROUP

    def _membership(self, obj):
        return getattr(obj, "_my_membership", None)

    def get_my_role(self, obj):
        membership = self._membership(obj)
        return membership.role if membership else None

    def get_muted(self, obj):
        membership = self._membership(obj)
        return membership.is_muted if membership else False

    def _other_user(self, obj):
        cached = getattr(self, "_cached_other", None)
        if cached is not None and getattr(self, "_cached_other_id", None) == obj.pk:
            return cached
        viewer = self.context["request"].user
        other_member = (
            obj.members.select_related("user__profile").filter(is_active=True).exclude(user=viewer).first()
        )
        if other_member is None:
            self._cached_other, self._cached_other_id = None, obj.pk
            return None
        user = other_member.user
        data = UserMiniSerializer(user, context=self.context).data
        data["is_online"] = can_see_online(viewer, user)
        data["last_seen"] = can_see_last_seen(viewer, user)
        self._cached_other, self._cached_other_id = data, obj.pk
        return data

    def get_title(self, obj):
        if obj.conversation_type == Conversation.TYPE_GROUP:
            group = getattr(obj, "group", None)
            return group.name if group else "Group"
        other = self._other_user(obj)
        return other["full_name"] if other else "Chat"

    def get_avatar(self, obj):
        request = self.context.get("request")
        if obj.conversation_type == Conversation.TYPE_GROUP:
            group = getattr(obj, "group", None)
            if group and group.avatar:
                return _attachment_url(group.avatar, request)
            return None
        other = self._other_user(obj)
        return other.get("avatar") if other else None

    def get_other_user(self, obj):
        if obj.conversation_type == Conversation.TYPE_DIRECT:
            return self._other_user(obj)
        return None

    def get_last_message(self, obj):
        message = getattr(obj, "_last_message", None)
        if message is None:
            return None
        return {
            "id": str(message.pk),
            "sender_id": message.sender_id,
            "sender_name": message.sender.display_name,
            "type": message.type,
            "snippet": message.preview_text(),
            "created_at": message.created_at,
            "is_deleted": message.is_deleted,
        }

    def get_unread_count(self, obj):
        return getattr(obj, "_unread_count", 0)

    def get_members(self, obj):
        if obj.conversation_type != Conversation.TYPE_GROUP:
            return None
        members = obj.members.select_related("user__profile").filter(is_active=True).order_by("joined_at")
        return ConversationMemberSerializer(members, many=True, context=self.context).data

    def get_member_count(self, obj):
        return obj.members.filter(is_active=True).count()