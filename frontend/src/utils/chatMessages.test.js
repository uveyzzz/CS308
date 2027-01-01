import { describe, expect, it } from 'vitest'
import { formatChatTime, mergeMessages, messagePreview } from './chatMessages'

describe('chat messages (SCRUM-74)', () => {
  it('adds new messages in order and never twice', () => {
    const merged = mergeMessages([{ id: 1 }, { id: 3, text: 'old' }], [{ id: 2 }, { id: 3, text: 'new' }])
    expect(merged).toEqual([{ id: 1 }, { id: 2 }, { id: 3, text: 'new' }])
  })

  it('previews the text, or the file name when there is no text', () => {
    expect(messagePreview({ text: 'Hello', attachment: { fileName: 'a.pdf' } })).toBe('Hello')
    expect(messagePreview({ text: null, attachment: { fileName: 'a.pdf' } })).toBe('a.pdf')
    expect(messagePreview(null)).toBe('')
  })

  it('shows only the time for today and adds the day for older messages', () => {
    const now = new Date(2027, 0, 1, 18, 0)
    expect(formatChatTime(new Date(2027, 0, 1, 9, 5), now)).toBe('09:05')
    expect(formatChatTime(new Date(2026, 11, 28, 9, 5), now)).toMatch(/^28 Dec.*09:05$/)
  })
})
