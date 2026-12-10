"""
Admin: message metadata is managed here, but message *content* is never exposed
to staff — private conversations stay private.
"""
from django.contrib import admin

from apps.messages.models import Message, MessageAttachment, MessageReaction, MessageReceipt


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ("id", "conversation", "sender", "type", "created_at", "is_deleted", "expires_at")
    list_filter = ("type", "is_deleted", "is_pinned")
    search_fields = ("sender__username", "id")
    readonly_fields = (
        "id", "conversation", "sender", "type", "reply_to", "story", "forwarded_from_name",
        "client_id", "expires_at", "is_edited", "edited_at", "is_deleted", "deleted_at",
        "is_pinned", "pinned_at", "created_at",
    )
    # NOTE: `content` intentionally excluded — admin sees metadata only.

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(MessageAttachment)
class MessageAttachmentAdmin(admin.ModelAdmin):
    list_display = ("message", "attachment")
    search_fields = ("message__id",)
    readonly_fields = ("message", "attachment")

    def has_add_permission(self, request):
        return False


@admin.register(MessageReaction)
class MessageReactionAdmin(admin.ModelAdmin):
    list_display = ("message", "user", "emoji", "created_at")
    search_fields = ("user__username", "message__id")
    readonly_fields = ("message", "user", "emoji", "created_at")

    def has_add_permission(self, request):
        return False


@admin.register(MessageReceipt)
class MessageReceiptAdmin(admin.ModelAdmin):
    list_display = ("message", "user", "status", "updated_at")
    list_filter = ("status",)
    search_fields = ("user__username", "message__id")
    readonly_fields = ("message", "user", "status", "updated_at")

    def has_add_permission(self, request):
        return False
