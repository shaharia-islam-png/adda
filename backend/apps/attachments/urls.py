from django.urls import path

from apps.attachments.views import AttachmentDetailView, AttachmentUploadView

urlpatterns = [
    path("", AttachmentUploadView.as_view(), name="attachment-upload"),
    path("<int:attachment_id>/", AttachmentDetailView.as_view(), name="attachment-detail"),
]
