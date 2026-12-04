import { describe, expect, it, vi } from 'vitest'
import { ApiError, SESSION_EXPIRED_EVENT, apiFetch, apiFetchFile, getToken, setToken } from './client'

function mockFetch(status, body) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  )
}

describe('apiFetch', () => {
  it('returns parsed JSON on success', async () => {
    mockFetch(200, { status: 'UP' })
    await expect(apiFetch('/api/health')).resolves.toEqual({ status: 'UP' })
  })

  it('returns null for an empty body', async () => {
    mockFetch(204)
    await expect(apiFetch('/api/cart', { method: 'DELETE' })).resolves.toBeNull()
  })

  it('sends a JSON body with the right content type', async () => {
    const fetchSpy = mockFetch(201, { id: 1 })
    await apiFetch('/api/cart', { method: 'POST', body: { productId: 7 } })

    const [, options] = fetchSpy.mock.calls[0]
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(options.body).toBe(JSON.stringify({ productId: 7 }))
  })

  it('attaches the bearer token when logged in', async () => {
    const fetchSpy = mockFetch(200, {})
    setToken('abc')
    await apiFetch('/api/orders')
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer abc')
  })

  it('sends no Authorization header for guests', async () => {
    const fetchSpy = mockFetch(200, {})
    await apiFetch('/api/products')
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('throws ApiError with the backend message and field errors', async () => {
    mockFetch(400, { status: 400, message: 'Validation failed', fieldErrors: { email: 'must not be blank' } })

    const error = await apiFetch('/api/auth/register', { method: 'POST', body: {} }).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(400)
    expect(error.message).toBe('Validation failed')
    expect(error.fieldErrors).toEqual({ email: 'must not be blank' })
  })

  it('gives a readable error when an error response is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Invalid CORS request', { status: 403 }))

    const error = await apiFetch('/api/auth/login', { method: 'POST', body: {} }).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(403)
    expect(error.message).toBe('Request failed (403)')
  })

  it('throws ApiError when a successful response is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html></html>', { status: 200 }))

    const error = await apiFetch('/api/products').catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('The server sent a response that could not be read.')
  })

  it('clears a rejected token and announces it', async () => {
    mockFetch(401)
    setToken('expired')
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    await apiFetch('/api/orders').catch(() => {})

    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
    expect(getToken()).toBeNull()
    expect(onExpired).toHaveBeenCalledOnce()
  })

  it('does not treat a failed login by a guest as an expired session', async () => {
    mockFetch(401, { status: 401, message: 'Invalid email or password' })
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    await apiFetch('/api/auth/login', { method: 'POST', body: {} }).catch(() => {})

    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
    expect(onExpired).not.toHaveBeenCalled()
  })

  it('falls back to a generic message when the error body is empty', async () => {
    mockFetch(500)
    await expect(apiFetch('/api/health')).rejects.toThrow('Request failed (500)')
  })
})

// Files such as the invoice PDF (SCRUM-39).
describe('apiFetchFile', () => {
  it('returns the body as a file and sends the token', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('%PDF-1.4', { status: 200, headers: { 'Content-Type': 'application/pdf' } }))
    setToken('abc')

    const file = await apiFetchFile('/api/orders/5/invoice/pdf')

    expect(await file.text()).toBe('%PDF-1.4')
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer abc')
  })

  it('throws ApiError with the backend message', async () => {
    mockFetch(404, { status: 404, message: 'Invoice not found' })

    const error = await apiFetchFile('/api/orders/5/invoice/pdf').catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(404)
    expect(error.message).toBe('Invoice not found')
  })

  it('clears a rejected token and announces it', async () => {
    mockFetch(401)
    setToken('expired')
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    await apiFetchFile('/api/orders/5/invoice/pdf').catch(() => {})

    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
    expect(getToken()).toBeNull()
    expect(onExpired).toHaveBeenCalledOnce()
  })
})
