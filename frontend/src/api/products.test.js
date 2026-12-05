import { describe, expect, it, vi } from 'vitest'
import { fetchProducts } from './products'

// SCRUM-30: the address the list, category and search pages ask the backend for.

function mockFetch() {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ content: [], totalPages: 0 }), { status: 200 }),
  )
}

function requestedUrl(fetchSpy) {
  return fetchSpy.mock.calls[0][0]
}

describe('fetchProducts', () => {
  it('counts pages from 1 in the UI and from 0 for Spring', async () => {
    const fetchSpy = mockFetch()
    await fetchProducts(3, 12)
    expect(requestedUrl(fetchSpy)).toBe('/api/products?page=2&size=12')
  })

  it('sends the category, the sort and the search together', async () => {
    const fetchSpy = mockFetch()
    await fetchProducts(1, 12, { category: 'women', sort: 'price_asc', q: 'jacket' })
    expect(requestedUrl(fetchSpy)).toBe('/api/products?page=0&size=12&category=women&sort=price_asc&q=jacket')
  })

  it('percent-encodes Turkish letters and characters that mean something in a URL', async () => {
    const fetchSpy = mockFetch()
    await fetchProducts(1, 12, { q: 'gömlek & şort 50%' })
    expect(requestedUrl(fetchSpy)).toBe('/api/products?page=0&size=12&q=g%C3%B6mlek%20%26%20%C5%9Fort%2050%25')
    // Decoded on the server, it is exactly what the customer typed.
    expect(new URL(requestedUrl(fetchSpy), 'http://x').searchParams.get('q')).toBe('gömlek & şort 50%')
  })

  it('leaves out the parameters that are not set', async () => {
    const fetchSpy = mockFetch()
    await fetchProducts(1, 12, { category: '', sort: undefined, q: '' })
    expect(requestedUrl(fetchSpy)).toBe('/api/products?page=0&size=12')
  })
})
