from django.contrib import admin

from apps.stories.models import Story, StoryReaction, StoryView


@admin.register(Story)
class StoryAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "type", "visibility", "created_at", "expires_at", "view_count")
    list_filter = ("type", "visibility")
    search_fields = ("user__username", "text", "caption")
    readonly_fields = ("id", "user", "type", "media", "text", "caption", "background", "visibility", "created_at", "expires_at")

    @admin.display(description="Views")
    def view_count(self, obj):
        return obj.views.count()

    def has_add_permission(self, request):
        return False


@admin.register(StoryView)
class StoryViewAdmin(admin.ModelAdmin):
    list_display = ("story", "viewer", "viewed_at")
    search_fields = ("viewer__username",)
    readonly_fields = ("story", "viewer", "viewed_at")

    def has_add_permission(self, request):
        return False


@admin.register(StoryReaction)
class StoryReactionAdmin(admin.ModelAdmin):
    list_display = ("story", "user", "emoji", "created_at")
    search_fields = ("user__username",)
    readonly_fields = ("story", "user", "emoji", "created_at")

    def has_add_permission(self, request):
        return False
