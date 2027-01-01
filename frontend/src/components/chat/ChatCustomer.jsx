import { useEffect, useState } from 'react'
import { fetchChatCustomer } from '../../api/chat'
import '../../pages/orders.css'
import { formatPrice } from '../../utils/money'

const STATUS_LABELS = {
  PROCESSING: 'Processing',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Who the agent is talking to (requirement 13): the customer's profile, cart, orders with their
 * delivery status and wishlist. They are loaded only after the claim, so an agent who just looks
 * at a waiting chat does not see them. A guest has no account, so there is nothing to show.
 */
export default function ChatCustomer({ conversation }) {
  return (
    <aside className="support-customer" aria-label="Customer details">
      <h2>Customer</h2>
      {conversation.guest ? (
        <p className="support-empty">This is a guest, so there are no customer details.</p>
      ) : conversation.agentName ? (
        <Details conversationId={conversation.id} />
      ) : (
        <p className="support-empty">
          {conversation.status === 'CLOSED'
            ? 'Nobody claimed this chat, so the details are not shown.'
            : "Claim this chat to see the customer's details."}
        </p>
      )}
    </aside>
  )
}

function Details({ conversationId }) {
  const [state, setState] = useState({ details: null, error: null })

  useEffect(() => {
    let cancelled = false
    fetchChatCustomer(conversationId)
      .then((details) => {
        if (!cancelled) setState({ details, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ details: null, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [conversationId])

  if (state.error) {
    return (
      <p className="form-error" role="alert">
        Could not load the customer&apos;s details: {state.error}
      </p>
    )
  }
  if (!state.details) return <p className="support-empty">Loading the details…</p>

  const { profile, cart, orders, wishlist } = state.details
  return (
    <>
      <section aria-label="Profile">
        <h3>Profile</h3>
        <dl className="support-profile">
          <dt>Name</dt>
          <dd>{profile.fullName}</dd>
          <dt>Email</dt>
          <dd>{profile.email}</dd>
          <dt>Home address</dt>
          <dd>{profile.homeAddress || 'Not given'}</dd>
          <dt>Billing address</dt>
          <dd>{profile.billingAddress || 'Not given'}</dd>
        </dl>
      </section>

      <Rows title="Cart" rows={cart} empty="The cart is empty.">
        {(line) => (
          <li key={line.variantId}>
            <span className="support-row">
              <strong>{line.name}</strong>
              <span>{formatPrice(line.price * line.quantity)}</span>
            </span>
            <span className="order-meta">
              {line.size} / {line.color} · {line.quantity} × {formatPrice(line.price)}
            </span>
          </li>
        )}
      </Rows>

      <Rows title="Latest orders" rows={orders} empty="No orders yet.">
        {(order) => (
          <li key={order.id}>
            <span className="support-row">
              <strong>Order #{order.id}</strong>
              <span className={`order-status order-status--${order.status.toLowerCase()}`}>
                {STATUS_LABELS[order.status] ?? order.status}
              </span>
            </span>
            <span className="order-meta">
              {DATE_FORMAT.format(new Date(order.createdAt))} · {formatPrice(order.totalAmount)}
              {order.deliveredAt && ` · delivered ${DATE_FORMAT.format(new Date(order.deliveredAt))}`}
            </span>
            {order.items.map((item) => (
              <span key={item.orderItemId} className="order-meta">
                {item.quantity} × {item.productName} ({item.variantLabel})
              </span>
            ))}
          </li>
        )}
      </Rows>

      <Rows title="Wishlist" rows={wishlist} empty="The wishlist is empty.">
        {(product) => (
          <li key={product.id}>
            <span className="support-row">
              <strong>{product.name}</strong>
              <span>{formatPrice(product.discountedPrice)}</span>
            </span>
            {product.stock === 0 && <span className="order-meta">Out of stock</span>}
          </li>
        )}
      </Rows>
    </>
  )
}

function Rows({ title, rows, empty, children }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="support-empty">{empty}</p> : <ul>{rows.map(children)}</ul>}
    </section>
  )
}
