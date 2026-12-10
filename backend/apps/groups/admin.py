from django.contrib import admin

from apps.groups.models import Group


@admin.register(Group)
class GroupAdmin(admin.ModelAdmin):
    list_display = ("name", "conversation", "member_count", "has_avatar", "invite_code", "created_at")
    search_fields = ("name", "conversation__id", "invite_code")
    readonly_fields = ("conversation", "created_at", "updated_at")

    @admin.display(description="Members")
    def member_count(self, obj):
        return obj.conversation.members.filter(is_active=True).count()

    @admin.display(boolean=True, description="Avatar")
    def has_avatar(self, obj):
        return obj.avatar is not None
