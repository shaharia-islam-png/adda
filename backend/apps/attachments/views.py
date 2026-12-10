"""Upload endpoints: message attachments, avatars are handled by the profiles app."""
from __future__ import annotations

from django.conf import settings
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.attachments.models import Attachment
from apps.attachments.serializers import AttachmentSerializer
from common.utils import sanitize_filename, validate_upload


class AttachmentUploadView(APIView):
    """POST multipart `file` (+ optional `duration` for voice notes)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "uploads"

    def post(self, request):
        uploaded = request.FILES.get("file")
        if uploaded is None:
            return Response({"detail": "No file provided."}, status=400)
        try:
            kind = validate_upload(uploaded)
        except Exception as exc:
            detail = getattr(exc, "detail", None) or str(exc)
            if isinstance(detail, (list, tuple)):
                detail = "; ".join(str(d) for d in detail)
            return Response({"detail": detail}, status=400)

        duration = request.data.get("duration")
        try:
            duration = float(duration) if duration not in (None, "") else None
            if duration is not None and (duration < 0 or duration > 3600):
                duration = None
        except (TypeError, ValueError):
            duration = None

        attachment = Attachment.objects.create(
            file=None,  # placeholder; set below with a sanitized name
            uploader=request.user,
            name=sanitize_filename(uploaded.name),
            mime=(uploaded.content_type or "").lower().split(";")[0].strip(),
            size=uploaded.size,
            kind=kind,
            duration=duration,
        )
        attachment.file.save(sanitize_filename(uploaded.name), uploaded, save=True)
        return Response(AttachmentSerializer(attachment, context={"request": request}).data, status=201)


class AttachmentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, attachment_id):
        attachment = Attachment.objects.filter(pk=attachment_id).first()
        if attachment is None:
            return Response({"detail": "Attachment not found."}, status=404)
        return Response(AttachmentSerializer(attachment, context={"request": request}).data)

    def delete(self, request, attachment_id):
        """Only the uploader may delete an attachment that is not yet linked to a message."""
        attachment = Attachment.objects.filter(pk=attachment_id, uploader=request.user).first()
        if attachment is None:
            return Response({"detail": "Attachment not found."}, status=404)
        from apps.messages.models import MessageAttachment

        if MessageAttachment.objects.filter(attachment=attachment).exists():
            return Response({"detail": "This file is already attached to a message."}, status=400)
        attachment.file.delete(save=False)
        attachment.delete()
        return Response({"detail": "Attachment deleted."})
