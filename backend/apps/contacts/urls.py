from django.urls import path

from apps.contacts.views import (
    BlockedListView,
    BlockView,
    ContactDeleteView,
    ContactListView,
    ContactRequestCreateView,
    ContactRequestListView,
    ContactRequestRespondView,
    SearchUsersView,
)

urlpatterns = [
    path("", ContactListView.as_view(), name="contact-list"),
    path("<int:contact_id>/", ContactDeleteView.as_view(), name="contact-delete"),
    path("requests/", ContactRequestListView.as_view(), name="contact-request-list"),
    path("requests/send/", ContactRequestCreateView.as_view(), name="contact-request-send"),
    path("requests/<int:request_id>/respond/", ContactRequestRespondView.as_view(), name="contact-request-respond"),
    path("search/", SearchUsersView.as_view(), name="contact-search"),
    path("block/", BlockView.as_view(), name="contact-block"),
    path("blocked/", BlockedListView.as_view(), name="contact-blocked-list"),
]
