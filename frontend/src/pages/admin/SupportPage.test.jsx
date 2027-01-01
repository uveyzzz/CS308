import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { socket } from '../../test/fakeStomp'
import { USER, mockApi, renderApp } from '../../test/renderApp'

vi.mock('@stomp/stompjs', () => import('../../test/fakeStomp'))

const SLOW = { timeout: 5000 }
const QUEUE = '/topic/support/queue'
const ADMIN = '/api/admin/support/chat'

const waiting = (id, customerName, guest = false) => ({
  id,
  status: 'WAITING',
  customerName,
  guest,
  agentName: null,
  createdAt: '2026-12-28T15:04:05Z',
  claimedAt: null,
  closedAt: null,
})
const claimed = (conversation) => ({ ...conversation, status: 'ACTIVE', agentName: 'Mert Kaya' })
const closedChat = (conversation) => ({ ...conversation, status: 'CLOSED' })

const message = (id, conversationId, text, sender = 'CUSTOMER') => ({
  id,
  conversationId,
  sender,
  senderName: sender === 'AGENT' ? 'Mert Kaya' : 'Ayse Yilmaz',
  text,
  sentAt: '2026-12-28T15:04:05Z',
  attachment: null,
})

const AYSE = waiting(12, 'Ayse Yilmaz')
const GUEST = waiting(13, 'Zeynep', true)
const AYSE_FIRST = message(40, 12, 'Where is my order?')
const GUEST_FIRST = message(41, 13, 'Do you ship to Izmir?')

const DETAILS = {
  profile: { id: 5, fullName: 'Ayse Yilmaz', email: 'ayse@store.test', homeAddress: 'Kadikoy', billingAddress: null },
  cart: [{ variantId: 1, name: 'Wool Scarf', size: 'M', color: 'Red', price: 20, quantity: 2 }],
  orders: [
    {
      id: 77,
      status: 'IN_TRANSIT',
      totalAmount: 95.5,
      createdAt: '2026-12-20T10:00:00Z',
      deliveredAt: null,
      items: [{ orderItemId: 1, productName: 'Denim Jacket', variantLabel: 'L / Blue', quantity: 1 }],
    },
  ],
  wishlist: [{ id: 9, name: 'Canvas Bag', price: 40, discountedPrice: 30, stock: 0 }],
}

// What the backend answers now; a test changes it as the chats move on.
let routes
let fetchSpy

function serve(changes) {
  routes = { ...routes, ...changes }
  fetchSpy = mockApi(routes)
}

async function openPage() {
  renderApp('/admin/support')
  await screen.findByRole('heading', { name: 'Support queue' }, SLOW)
  // The page opens its connection just after it is shown; until then this is the last test's one.
  await waitFor(() => expect(socket().client?.active).toBe(true), SLOW)
  await socket().connect()
}

const list = (name) => within(screen.getByRole('region', { name }))
const chatPane = () => within(screen.getByRole('region', { name: 'Chat' }))
const openChat = async (name) => userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }, SLOW))

/** Ayse's chat already belongs to this agent. */
function serveClaimed() {
  serve({
    [`GET ${ADMIN}/queue`]: [200, []],
    [`GET ${ADMIN}/mine`]: [200, [{ conversation: claimed(AYSE), lastMessage: AYSE_FIRST }]],
    'GET /api/chat/conversations/12': [200, { conversation: claimed(AYSE), messages: [AYSE_FIRST] }],
  })
}

describe('support agent panel (SCRUM-74)', () => {
  beforeEach(() => {
    setToken('abc')
    routes = {}
    serve({
      'GET /api/me': [200, { ...USER, fullName: 'Mert Kaya', role: 'SUPPORT_AGENT' }],
      [`GET ${ADMIN}/queue`]: [
        200,
        [
          { conversation: AYSE, lastMessage: AYSE_FIRST },
          { conversation: GUEST, lastMessage: GUEST_FIRST },
        ],
      ],
      [`GET ${ADMIN}/mine`]: [200, []],
      'GET /api/chat/conversations/12': [200, { conversation: AYSE, messages: [AYSE_FIRST] }],
      'GET /api/chat/conversations/13': [200, { conversation: GUEST, messages: [GUEST_FIRST] }],
      [`GET ${ADMIN}/conversations/12/customer`]: [200, DETAILS],
    })
  })

  it.each(['CUSTOMER', 'SALES_MANAGER', 'PRODUCT_MANAGER'])('is closed to a %s', async (role) => {
    serve({ 'GET /api/me': [200, { ...USER, role }] })
    renderApp('/admin/support')
    expect(await screen.findByRole('heading', { name: 'Welcome' }, SLOW)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Support queue' })).not.toBeInTheDocument()
  })

  it('shows the waiting chats in order and keeps them up to date', async () => {
    await openPage()
    await list('Waiting').findByText('Where is my order?', {}, SLOW)
    expect(list('Waiting').getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('Ayse Yilmaz'),
      expect.stringContaining('Zeynep'),
    ])
    expect(list('My chats').getByText(/You have no open chats/)).toBeInTheDocument()

    serve({ [`GET ${ADMIN}/queue`]: [200, []] })
    await socket().emit(QUEUE, { type: 'QUEUE', queue: [] })

    expect(list('Waiting').getByText('Nobody is waiting.')).toBeInTheDocument()
  })

  it('shows a waiting chat without an answer box or the customer details', async () => {
    await openPage()
    await openChat('Ayse Yilmaz')

    expect(await chatPane().findByText('Where is my order?', {}, SLOW)).toBeInTheDocument()
    expect(chatPane().getByText('Claim this chat to answer.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument()
    expect(screen.getByText("Claim this chat to see the customer's details.")).toBeInTheDocument()
    expect(fetchSpy.mock.calls.some(([path]) => path.endsWith('/customer'))).toBe(false)
  })

  it('claims a chat and shows the customer with cart, orders and wishlist', async () => {
    serve({ [`POST ${ADMIN}/conversations/12/claim`]: [200, claimed(AYSE)] })
    await openPage()
    const claimButton = await screen.findByRole('button', { name: 'Claim the chat with Ayse Yilmaz' }, SLOW)
    serveClaimed()
    await userEvent.click(claimButton)

    expect(await screen.findByRole('textbox', { name: 'Message' }, SLOW)).toBeInTheDocument()
    expect(await list('My chats').findByText('Ayse Yilmaz', {}, SLOW)).toBeInTheDocument()

    await screen.findByRole('region', { name: 'Profile' }, SLOW)
    expect(list('Profile').getByText('ayse@store.test')).toBeInTheDocument()
    expect(list('Profile').getByText('Not given')).toBeInTheDocument()
    expect(list('Cart').getByText('Wool Scarf')).toBeInTheDocument()
    expect(list('Cart').getByText('$40.00')).toBeInTheDocument()
    expect(list('Latest orders').getByText('Order #77')).toBeInTheDocument()
    expect(list('Latest orders').getByText('In transit')).toBeInTheDocument()
    expect(list('Wishlist').getByText('$30.00')).toBeInTheDocument()
    expect(list('Wishlist').getByText('Out of stock')).toBeInTheDocument()
  })

  it('says so when another agent was faster', async () => {
    serve({ [`POST ${ADMIN}/conversations/12/claim`]: [409, { message: 'Another agent already took this chat' }] })
    await openPage()
    const claimButton = await screen.findByRole('button', { name: 'Claim the chat with Ayse Yilmaz' }, SLOW)
    serve({ [`GET ${ADMIN}/queue`]: [200, [{ conversation: GUEST, lastMessage: GUEST_FIRST }]] })
    await userEvent.click(claimButton)

    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('Another agent already took this chat.')
    await waitFor(() => expect(list('Waiting').queryByText('Ayse Yilmaz')).not.toBeInTheDocument(), SLOW)
  })

  it('leaves a waiting chat that another agent claims', async () => {
    await openPage()
    await openChat('Ayse Yilmaz')
    await chatPane().findByText('Where is my order?', {}, SLOW)
    expect(socket().topics()).toContain('/topic/chat/12')

    serve({ 'GET /api/chat/conversations/12': [404, { message: 'Chat not found' }] })
    await socket().emit('/topic/chat/12', { type: 'CLAIMED', conversation: claimed(AYSE) })

    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('This chat is no longer available')
    expect(chatPane().queryByText('Where is my order?')).not.toBeInTheDocument()
    expect(socket().topics()).toEqual([QUEUE])
  })

  it('has no customer details for a guest', async () => {
    serve({
      [`GET ${ADMIN}/mine`]: [200, [{ conversation: claimed(GUEST), lastMessage: GUEST_FIRST }]],
      [`GET ${ADMIN}/queue`]: [200, []],
      'GET /api/chat/conversations/13': [200, { conversation: claimed(GUEST), messages: [GUEST_FIRST] }],
    })
    await openPage()
    await openChat('Zeynep')

    expect(await screen.findByText('This is a guest, so there are no customer details.', {}, SLOW)).toBeInTheDocument()
    expect(fetchSpy.mock.calls.some(([path]) => path.endsWith('/customer'))).toBe(false)
  })

  it('shows messages as they arrive, each only once', async () => {
    serveClaimed()
    await openPage()
    await openChat('Ayse Yilmaz')
    await screen.findByRole('textbox', { name: 'Message' }, SLOW)

    const next = message(42, 12, 'It is order 77')
    await socket().emit('/topic/chat/12', { type: 'MESSAGE', message: next })
    await socket().emit('/topic/chat/12', { type: 'MESSAGE', message: next })

    expect(chatPane().getAllByText('It is order 77')).toHaveLength(1)
  })

  it('sends an answer with Enter', async () => {
    serveClaimed()
    serve({ 'POST /api/chat/conversations/12/messages': [201, message(43, 12, 'On its way', 'AGENT')] })
    await openPage()
    await openChat('Ayse Yilmaz')
    const box = await screen.findByRole('textbox', { name: 'Message' }, SLOW)

    await userEvent.type(box, 'On its way{Enter}')

    expect(await within(screen.getByRole('log')).findByText('On its way', {}, SLOW)).toBeInTheDocument()
    await waitFor(() => expect(box).toHaveValue(''), SLOW)
    const post = fetchSpy.mock.calls.find(([path]) => path === '/api/chat/conversations/12/messages')
    expect(JSON.parse(post[1].body)).toEqual({ text: 'On its way' })
  })

  it('keeps what was written when sending fails', async () => {
    serveClaimed()
    serve({ 'POST /api/chat/conversations/12/messages': [500, { message: 'Something went wrong' }] })
    await openPage()
    await openChat('Ayse Yilmaz')
    const box = await screen.findByRole('textbox', { name: 'Message' }, SLOW)

    await userEvent.type(box, 'Hello{Enter}')

    expect(await chatPane().findByRole('alert', {}, SLOW)).toHaveTextContent('Something went wrong')
    expect(box).toHaveValue('Hello')
  })

  it('sends a file and refuses a type the chat does not take', async () => {
    const attachment = { id: 7, fileName: 'label.pdf', contentType: 'application/pdf', size: 2048 }
    serveClaimed()
    serve({
      'POST /api/chat/conversations/12/attachments': [201, { ...message(44, 12, null, 'AGENT'), attachment }],
    })
    await openPage()
    await openChat('Ayse Yilmaz')
    const input = await screen.findByLabelText('Attach a file', {}, SLOW)
    const user = userEvent.setup({ applyAccept: false })

    await user.upload(input, new File(['x'], 'notes.txt', { type: 'text/plain' }))
    expect(chatPane().getByRole('alert')).toHaveTextContent('Only PDFs, images')
    expect(chatPane().getByRole('button', { name: 'Send' })).toBeDisabled()

    await user.upload(input, new File(['x'], 'label.pdf', { type: 'application/pdf' }))
    await user.click(chatPane().getByRole('button', { name: 'Send' }))

    expect(await chatPane().findByRole('button', { name: /label\.pdf/ }, SLOW)).toBeInTheDocument()
    const post = fetchSpy.mock.calls.find(([path]) => path.endsWith('/attachments'))
    expect(post[1].body.get('file').name).toBe('label.pdf')
  })

  it('does not open the files of a chat that is still waiting', async () => {
    const attachment = { id: 7, fileName: 'damaged.png', contentType: 'image/png', size: 2048 }
    serve({
      'GET /api/chat/conversations/12': [
        200,
        { conversation: AYSE, messages: [{ ...AYSE_FIRST, attachment }] },
      ],
    })
    await openPage()
    await openChat('Ayse Yilmaz')

    // The backend would answer 404, and mockApi fails on a request it does not know.
    expect(await screen.findByText('damaged.png (only for the agent who claims the chat)', {}, SLOW)).toBeInTheDocument()
  })

  it('marks another chat of the agent as new, and keeps a draft per chat', async () => {
    const answered = message(42, 12, 'Let me check', 'AGENT')
    serve({
      [`GET ${ADMIN}/queue`]: [200, []],
      [`GET ${ADMIN}/mine`]: [
        200,
        [
          { conversation: claimed(AYSE), lastMessage: answered },
          { conversation: claimed(GUEST), lastMessage: GUEST_FIRST },
        ],
      ],
      'GET /api/chat/conversations/12': [200, { conversation: claimed(AYSE), messages: [AYSE_FIRST, answered] }],
      'GET /api/chat/conversations/13': [200, { conversation: claimed(GUEST), messages: [GUEST_FIRST] }],
    })
    await openPage()
    // The guest has no answer yet; Ayse does.
    expect(await list('My chats').findAllByText('New', {}, SLOW)).toHaveLength(1)

    await openChat('Zeynep')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }, SLOW), 'Yes, we')
    expect(list('My chats').queryByText('New')).not.toBeInTheDocument()

    await openChat('Ayse Yilmaz')
    await chatPane().findByText('Let me check', {}, SLOW)
    expect(list('My chats').queryByText('New')).not.toBeInTheDocument()
    await socket().emit('/topic/chat/13', { type: 'MESSAGE', message: message(45, 13, 'Hello?') })
    expect(list('My chats').getByText('New')).toBeInTheDocument()
    expect(list('My chats').getByText('Hello?')).toBeInTheDocument()

    await openChat('Zeynep')
    expect(await screen.findByRole('textbox', { name: 'Message' }, SLOW)).toHaveValue('Yes, we')
  })

  it('warns when the connection is lost and loads what was missed', async () => {
    serveClaimed()
    await openPage()
    await openChat('Ayse Yilmaz')
    await screen.findByRole('textbox', { name: 'Message' }, SLOW)

    await socket().drop()
    expect(screen.getByRole('alert')).toHaveTextContent('The live connection was lost')

    serve({
      'GET /api/chat/conversations/12': [
        200,
        { conversation: claimed(AYSE), messages: [AYSE_FIRST, message(46, 12, 'Are you there?')] },
      ],
    })
    await socket().connect()

    expect(await chatPane().findByText('Are you there?', {}, SLOW)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('closes a chat after asking', async () => {
    serveClaimed()
    serve({ 'POST /api/chat/conversations/12/close': [200, closedChat(claimed(AYSE))] })
    await openPage()
    await openChat('Ayse Yilmaz')
    await userEvent.click(await screen.findByRole('button', { name: 'Close chat' }, SLOW))
    expect(fetchSpy.mock.calls.some(([path]) => path.endsWith('/close'))).toBe(false)

    serve({ [`GET ${ADMIN}/mine`]: [200, []] })
    await userEvent.click(screen.getByRole('button', { name: 'Yes, close' }))

    expect(await screen.findByText('This chat is closed.', {}, SLOW)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument()
    expect(list('My chats').queryByText('Ayse Yilmaz')).not.toBeInTheDocument()
    expect(socket().topics()).toEqual([QUEUE])
  })

  it('shows that the customer closed the chat', async () => {
    serveClaimed()
    await openPage()
    await openChat('Ayse Yilmaz')
    await screen.findByRole('textbox', { name: 'Message' }, SLOW)

    serve({ [`GET ${ADMIN}/mine`]: [200, []] })
    await socket().emit('/topic/chat/12', { type: 'CLOSED', conversation: closedChat(claimed(AYSE)) })

    expect(screen.getByText('This chat is closed.')).toBeInTheDocument()
    expect(chatPane().getByText('Where is my order?')).toBeInTheDocument()
  })

  /** Holds back the answers of one address until release() is called, like a slow network. */
  function slowAnswer(path) {
    const answer = fetchSpy.getMockImplementation()
    let release
    const gate = new Promise((resolve) => {
      release = resolve
    })
    fetchSpy.mockImplementation(async (url, options) => {
      const response = await answer(url, options)
      if (url === path) await gate
      return response
    })
    return () => act(async () => release())
  }

  it('keeps a new message that arrives while an older list is still loading', async () => {
    const answered = message(42, 12, 'Let me check', 'AGENT')
    serve({
      [`GET ${ADMIN}/mine`]: [200, [{ conversation: claimed(AYSE), lastMessage: answered }]],
      [`GET ${ADMIN}/queue`]: [200, []],
    })
    await openPage()
    await list('My chats').findByText('Let me check', {}, SLOW)
    const release = slowAnswer(`${ADMIN}/mine`)
    await socket().drop()
    await socket().connect()

    await socket().emit('/topic/chat/12', { type: 'MESSAGE', message: message(45, 12, 'Hello?') })
    await release()

    expect(list('My chats').getByText('Hello?')).toBeInTheDocument()
    expect(list('My chats').getByText('New')).toBeInTheDocument()
  })

  it('keeps a new waiting chat that arrives while an older queue is still loading', async () => {
    serve({ [`GET ${ADMIN}/queue`]: [200, []] })
    await openPage()
    await list('Waiting').findByText('Nobody is waiting.', {}, SLOW)
    const release = slowAnswer(`${ADMIN}/queue`)
    await socket().drop()
    await socket().connect()

    const queue = [{ conversation: GUEST, lastMessage: GUEST_FIRST }]
    serve({ [`GET ${ADMIN}/queue`]: [200, queue] })
    await socket().emit(QUEUE, { type: 'QUEUE', queue })
    await release()

    expect(list('Waiting').getByText('Zeynep')).toBeInTheDocument()
  })

  it('shows a chat that the agent claimed in another tab', async () => {
    await openPage()
    await list('Waiting').findByText('Ayse Yilmaz', {}, SLOW)

    serveClaimed()
    await socket().emit(QUEUE, { type: 'QUEUE', queue: [] })

    expect(await list('My chats').findByText('Ayse Yilmaz', {}, SLOW)).toBeInTheDocument()
  })

  it('does not offer a chat that was closed before anyone claimed it', async () => {
    const attachment = { id: 7, fileName: 'damaged.png', contentType: 'image/png', size: 2048 }
    serve({
      'GET /api/chat/conversations/12': [200, { conversation: AYSE, messages: [{ ...AYSE_FIRST, attachment }] }],
    })
    await openPage()
    await openChat('Ayse Yilmaz')
    await chatPane().findByText('Where is my order?', {}, SLOW)

    serve({ [`GET ${ADMIN}/queue`]: [200, []] })
    await socket().emit('/topic/chat/12', { type: 'CLOSED', conversation: closedChat(AYSE) })

    expect(screen.getByText('This chat is closed.')).toBeInTheDocument()
    // Nobody claimed it, so its file and the customer's details stay closed to this agent.
    expect(screen.queryByText(/Claim this chat/)).not.toBeInTheDocument()
    expect(fetchSpy.mock.calls.some(([path]) => path.includes('/attachments/'))).toBe(false)
  })

  it('shows what a customer writes as plain text', async () => {
    const html = '<img src=x onerror="alert(1)"><b>hi</b>'
    serveClaimed()
    await openPage()
    await openChat('Ayse Yilmaz')
    await screen.findByRole('textbox', { name: 'Message' }, SLOW)

    await socket().emit('/topic/chat/12', { type: 'MESSAGE', message: message(47, 12, html) })

    const log = screen.getByRole('log')
    expect(within(log).getByText(html)).toBeInTheDocument()
    expect(log.querySelector('img, b')).toBeNull()
  })

  it('sends a message once when Enter is pressed twice, and not when it is empty', async () => {
    serveClaimed()
    serve({ 'POST /api/chat/conversations/12/messages': [201, message(43, 12, 'Hi', 'AGENT')] })
    await openPage()
    await openChat('Ayse Yilmaz')
    const box = await screen.findByRole('textbox', { name: 'Message' }, SLOW)
    const release = slowAnswer('/api/chat/conversations/12/messages')

    await userEvent.type(box, '   {Enter}')
    await userEvent.type(box, 'Hi{Enter}{Enter}')
    await release()

    await waitFor(() => expect(box).toHaveValue(''), SLOW)
    expect(fetchSpy.mock.calls.filter(([path]) => path.endsWith('/messages'))).toHaveLength(1)
  })

  it('starts a new line with Shift+Enter', async () => {
    serveClaimed()
    await openPage()
    await openChat('Ayse Yilmaz')
    const box = await screen.findByRole('textbox', { name: 'Message' }, SLOW)
    await userEvent.type(box, 'one{Shift>}{Enter}{/Shift}two')
    expect(box).toHaveValue('one\ntwo')
  })

  it('puts an answer in the right chat when the agent switches while it is sent', async () => {
    serveClaimed()
    serve({
      [`GET ${ADMIN}/mine`]: [
        200,
        [
          { conversation: claimed(AYSE), lastMessage: AYSE_FIRST },
          { conversation: claimed(GUEST), lastMessage: GUEST_FIRST },
        ],
      ],
      'GET /api/chat/conversations/13': [200, { conversation: claimed(GUEST), messages: [GUEST_FIRST] }],
      'POST /api/chat/conversations/12/messages': [201, message(43, 12, 'For Ayse', 'AGENT')],
    })
    await openPage()
    await openChat('Ayse Yilmaz')
    const box = await screen.findByRole('textbox', { name: 'Message' }, SLOW)
    const release = slowAnswer('/api/chat/conversations/12/messages')
    await userEvent.type(box, 'For Ayse{Enter}')

    await openChat('Zeynep')
    await chatPane().findByText('Do you ship to Izmir?', {}, SLOW)
    await release()

    expect(chatPane().queryByText('For Ayse')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('')
  })

  it('says so when the lists, a chat or the customer details cannot be loaded', async () => {
    serveClaimed()
    serve({ [`GET ${ADMIN}/conversations/12/customer`]: [500, { message: 'Details failed' }] })
    await openPage()
    await openChat('Ayse Yilmaz')
    expect(await screen.findByText(/Details failed/, {}, SLOW)).toBeInTheDocument()

    serve({
      [`GET ${ADMIN}/queue`]: [500, { message: 'Lists failed' }],
      'GET /api/chat/conversations/12': [500, { message: 'Chat failed' }],
    })
    await socket().drop()
    await socket().connect()

    expect(await screen.findByText(/Lists failed/, {}, SLOW)).toBeInTheDocument()
    expect(await screen.findByText(/Chat failed/, {}, SLOW)).toBeInTheDocument()
    // What was already on screen stays.
    expect(chatPane().getByText('Where is my order?')).toBeInTheDocument()
  })

  it('leaves the socket when the agent logs out', async () => {
    await openPage()
    const { client } = socket()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(client.active).toBe(false), SLOW)
  })
})
