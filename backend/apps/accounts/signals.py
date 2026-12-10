"""Auto-create companion records for every new user."""
from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_user_companions(sender, instance, created, **kwargs):
    if not created:
        return
    from apps.notifications.models import UserNotificationSettings
    from apps.privacy.models import UserPrivacySettings
    from apps.profiles.models import UserProfile

    UserProfile.objects.get_or_create(user=instance)
    UserPrivacySettings.objects.get_or_create(user=instance)
    UserNotificationSettings.objects.get_or_create(user=instance)
