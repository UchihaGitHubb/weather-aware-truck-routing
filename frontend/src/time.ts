/**
 * Every time travels in UTC. Here it becomes the local time of a place on the road, which
 * is what the driver's clock shows there, whatever the time zone of the browser.
 */
import tzLookup from '@photostructure/tz-lookup'
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)
dayjs.extend(timezone)

interface Coordinates {
  lat: number
  lon: number
}

export function timeZoneAt({ lat, lon }: Coordinates) {
  return tzLookup(lat, lon)
}

export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** "Tue, Dec 8, 3:05 PM MST" */
export function formatLocalTime(iso: string, place: Coordinates) {
  return formatterFor(timeZoneAt(place)).format(new Date(iso))
}

// Creating a formatter is slow and a long trip shows hundreds of times, so we reuse them.
const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(zone: string) {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zone,
      timeZoneName: 'short',
    })
    formatters.set(zone, formatter)
  }
  return formatter
}

export function nextFullHour(zone: string, now: Dayjs = dayjs()) {
  return now.tz(zone).startOf('hour').add(1, 'hour')
}

/** Keeps the hour on the clock: 8:00 in Chicago becomes 8:00 in Denver, not 7:00. */
export function moveToTimeZone(moment: Dayjs, zone: string) {
  return dayjs.tz(moment.format('YYYY-MM-DDTHH:mm'), zone)
}

/** "17 h 54 min" */
export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}
