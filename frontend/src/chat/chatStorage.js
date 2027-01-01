// What the customer's chat window (SCRUM-73) keeps in the browser, so the chat is still there
// after a reload. The messages themselves are never kept here: they are loaded from the backend.

const GUEST_CHAT_KEY = 'chat'
const SEEN_KEY = 'chat-seen'
const OPEN_KEY = 'chat-open'

/** The guest's chat, { id, token }, or null. Customers need none: their login finds their chat. */
export function readGuestChat() {
  try {
    const saved = JSON.parse(localStorage.getItem(GUEST_CHAT_KEY))
    return saved?.id && saved?.token ? saved : null
  } catch {
    // Not JSON: the same as having no chat.
    return null
  }
}

export function saveGuestChat(id, token) {
  localStorage.setItem(GUEST_CHAT_KEY, JSON.stringify({ id, token }))
}

/** The id of the newest message that was on screen. Message ids grow with time. */
export function readSeenId() {
  return Number(localStorage.getItem(SEEN_KEY)) || 0
}

export function saveSeenId(id) {
  localStorage.setItem(SEEN_KEY, String(id))
}

/**
 * Whether the window was open in this tab. It is saved for one owner (a user id or 'guest'), so
 * logging in or out does not open the window for the next person.
 */
export function readOpen(owner) {
  return sessionStorage.getItem(OPEN_KEY) === String(owner)
}

export function saveOpen(owner, open) {
  if (open) sessionStorage.setItem(OPEN_KEY, String(owner))
  else sessionStorage.removeItem(OPEN_KEY)
}
