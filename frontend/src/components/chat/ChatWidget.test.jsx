import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { socket } from '../../test/fakeStomp'
import { USER, mockApi, renderApp } from '../../test/renderApp'

vi.mock('@stomp/stompjs', () => import('../../test/fakeStomp'))

// The whole app renders here, which can take over a second when all test files run at once.
const SLOW = { timeout: 5000 }
const TOPIC = '/topic/chat/12'
const CHATS = '/api/chat/conversations'

const conversation = (changes) => ({
  id: 12,
  status: 'WAITING',
  customerName: 'Zeynep',
  guest: true,
  agentName: null,
  createdAt: '2026-12-28T15:04:05Z',
  claimedAt: null,
  closedAt: null,
  ...changes,
})
const WAITING = conversation()
const ACTIVE = conversation({ status: 'ACTIVE', agentName: 'Mert Kaya' })
const CLOSED = conversation({ status: 'CLOSED', agentName: 'Mert Kaya' })

const message = (id, text, sender = 'CUSTOMER') => ({
  id,
  conversationId: 12,
  sender,
  senderName: { CUSTOMER: 'Zeynep', AGENT: 'Mert Kaya', SYSTEM: null }[sender],
  text,
  sentAt: '2026-12-28T15:04:05Z',
  attachment: null,
})
const FIRST = message(40, 'Do you ship to Izmir?')
const REPLY = message(41, 'Yes, we do!', 'AGENT')

const launcher = () => screen.findByRole('button', { name: /^Chat with support/ }, SLOW)
const openWindow = async () => userEvent.click(await launcher())
const chatWindow = () => within(screen.getByRole('region', { name: 'Support chat' }))
const requests = (fetchSpy, method, path) =>
  fetchSpy.mock.calls.filter(([url, options]) => url === path && options.method === method)

/** A guest who started a chat earlier and comes back. */
function saveGuestChat() {
  localStorage.setItem('chat', JSON.stringify({ id: 12, token: 'secret' }))
}

async function connect() {
  await waitFor(() => expect(socket().client?.active).toBe(true), SLOW)
  await socket().connect()
}

describe('customer chat window (SCRUM-73)', () => {
  beforeEach(() => sessionStorage.clear())

  it.each(['/', '/products', '/cart', '/login', '/no-such-page'])('has a chat button on %s', async (path) => {
    mockApi()
    renderApp(path)
    expect(await launcher()).toHaveAttribute('aria-expanded', 'false')
  })

  it.each(['SUPPORT_AGENT', 'SALES_MANAGER', 'PRODUCT_MANAGER'])('is not shown to a %s', async (role) => {
    setToken('abc')
    mockApi({ 'GET /api/me': [200, { ...USER, role }] })
    renderApp('/cart')
    await screen.findByRole('button', { name: 'Log out' }, SLOW)
    expect(screen.queryByRole('button', { name: /Chat with support/ })).not.toBeInTheDocument()
  })

  it('lets a guest start a chat with a name, and remembers it', async () => {
    const fetchSpy = mockApi({
      [`POST ${CHATS}`]: [201, { conversation: WAITING, messages: [FIRST], guestToken: 'secret' }],
      [`GET ${CHATS}/12`]: [200, { conversation: WAITING, messages: [FIRST] }],
    })
    renderApp('/cart')
    await openWindow()
    await userEvent.type(chatWindow().getByLabelText('Your name'), 'Zeynep')
    await userEvent.type(chatWindow().getByLabelText('Your message'), 'Do you ship to Izmir?')
    await userEvent.click(chatWindow().getByRole('button', { name: 'Start chat' }))

    expect(await chatWindow().findByText('Do you ship to Izmir?')).toBeInTheDocument()
    expect(chatWindow().getByRole('status')).toHaveTextContent('Waiting for a support agent')
    const [[, options]] = requests(fetchSpy, 'POST', CHATS)
    expect(JSON.parse(options.body)).toEqual({ text: 'Do you ship to Izmir?', name: 'Zeynep' })
    expect(JSON.parse(localStorage.getItem('chat'))).toEqual({ id: 12, token: 'secret' })

    await connect()
    expect(socket().client.connectHeaders).toEqual({ 'X-Chat-Token': 'secret' })
    expect(socket().topics()).toEqual([TOPIC])
  })

  it('lets a customer start a chat without asking for a name', async () => {
    setToken('abc')
    const fetchSpy = mockApi({
      'GET /api/me': [200, USER],
      [`POST ${CHATS}`]: [201, { conversation: WAITING, messages: [FIRST], guestToken: null }],
    })
    renderApp('/cart')
    await openWindow()
    await userEvent.type(await chatWindow().findByLabelText('Your message'), 'Do you ship to Izmir?')
    expect(chatWindow().queryByLabelText('Your name')).not.toBeInTheDocument()
    await userEvent.click(chatWindow().getByRole('button', { name: 'Start chat' }))

    expect(await chatWindow().findByText('Do you ship to Izmir?')).toBeInTheDocument()
    const [[, options]] = requests(fetchSpy, 'POST', CHATS)
    expect(JSON.parse(options.body)).toEqual({ text: 'Do you ship to Izmir?' })
    expect(options.headers.Authorization).toBe('Bearer abc')
    expect(localStorage.getItem('chat')).toBeNull()
  })

  it('shows what the backend says about a wrong field and keeps the text', async () => {
    mockApi({
      [`POST ${CHATS}`]: [400, { status: 400, message: 'Validation failed', fieldErrors: { name: 'Enter your name' } }],
    })
    renderApp('/cart')
    await openWindow()
    await userEvent.type(chatWindow().getByLabelText('Your name'), ' ')
    await userEvent.type(chatWindow().getByLabelText('Your message'), 'Hello')
    await userEvent.click(chatWindow().getByRole('button', { name: 'Start chat' }))

    expect(await chatWindow().findByText('Enter your name')).toBeInTheDocument()
    expect(chatWindow().getByLabelText('Your message')).toHaveValue('Hello')
  })

  it('shows that an agent joined, their messages and the end of the chat as they arrive', async () => {
    saveGuestChat()
    mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: WAITING, messages: [FIRST] }] })
    renderApp('/cart')
    await openWindow()
    await connect()

    await socket().emit(TOPIC, { type: 'CLAIMED', conversation: ACTIVE })
    expect(chatWindow().getByRole('status')).toHaveTextContent('Mert Kaya from support has joined the chat.')

    await socket().emit(TOPIC, { type: 'MESSAGE', message: REPLY })
    expect(chatWindow().getByText('Yes, we do!')).toBeInTheDocument()

    await socket().emit(TOPIC, { type: 'CLOSED', conversation: CLOSED })
    expect(chatWindow().getByRole('status')).toHaveTextContent('This chat is closed.')
    expect(chatWindow().queryByLabelText('Message')).not.toBeInTheDocument()

    await userEvent.click(chatWindow().getByRole('button', { name: 'Start a new chat' }))
    expect(chatWindow().getByRole('button', { name: 'Start chat' })).toBeInTheDocument()
  })

  it('sends a message once, although it also arrives on the socket', async () => {
    saveGuestChat()
    const mine = message(42, 'Great, thanks')
    const fetchSpy = mockApi({
      [`GET ${CHATS}/12`]: [200, { conversation: ACTIVE, messages: [FIRST, REPLY] }],
      [`POST ${CHATS}/12/messages`]: [201, mine],
    })
    renderApp('/cart')
    await openWindow()
    await connect()
    await userEvent.type(chatWindow().getByLabelText('Message'), 'Great, thanks{Enter}')
    await socket().emit(TOPIC, { type: 'MESSAGE', message: mine })

    expect(await chatWindow().findAllByText('Great, thanks')).toHaveLength(1)
    expect(chatWindow().getByLabelText('Message')).toHaveValue('')
    const [[, options]] = requests(fetchSpy, 'POST', `${CHATS}/12/messages`)
    expect(options.headers['X-Chat-Token']).toBe('secret')
  })

  it('keeps the chat and the open window when the page changes', async () => {
    saveGuestChat()
    mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: ACTIVE, messages: [FIRST, REPLY] }] })
    renderApp('/cart')
    await openWindow()
    await connect()
    const { client } = socket()
    await userEvent.click(screen.getByRole('link', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Log in' }, SLOW)).toBeInTheDocument()
    expect(chatWindow().getByText('Yes, we do!')).toBeInTheDocument()
    expect(socket().client).toBe(client)
    expect(client.active).toBe(true)
  })

  it("brings back a guest's chat and the open window after a reload", async () => {
    saveGuestChat()
    const fetchSpy = mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: ACTIVE, messages: [FIRST, REPLY] }] })
    const { unmount } = renderApp('/cart')
    await openWindow()
    unmount()

    renderApp('/products')

    expect(await screen.findByText('Yes, we do!', {}, SLOW)).toBeVisible()
    const [, options] = requests(fetchSpy, 'GET', `${CHATS}/12`).at(-1)
    expect(options.headers['X-Chat-Token']).toBe('secret')
  })

  it("brings back a customer's chat after a reload", async () => {
    setToken('abc')
    mockApi({
      'GET /api/me': [200, USER],
      [`GET ${CHATS}/current`]: [200, { conversation: ACTIVE, messages: [FIRST, REPLY] }],
    })
    renderApp('/cart')
    await openWindow()
    expect(await chatWindow().findByText('Yes, we do!')).toBeInTheDocument()
  })

  it('offers a new chat when the saved one is gone', async () => {
    saveGuestChat()
    mockApi({ [`GET ${CHATS}/12`]: [404, { status: 404, message: 'Chat not found' }] })
    renderApp('/cart')
    await openWindow()
    expect(await chatWindow().findByRole('button', { name: 'Start chat' })).toBeInTheDocument()
  })

  it('can try again when the chat does not load', async () => {
    saveGuestChat()
    mockApi({ [`GET ${CHATS}/12`]: [500, { status: 500, message: 'Something went wrong' }] })
    renderApp('/cart')
    await openWindow()
    expect(await chatWindow().findByRole('alert')).toHaveTextContent('Something went wrong')

    mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: WAITING, messages: [FIRST] }] })
    await userEvent.click(chatWindow().getByRole('button', { name: 'Try again' }))
    expect(await chatWindow().findByText('Do you ship to Izmir?')).toBeInTheDocument()
  })

  it('says when the connection is lost and loads what was missed when it is back', async () => {
    saveGuestChat()
    mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: WAITING, messages: [FIRST] }] })
    renderApp('/cart')
    await openWindow()
    await connect()
    await socket().drop()
    expect(chatWindow().getByRole('alert')).toHaveTextContent('Connection lost')

    mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: ACTIVE, messages: [FIRST, REPLY] }] })
    await socket().connect()

    expect(await chatWindow().findByText('Yes, we do!')).toBeInTheDocument()
    expect(chatWindow().getByRole('status')).toHaveTextContent('Mert Kaya from support has joined the chat.')
    expect(chatWindow().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('counts new messages on the button while the window is closed', async () => {
    saveGuestChat()
    mockApi({ [`GET ${CHATS}/12`]: [200, { conversation: ACTIVE, messages: [FIRST] }] })
    renderApp('/cart')
    await openWindow()
    await connect()
    await userEvent.click(chatWindow().getByRole('button', { name: 'Close chat window' }))
    expect(screen.queryByRole('region', { name: 'Support chat' })).not.toBeInTheDocument()

    await socket().emit(TOPIC, { type: 'MESSAGE', message: REPLY })
    expect(await launcher()).toHaveAccessibleName('Chat with support, 1 new')

    await openWindow()
    expect(await launcher()).toHaveAccessibleName('Chat with support')
    expect(chatWindow().getByText('Yes, we do!')).toBeVisible()
  })

  it("does not show a customer's chat after logging out", async () => {
    setToken('abc')
    mockApi({
      'GET /api/me': [200, USER],
      [`GET ${CHATS}/current`]: [200, { conversation: ACTIVE, messages: [FIRST, REPLY] }],
    })
    renderApp('/cart')
    await openWindow()
    await chatWindow().findByText('Yes, we do!')
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))

    await waitFor(() => expect(screen.queryByText('Yes, we do!')).not.toBeInTheDocument(), SLOW)
    expect(await launcher()).toHaveAttribute('aria-expanded', 'false')
  })
})
