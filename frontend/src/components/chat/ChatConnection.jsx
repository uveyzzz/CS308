import { useEffect, useEffectEvent } from 'react'
import { chatTopic } from '../../api/chat'
import { useChatSocket } from '../../chat/useChatSocket'

/**
 * Follows one chat live for the customer's chat window (SCRUM-73), and says so when the connection
 * is lost. It is a component of its own so that the socket exists only while there is an open chat:
 * a visitor who never uses the chat makes no connection.
 *
 * @param conversationId the chat to follow
 * @param guestToken     the guest's chat token; leave it out for customers
 * @param onEvent        called with each event: MESSAGE, CLAIMED or CLOSED
 * @param onConnected    called after every (re)connect, to load what was missed in between
 */
export default function ChatConnection({ conversationId, guestToken, onEvent, onConnected }) {
  const { status, connects } = useChatSocket({ topics: [chatTopic(conversationId)], onEvent, guestToken })
  const handleConnected = useEffectEvent(onConnected)

  useEffect(() => {
    if (connects > 0) handleConnected()
  }, [connects])

  if (status !== 'lost') return null
  return (
    <p className="chat-status chat-status--lost" role="alert">
      Connection lost. New messages will not show until it is back. Trying to reconnect…
    </p>
  )
}
