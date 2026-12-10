"""Shared helpers: upload validation, filename sanitizing, direct-pair keys."""
from __future__ import annotations

import hashlib
import re

from django.conf import settings
from django.core.exceptions import ValidationError

# MIME type -> logical kind. Kept deliberately tight; extend per deployment needs.
ALLOWED_UPLOAD_TYPES: dict[str, str] = {
    # images
    "image/jpeg": "image",
    "image/png": "image",
    "image/webp": "image",
    "image/gif": "image",
    # video
    "video/mp4": "video",
    "video/webm": "video",
    "video/quicktime": "video",
    # audio (voice messages + audio files)
    "audio/webm": "voice",
    "audio/ogg": "voice",
    "audio/mpeg": "voice",
    "audio/mp4": "voice",
    "audio/wav": "voice",
    "audio/x-wav": "voice",
    # documents
    "application/pdf": "file",
    "text/plain": "file",
    "application/msword": "file",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "file",
    "application/vnd.ms-excel": "file",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "file",
    "application/vnd.ms-powerpoint": "file",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "file",
    "application/zip": "file",
}

IMAGE_MIME_PREFIX = "image/"

FILENAME_SAFE = re.compile(r"[^\w\-. ()\[\]]+")


def kind_for_mime(mime: str) -> str | None:
    return ALLOWED_UPLOAD_TYPES.get((mime or "").lower().split(";")[0].strip())


def validate_upload(file_obj, max_bytes: int | None = None) -> str:
    """
    Validates an uploaded file (size + MIME whitelist). Returns the logical kind.
    Raises ValidationError with a user-facing message when rejected.
    """
    limit = max_bytes or getattr(settings, "MAX_UPLOAD_BYTES", 25 * 1024 * 1024)
    if file_obj.size == 0:
        raise ValidationError("The uploaded file is empty.")
    if file_obj.size > limit:
        mb = limit // (1024 * 1024)
        raise ValidationError(f"File is too large. Maximum allowed size is {mb} MB.")

    mime = (file_obj.content_type or "").lower().split(";")[0].strip()
    kind = kind_for_mime(mime)
    if kind is None:
        raise ValidationError("This file type is not allowed. " "Images, video, audio, PDF, Office documents, plain text and ZIP are supported.")

    if kind == "image":
        _verify_image(file_obj)
    return kind


def _verify_image(file_obj) -> None:
    """Prevent fake-image uploads: Pillow must be able to open and verify it."""
    from PIL import Image

    try:
        file_obj.file.seek(0)
        with Image.open(file_obj.file) as img:
            img.verify()
        file_obj.file.seek(0)
        with Image.open(file_obj.file) as img:
            img.load()
        file_obj.file.seek(0)
    except Exception:
        raise ValidationError("The file is not a valid image.")


def validate_image_upload(file_obj) -> None:
    """Strictly for avatars/group pictures: must be an image under the avatar limit."""
    if file_obj.size > getattr(settings, "MAX_AVATAR_BYTES", 5 * 1024 * 1024):
        raise ValidationError("Profile pictures must be smaller than 5 MB.")
    mime = (file_obj.content_type or "").lower().split(";")[0].strip()
    if not mime.startswith(IMAGE_MIME_PREFIX):
        raise ValidationError("Profile pictures must be image files.")
    _verify_image(file_obj)


def sanitize_filename(name: str) -> str:
    base = (name or "file").rsplit("/", 1)[-1].rsplit("\\", 1)[-1]
    base = FILENAME_SAFE.sub("_", base).strip() or "file"
    return base[:120]


def direct_pair_key(user_id_a, user_id_b) -> str:
    """Stable unique key identifying a 1:1 conversation between two users."""
    a, b = sorted([str(user_id_a), str(user_id_b)])
    return hashlib.sha256(f"direct:{a}:{b}".encode()).hexdigest()[:48]
