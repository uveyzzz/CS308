import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/client'
import { socket } from '../test/fakeStomp'
import { useChatSocket } from './useChatSocket'

vi.mock('@stomp/stompjs', () => import('../test/fakeStomp'))

function renderSocket(props) {
  return renderHook((current) => useChatSocket(current), {
    initialProps: { topics: ['/topic/chat/1'], onEvent: () => {}, ...props },
  })
}

describe('useChatSocket (SCRUM-74)', () => {
  it('connects with the login token and passes events on', async () => {
    setToken('abc')
    const onEvent = vi.fn()
    const { result } = renderSocket({ onEvent })
    expect(result.current).toEqual({ status: 'connecting', connects: 0 })

    await socket().connect()
    await socket().emit('/topic/chat/1', { type: 'MESSAGE', message: { id: 4 } })

    expect(socket().client.brokerURL).toBe('ws://localhost:3000/ws')
    expect(socket().client.connectHeaders).toEqual({ Authorization: 'Bearer abc' })
    expect(result.current).toEqual({ status: 'connected', connects: 1 })
    expect(onEvent).toHaveBeenCalledWith({ type: 'MESSAGE', message: { id: 4 } })
  })

  it('connects a guest with the token of their chat', async () => {
    renderSocket({ guestToken: 'secret' })
    await socket().connect()
    expect(socket().client.connectHeaders).toEqual({ 'X-Chat-Token': 'secret' })
  })

  it('follows and leaves topics on the same connection', async () => {
    const onEvent = () => {}
    const { rerender } = renderSocket({ onEvent })
    await socket().connect()
    const { client } = socket()

    rerender({ topics: ['/topic/chat/2', '/topic/support/queue'], onEvent })

    expect(socket().client).toBe(client)
    expect(socket().topics()).toEqual(['/topic/chat/2', '/topic/support/queue'])
  })

  it('reports a lost connection and follows the topics again after it is back', async () => {
    const { result } = renderSocket()
    await socket().connect()
    await socket().drop()
    expect(result.current).toEqual({ status: 'lost', connects: 1 })

    await socket().connect()

    expect(result.current).toEqual({ status: 'connected', connects: 2 })
    expect(socket().topics()).toEqual(['/topic/chat/1'])
  })

  it('disconnects when the page is left, without reporting it as lost', async () => {
    const { result, unmount } = renderSocket()
    await socket().connect()
    const { client } = socket()

    unmount()
    act(() => client.onWebSocketClose())

    expect(client.active).toBe(false)
    expect(result.current.status).toBe('connected')
  })
})
