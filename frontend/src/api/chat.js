import { apiFetch, apiFetchFile } from './client'

// Live chat (requirement 13). The whole API, with the WebSocket topics, is in docs/LIVE_CHAT.md.
// Customers and agents are known by their login token, which apiFetch already sends. A guest is
// known by the token of their chat: pass it as guestToken and it goes in the X-Chat-Token header.

const GUEST_HEADER = 'X-Chat-Token'

function guestHeaders(guestToken) {
  return guestToken ? { [GUEST_HEADER]: guestToken } : {}
}

/**
 * Starts a chat with its first message: { conversation, messages, guestToken }.
 * name is needed for guests only. A customer with an open chat gets that one back with the message added.
 */
export function startChat({ text, name, guestToken } = {}) {
  return apiFetch('/api/chat/conversations', {
    method: 'POST',
    body: name ? { text, name } : { text },
    headers: guestHeaders(guestToken),
  })
}

/** The logged-in customer's open chat ({ conversation, messages }), or null if there is none. */
export function fetchCurrentChat() {
  return apiFetch('/api/chat/conversations/current')
}

/** A chat with all its messages, oldest first. */
export function fetchChat(conversationId, guestToken) {
  return apiFetch(`/api/chat/conversations/${conversationId}`, { headers: guestHeaders(guestToken) })
}

/** Sends a text message; resolves to the saved message. It also arrives on the socket. */
export function sendChatMessage(conversationId, text, guestToken) {
  return apiFetch(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: { text },
    headers: guestHeaders(guestToken),
  })
}

export function closeChat(conversationId, guestToken) {
  return apiFetch(`/api/chat/conversations/${conversationId}/close`, {
    method: 'POST',
    headers: guestHeaders(guestToken),
  })
}

/**
 * Sends a file (PDF, image or video), with an optional text, as one message (SCRUM-75).
 * Resolves to the saved message, whose attachment is { id, fileName, contentType, size }.
 * Rejects with 400 (fieldErrors.file) for a type or size the chat does not take, 413 above 25 MB.
 */
export function sendChatFile(conversationId, file, text, guestToken) {
  const form = new FormData()
  form.append('file', file)
  if (text && text.trim()) form.append('text', text.trim())
  return apiFetch(`/api/chat/conversations/${conversationId}/attachments`, {
    method: 'POST',
    body: form,
    headers: guestHeaders(guestToken),
  })
}

/** The file of a message as a Blob. Only the two sides of the chat may open it. */
export function fetchChatFile(attachmentId, guestToken) {
  return apiFetchFile(`/api/chat/attachments/${attachmentId}`, { headers: guestHeaders(guestToken) })
}

// Support agents (SUPPORT_AGENT only).

/** Waiting chats, oldest first: [{ conversation, lastMessage }]. */
export function fetchChatQueue() {
  return apiFetch('/api/admin/support/chat/queue')
}

/** The agent's own active chats: [{ conversation, lastMessage }]. */
export function fetchMyChats() {
  return apiFetch('/api/admin/support/chat/mine')
}

/** Takes a waiting chat. Rejects with status 409 if another agent took it first. */
export function claimChat(conversationId) {
  return apiFetch(`/api/admin/support/chat/conversations/${conversationId}/claim`, { method: 'POST' })
}

/** { profile, cart, orders, wishlist } of the chat's customer. Rejects with 404 for a guest. */
export function fetchChatCustomer(conversationId) {
  return apiFetch(`/api/admin/support/chat/conversations/${conversationId}/customer`)
}

/** The WebSocket topic of one chat and of the agents' queue. */
export const chatTopic = (conversationId) => `/topic/chat/${conversationId}`
export const QUEUE_TOPIC = '/topic/support/queue'

/** The STOMP CONNECT headers for the socket: the login token, or else the guest's chat token. */
export function chatConnectHeaders(loginToken, guestToken) {
  if (loginToken) return { Authorization: `Bearer ${loginToken}` }
  return guestHeaders(guestToken)
}
