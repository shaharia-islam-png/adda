"""
Creates a realistic demo dataset for local development:

  python manage.py seed_demo

Accounts (password for all: adda-demo-2024):
  aya    (Aya Ibrahim)
  omar   (Omar Haddad)
  riya   (Riya Kapoor)
  dev    (Dev Patel)

Includes contacts, direct conversations with messages (reactions, receipts,
a pinned message), a group with all roles, and text stories. Safe to re-run:
existing demo users are reused, not duplicated. NOT for production use.
"""
from __future__ import annotations

import random

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User
from apps.contacts.models import Contact
from apps.conversations.services import (
    create_group_conversation,
    get_or_create_direct_conversation,
)
from apps.messages.models import MessageReaction
from apps.messages.services import create_message, set_pinned
from apps.notifications.services import notify
from apps.stories.models import Story

DEMO_PASSWORD = "adda-demo-2024"

PEOPLE = [
    ("aya", "Aya Ibrahim", "Product designer. Coffee-powered."),
    ("omar", "Omar Haddad", "Backend engineer, loves distributed systems."),
    ("riya", "Riya Kapoor", "Frontend developer & photographer."),
    ("dev", "Dev Patel", "QA lead. Breaks things professionally."),
]


class Command(BaseCommand):
    help = "Seed demo users, conversations, groups and stories for local development."

    def handle(self, *args, **options):
        users = {}
        for username, full_name, bio in PEOPLE:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": f"{username}@adda.demo",
                    "full_name": full_name,
                    "is_verified": True,
                    "verified_at": timezone.now(),
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save()
                self.stdout.write(f"Created user {username}")
            user.profile.bio = bio
            user.profile.save()
            users[username] = user

        # Everyone is contacts with everyone (first two alphabetical only, for realism keep it simple)
        names = list(users.values())
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                Contact.objects.get_or_create(user=a, contact=b)
                Contact.objects.get_or_create(user=b, contact=a)

        random.seed(42)

        # --- Direct conversations ------------------------------------------------
        aya, omar = users["aya"], users["omar"]
        riya = users["riya"]
        dev = users["dev"]

        conv1 = get_or_create_direct_conversation(aya, omar)
        if conv1.messages.count() == 0:
            m1 = create_message(aya, conv1, type="text", content="Morning Omar! Did the migration finish running?")
            m2 = create_message(omar, conv1, type="text", content="Yes — all 69 backend tests green ✅ The WebSocket layer is solid.")
            create_message(aya, conv1, type="text", content="Beautiful. Let's ship v1 then 🚀")
            # Attach a real-looking reaction + pinned state
            MessageReaction.objects.get_or_create(message=m2, user=aya, defaults={"emoji": "🔥"})
            set_pinned(omar, m2, True)
            self.stdout.write("Seeded direct chat aya ↔ omar (with pinned + reaction)")

        conv2 = get_or_create_direct_conversation(riya, aya)
        if conv2.messages.count() == 0:
            create_message(riya, conv2, type="text", content="Your story from the launch party! 📸 Any chance you can share the album?")
            create_message(aya, conv2, type="text", content="Tonight! Give me a couple of hours 🙂")
            self.stdout.write("Seeded direct chat riya ↔ aya")

        conv3 = get_or_create_direct_conversation(dev, omar)
        if conv3.messages.count() == 0:
            create_message(dev, conv3, type="text", content="Found an edge case: sending an empty message is correctly rejected. Nice.")
            create_message(omar, conv3, type="text", content="That's the server-side validation doing its job 😎")
            self.stdout.write("Seeded direct chat dev ↔ omar")

        # --- Group ----------------------------------------------------------------
        group_conv = None
        for conversation in aya.conversations_created.filter(conversation_type="group"):
            group_conv = conversation
            break
        if group_conv is None:
            group_conv = create_group_conversation(aya, "ADDA Launch Team 🚀", [omar, riya, dev])
            group_conv.group.description = "Everything about the ADDA v1 launch."
            group_conv.group.save(update_fields=["description"])
            from apps.messages.services import create_system_message

            create_system_message(group_conv, "Aya Ibrahim created the group “ADDA Launch Team 🚀”.")
            create_message(aya, group_conv, type="text", content="Welcome everyone! Launch checklist: @dev takes QA, @riya the frontend polish.")
            create_message(riya, group_conv, type="text", content="On it — final responsive pass today 🧘")
            create_message(dev, group_conv, type="text", content="Regression suite is running. 73 passing so far.")
            create_message(omar, group_conv, type="sticker", content="🎉")
            self.stdout.write("Seeded group ADDA Launch Team 🚀")

        # --- Stories ---------------------------------------------------------------
        if Story.objects.filter(user=aya).count() == 0:
            Story.objects.create(
                user=aya,
                type="text",
                text="ADDA v1 is live! Connect Beyond Words 💬",
                background="#57560f",
                visibility="contacts",
                expires_at=timezone.now() + timezone.timedelta(hours=24),
            )
            Story.objects.create(
                user=riya,
                type="text",
                text="Sunrise deploy 🌅 Nothing beats shipping with this team.",
                background="#bfbd40",
                visibility="public",
                expires_at=timezone.now() + timezone.timedelta(hours=24),
            )
            Story.objects.create(
                user=omar,
                type="text",
                text="Real-time messaging at 60fps. Ask me anything.",
                background="#35340b",
                visibility="contacts",
                expires_at=timezone.now() + timezone.timedelta(hours=24),
            )
            self.stdout.write("Seeded 3 stories")

        # --- Notifications ----------------------------------------------------------
        notify(riya, type="contact_request", title="Dev Patel wants to connect", body="Let's build something.", actor=dev)

        self.stdout.write(self.style.SUCCESS("\nDemo data ready. Log in with username + password 'adda-demo-2024':"))
        for username, full_name, _ in PEOPLE:
            self.stdout.write(f"  • {username:<6} ({full_name})")
        self.stdout.write("\nNote: media attachments in seed messages are metadata-only placeholders.")
