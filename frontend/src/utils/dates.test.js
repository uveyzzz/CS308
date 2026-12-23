import { describe, expect, it } from 'vitest'
import { checkDayRange, daysBefore, isDay, toDay } from './dates'

describe('dates', () => {
  it('writes a date as its day on the local clock', () => {
    expect(toDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('counts days back across a month and a year', () => {
    expect(daysBefore(new Date(2026, 11, 23), 29)).toBe('2026-11-24')
    expect(daysBefore(new Date(2027, 0, 2), 3)).toBe('2026-12-30')
    expect(daysBefore(new Date(2026, 11, 23), 0)).toBe('2026-12-23')
  })

  it('accepts only real days in YYYY-MM-DD', () => {
    expect(isDay('2026-12-01')).toBe(true)
    expect(isDay('2028-02-29')).toBe(true)
    expect(isDay('2026-02-30')).toBe(false)
    expect(isDay('01/12/2026')).toBe(false)
    expect(isDay('')).toBe(false)
    expect(isDay(null)).toBe(false)
  })

  it('checks a range of days field by field', () => {
    expect(checkDayRange('2026-12-01', '2026-12-31')).toEqual({})
    expect(checkDayRange('2026-12-05', '2026-12-05')).toEqual({})
    expect(checkDayRange('2026-12-10', '2026-12-01')).toEqual({ to: 'The end date cannot be before the start date' })
    expect(checkDayRange('', '')).toEqual({ from: 'Choose a start date', to: 'Choose an end date' })
  })
})
