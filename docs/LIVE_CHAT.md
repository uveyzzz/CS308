# Live chat API (requirement 13)

The backend part is SCRUM-72 (files: SCRUM-75). The customer chat window (SCRUM-73) and the
support agent panel (SCRUM-74) use what is described here.

How it works in short:

- **Sending** is a normal REST call (`POST .../messages`).
- **Receiving** is real time over WebSocket (STOMP). Every message, claim and close is pushed to
  everyone watching the conversation, including the sender, so a page can simply add what
  arrives on the socket.
- On page load, read the whole conversation once with REST, then follow the socket.

## Who is who

| Caller | How the backend knows | Can do |
|---|---|---|
| Guest | `X-Chat-Token: <guestToken>` header | start a chat, read and write **only** that chat, close it |
| Customer | the normal `Authorization: Bearer <jwt>` | start a chat, read and write their own chat, close it |
| Support agent | `Authorization: Bearer <jwt>` with role SUPPORT_AGENT | see the queue, read waiting chats, claim one, then write in it, see the customer's details, close it |

Sales and product managers cannot use the chat (403).

The **guest token** is returned once, when a guest starts a chat. Keep it with the conversation id
(for example in `localStorage`, key `chat`) so a reload or another page keeps the same chat. The
backend only stores a hash of it.

A customer has at most one open chat. Starting again while one is open adds the message to that one.

## Data

```jsonc
// Conversation
{
  "id": 12,
  "status": "WAITING",          // WAITING (in the queue) -> ACTIVE (claimed) -> CLOSED
  "customerName": "Ayse Yilmaz", // the guest's name for a guest
  "guest": false,
  "agentName": null,            // set once an agent claims it
  "createdAt": "2026-12-28T15:04:05Z",
  "claimedAt": null,
  "closedAt": null
}

// Message
{
  "id": 40,
  "conversationId": 12,
  "sender": "CUSTOMER",         // CUSTOMER (also guests), AGENT or SYSTEM
  "senderName": "Ayse Yilmaz",
  "text": "Where is my order?",  // null when the message is only a file
  "sentAt": "2026-12-28T15:04:05Z",
  "attachment": null            // SCRUM-75, see "Files" below
}
```

SYSTEM messages are written by the backend: "Mert from support joined the chat." when an agent
claims, and "The chat was closed." when it is closed.

## REST

Errors use the usual `{ status, message, fieldErrors }` body.

### Customer and guest: `/api/chat`

| Request | Answer |
|---|---|
| `POST /api/chat/conversations` body `{ "text": "...", "name": "Ayse" }` (`name` only for guests, required) | **201** `{ conversation, messages, guestToken }`. `guestToken` is null for customers. 400 with `fieldErrors.text` or `fieldErrors.name`. |
| `GET /api/chat/conversations/current` (customer) | **200** `{ conversation, messages }` of their open chat, or **204** if there is none |
| `GET /api/chat/conversations/{id}` | **200** `{ conversation, messages }` (all messages, oldest first). 404 if the caller may not see it. |
| `POST /api/chat/conversations/{id}/messages` body `{ "text": "..." }` | **201** the message. 409 if the chat is closed, or if an agent writes in a chat that is not theirs. |
| `POST /api/chat/conversations/{id}/close` | **200** the conversation |

`text` is 1 to 2000 characters.

### Support agent: `/api/admin/support/chat` (SUPPORT_AGENT only)

| Request | Answer |
|---|---|
| `GET /api/admin/support/chat/queue` | **200** waiting chats, oldest first: `[{ conversation, lastMessage }]` |
| `GET /api/admin/support/chat/mine` | **200** the agent's active chats: `[{ conversation, lastMessage }]` |
| `POST /api/admin/support/chat/conversations/{id}/claim` | **200** the conversation. **409** if another agent claimed it first or it is closed. |
| `GET /api/admin/support/chat/conversations/{id}/customer` | **200** the customer's details, below. **404** for a guest chat. |

The agent reads and writes messages with the same `/api/chat/conversations/{id}...` calls as the
customer. Any agent can read a waiting chat (to decide whether to claim it); after the claim only
the agent who claimed it can read and write it.

Customer details:

```jsonc
{
  "profile":  { "id": 5, "fullName": "Ayse Yilmaz", "email": "ayse@store.test",
                "homeAddress": "...", "billingAddress": "..." },
  "cart":     [ /* the same lines as GET /api/cart */ ],
  "orders":   [ /* the latest 20, the same as GET /api/orders, each with its status (delivery) */ ],
  "wishlist": [ /* the same products as GET /api/wishlist */ ]
}
```

## WebSocket (STOMP)

Endpoint: `/ws` (plain WebSocket, no SockJS). In development Vite forwards it to the backend.

Send the same credentials in the STOMP **CONNECT** headers: `Authorization: Bearer <jwt>` or
`X-Chat-Token: <guestToken>`. Clients only subscribe; messages are sent with REST.

| Subscribe to | Who | Events |
|---|---|---|
| `/topic/chat/{conversationId}` | the customer or guest of the chat, agents (as for reading) | `{ "type": "MESSAGE", "message": {...} }`, `{ "type": "CLAIMED", "conversation": {...} }`, `{ "type": "CLOSED", "conversation": {...} }` |
| `/topic/support/queue` | support agents | `{ "type": "QUEUE", "queue": [{ conversation, lastMessage }] }`: the whole queue whenever it changes |

A subscription the caller is not allowed to make is refused with a STOMP ERROR frame.

In the frontend, `useChatSocket` (`src/chat/useChatSocket.js`) does this, with reconnecting, for
agents, customers and guests. `MessageList` and `MessageComposer` (`src/components/chat`) show the
messages and send new ones.

`ChatWidget` (`src/components/chat`, SCRUM-73) is the customer's side: the button and the window on
every page, shown by `Layout` to guests and customers but not to staff. A guest's chat is kept in
`localStorage` under `chat` as `{ id, token }`; a customer's chat is found with
`GET /api/chat/conversations/current`. The socket is opened only while there is an open chat, and it
stays connected while the window is closed, to count new messages on the button.

What `useChatSocket` does, with `@stomp/stompjs`:

```js
import { Client } from '@stomp/stompjs'

const client = new Client({
  brokerURL: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
  connectHeaders: token ? { Authorization: `Bearer ${token}` } : { 'X-Chat-Token': guestToken },
  onConnect: () => {
    client.subscribe(`/topic/chat/${conversationId}`, (frame) => {
      const event = JSON.parse(frame.body)
      if (event.type === 'MESSAGE') addMessage(event.message)
    })
  },
})
client.activate()
```

## Files (SCRUM-75)

`POST /api/chat/conversations/{id}/attachments` as `multipart/form-data` with `file` and an
optional `text`: **201** a message whose `attachment` is
`{ "id": 7, "fileName": "receipt.pdf", "contentType": "application/pdf", "size": 48213 }`.

| Kind | Types | Largest |
|---|---|---|
| Image | JPEG, PNG, GIF, WebP | 5 MB |
| PDF | PDF | 10 MB |
| Video | MP4, MOV, WebM | 25 MB |

The backend checks the file's content, not only its name, and answers 400 (`fieldErrors.file`)
for any other type and 413 when a file is too large.

`GET /api/chat/attachments/{id}` returns the file. Only the two sides of the chat (the customer
or guest, and the agent who claimed it) can open it, so it is fetched with the same headers and
shown from a blob URL: images inside the chat, other files as a link.
