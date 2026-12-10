from rest_framework import serializers

from apps.notifications.models import Notification, UserNotificationSettings


class NotificationSerializer(serializers.ModelSerializer):
    actor = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ["id", "type", "title", "body", "data", "is_read", "created_at", "actor"]

    def get_actor(self, obj):
        if obj.actor is None:
            return None
        from apps.accounts.serializers import UserMiniSerializer

        return UserMiniSerializer(obj.actor, context=self.context).data


class NotificationSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserNotificationSettings
        fields = [
            "message_notifications",
            "call_notifications",
            "request_notifications",
            "story_notifications",
            "mention_notifications",
            "group_notifications",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]
