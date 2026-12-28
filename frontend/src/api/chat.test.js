import { describe, expect, it } from 'vitest'
import { setToken } from './client'
import { chatConnectHeaders, claimChat, fetchChat, sendChatFile, sendChatMessage, startChat } from './chat'
import { mockApi } from '../test/renderApp'

describe('chat API (SCRUM-72)', () => {
  it('starts a guest chat with a name and returns the guest token', async () => {
    const fetchSpy = mockApi({
      'POST /api/chat/conversations': [201, { conversation: { id: 5 }, messages: [], guestToken: 'secret' }],
    })

    const started = await startChat({ text: 'Do you ship to Izmir?', name: 'Zeynep' })

    expect(started.guestToken).toBe('secret')
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({ text: 'Do you ship to Izmir?', name: 'Zeynep' })
  })

  it('sends a guest token in the X-Chat-Token header', async () => {
    const fetchSpy = mockApi({
      'GET /api/chat/conversations/5': [200, { conversation: { id: 5 }, messages: [] }],
      'POST /api/chat/conversations/5/messages': [201, { id: 40, text: 'Thanks' }],
    })

    await fetchChat(5, 'secret')
    await sendChatMessage(5, 'Thanks', 'secret')

    expect(fetchSpy.mock.calls[0][1].headers['X-Chat-Token']).toBe('secret')
    expect(fetchSpy.mock.calls[1][1].headers['X-Chat-Token']).toBe('secret')
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toEqual({ text: 'Thanks' })
  })

  it('an agent claims with the login token and gets 409 when someone was faster', async () => {
    setToken('agent-jwt')
    const fetchSpy = mockApi({
      'POST /api/admin/support/chat/conversations/5/claim': [409, { status: 409, message: 'Another agent already took this chat' }],
    })

    await expect(claimChat(5)).rejects.toMatchObject({ status: 409, message: 'Another agent already took this chat' })
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer agent-jwt')
    expect(fetchSpy.mock.calls[0][1].headers['X-Chat-Token']).toBeUndefined()
  })

  it('builds the socket headers from the login token, else the guest token', () => {
    expect(chatConnectHeaders('jwt', 'secret')).toEqual({ Authorization: 'Bearer jwt' })
    expect(chatConnectHeaders(null, 'secret')).toEqual({ 'X-Chat-Token': 'secret' })
    expect(chatConnectHeaders(null, null)).toEqual({})
  })

  it('sends a file as multipart with its text and the guest token (SCRUM-75)', async () => {
    const fetchSpy = mockApi({
      'POST /api/chat/conversations/5/attachments': [201, { id: 42, attachment: { id: 7, fileName: 'a.png' } }],
    })
    const photo = new File(['png'], 'a.png', { type: 'image/png' })

    const sent = await sendChatFile(5, photo, ' The box was open ', 'secret')

    const [, request] = fetchSpy.mock.calls[0]
    expect(sent.attachment.id).toBe(7)
    expect(request.body).toBeInstanceOf(FormData)
    expect(request.body.get('file').name).toBe('a.png')
    expect(request.body.get('text')).toBe('The box was open')
    // The browser sets the multipart Content-Type with its boundary.
    expect(request.headers['Content-Type']).toBeUndefined()
    expect(request.headers['X-Chat-Token']).toBe('secret')
  })
})
