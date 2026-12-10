"""
Manual maintenance commands (useful without Celery beat):

  python manage.py expire_stories
  python manage.py purge_disappearing
"""
from django.core.management.base import BaseCommand

from apps.stories.tasks import expire_stories


class Command(BaseCommand):
    help = "Delete expired stories (and their media files)."

    def handle(self, *args, **options):
        count = expire_stories()
        self.stdout.write(self.style.SUCCESS(f"Deleted {count} expired story/stories."))
