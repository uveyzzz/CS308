import { useEffect, useState } from 'react'
import { fetchChatFile } from '../../api/chat'
import { attachmentKind, formatFileSize } from '../../utils/chatFiles'
import { saveBlob } from '../../utils/download'
import './chat-attachment.css'

/**
 * The file of a chat message (SCRUM-75), for the chat window (SCRUM-73) and the agent panel
 * (SCRUM-74). Only the two sides of the chat may open a file, so it is fetched with their token
 * (or the guest's chat token) instead of a plain link. Images show inside the chat; PDFs and
 * videos show as a link that downloads the file.
 *
 * @param attachment { id, fileName, contentType, size } from the message
 * @param guestToken the guest's chat token; leave it out for customers and agents
 */
export default function ChatAttachment({ attachment, guestToken }) {
  if (attachmentKind(attachment.contentType) === 'image') {
    return <ChatImage attachment={attachment} guestToken={guestToken} />
  }
  return <ChatFileLink attachment={attachment} guestToken={guestToken} />
}

function ChatImage({ attachment, guestToken }) {
  const [state, setState] = useState({ id: null, url: null, error: null })

  useEffect(() => {
    let cancelled = false
    let url = null
    fetchChatFile(attachment.id, guestToken)
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setState({ id: attachment.id, url, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ id: attachment.id, url: null, error: error.message })
      })
    return () => {
      cancelled = true
      // Frees the image's memory when the message leaves the screen.
      if (url) URL.revokeObjectURL(url)
    }
  }, [attachment.id, guestToken])

  if (state.id !== attachment.id) {
    return <p className="chat-attachment chat-attachment--loading">Loading image…</p>
  }
  if (state.error) {
    return (
      <p className="chat-attachment chat-attachment--error" role="alert">
        Could not load {attachment.fileName}: {state.error}
      </p>
    )
  }
  return (
    <figure className="chat-attachment chat-attachment--image">
      <img src={state.url} alt={attachment.fileName} />
    </figure>
  )
}

function ChatFileLink({ attachment, guestToken }) {
  const [download, setDownload] = useState({ busy: false, error: null })
  const kind = attachmentKind(attachment.contentType)

  async function open() {
    setDownload({ busy: true, error: null })
    try {
      saveBlob(await fetchChatFile(attachment.id, guestToken), attachment.fileName)
      setDownload({ busy: false, error: null })
    } catch (error) {
      setDownload({ busy: false, error: error.message })
    }
  }

  return (
    <div className="chat-attachment chat-attachment--file">
      <button type="button" className="chat-attachment-link" onClick={open} disabled={download.busy}>
        <span className="chat-attachment-icon" aria-hidden="true">
          {kind === 'video' ? '▶' : '📄'}
        </span>
        <span className="chat-attachment-name">{attachment.fileName}</span>
        <span className="chat-attachment-size">
          {download.busy ? 'Downloading…' : formatFileSize(attachment.size)}
        </span>
      </button>
      {download.error && (
        <p className="chat-attachment--error" role="alert">
          Could not download the file: {download.error}
        </p>
      )}
    </div>
  )
}
