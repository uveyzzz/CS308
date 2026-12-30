// Single place for talking to the backend. Every page should call apiFetch
// instead of fetch directly, so auth headers and error handling stay consistent.

const TOKEN_KEY = 'token'

/** Fired when the backend rejects the stored token, so the app can show the guest view. */
export const SESSION_EXPIRED_EVENT = 'session-expired'

export class ApiError extends Error {
  constructor(status, message, fieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

/**
 * apiFetch('/api/products')                       -> GET, parsed JSON
 * apiFetch('/api/cart', { method: 'POST', body: { productId: 1 } })
 * A FormData body (a file upload) is sent as it is; the browser sets its multipart Content-Type.
 * Throws ApiError (status, message, fieldErrors) when the response is not 2xx.
 */
export async function apiFetch(path, { method = 'GET', body, headers = {} } = {}) {
  const finalHeaders = { Accept: 'application/json', ...headers }
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isForm) finalHeaders['Content-Type'] = 'application/json'

  const token = getToken()
  if (token) finalHeaders.Authorization = `Bearer ${token}`

  const response = await fetch(path, {
    method,
    headers: finalHeaders,
    body: body === undefined || isForm ? body : JSON.stringify(body),
  })

  if (response.status === 401 && token) {
    setToken(null)
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }

  const text = await response.text()
  // Errors from outside our controllers (e.g. Spring's "Invalid CORS request", a proxy page)
  // are plain text or HTML, not JSON. Treat those as "no details" instead of crashing on them.
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      if (response.ok) throw new ApiError(response.status, 'The server sent a response that could not be read.')
    }
  }

  if (!response.ok) {
    // Backend errors follow the ApiError record: { status, message, fieldErrors }
    throw new ApiError(
      response.status,
      data?.message ?? `Request failed (${response.status})`,
      data?.fieldErrors ?? {},
    )
  }
  return data
}

/**
 * Like apiFetch, but for a file such as an invoice PDF: returns the body as a Blob.
 * The token is sent the same way, and a rejected token ends the session the same way.
 * headers adds others, such as a guest's chat token.
 */
export async function apiFetchFile(path, { headers = {} } = {}) {
  const token = getToken()
  const response = await fetch(path, {
    method: 'GET',
    headers: token ? { ...headers, Authorization: `Bearer ${token}` } : headers,
  })

  if (response.status === 401 && token) {
    setToken(null)
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }

  if (!response.ok) {
    // Errors still come back as the JSON ApiError record.
    const text = await response.text()
    let message = null
    try {
      message = text ? JSON.parse(text).message : null
    } catch {
      // Not JSON: keep the generic message.
    }
    throw new ApiError(response.status, message ?? `Request failed (${response.status})`)
  }
  return response.blob()
}
