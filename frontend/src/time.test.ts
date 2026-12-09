import dayjs from 'dayjs'
import { expect, test } from 'vitest'
import { firstMessage } from './api'
import { formatDuration, formatLocalTime, moveToTimeZone, nextFullHour } from './time'

const CHICAGO = { lat: 41.85, lon: -87.65 }
const DENVER = { lat: 39.74, lon: -104.98 }
const PHOENIX = { lat: 33.45, lon: -112.07 }

// Intl puts a narrow no-break space before AM/PM in some versions.
const local = (iso: string, place: typeof CHICAGO) =>
  formatLocalTime(iso, place).replace(/\s/g, ' ')

test('shows the time on the clock of each place', () => {
  const instant = '2026-12-08T05:30:00Z'
  expect(local(instant, CHICAGO)).toBe('Mon, Dec 7, 11:30 PM CST')
  expect(local(instant, DENVER)).toBe('Mon, Dec 7, 10:30 PM MST')
})

test('follows daylight saving time, and Arizona does not have it', () => {
  const summer = '2026-07-01T18:00:00Z'
  expect(local(summer, DENVER)).toContain('12:00 PM MDT')
  expect(local(summer, PHOENIX)).toContain('11:00 AM MST')
})

test('changing the origin keeps the hour on the clock', () => {
  const chicago = dayjs.tz('2026-12-07T08:00', 'America/Chicago')
  const denver = moveToTimeZone(chicago, 'America/Denver')
  expect(chicago.toISOString()).toBe('2026-12-07T14:00:00.000Z')
  expect(denver.toISOString()).toBe('2026-12-07T15:00:00.000Z')
})

test('the default departure is the next full hour at the origin', () => {
  const now = dayjs('2026-12-07T05:20:00Z')
  expect(nextFullHour('America/Chicago', now).format('YYYY-MM-DD HH:mm')).toBe('2026-12-07 00:00')
})

test('durations', () => {
  expect(formatDuration(1074)).toBe('17 h 54 min')
  expect(formatDuration(45)).toBe('45 min')
})

test('finds the message in any error the API returns', () => {
  expect(firstMessage({ detail: 'Busy' })).toBe('Busy')
  expect(firstMessage({ origin: { lat: ['Required'] } })).toBe('Required')
  expect(firstMessage(null)).toBeNull()
})
