import { useState } from 'react'
import { CHAT_TEXT_MAX } from '../../utils/chatMessages'
import FormField from '../FormField'

/** The longest name the backend takes (StartChatRequest.java). */
const NAME_MAX = 100

/**
 * The first step of the customer's chat window (SCRUM-73): the first message, and for a guest
 * also a name, because the backend does not know who they are.
 *
 * @param askName      true for guests
 * @param text         what is written so far; kept by the window, so closing it loses nothing
 * @param onTextChange called with the new text
 * @param onStart      async ({ text, name }) => starts the chat; what it throws is shown here
 */
export default function StartChatForm({ askName, text, onTextChange, onStart }) {
  const [name, setName] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const fieldErrors = error?.fieldErrors ?? {}

  async function submit(event) {
    event.preventDefault()
    if (sending) return
    setSending(true)
    setError(null)
    try {
      await onStart({ text: text.trim(), name: askName ? name.trim() : undefined })
    } catch (err) {
      setError(err)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="chat-start" onSubmit={submit}>
      <p>Hi! How can we help? Write to us and a support agent will join the chat.</p>
      {askName && (
        <FormField
          label="Your name"
          autoComplete="name"
          maxLength={NAME_MAX}
          required
          value={name}
          error={fieldErrors.name}
          onChange={(event) => setName(event.target.value)}
        />
      )}
      <FormField
        label="Your message"
        as="textarea"
        rows={4}
        maxLength={CHAT_TEXT_MAX}
        required
        value={text}
        error={fieldErrors.text}
        onChange={(event) => onTextChange(event.target.value)}
      />
      {error && !fieldErrors.name && !fieldErrors.text && (
        <p className="form-error" role="alert">
          {error.message}
        </p>
      )}
      <button type="submit" className="dark-button" disabled={sending}>
        {sending ? 'Starting…' : 'Start chat'}
      </button>
    </form>
  )
}
