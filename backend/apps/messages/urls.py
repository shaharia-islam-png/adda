from django.urls import path

from apps.messages.views import (
    ConversationMessageListView,
    ForwardMessageView,
    GlobalMessageSearchView,
    MessageDeleteView,
    MessageEditView,
    MessagePinView,
    MessageReactView,
)

urlpatterns = [
    path("search/", GlobalMessageSearchView.as_view(), name="message-search"),
    path("forward/", ForwardMessageView.as_view(), name="message-forward"),
    path("<uuid:message_id>/react/", MessageReactView.as_view(), name="message-react"),
    path("<uuid:message_id>/edit/", MessageEditView.as_view(), name="message-edit"),
    path("<uuid:message_id>/delete/", MessageDeleteView.as_view(), name="message-delete"),
    path("<uuid:message_id>/pin/", MessagePinView.as_view(), name="message-pin"),
]
