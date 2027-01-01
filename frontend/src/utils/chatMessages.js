// Small helpers for showing chat messages (docs/LIVE_CHAT.md).

/** The longest text the backend takes in one message. */
export const CHAT_TEXT_MAX = 2000

/**
 * Adds messages to a list without repeating any. The same message can come twice: as the answer
 * to sending it, on the socket, and again when the chat is reloaded. Ids grow with time.
 */
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]))
  incoming.forEach((message) => byId.set(message.id, message))
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

/** One line for a list of chats: the text, or the file's name when there is no text. */
export function messagePreview(message) {
  if (!message) return ''
  return message.text ?? message.attachment?.fileName ?? ''
}

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const DAY_AND_TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** '14:05' for today, '28 Dec, 14:05' for another day. */
export function formatChatTime(value, now = new Date()) {
  const date = new Date(value)
  return (date.toDateString() === now.toDateString() ? TIME : DAY_AND_TIME).format(date)
}
