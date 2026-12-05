import { apiSort, DEFAULT_SORT, listParams, SORT_OPTIONS, sortFromParams } from './productSort'

describe('productSort', () => {
  it('reads a known sort from the URL', () => {
    expect(sortFromParams(new URLSearchParams('sort=price_asc'))).toBe('price_asc')
  })

  it('falls back to newest for a missing or unknown sort', () => {
    expect(sortFromParams(new URLSearchParams(''))).toBe(DEFAULT_SORT)
    expect(sortFromParams(new URLSearchParams('sort=cheapest'))).toBe(DEFAULT_SORT)
  })

  it('sends no sort to the API for the default', () => {
    expect(apiSort('newest')).toBeUndefined()
    expect(apiSort('popular')).toBe('popular')
  })

  it('leaves page 1 and the default sort out of the URL', () => {
    expect(listParams({ page: 1, sort: 'newest' })).toEqual({})
    expect(listParams({ page: 3, sort: 'price_desc', q: 'gömlek' })).toEqual({ q: 'gömlek', page: '3', sort: 'price_desc' })
  })

  // SCRUM-30: the menu only offers sorts the backend knows (ProductSort: NEWEST, PRICE_ASC, PRICE_DESC, POPULAR).
  it('offers exactly the sorts the backend accepts, and reads each one back from the URL', () => {
    expect(SORT_OPTIONS.map((option) => option.value)).toEqual(['newest', 'price_asc', 'price_desc', 'popular'])
    for (const { value } of SORT_OPTIONS) {
      expect(sortFromParams(new URLSearchParams({ sort: value }))).toBe(value)
    }
  })

  it('does not read a sort in another case, so the URL always holds the menu value', () => {
    expect(sortFromParams(new URLSearchParams('sort=PRICE_ASC'))).toBe(DEFAULT_SORT)
  })
})
