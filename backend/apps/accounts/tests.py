"""Authentication system tests: registration, login, sessions, passwords."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

User = get_user_model()

REGISTER_PAYLOAD = {
    "username": "aya",
    "email": "aya@example.com",
    "full_name": "Aya Ibrahim",
    "password": "Sup3r-Secret-Pass!",
    "password_confirm": "Sup3r-Secret-Pass!",
    "accept_terms": True,
}


def register(client, **overrides):
    payload = {**REGISTER_PAYLOAD, **overrides}
    return client.post("/api/auth/register/", payload, format="multipart")


class RegistrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_register_success(self):
        response = register(self.client)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertTrue(User.objects.filter(username="aya").exists())
        self.assertFalse(User.objects.get(username="aya").is_verified)
        self.assertEqual(response.data["user"]["username"], "aya")
        self.assertTrue(response.data["email_verification_sent"])

    def test_duplicate_username_rejected(self):
        register(self.client)
        response = register(self.client, email="other@example.com", username="Aya")
        self.assertEqual(response.status_code, 400)
        self.assertIn("username", response.data)

    def test_duplicate_email_rejected(self):
        register(self.client)
        response = register(self.client, username="other")
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_weak_password_rejected(self):
        response = register(self.client, password="12345678", password_confirm="12345678")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)

    def test_password_mismatch_rejected(self):
        response = register(self.client, password_confirm="different")
        self.assertEqual(response.status_code, 400)

    def test_terms_required(self):
        payload = {**REGISTER_PAYLOAD, "accept_terms": False}
        response = self.client.post("/api/auth/register/", payload, format="multipart")
        self.assertEqual(response.status_code, 400)

    def test_companion_records_created(self):
        register(self.client)
        user = User.objects.get(username="aya")
        self.assertIsNotNone(user.profile)
        self.assertIsNotNone(user.privacy_settings)
        self.assertIsNotNone(user.notification_settings)


class LoginTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        register(self.client)
        register(self.client, username="omar", email="omar@example.com", full_name="Omar")

    def test_login_with_username(self):
        response = self.client.post(
            "/api/auth/login/",
            {"identifier": "aya", "password": REGISTER_PAYLOAD["password"], "remember_me": True},
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn("sessionid", response.cookies)
        self.assertEqual(response.data["user"]["username"], "aya")

    def test_login_with_email_case_insensitive(self):
        response = self.client.post(
            "/api/auth/login/",
            {"identifier": "AYA@EXAMPLE.COM", "password": REGISTER_PAYLOAD["password"]},
        )
        self.assertEqual(response.status_code, 200)

    def test_login_wrong_password(self):
        response = self.client.post("/api/auth/login/", {"identifier": "aya", "password": "wrong"})
        self.assertEqual(response.status_code, 400)

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 403)
        self.client.post(
            "/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]}
        )
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "aya")

    def test_logout(self):
        self.client.post("/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]})
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 403)

    def test_csrf_configuration_present(self):
        # CSRF protection for session auth is provided by DRF SessionAuthentication
        # (enforced on every unsafe request) + CsrfViewMiddleware; verify wiring.
        from rest_framework.authentication import SessionAuthentication

        self.assertTrue(hasattr(SessionAuthentication, "enforce_csrf"))
        self.assertIn("django.middleware.csrf.CsrfViewMiddleware", __import__("django.conf").conf.settings.MIDDLEWARE)

    def test_email_verification_required_flag(self):
        from django.test import override_settings

        with override_settings(REQUIRE_EMAIL_VERIFICATION=True):
            fresh = APIClient()
            response = fresh.post(
                "/api/auth/login/", {"identifier": "omar", "password": REGISTER_PAYLOAD["password"]}
            )
            self.assertEqual(response.status_code, 400)
            self.assertIn("verify", str(response.data["detail"][0]).lower())


class PasswordFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        register(self.client)

    def test_password_change_and_other_sessions_invalidated(self):
        self.client.post("/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]})
        other = APIClient()
        other.post("/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]})
        response = self.client.post(
            "/api/auth/password/change/",
            {
                "current_password": REGISTER_PAYLOAD["password"],
                "new_password": "N3w-Secret-Pass!",
                "new_password_confirm": "N3w-Secret-Pass!",
            },
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(other.get("/api/auth/me/").status_code, 403)
        fresh = APIClient()
        self.assertEqual(
            fresh.post("/api/auth/login/", {"identifier": "aya", "password": "N3w-Secret-Pass!"}).status_code,
            200,
        )

    def test_password_reset_flow(self):
        response = self.client.post("/api/auth/password/forgot/", {"email": "aya@example.com"})
        self.assertEqual(response.status_code, 200)
        # Response is generic (no enumeration)
        response2 = self.client.post("/api/auth/password/forgot/", {"email": "nobody@example.com"})
        self.assertEqual(response2.data, response.data)

        from django.contrib.auth.tokens import default_token_generator
        from django.utils.encoding import force_bytes, force_str
        from django.utils.http import urlsafe_base64_encode

        user = User.objects.get(username="aya")
        uid = force_str(urlsafe_base64_encode(force_bytes(user.pk)))
        token = default_token_generator.make_token(user)
        reset = self.client.post(
            "/api/auth/password/reset/",
            {"uid": uid, "token": token, "password": "Brand-New-Pass-9!", "password_confirm": "Brand-New-Pass-9!"},
        )
        self.assertEqual(reset.status_code, 200, reset.content)
        self.assertEqual(
            self.client.post("/api/auth/login/", {"identifier": "aya", "password": "Brand-New-Pass-9!"}).status_code,
            200,
        )

    def test_reset_with_bad_token_rejected(self):
        from django.utils.encoding import force_bytes, force_str
        from django.utils.http import urlsafe_base64_encode

        user = User.objects.get(username="aya")
        uid = force_str(urlsafe_base64_encode(force_bytes(user.pk)))
        reset = self.client.post(
            "/api/auth/password/reset/",
            {"uid": uid, "token": "bogus-token", "password": "Brand-New-Pass-9!", "password_confirm": "Brand-New-Pass-9!"},
        )
        self.assertEqual(reset.status_code, 400)


class SessionManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        register(self.client)

    def test_sessions_list_and_logout_all(self):
        self.client.post("/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]})
        other = APIClient()
        other.post("/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]})

        response = self.client.get("/api/auth/sessions/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 2)

        # logout-all signs out every OTHER device, keeps the current session.
        self.assertEqual(self.client.post("/api/auth/sessions/logout-all/").status_code, 200)
        self.assertEqual(other.get("/api/auth/me/").status_code, 403)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)

    def test_account_delete_anonymizes(self):
        self.client.post("/api/auth/login/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]})
        response = self.client.post("/api/auth/account/delete/", {"password": REGISTER_PAYLOAD["password"]})
        self.assertEqual(response.status_code, 200)
        user = User.objects.get(pk=User.objects.filter(email__startswith="deleted_").first().pk)
        self.assertFalse(user.is_active)
        self.assertEqual(user.username.startswith("deleted_"), True)


class JWTAuthTests(TestCase):
    """Token auth — the flow future Android/Windows clients will use."""

    def setUp(self):
        self.client = APIClient()
        register(self.client)

    def test_token_login_and_me(self):
        response = self.client.post(
            "/api/auth/token/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]}
        )
        self.assertEqual(response.status_code, 200, response.content)
        access = response.data["access"]

        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me = api.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["username"], "aya")

    def test_refresh_flow(self):
        response = self.client.post(
            "/api/auth/token/", {"identifier": "aya", "password": REGISTER_PAYLOAD["password"]}
        )
        refresh = APIClient()
        refreshed = refresh.post("/api/auth/token/refresh/", {"refresh": response.data["refresh"]})
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn("access", refreshed.data)
