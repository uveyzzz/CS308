import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { mockApi } from '../../test/renderApp'
import ChatAttachment from './ChatAttachment'

const IMAGE = { id: 7, fileName: 'damaged.png', contentType: 'image/png', size: 48213 }
const PDF = { id: 8, fileName: 'receipt.pdf', contentType: 'application/pdf', size: 3_500_000 }

describe('ChatAttachment (SCRUM-75)', () => {
  beforeEach(() => {
    // jsdom has no blob URLs: hand out a fake one and record what is freed.
    URL.createObjectURL = vi.fn(() => 'blob:chat-file')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    delete URL.createObjectURL
    delete URL.revokeObjectURL
  })

  it('shows an image inside the chat, fetched with the guest token', async () => {
    const fetchSpy = mockApi({ 'GET /api/chat/attachments/7': [200, 'png-bytes'] })

    const { unmount } = render(<ChatAttachment attachment={IMAGE} guestToken="secret" />)

    const image = await screen.findByRole('img', { name: 'damaged.png' })
    expect(image).toHaveAttribute('src', 'blob:chat-file')
    expect(fetchSpy.mock.calls[0][1].headers['X-Chat-Token']).toBe('secret')
    unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:chat-file')
  })

  it('says so when an image cannot be opened', async () => {
    mockApi({ 'GET /api/chat/attachments/7': [404, { status: 404, message: 'File not found' }] })

    render(<ChatAttachment attachment={IMAGE} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load damaged.png: File not found')
  })

  it('shows a PDF as a link with its size that downloads the file with the login token', async () => {
    setToken('agent-jwt')
    const fetchSpy = mockApi({ 'GET /api/chat/attachments/8': [200, 'pdf-bytes'] })
    const saved = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      saved.push(this.download)
    })

    render(<ChatAttachment attachment={PDF} />)
    expect(fetchSpy).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /receipt\.pdf/ }))

    expect(screen.getByText('3.3 MB')).toBeInTheDocument()
    expect(saved).toEqual(['receipt.pdf'])
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer agent-jwt')
  })

  it('shows a video as a link too', () => {
    render(<ChatAttachment attachment={{ id: 9, fileName: 'unboxing.mp4', contentType: 'video/mp4', size: 900 }} />)

    expect(screen.getByRole('button', { name: /unboxing\.mp4/ })).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
