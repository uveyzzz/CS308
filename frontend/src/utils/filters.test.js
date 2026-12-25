import { describe, expect, it } from 'vitest'
import { filtersFromParams } from './filters'
import { listParams } from './productSort'

describe('filters in the URL (SCRUM-21)', () => {
  it('survive a round trip together with search, sort and page', () => {
    const filters = { sizes: ['S', 'M'], colors: ['Navy'], minPrice: '100', maxPrice: '500' }
    const url = new URLSearchParams(listParams({ q: 'jacket', page: 2, sort: 'price_asc', filters }))
    expect(filtersFromParams(url)).toEqual(filters)
    expect(url.get('q')).toBe('jacket')
    expect(url.get('sort')).toBe('price_asc')
  })
})
