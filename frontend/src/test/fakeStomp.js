import { act } from '@testing-library/react'

// Stands in for @stomp/stompjs, so a test decides when the live chat connects and what arrives:
//   vi.mock('@stomp/stompjs', () => import('../test/fakeStomp'))
//   act-wrapped helpers: socket().connect(), socket().emit(topic, event), socket().drop()

let latest = null

export class Client {
  connected = false
  active = false
  subscriptions = new Map()

  constructor(config) {
    Object.assign(this, config)
    latest = this
  }

  activate() {
    this.active = true
  }

  deactivate() {
    this.active = false
    this.connected = false
  }

  subscribe(topic, callback) {
    if (!this.connected) throw new TypeError('There is no underlying STOMP connection')
    this.subscriptions.set(topic, callback)
    return { unsubscribe: () => this.subscriptions.delete(topic) }
  }
}

/** The client the page made last, as the server would see it. */
export function socket() {
  const client = latest
  return {
    client,
    topics: () => [...client.subscriptions.keys()].sort(),
    connect: () =>
      act(async () => {
        client.beforeConnect?.()
        client.connected = true
        client.subscriptions.clear()
        client.onConnect()
      }),
    drop: () =>
      act(async () => {
        client.connected = false
        client.onWebSocketClose()
      }),
    /** Like the server, it reaches only a page that follows the topic. */
    emit: (topic, event) =>
      act(async () => {
        client.subscriptions.get(topic)?.({ body: JSON.stringify(event) })
      }),
  }
}
