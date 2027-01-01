import { formatChatTime } from '../../utils/chatMessages'
import ChatAttachment from './ChatAttachment'
import './chat-messages.css'

/**
 * The messages of a chat, oldest first, for the agent panel (SCRUM-74) and the customer's chat
 * window (SCRUM-73). It stays at the newest message unless the reader scrolled up (see the CSS).
 *
 * @param messages     from the API, in order
 * @param viewer       'AGENT' or 'CUSTOMER': whose messages are shown on the right
 * @param guestToken   the guest's chat token; leave it out for customers and agents
 * @param canOpenFiles false for an agent who did not claim the chat: the backend refuses its files
 */
export default function MessageList({ messages, viewer, guestToken, canOpenFiles = true }) {
  return (
    <div className="chat-scroll" role="log" aria-label="Messages" tabIndex={0}>
      <ol className="chat-messages">
        {messages.map((message) =>
          message.sender === 'SYSTEM' ? (
            <li key={message.id} className="chat-system">
              {message.text}
            </li>
          ) : (
            <li
              key={message.id}
              className={`chat-message${message.sender === viewer ? ' chat-message--own' : ''}`}
            >
              <span className="chat-message-meta">
                {message.senderName} · <time dateTime={message.sentAt}>{formatChatTime(message.sentAt)}</time>
              </span>
              <div className="chat-bubble">
                {message.text && <p>{message.text}</p>}
                {message.attachment &&
                  (canOpenFiles ? (
                    <ChatAttachment attachment={message.attachment} guestToken={guestToken} />
                  ) : (
                    <p className="chat-file-locked">{message.attachment.fileName} (only for the agent who claims the chat)</p>
                  ))}
              </div>
            </li>
          ),
        )}
      </ol>
    </div>
  )
}
