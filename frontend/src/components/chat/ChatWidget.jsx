import { useEffect, useRef, useState } from 'react'
import { fetchChat, fetchCurrentChat, sendChatFile, sendChatMessage, startChat } from '../../api/chat'
import { useAuth } from '../../auth/authContext'
import {
  readGuestChat,
  readOpen,
  readSeenId,
  saveGuestChat,
  saveOpen,
  saveSeenId,
} from '../../chat/chatStorage'
import { mergeMessages } from '../../utils/chatMessages'
import ChatConnection from './ChatConnection'
import MessageComposer from './MessageComposer'
import MessageList from './MessageList'
import StartChatForm from './StartChatForm'
import './chat-widget.css'

// A chat only moves forward through these.
const STATUS_ORDER = ['WAITING', 'ACTIVE', 'CLOSED']

/** The one that is further along: an answer that was slow must not undo a newer event. */
function latestConversation(a, b) {
  return STATUS_ORDER.indexOf(b.status) >= STATUS_ORDER.indexOf(a.status) ? b : a
}

/**
 * The chat button and window on every page of the store (SCRUM-73, requirement 13). Layout shows
 * it, and Layout stays when the page changes, so the chat does too.
 *
 * It is for guests and customers. Staff accounts do not get it: the backend refuses them, and
 * support agents answer from their own panel.
 */
export default function ChatWidget() {
  const { user, loading } = useAuth()
  if (loading || (user && user.role !== 'CUSTOMER')) return null
  // key: logging in or out starts again from nothing, so nobody sees the chat of someone else.
  return <CustomerChat key={user?.id ?? 'guest'} owner={user?.id ?? 'guest'} isGuest={!user} />
}

function CustomerChat({ owner, isGuest }) {
  const [open, setOpen] = useState(() => readOpen(owner))
  // { conversation, messages }, or null if there is no chat.
  const [chat, setChat] = useState(null)
  const [guestToken, setGuestToken] = useState(() => (isGuest ? readGuestChat()?.token : undefined))
  // A guest without a saved chat has nothing to load.
  const [loading, setLoading] = useState(() => !isGuest || readGuestChat() !== null)
  const [loadError, setLoadError] = useState(null)
  // Raised by "Try again".
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState('')
  const [seenId, setSeenId] = useState(readSeenId)
  const launcher = useRef(null)

  const chatId = chat?.conversation.id
  const closed = chat?.conversation.status === 'CLOSED'
  const lastId = chat?.messages.at(-1)?.id ?? 0
  const unread = open
    ? 0
    : (chat?.messages.filter((message) => message.sender === 'AGENT' && message.id > seenId).length ?? 0)

  // The chat from before the reload, if there is one.
  useEffect(() => {
    const saved = isGuest ? readGuestChat() : null
    if (isGuest && !saved) return undefined
    let cancelled = false
    const request = isGuest ? fetchChat(saved.id, saved.token) : fetchCurrentChat()
    request
      .then((thread) => {
        if (!cancelled) setChat(thread)
      })
      .catch((error) => {
        // 404: the saved chat is gone. The window then offers to start a new one.
        if (!cancelled && error.status !== 404) setLoadError(error.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isGuest, attempt])

  // What is on screen counts as read, also after a reload.
  useEffect(() => {
    if (open && lastId > 0) saveSeenId(lastId)
  }, [open, lastId])

  function toggle(next) {
    setOpen(next)
    saveOpen(owner, next)
    if (!next) {
      setSeenId((seen) => Math.max(seen, lastId))
      launcher.current.focus()
    }
  }

  function tryAgain() {
    setLoadError(null)
    setLoading(true)
    setAttempt((n) => n + 1)
  }

  function addMessage(message) {
    setChat((current) =>
      current?.conversation.id === message.conversationId
        ? { ...current, messages: mergeMessages(current.messages, [message]) }
        : current,
    )
  }

  function updateConversation(conversation) {
    setChat((current) =>
      current?.conversation.id === conversation.id
        ? { ...current, conversation: latestConversation(current.conversation, conversation) }
        : current,
    )
  }

  function onEvent(event) {
    if (event.type === 'MESSAGE') addMessage(event.message)
    else if (event.type === 'CLAIMED' || event.type === 'CLOSED') updateConversation(event.conversation)
  }

  // Events sent while the connection was down are lost, so the chat is loaded again.
  async function refresh() {
    try {
      const thread = await fetchChat(chatId, guestToken)
      updateConversation(thread.conversation)
      thread.messages.forEach(addMessage)
    } catch {
      // What is on screen stays. The next reconnect or page load tries again.
    }
  }

  async function start({ text, name }) {
    // The saved token is read again: the guest may have started a chat in another tab, and with its
    // token the backend adds the message to that chat instead of opening a second one.
    const saved = isGuest ? readGuestChat() : null
    const started = await startChat({ text, name, guestToken: saved?.token })
    if (started.guestToken) saveGuestChat(started.conversation.id, started.guestToken)
    if (isGuest) setGuestToken(started.guestToken ?? saved?.token)
    setChat({ conversation: started.conversation, messages: started.messages })
    setDraft('')
  }

  async function send(text, file) {
    try {
      addMessage(
        await (file ? sendChatFile(chatId, file, text, guestToken) : sendChatMessage(chatId, text, guestToken)),
      )
    } catch (error) {
      // 409: the agent closed the chat and the event did not arrive.
      if (error.status === 409) await refresh()
      throw error
    }
  }

  return (
    <>
      <button
        ref={launcher}
        type="button"
        className="chat-launcher"
        aria-expanded={open}
        aria-label={unread > 0 ? `Chat with support, ${unread} new` : 'Chat with support'}
        onClick={() => toggle(!open)}
      >
        <span className="chat-launcher-icon" aria-hidden="true" />
        <span className="chat-launcher-text">Chat</span>
        {unread > 0 && <span className="chat-launcher-count">{unread}</span>}
      </button>

      {/* Once there is a chat the window stays in the page when it is closed, only hidden. That
          keeps the connection, so new messages are counted on the button. */}
      {(open || chat) && (
        <section className="chat-window" aria-label="Support chat" hidden={!open}>
          <header className="chat-window-head">
            <h2>Support chat</h2>
            <button type="button" className="chat-window-close" aria-label="Close chat window" onClick={() => toggle(false)}>
              ×
            </button>
          </header>

          {chat && !closed && (
            <ChatConnection
              key={chatId}
              conversationId={chatId}
              guestToken={guestToken}
              onEvent={onEvent}
              onConnected={refresh}
            />
          )}

          {!chat && loading && <p className="chat-window-note">Loading the chat…</p>}
          {!chat && loadError && (
            <div className="chat-window-note" role="alert">
              <p className="form-error">Could not load your chat: {loadError}</p>
              <button type="button" className="chat-plain-button" onClick={tryAgain}>
                Try again
              </button>
            </div>
          )}
          {!chat && !loading && !loadError && (
            <StartChatForm askName={isGuest} text={draft} onTextChange={setDraft} onStart={start} />
          )}

          {chat && (
            <>
              <ChatStatus conversation={chat.conversation} />
              <MessageList messages={chat.messages} viewer="CUSTOMER" guestToken={guestToken} />
              {closed ? (
                <div className="chat-window-foot">
                  <button type="button" className="dark-button" onClick={() => setChat(null)}>
                    Start a new chat
                  </button>
                </div>
              ) : (
                <MessageComposer text={draft} onTextChange={setDraft} onSend={send} />
              )}
            </>
          )}
        </section>
      )}
    </>
  )
}

/** One line that says where the chat is: waiting, an agent joined, or closed. */
function ChatStatus({ conversation: { status, agentName } }) {
  const text = {
    WAITING: 'Waiting for a support agent. You can keep writing in the meantime.',
    ACTIVE: `${agentName} from support has joined the chat.`,
    CLOSED: 'This chat is closed.',
  }[status]
  return (
    <p className={`chat-status chat-status--${status.toLowerCase()}`} role="status">
      {text}
    </p>
  )
}
