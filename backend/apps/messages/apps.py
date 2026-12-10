from django.apps import AppConfig


class MessagesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.messages"
    label = "chat"  # django.contrib.messages owns the "messages" label
    verbose_name = "Messages"
