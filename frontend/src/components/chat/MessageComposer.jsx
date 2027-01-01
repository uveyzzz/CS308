import { useRef, useState } from 'react'
import { CHAT_FILE_ACCEPT, checkChatFile } from '../../utils/chatFiles'
import { CHAT_TEXT_MAX } from '../../utils/chatMessages'
import './chat-messages.css'

/**
 * The box for writing a message, with an optional file, for the agent panel (SCRUM-74) and the
 * customer's chat window (SCRUM-73). Enter sends, Shift+Enter starts a new line.
 *
 * @param text         what is written so far; kept by the page, so it survives switching chats
 * @param onTextChange called with the new text
 * @param onSend       async (text, file or null) => sends it; what it throws is shown here and
 *                     nothing that was written is lost
 */
export default function MessageComposer({ text, onTextChange, onSend }) {
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const fileInput = useRef(null)

  function chooseFile(event) {
    const chosen = event.target.files[0]
    // Cleared, so choosing the same file again after removing it still counts as a change.
    event.target.value = ''
    if (!chosen) return
    const problem = checkChatFile(chosen)
    setError(problem)
    setFile(problem ? null : chosen)
  }

  async function submit(event) {
    event.preventDefault()
    if (sending || (!text.trim() && !file)) return
    setSending(true)
    setError(null)
    try {
      await onSend(text.trim(), file)
      setFile(null)
      onTextChange('')
    } catch (err) {
      setError(err.fieldErrors?.file ?? err.fieldErrors?.text ?? err.message)
    } finally {
      setSending(false)
    }
  }

  function onKeyDown(event) {
    // isComposing: Enter that only finishes a letter on some keyboards.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
  }

  return (
    <form className="chat-composer" onSubmit={submit}>
      {file && (
        <p className="chat-composer-file">
          <span>{file.name}</span>
          <button type="button" className="link-button" disabled={sending} onClick={() => setFile(null)}>
            Remove file
          </button>
        </p>
      )}
      <textarea
        aria-label="Message"
        placeholder="Write a message"
        rows={2}
        maxLength={CHAT_TEXT_MAX}
        value={text}
        readOnly={sending}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="chat-composer-actions">
        <input
          ref={fileInput}
          type="file"
          accept={CHAT_FILE_ACCEPT}
          aria-label="Attach a file"
          hidden
          onChange={chooseFile}
        />
        <button type="button" className="chat-plain-button" disabled={sending} onClick={() => fileInput.current.click()}>
          Attach file
        </button>
        <button type="submit" className="dark-button" disabled={sending || (!text.trim() && !file)}>
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </form>
  )
}
