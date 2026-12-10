from django.contrib import admin

from apps.profiles.models import UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "bio_preview", "updated_at")
    search_fields = ("user__username", "user__email", "bio")
    readonly_fields = ("user", "updated_at")

    @admin.display(description="Bio")
    def bio_preview(self, obj):
        return (obj.bio[:60] + "…") if len(obj.bio) > 60 else obj.bio
