import type { RiskLevel } from './risk'

const API_URL = import.meta.env.VITE_API_URL ?? ''

export interface Place {
  name: string
  lat: number
  lon: number
}

export interface TripRequest {
  origin: Place
  destination: Place
  departure: string // ISO, in UTC.
  cargo_lb: number
  interval_miles: number
}

export interface Checkpoint {
  mile: number
  lat: number
  lon: number
  eta: string // ISO, in UTC.
  level: RiskLevel
  wind: { mph: number; level: RiskLevel }
  rain: { in_per_hour: number; level: RiskLevel }
  snow: { in_per_hour: number; level: RiskLevel }
}

export interface PlannedRoute {
  id: number // 1 is the best route.
  miles: number
  minutes: number
  average_risk: number
  worst_level: RiskLevel
  miles_by_level: Record<RiskLevel, number>
  stretches: { level: RiskLevel; line: [number, number][] }[]
  checkpoints: Checkpoint[]
}

/** Weather at one place, every hour from the departure (0) to 48 hours later. */
export interface HeatmapPoint {
  lat: number
  lon: number
  // From 1 (Low) to 5 (No Travel). 2.5 is Moderate, half way to High.
  wind: number[]
  rain: number[]
  snow: number[]
}

export interface Plan {
  recommended_id: number | null
  reason: string
  routes: PlannedRoute[]
  heatmap: HeatmapPoint[]
}

export function searchPlaces(query: string, signal: AbortSignal) {
  return request<Place[]>(`/api/places/?q=${encodeURIComponent(query)}`, { signal })
}

export function planTrip(trip: TripRequest, signal: AbortSignal) {
  return request<Plan>('/api/routes/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trip),
    signal,
  })
}

async function request<T>(path: string, options: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(API_URL + path, options)
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new Error('We could not reach the server. Check your connection and try again.')
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(firstMessage(body) ?? 'Something went wrong on the server. Please try again.')
  }
  return body as T
}

/** The API answers {detail: "..."} or, for invalid fields, {field: ["..."]}. */
export function firstMessage(body: unknown): string | null {
  if (typeof body === 'string') return body
  if (body === null || typeof body !== 'object') return null
  for (const value of Object.values(body)) {
    const message = firstMessage(value)
    if (message) return message
  }
  return null
}
