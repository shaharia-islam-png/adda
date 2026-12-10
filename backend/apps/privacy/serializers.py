from rest_framework import serializers

from apps.privacy.models import UserPrivacySettings


class PrivacySettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPrivacySettings
        fields = [
            "online_status_visibility",
            "last_seen_visibility",
            "profile_picture_visibility",
            "story_visibility",
            "read_receipts_enabled",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]
