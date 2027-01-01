import { useEffect, useState } from 'react'
import {
  QUEUE_TOPIC,
  chatTopic,
  claimChat,
  closeChat,
  fetchChat,
  fetchChatQueue,
  fetchMyChats,
  sendChatFile,
  sendChatMessage,
} from '../../api/chat'
import { useChatSocket } from '../../chat/useChatSocket'
import ChatCustomer from '../../components/chat/ChatCustomer'
import MessageComposer from '../../components/chat/MessageComposer'
import MessageList from '../../components/chat/MessageList'
import { formatChatTime, mergeMessages, messagePreview } from '../../utils/chatMessages'
import './admin.css'
import './support.css'

const GONE = 'This chat is no longer available. Another agent took it, or it was closed.'

/**
 * The agent's chats as just loaded, but with the newer last message where one arrived on the
 * socket while the list was still on its way.
 */
function withNewerMessages(loaded, current) {
  return loaded.map((item) => {
    const known = current?.find((other) => other.conversation.id === item.conversation.id)?.lastMessage
    return known && known.id > (item.lastMessage?.id ?? 0) ? { ...item, lastMessage: known } : item
  })
}

/** The newest message on screen. */
const lastIdOf = (chat) => chat?.messages.at(-1)?.id ?? 0

/**
 * The support agent's area (SCRUM-74, requirement 13): the waiting chats and the agent's own ones
 * on the left, the open chat in the middle and its customer on the right.
 *
 * Messages are sent with REST and arrive on the socket (docs/LIVE_CHAT.md). Everything on screen
 * is loaded again after each (re)connect, because what happened in between was not received.
 */
export default function SupportPage() {
  const [queue, setQueue] = useState(null)
  const [mine, setMine] = useState(null)
  const [listError, setListError] = useState(null)
  // The open chat: { id, conversation, messages, error }. conversation is null until it is loaded.
  const [chat, setChat] = useState(null)
  // The newest message the agent saw in a chat before opening another one, by chat id.
  const [seen, setSeen] = useState({})
  // Messages that are written but not sent, by chat id.
  const [drafts, setDrafts] = useState({})
  const [claimingId, setClaimingId] = useState(null)
  const [notice, setNotice] = useState(null)
  // Raised to load the lists or the open chat again.
  const [listReloads, setListReloads] = useState(0)
  const [chatReloads, setChatReloads] = useState(0)

  const chatId = chat?.id ?? null
  const status = chat?.conversation?.status
  const closed = status === 'CLOSED'

  const { status: connection, connects } = useChatSocket({
    topics: [
      QUEUE_TOPIC,
      ...(mine ?? []).map((item) => chatTopic(item.conversation.id)),
      // A closed chat gets no more events, and following it can be refused.
      ...(chatId !== null && !closed ? [chatTopic(chatId)] : []),
    ],
    onEvent,
  })

  function onEvent(event) {
    if (event.type === 'QUEUE') {
      setQueue(event.queue)
      // Loaded again too: this replaces an older answer that is still on its way, and brings in a
      // chat this agent claimed in another tab.
      setListReloads((n) => n + 1)
    } else if (event.type === 'MESSAGE') {
      const { message } = event
      addToChat(message)
      setMine((items) =>
        items?.map((item) =>
          item.conversation.id === message.conversationId ? { ...item, lastMessage: message } : item,
        ),
      )
    } else if (event.type === 'CLOSED') {
      setClosed(event.conversation)
    } else if (event.type === 'CLAIMED') {
      // The event does not say whether it was this agent. Loading the chat again does: it answers
      // 404 if another agent took it.
      setChatReloads((n) => n + 1)
    }
  }

  function addToChat(message) {
    setChat((open) =>
      open?.id === message.conversationId
        ? { ...open, messages: mergeMessages(open.messages, [message]) }
        : open,
    )
  }

  function setClosed(conversation) {
    setChat((open) => (open?.id === conversation.id ? { ...open, conversation } : open))
    setMine((items) => items?.filter((item) => item.conversation.id !== conversation.id))
    setListReloads((n) => n + 1)
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchChatQueue(), fetchMyChats()])
      .then(([waiting, own]) => {
        if (cancelled) return
        setQueue(waiting)
        setMine((current) => withNewerMessages(own, current))
        setListError(null)
      })
      .catch((error) => {
        if (!cancelled) setListError(error.message)
      })
    return () => {
      cancelled = true
    }
  }, [connects, listReloads])

  useEffect(() => {
    if (chatId === null || closed) return undefined
    let cancelled = false
    fetchChat(chatId)
      .then(({ conversation, messages }) => {
        if (cancelled) return
        setChat((open) => ({
          ...open,
          conversation,
          messages: mergeMessages(open.messages, messages),
          error: null,
        }))
      })
      .catch((error) => {
        if (cancelled) return
        if (error.status === 404) {
          setChat(null)
          setNotice(GONE)
        } else {
          setChat((open) => ({ ...open, error: error.message }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [chatId, closed, connects, chatReloads])

  function openChat(id) {
    setNotice(null)
    if (id === chatId) return
    if (chat) setSeen((before) => ({ ...before, [chat.id]: lastIdOf(chat) }))
    setChat({ id, conversation: null, messages: [], error: null })
  }

  async function claim(id) {
    setClaimingId(id)
    setNotice(null)
    try {
      await claimChat(id)
      openChat(id)
    } catch (error) {
      setNotice(error.status === 409 ? `${error.message}.` : `Could not claim the chat: ${error.message}`)
    } finally {
      setClaimingId(null)
      // Also after a 409: the chat has left the queue.
      setListReloads((n) => n + 1)
      setChatReloads((n) => n + 1)
    }
  }

  async function send(id, text, file) {
    addToChat(await (file ? sendChatFile(id, file, text) : sendChatMessage(id, text)))
  }

  async function close(id) {
    setNotice(null)
    try {
      setClosed(await closeChat(id))
    } catch (error) {
      setNotice(`Could not close the chat: ${error.message}`)
    }
  }

  // The customer wrote last, and the agent has not had that message on screen.
  function isNew({ conversation, lastMessage }) {
    return (
      conversation.id !== chatId &&
      lastMessage?.sender === 'CUSTOMER' &&
      lastMessage.id > (seen[conversation.id] ?? 0)
    )
  }

  return (
    <section className="admin-area">
      <h1>Support queue</h1>

      {connection === 'lost' && (
        <p className="notice notice-error" role="alert">
          The live connection was lost, so new messages are not shown. Trying to reconnect…
        </p>
      )}
      {listError && (
        <p className="notice notice-error" role="alert">
          Could not load the chats: {listError}
        </p>
      )}
      {notice && (
        <p className="notice notice-error" role="alert">
          {notice}
        </p>
      )}

      <div className="support-desk">
        <div className="support-lists">
          <ChatItems title="Waiting" items={queue} openId={chatId} onOpen={openChat} empty="Nobody is waiting.">
            {({ conversation }) => (
              <button
                type="button"
                className="dark-button"
                aria-label={`Claim the chat with ${conversation.customerName}`}
                disabled={claimingId !== null}
                onClick={() => claim(conversation.id)}
              >
                {claimingId === conversation.id ? 'Claiming…' : 'Claim'}
              </button>
            )}
          </ChatItems>
          <ChatItems
            title="My chats"
            items={mine}
            openId={chatId}
            onOpen={openChat}
            isNew={isNew}
            empty="You have no open chats. Claim one that is waiting."
          />
        </div>

        <section className="support-chat" aria-label="Chat">
          {!chat && <p className="support-hint">Choose a chat to read it here.</p>}
          {chat && !chat.conversation && !chat.error && <p className="support-hint">Loading the chat…</p>}
          {chat?.error && (
            <p className="support-hint form-error" role="alert">
              Could not load the chat: {chat.error}
            </p>
          )}
          {chat?.conversation && (
            <>
              <header className="support-chat-head">
                <div>
                  <h2>{chat.conversation.customerName}</h2>
                  <p>
                    {chat.conversation.guest ? 'Guest' : 'Customer'}, started{' '}
                    {formatChatTime(chat.conversation.createdAt)}
                  </p>
                </div>
                {status === 'ACTIVE' && <CloseChat key={chatId} onClose={() => close(chatId)} />}
              </header>
              <MessageList messages={chat.messages} viewer="AGENT" canOpenFiles={chat.conversation.agentName !== null} />
              {status === 'WAITING' && <p className="support-chat-foot">Claim this chat to answer.</p>}
              {status === 'ACTIVE' && (
                <MessageComposer
                  key={chatId}
                  text={drafts[chatId] ?? ''}
                  onTextChange={(text) => setDrafts((all) => ({ ...all, [chatId]: text }))}
                  onSend={(text, file) => send(chatId, text, file)}
                />
              )}
              {closed && <p className="support-chat-foot">This chat is closed.</p>}
            </>
          )}
        </section>

        {chat?.conversation && <ChatCustomer key={chatId} conversation={chat.conversation} />}
      </div>
    </section>
  )
}

/** One list of chats. children, if given, renders the extra button of each chat. */
function ChatItems({ title, items, openId, onOpen, isNew, empty, children }) {
  return (
    <section className="support-list" aria-label={title}>
      <h2>
        {title}
        {items?.length > 0 && <span className="support-count">{items.length}</span>}
      </h2>
      {items === null && <p className="support-empty">Loading…</p>}
      {items?.length === 0 && <p className="support-empty">{empty}</p>}
      {items?.length > 0 && (
        <ul>
          {items.map((item) => {
            const { conversation, lastMessage } = item
            return (
              <li key={conversation.id} className={conversation.id === openId ? 'is-open' : undefined}>
                <button
                  type="button"
                  className="support-item"
                  aria-current={conversation.id === openId ? 'true' : undefined}
                  onClick={() => onOpen(conversation.id)}
                >
                  <span className="support-item-head">
                    <strong>{conversation.customerName}</strong>
                    {conversation.guest && <span className="support-tag">Guest</span>}
                    {isNew?.(item) && <span className="support-tag support-tag--new">New</span>}
                    <time dateTime={conversation.createdAt}>{formatChatTime(conversation.createdAt)}</time>
                  </span>
                  <span className="support-item-text">{messagePreview(lastMessage)}</span>
                </button>
                {children?.(item)}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** "Close chat" asks first, because a closed chat cannot be opened again. */
function CloseChat({ onClose }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    await onClose()
    setBusy(false)
    setAsking(false)
  }

  if (!asking) {
    return (
      <button type="button" className="chat-plain-button" onClick={() => setAsking(true)}>
        Close chat
      </button>
    )
  }
  return (
    <div className="support-confirm" role="group" aria-label="Close this chat?">
      <span>Close it for both of you?</span>
      <button type="button" className="chat-plain-button" disabled={busy} onClick={confirm}>
        {busy ? 'Closing…' : 'Yes, close'}
      </button>
      <button type="button" className="chat-plain-button" disabled={busy} onClick={() => setAsking(false)}>
        Keep open
      </button>
    </div>
  )
}
