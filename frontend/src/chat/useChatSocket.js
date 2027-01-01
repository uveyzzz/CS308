import { Client } from '@stomp/stompjs'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { chatConnectHeaders } from '../api/chat'
import { getToken } from '../api/client'

// How long to wait before trying again after the connection is lost.
const RECONNECT_MS = 3000

/**
 * The live chat's WebSocket (docs/LIVE_CHAT.md), for the agent panel (SCRUM-74) and the customer's
 * chat window (SCRUM-73). One connection follows every topic in `topics` while the component is
 * on the page; topics that are added or removed later are followed or left without reconnecting.
 *
 * Events sent while the connection was down are lost, so load the chat again with REST whenever
 * `connects` changes. It goes up each time the socket is connected.
 *
 * @param topics     chatTopic(id) and/or QUEUE_TOPIC
 * @param onEvent    called with each event, e.g. { type: 'MESSAGE', message }
 * @param guestToken the guest's chat token; leave it out for customers and agents
 * @returns { status: 'connecting' | 'connected' | 'lost', connects }
 */
export function useChatSocket({ topics, onEvent, guestToken }) {
  const [connection, setConnection] = useState({ status: 'connecting', connects: 0 })
  const clientRef = useRef(null)
  const subscriptionsRef = useRef(new Map())
  const handleEvent = useEffectEvent(onEvent)

  useEffect(() => {
    let stopped = false
    const client = new Client({
      brokerURL: `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`,
      reconnectDelay: RECONNECT_MS,
      // Read on every attempt, so a reconnect uses the login of that moment.
      beforeConnect: () => {
        client.connectHeaders = chatConnectHeaders(getToken(), guestToken)
      },
      onConnect: () => {
        if (stopped) return
        // The server forgot the subscriptions of the connection before this one.
        subscriptionsRef.current.clear()
        setConnection(({ connects }) => ({ status: 'connected', connects: connects + 1 }))
      },
      onWebSocketClose: () => {
        if (!stopped) setConnection(({ connects }) => ({ status: 'lost', connects }))
      },
    })
    clientRef.current = client
    client.activate()
    return () => {
      stopped = true
      client.deactivate()
    }
  }, [guestToken])

  const topicKey = [...topics].sort().join(' ')
  useEffect(() => {
    const client = clientRef.current
    if (connection.status !== 'connected' || !client.connected) return
    const subscriptions = subscriptionsRef.current
    const wanted = new Set(topicKey.split(' ').filter(Boolean))
    for (const [topic, subscription] of subscriptions) {
      if (!wanted.has(topic)) {
        subscription.unsubscribe()
        subscriptions.delete(topic)
      }
    }
    for (const topic of wanted) {
      if (!subscriptions.has(topic)) {
        subscriptions.set(
          topic,
          client.subscribe(topic, (frame) => handleEvent(JSON.parse(frame.body))),
        )
      }
    }
  }, [topicKey, connection])

  return connection
}
