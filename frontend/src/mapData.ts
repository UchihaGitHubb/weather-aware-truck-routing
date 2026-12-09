/** Turns a plan into the GeoJSON the map draws. */
import type { FeatureCollection, LineString, Point } from 'geojson'
import type { Checkpoint, Plan, PlannedRoute } from './api'
import { RISK } from './risk'

export function stretchFeatures(plan: Plan): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: plan.routes.flatMap((route) =>
      route.stretches.map(({ level, line }) => ({
        type: 'Feature',
        properties: { route: route.id, color: RISK[level].color },
        geometry: { type: 'LineString', coordinates: line },
      })),
    ),
  }
}

export function checkpointFeatures(plan: Plan): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: plan.routes.flatMap((route) =>
      route.checkpoints.map(({ lon, lat, level }, index) => ({
        type: 'Feature',
        properties: { route: route.id, index, color: RISK[level].color },
        geometry: { type: 'Point', coordinates: [lon, lat] },
      })),
    ),
  }
}

/** [west, south, east, north] */
export function planBounds(plan: Plan): [number, number, number, number] {
  let [west, south, east, north] = [180, 90, -180, -90]
  for (const route of plan.routes) {
    for (const { line } of route.stretches) {
      for (const [lon, lat] of line) {
        west = Math.min(west, lon)
        south = Math.min(south, lat)
        east = Math.max(east, lon)
        north = Math.max(north, lat)
      }
    }
  }
  return [west, south, east, north]
}

/** The checkpoint farthest from every other route: the clearest place for the route's label. */
export function labelPosition(route: PlannedRoute, plan: Plan): Checkpoint {
  const others = plan.routes
    .filter((other) => other.id !== route.id)
    .flatMap((other) => other.checkpoints)
  let best = route.checkpoints[Math.floor(route.checkpoints.length / 2)]
  if (others.length === 0) return best

  let widestGap = 0
  for (const checkpoint of route.checkpoints) {
    const gap = Math.min(
      ...others.map((other) => Math.hypot(other.lon - checkpoint.lon, other.lat - checkpoint.lat)),
    )
    if (gap > widestGap) {
      best = checkpoint
      widestGap = gap
    }
  }
  return best
}

export interface Truck {
  mile: number
  lon: number
  lat: number
  hasArrived: boolean
}

/** Returns a function that tells where the truck is at a given moment (in milliseconds). */
export function truckTracker(route: PlannedRoute): (moment: number) => Truck {
  const miles = route.checkpoints.map(({ mile }) => mile)
  const times = route.checkpoints.map(({ eta }) => Date.parse(eta))
  const line = route.stretches.flatMap((stretch) => stretch.line)
  const lons = line.map(([lon]) => lon)
  const lats = line.map(([, lat]) => lat)

  // Length of the line up to each of its points. Only the proportions matter.
  const lengths = [0]
  for (let i = 1; i < line.length; i++) {
    const x = (lons[i] - lons[i - 1]) * Math.cos((lats[i] * Math.PI) / 180)
    lengths.push(lengths[i - 1] + Math.hypot(x, lats[i] - lats[i - 1]))
  }
  const totalMiles = miles[miles.length - 1]
  const totalLength = lengths[lengths.length - 1]

  return (moment) => {
    const mile = interpolate(moment, times, miles)
    const length = (mile / totalMiles) * totalLength
    return {
      mile,
      lon: interpolate(length, lengths, lons),
      lat: interpolate(length, lengths, lats),
      hasArrived: moment >= times[times.length - 1],
    }
  }
}

/** The value of `ys` at `x`, where `xs` is sorted. Outside the range, the first or the last one. */
function interpolate(x: number, xs: number[], ys: number[]) {
  const next = xs.findIndex((value) => value > x)
  if (next === 0) return ys[0]
  if (next === -1) return ys[ys.length - 1]
  const share = (x - xs[next - 1]) / (xs[next] - xs[next - 1])
  return ys[next - 1] + (ys[next] - ys[next - 1]) * share
}
