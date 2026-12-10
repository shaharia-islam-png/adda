from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.accounts.models import User, UserSession


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "full_name", "is_verified", "is_active", "last_seen_at", "created_at")
    list_filter = ("is_active", "is_verified", "is_staff")
    search_fields = ("username", "email", "full_name", "phone")
    readonly_fields = ("last_login", "created_at", "updated_at", "last_seen_at")
    ordering = ("-created_at",)
    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("Personal info", {"fields": ("full_name", "email", "phone")}),
        ("Verification", {"fields": ("is_verified", "verified_at")}),
        ("Status", {"fields": ("last_seen_at",)}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Important dates", {"fields": ("last_login", "created_at", "updated_at")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("username", "email", "full_name", "password1", "password2")}),
    )


@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):
    list_display = ("user", "device", "ip_address", "created_at", "last_activity")
    search_fields = ("user__username", "user__email", "ip_address", "device")
    list_filter = ("device",)
    readonly_fields = ("user", "session_key", "ip_address", "user_agent", "device", "created_at", "last_activity")
