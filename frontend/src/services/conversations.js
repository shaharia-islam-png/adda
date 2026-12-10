import api from "../api/client.js";

export const conversationService = {
  async list() {
    const { data } = await api.get("/conversations/");
    return data.results || [];
  },
  async detail(id) {
    const { data } = await api.get(`/conversations/${id}/`);
    return data;
  },
  async startDirect(username) {
    const { data } = await api.post("/conversations/direct/", { username });
    return data;
  },
  async markRead(id) {
    const { data } = await api.post(`/conversations/${id}/read/`);
    return data;
  },
  async setDisappearing(id, seconds) {
    const { data } = await api.patch(`/conversations/${id}/`, { disappearing_duration: seconds });
    return data;
  },
  async setMuted(id, muted) {
    const { data } = await api.patch(`/conversations/${id}/`, { muted });
    return data;
  },
  async unreadTotal() {
    const { data } = await api.get("/conversations/unread-total/");
    return data.unread_total;
  },
};

export const messageService = {
  async list(conversationId, { before, since } = {}) {
    const params = {};
    if (before) params.before = before;
    if (since) params.since = since;
    const { data } = await api.get(`/conversations/${conversationId}/messages/`, { params });
    return data.results || [];
  },
  async send(conversationId, payload) {
    const { data } = await api.post(`/conversations/${conversationId}/messages/send/`, payload);
    return data;
  },
  async search(q, conversationId) {
    const params = { q };
    if (conversationId) params.conversation = conversationId;
    const { data } = await api.get("/messages/search/", { params });
    return data.results || [];
  },
  async react(messageId, emoji) {
    return api.post(`/messages/${messageId}/react/`, { emoji });
  },
  async unreact(messageId) {
    return api.delete(`/messages/${messageId}/react/`);
  },
  async edit(messageId, content) {
    const { data } = await api.patch(`/messages/${messageId}/edit/`, { content });
    return data;
  },
  async delete(messageId) {
    return api.delete(`/messages/${messageId}/delete/`);
  },
  async pin(messageId) {
    return api.post(`/messages/${messageId}/pin/`);
  },
  async unpin(messageId) {
    return api.delete(`/messages/${messageId}/pin/`);
  },
  async forward(messageId, conversationIds) {
    const { data } = await api.post("/messages/forward/", { message_id: messageId, conversation_ids: conversationIds });
    return data;
  },
};

export const attachmentService = {
  async upload(file, { duration, onProgress } = {}) {
    const form = new FormData();
    form.append("file", file);
    if (duration !== undefined) form.append("duration", String(duration));
    const { data } = await api.post("/attachments/", form, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (event) => {
        if (onProgress && event.total) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      },
    });
    return data;
  },
};
