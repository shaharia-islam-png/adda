from django.urls import path

from apps.conversations.views import (
    ConversationDetailView,
    ConversationListView,
    ConversationMembersView,
    ConversationReadView,
    DirectConversationCreateView,
    UnreadTotalView,
)
from apps.messages.views import (
    ConversationMessageCreateView,
    ConversationMessageListView,
    GlobalMessageSearchView,
)

urlpatterns = [
    path("", ConversationListView.as_view(), name="conversation-list"),
    path("direct/", DirectConversationCreateView.as_view(), name="conversation-direct"),
    path("unread-total/", UnreadTotalView.as_view(), name="conversation-unread-total"),
    path("search-messages/", GlobalMessageSearchView.as_view(), name="message-global-search"),
    path("<uuid:conversation_id>/", ConversationDetailView.as_view(), name="conversation-detail"),
    path("<uuid:conversation_id>/members/", ConversationMembersView.as_view(), name="conversation-members"),
    path("<uuid:conversation_id>/read/", ConversationReadView.as_view(), name="conversation-read"),
    path("<uuid:conversation_id>/messages/", ConversationMessageListView.as_view(), name="conversation-messages"),
    path("<uuid:conversation_id>/messages/send/", ConversationMessageCreateView.as_view(), name="conversation-message-send"),
]
