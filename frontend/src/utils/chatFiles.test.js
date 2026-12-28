import { describe, expect, it } from 'vitest'
import { CHAT_FILE_ACCEPT, attachmentKind, checkChatFile, formatFileSize } from './chatFiles'

const MB = 1024 * 1024
const file = (type, size) => ({ type, size })

describe('chat files (SCRUM-75)', () => {
  it('takes PDFs, images and videos within their limits', () => {
    expect(checkChatFile(file('image/png', 5 * MB))).toBeNull()
    expect(checkChatFile(file('application/pdf', 10 * MB))).toBeNull()
    expect(checkChatFile(file('video/mp4', 25 * MB))).toBeNull()
  })

  it('explains what is wrong with any other file', () => {
    expect(checkChatFile(file('image/png', 5 * MB + 1))).toBe('This image is too large: 5 MB at most.')
    expect(checkChatFile(file('video/webm', 26 * MB))).toBe('This video is too large: 25 MB at most.')
    expect(checkChatFile(file('text/html', 10))).toBe(
      'Only PDFs, images (JPEG, PNG, GIF, WebP) and videos (MP4, MOV, WebM) can be sent.',
    )
    expect(checkChatFile(file('image/svg+xml', 10))).not.toBeNull()
    expect(checkChatFile(file('image/png', 0))).toBe('Choose a file to send.')
    expect(checkChatFile(null)).toBe('Choose a file to send.')
  })

  it('names the kind of a file and its size', () => {
    expect(attachmentKind('image/webp')).toBe('image')
    expect(attachmentKind('video/quicktime')).toBe('video')
    expect(attachmentKind('application/pdf')).toBe('pdf')
    expect(attachmentKind('application/zip')).toBeNull()
    expect(formatFileSize(900)).toBe('900 B')
    expect(formatFileSize(48213)).toBe('47 KB')
    expect(formatFileSize(3_500_000)).toBe('3.3 MB')
    expect(CHAT_FILE_ACCEPT).toContain('application/pdf')
  })
})
