from rest_framework import serializers

from apps.accounts.serializers import UserMiniSerializer
from apps.messages.models import Message, MessageReceipt


class MessageAttachmentSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="attachment.id")
    url = serializers.SerializerMethodField()
    name = serializers.CharField(source="attachment.name")
    mime = serializers.CharField(source="attachment.mime")
    size = serializers.IntegerField(source="attachment.size")
    kind = serializers.CharField(source="attachment.kind")
    duration = serializers.FloatField(source="attachment.duration", allow_null=True)

    def get_url(self, obj):
        request = self.context.get("request")
        url = obj.attachment.file_url
        return request.build_absolute_uri(url) if request else url


class ReplyPreviewSerializer(serializers.Serializer):
    id = serializers.CharField()
    sender_name = serializers.SerializerMethodField()
    type = serializers.CharField()
    snippet = serializers.SerializerMethodField()

    def get_sender_name(self, obj):
        return obj.sender.display_name

    def get_snippet(self, obj):
        if obj.is_deleted:
            return "This message was deleted."
        return obj.preview_text()


class ReactionSerializer(serializers.Serializer):
    emoji = serializers.CharField()
    count = serializers.SerializerMethodField()
    user_ids = serializers.SerializerMethodField()

    def get_count(self, obj):
        return len(obj["user_ids"])

    def get_user_ids(self, obj):
        return obj["user_ids"]


def _receipt_summary(message, viewer) -> dict | None:
    """Aggregate per-recipient receipt status for the sender's own messages."""
    receipts = {
        r.user_id: r.status
        for r in message.receipts.all()
        if r.user_id != viewer.pk
    }
    if not receipts:
        return None
    statuses = set(receipts.values())
    if all(s == MessageReceipt.STATUS_SEEN for s in statuses):
        overall = MessageReceipt.STATUS_SEEN
    elif all(s in (MessageReceipt.STATUS_SEEN, MessageReceipt.STATUS_DELIVERED) for s in statuses):
        overall = MessageReceipt.STATUS_DELIVERED
    else:
        overall = MessageReceipt.STATUS_SENT
    return {
        "overall": overall,
        "delivered_count": sum(1 for s in receipts.values() if s in (MessageReceipt.STATUS_DELIVERED, MessageReceipt.STATUS_SEEN)),
        "seen_count": sum(1 for s in receipts.values() if s == MessageReceipt.STATUS_SEEN),
        "recipients": receipts,
    }


class MessageSerializer(serializers.ModelSerializer):
    id = serializers.CharField()
    conversation_id = serializers.CharField(read_only=True)
    sender = UserMiniSerializer(read_only=True)
    attachments = MessageAttachmentSerializer(source="attachment_links", many=True, read_only=True)
    reply_to = ReplyPreviewSerializer(read_only=True)
    reactions = serializers.SerializerMethodField()
    receipts = serializers.SerializerMethodField()
    my_receipt = serializers.SerializerMethodField()
    story_id = serializers.CharField(read_only=True, allow_null=True)

    class Meta:
        model = Message
        fields = [
            "id", "conversation_id", "sender", "type", "content",
            "attachments", "reply_to", "story_id", "forwarded_from_name",
            "client_id", "is_edited", "edited_at", "is_deleted", "is_pinned",
            "expires_at", "created_at", "reactions", "receipts", "my_receipt",
        ]

    def get_reactions(self, obj):
        grouped = {}
        for reaction in obj.reactions.all():
            grouped.setdefault(reaction.emoji, []).append(reaction.user_id)
        return [
            {"emoji": emoji, "count": len(user_ids), "user_ids": user_ids}
            for emoji, user_ids in grouped.items()
        ]

    def get_receipts(self, obj):
        viewer = self.context["request"].user
        if obj.sender_id != viewer.pk:
            return None
        return _receipt_summary(obj, viewer)

    def get_my_receipt(self, obj):
        viewer = self.context["request"].user
        receipt = next((r for r in obj.receipts.all() if r.user_id == viewer.pk), None)
        return receipt.status if receipt else None
