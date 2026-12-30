// The files the live chat takes (SCRUM-75). The backend checks the file's content; this check only
// lets the user know before a long upload. Keep the limits in step with ChatFiles.java.

const MB = 1024 * 1024

export const CHAT_FILE_KINDS = [
  { kind: 'image', label: 'image', types: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'], maxBytes: 5 * MB },
  { kind: 'pdf', label: 'PDF', types: ['application/pdf'], maxBytes: 10 * MB },
  { kind: 'video', label: 'video', types: ['video/mp4', 'video/quicktime', 'video/webm'], maxBytes: 25 * MB },
]

/** For <input type="file" accept=...>. */
export const CHAT_FILE_ACCEPT = CHAT_FILE_KINDS.flatMap((kind) => kind.types).join(',')

/** 'image', 'pdf' or 'video' for a content type, or null. */
export function attachmentKind(contentType) {
  return CHAT_FILE_KINDS.find((kind) => kind.types.includes(contentType))?.kind ?? null
}

/** A message for the user if the file cannot be sent, otherwise null. */
export function checkChatFile(file) {
  if (!file || file.size === 0) return 'Choose a file to send.'
  const kind = CHAT_FILE_KINDS.find((candidate) => candidate.types.includes(file.type))
  if (!kind) return 'Only PDFs, images (JPEG, PNG, GIF, WebP) and videos (MP4, MOV, WebM) can be sent.'
  if (file.size > kind.maxBytes) return `This ${kind.label} is too large: ${kind.maxBytes / MB} MB at most.`
  return null
}

/** 48213 -> '47 KB', 3_500_000 -> '3.3 MB'. */
export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / MB).toFixed(1)} MB`
}
