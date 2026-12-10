from django.urls import path

from apps.stories.views import (
    StoryCreateView,
    StoryDeleteView,
    StoryFeedView,
    StoryMarkViewedView,
    StoryReactView,
    StoryReplyView,
    StoryViewersView,
)

urlpatterns = [
    path("feed/", StoryFeedView.as_view(), name="story-feed"),
    path("", StoryCreateView.as_view(), name="story-create"),
    path("<uuid:story_id>/", StoryDeleteView.as_view(), name="story-delete"),
    path("<uuid:story_id>/viewers/", StoryViewersView.as_view(), name="story-viewers"),
    path("<uuid:story_id>/view/", StoryMarkViewedView.as_view(), name="story-view"),
    path("<uuid:story_id>/react/", StoryReactView.as_view(), name="story-react"),
    path("<uuid:story_id>/reply/", StoryReplyView.as_view(), name="story-reply"),
]
