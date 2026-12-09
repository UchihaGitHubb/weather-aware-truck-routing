import { expect, test } from 'vitest'
import type { PlannedRoute } from './api'
import { truckTracker } from './mapData'

// 100 miles to the east and 100 to the north, at different speeds.
const route = {
  checkpoints: [
    { mile: 0, eta: '2026-12-08T10:00:00Z' },
    { mile: 100, eta: '2026-12-08T12:00:00Z' },
    { mile: 200, eta: '2026-12-08T13:00:00Z' },
  ],
  stretches: [
    { line: [[0, 0], [1, 0]] },
    { line: [[1, 0], [1, 1]] },
  ],
} as PlannedRoute

const truckAt = (time: string) => truckTracker(route)(Date.parse(`2026-12-08T${time}Z`))

test('the truck follows the road at the speed of each part', () => {
  const first = truckAt('11:00:00')
  expect(first.mile).toBe(50)
  expect(first.lon).toBeCloseTo(0.5)
  expect(first.lat).toBeCloseTo(0)

  const second = truckAt('12:30:00')
  expect(second.mile).toBe(150)
  expect(second.lon).toBeCloseTo(1)
  expect(second.lat).toBeCloseTo(0.5)
  expect(second.hasArrived).toBe(false)
})

test('the truck waits at the destination after it arrives', () => {
  expect(truckAt('23:00:00')).toEqual({ mile: 200, lon: 1, lat: 1, hasArrived: true })
})
