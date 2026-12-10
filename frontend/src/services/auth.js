import api from "../api/client.js";

export const authService = {
  async register(payload) {
    // multipart (avatar support)
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, value);
    });
    const { data } = await api.post("/auth/register/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async login(identifier, password, rememberMe) {
    const { data } = await api.post("/auth/login/", {
      identifier,
      password,
      remember_me: rememberMe,
    });
    return data;
  },
  async logout() {
    await api.post("/auth/logout/");
  },
  async me() {
    const { data } = await api.get("/auth/me/");
    return data;
  },
  async verifyEmail(token) {
    const { data } = await api.post("/auth/verify-email/", { token });
    return data;
  },
  async resendVerification(email) {
    const { data } = await api.post("/auth/resend-verification/", { email });
    return data;
  },
  async forgotPassword(email) {
    const { data } = await api.post("/auth/password/forgot/", { email });
    return data;
  },
  async resetPassword(payload) {
    const { data } = await api.post("/auth/password/reset/", payload);
    return data;
  },
  async changePassword(payload) {
    const { data } = await api.post("/auth/password/change/", payload);
    return data;
  },
  async sessions() {
    const { data } = await api.get("/auth/sessions/");
    return data;
  },
  async revokeSession(sessionKey) {
    const { data } = await api.delete(`/auth/sessions/${sessionKey}/`);
    return data;
  },
  async logoutAll() {
    const { data } = await api.post("/auth/sessions/logout-all/");
    return data;
  },
  async deleteAccount(password) {
    const { data } = await api.post("/auth/account/delete/", { password });
    return data;
  },
  async publicConfig() {
    const { data } = await api.get("/config/public/");
    return data;
  },
};
