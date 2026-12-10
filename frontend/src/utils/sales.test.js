import { formatSold } from './sales'

describe('formatSold', () => {
  it('shows the number of units sold', () => {
    expect(formatSold(1)).toBe('1 sold')
    expect(formatSold(120)).toBe('120 sold')
  })

  it('groups thousands so big numbers stay readable', () => {
    expect(formatSold(1234)).toBe('1,234 sold')
  })

  it('says so when nothing was sold yet', () => {
    expect(formatSold(0)).toBe('No sales yet')
  })

  it('shows nothing when the count is missing', () => {
    expect(formatSold(undefined)).toBeNull()
    expect(formatSold(null)).toBeNull()
  })
})
