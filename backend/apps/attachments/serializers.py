from rest_framework import serializers

from apps.attachments.models import Attachment


class AttachmentSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ["id", "url", "name", "mime", "size", "kind", "duration", "created_at"]

    def get_url(self, obj):
        request = self.context.get("request")
        url = obj.file_url
        return request.build_absolute_uri(url) if request else url
