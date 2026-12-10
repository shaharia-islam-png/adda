from django.contrib import admin

from apps.conversations.models import Conversation, ConversationMember


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ("id", "conversation_type", "created_by", "created_at", "updated_at")
    list_filter = ("conversation_type",)
    search_fields = ("id", "created_by__username")
    readonly_fields = ("id", "direct_key", "created_at", "updated_at")


@admin.register(ConversationMember)
class ConversationMemberAdmin(admin.ModelAdmin):
    list_display = ("user", "conversation", "role", "joined_at", "last_read_at", "is_active")
    list_filter = ("role", "is_active")
    search_fields = ("user__username", "conversation__id")
    readonly_fields = ("joined_at", "left_at")
