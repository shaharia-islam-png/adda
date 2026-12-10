from django.core.management.base import BaseCommand

from apps.messages.tasks import purge_disappearing_messages


class Command(BaseCommand):
    help = "Hard-delete disappearing messages whose timer has elapsed."

    def handle(self, *args, **options):
        count = purge_disappearing_messages()
        self.stdout.write(self.style.SUCCESS(f"Purged {count} expired message(s)."))
