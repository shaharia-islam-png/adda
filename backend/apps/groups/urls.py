from django.urls import path

from apps.groups.views import (
    GroupDetailView,
    GroupInviteView,
    GroupJoinView,
    GroupListView,
    GroupMemberDeleteView,
    GroupMemberRoleView,
    GroupMembersView,
)

urlpatterns = [
    path("", GroupListView.as_view(), name="group-list"),
    path("join/<str:code>/", GroupJoinView.as_view(), name="group-join"),
    path("<uuid:conversation_id>/", GroupDetailView.as_view(), name="group-detail"),
    path("<uuid:conversation_id>/members/", GroupMembersView.as_view(), name="group-members-add"),
    path("<uuid:conversation_id>/members/<int:user_id>/", GroupMemberDeleteView.as_view(), name="group-member-delete"),
    path("<uuid:conversation_id>/members/<int:user_id>/role/", GroupMemberRoleView.as_view(), name="group-member-role"),
    path("<uuid:conversation_id>/invite/", GroupInviteView.as_view(), name="group-invite"),
]
