from django.db import models

from apps.accounts.models import User


class Attachment(models.Model):
    """
    An uploaded file (image, video, voice note, document).

    Files are stored via the configured storage backend (local filesystem in
    development; S3/Cloudinary boundaries are prepared in settings).
    """

    KIND_IMAGE = "image"
    KIND_VIDEO = "video"
    KIND_VOICE = "voice"
    KIND_FILE = "file"
    KIND_STORY = "story"
    KIND_CHOICES = [
        (KIND_IMAGE, "Image"),
        (KIND_VIDEO, "Video"),
        (KIND_VOICE, "Voice"),
        (KIND_FILE, "File"),
        (KIND_STORY, "Story media"),
    ]

    file = models.FileField(upload_to="uploads/%Y/%m/")
    uploader = models.ForeignKey(User, on_delete=models.CASCADE, related_name="attachments")
    name = models.CharField(max_length=160)
    mime = models.CharField(max_length=80)
    size = models.PositiveIntegerField()
    kind = models.CharField(max_length=10, choices=KIND_CHOICES)
    duration = models.FloatField(null=True, blank=True, help_text="Audio/video duration in seconds.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["uploader", "created_at"])]

    def __str__(self):
        return f"{self.kind}:{self.name}"

    @property
    def file_url(self) -> str:
        return self.file.url
