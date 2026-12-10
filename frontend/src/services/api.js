import api from "../api/client.js";

function extractList(data, extraKeys = []) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];
  for (const key of ["results", "items", ...extraKeys]) {
    if (Array.isArray(data[key])) return data[key];
  }
  return [];
}

export const contactService = {
  async list() {
    const { data } = await api.get("/contacts/");
    return data;
  },
  async remove(contactId) {
    return api.delete(`/contacts/${contactId}/`);
  },
  async requests() {
    const { data } = await api.get("/contacts/requests/");
    return data;
  },
  async sendRequest(username, message = "") {
    const { data } = await api.post("/contacts/requests/send/", { username, message });
    return data;
  },
  async respond(requestId, action) {
    const { data } = await api.post(`/contacts/requests/${requestId}/respond/`, { action });
    return data;
  },
  async search(q) {
    const { data } = await api.get("/contacts/search/", { params: { q } });
    return extractList(data, ["users", "contacts"]);
  },
  async block(username) {
    const { data } = await api.post("/contacts/block/", { username });
    return data;
  },
  async unblock(username) {
    const { data } = await api.delete("/contacts/block/", { data: { username } });
    return data;
  },
  async blocked() {
    const { data } = await api.get("/contacts/blocked/");
    return extractList(data, ["users", "blocked"]);
  },
};

export const groupService = {
  async list() {
    const { data } = await api.get("/groups/");
    return extractList(data, ["groups"]);
  },
  async detail(conversationId) {
    const { data } = await api.get(`/groups/${conversationId}/`);
    return data;
  },
  async create({ name, description, memberUsernames, avatar }) {
    const form = new FormData();
    form.append("name", name);
    if (description) form.append("description", description);
    (memberUsernames || []).forEach((u) => form.append("member_usernames", u));
    if (avatar) form.append("avatar", avatar);
    const { data } = await api.post("/groups/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async update(conversationId, payload) {
    const form = new FormData();
    if (payload.name !== undefined) form.append("name", payload.name);
    if (payload.description !== undefined) form.append("description", payload.description);
    if (payload.avatar) form.append("avatar", payload.avatar);
    const { data } = await api.patch(`/groups/${conversationId}/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async addMembers(conversationId, usernames) {
    const { data } = await api.post(`/groups/${conversationId}/members/`, { usernames });
    return data;
  },
  async removeMember(conversationId, userId) {
    return api.delete(`/groups/${conversationId}/members/${userId}/`);
  },
  async remove(conversationId) {
    const { data } = await api.delete(`/groups/${conversationId}/`);
    return data;
  },
  async setRole(conversationId, userId, role) {
    const { data } = await api.post(`/groups/${conversationId}/members/${userId}/role/`, { role });
    return data;
  },
  async regenerateInvite(conversationId) {
    const { data } = await api.post(`/groups/${conversationId}/invite/`);
    return data;
  },
  async joinByCode(code) {
    const { data } = await api.post(`/groups/join/${code}/`);
    return data;
  },
};

export const storyService = {
  async feed() {
    const { data } = await api.get("/stories/feed/");
    return extractList(data, ["stories"]);
  },
  async create({
    type,
    media,
    text,
    caption,
    songs,
    background,
    visibility,
    allowedUsernames,
    expiryHours,
  }) {
    const form = new FormData();
    form.append("type", type);
    if (media) form.append("media", media);
    if (text) form.append("text", text);
    if (caption) form.append("caption", caption);
    form.append("songs", JSON.stringify(Array.isArray(songs) ? songs : []));
    if (background) form.append("background", background);
    form.append("visibility", visibility);
    (allowedUsernames || []).forEach((u) => form.append("allowed_usernames", u));
    if (expiryHours) form.append("expiry_hours", String(expiryHours));
    const { data } = await api.post("/stories/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async markViewed(storyId) {
    return api.post(`/stories/${storyId}/view/`);
  },
  async viewers(storyId) {
    const { data } = await api.get(`/stories/${storyId}/viewers/`);
    return data;
  },
  async react(storyId, emoji) {
    return api.post(`/stories/${storyId}/react/`, { emoji });
  },
  async reply(storyId, content) {
    const { data } = await api.post(`/stories/${storyId}/reply/`, { content });
    return data;
  },
  async remove(storyId) {
    return api.delete(`/stories/${storyId}/`);
  },
};

export const notificationService = {
  async list(unreadOnly = false) {
    const { data } = await api.get("/notifications/", { params: unreadOnly ? { unread: "true" } : {} });
    return extractList(data, ["notifications"]);
  },
  async unreadCount() {
    const { data } = await api.get("/notifications/unread-count/");
    return data?.unread ?? data?.count ?? data?.unread_count ?? 0;
  },
  async markRead(ids) {
    return api.post("/notifications/mark-read/", { ids });
  },
  async markAllRead() {
    return api.post("/notifications/mark-all-read/");
  },
  async clearAll() {
    return api.post("/notifications/clear/");
  },
  async settings() {
    const { data } = await api.get("/notifications/settings/");
    return data;
  },
  async updateSettings(patch) {
    const { data } = await api.patch("/notifications/settings/", patch);
    return data;
  },
};

export const settingsService = {
  async privacy() {
    const { data } = await api.get("/privacy/settings/");
    return data;
  },
  async updatePrivacy(patch) {
    const { data } = await api.patch("/privacy/settings/", patch);
    return data;
  },
  async profile() {
    const { data } = await api.get("/profile/me/");
    return data;
  },
  async updateProfile(patch) {
    const form = new FormData();
    Object.entries(patch).forEach(([k, v]) => {
      if (v !== undefined && v !== null) form.append(k, v);
    });
    const { data } = await api.patch("/profile/me/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async publicProfile(username) {
    const { data } = await api.get(`/profile/users/${username}/`);
    return data;
  },
};