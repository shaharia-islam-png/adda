from django.urls import path

from apps.accounts.views import (
    ChangePasswordView,
    CSRFView,
    DeleteAccountView,
    ForgotPasswordView,
    JWTRefreshView,
    JWTTokenView,
    LoginView,
    LogoutAllView,
    LogoutView,
    MeView,
    RegisterView,
    ResendSecretCodeView,
    ResendVerificationView,
    ResetPasswordView,
    SessionDeleteView,
    SessionListView,
    VerifyEmailView,
    VerifySecretCodeView,
)

urlpatterns = [
    path("csrf/", CSRFView.as_view(), name="auth-csrf"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("verify-secret-code/", VerifySecretCodeView.as_view(), name="auth-verify-secret-code"),
    path("resend-secret-code/", ResendSecretCodeView.as_view(), name="auth-resend-secret-code"),
    path("verify-email/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path("resend-verification/", ResendVerificationView.as_view(), name="auth-resend-verification"),
    path("password/forgot/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("password/reset/", ResetPasswordView.as_view(), name="auth-reset-password"),
    path("password/change/", ChangePasswordView.as_view(), name="auth-change-password"),
    path("sessions/", SessionListView.as_view(), name="auth-sessions"),
    path("sessions/logout-all/", LogoutAllView.as_view(), name="auth-logout-all"),
    path("sessions/<str:session_key>/", SessionDeleteView.as_view(), name="auth-session-delete"),
    path("account/delete/", DeleteAccountView.as_view(), name="auth-account-delete"),
    # Token auth for future native clients (Android/Windows)
    path("token/", JWTTokenView.as_view(), name="auth-token"),
    path("token/refresh/", JWTRefreshView.as_view(), name="auth-token-refresh"),
]