/**
 * Paints the weather along the corridor as an image.
 *
 * MapLibre has a heatmap layer, but it paints density: more points mean more heat, so the
 * same storm would look worse with a checkpoint every 10 miles than every 50. Here the
 * color of each pixel is the weather itself: an average of the nearby checkpoints where
 * the closest ones count more.
 */
import type { HeatmapPoint } from './api'
import { RISK, RISK_LEVELS } from './risk'

const LONGEST_SIDE = 360 // Pixels. The map stretches the image smoothly.
const MILES_PER_DEGREE = 69

export type WeatherKind = 'all' | 'wind' | 'rain' | 'snow'

interface Point {
  lon: number
  lat: number
}

export interface HeatGrid {
  width: number
  height: number
  /** Top left, top right, bottom right and bottom left, as the map expects them. */
  corners: [[number, number], [number, number], [number, number], [number, number]]
  /** Opacity of each pixel: solid over the road and transparent far from it. */
  alpha: Uint8ClampedArray
  /** Which points affect which pixels, and how much. All the weights of a pixel add up to 1. */
  pixels: Uint32Array
  points: Uint16Array
  weights: Float32Array
}

/**
 * How far from the road we color. It has to reach the next checkpoint to leave no gaps and,
 * on a long trip, be wide enough to be seen.
 */
export function corridorRadius(points: Point[], intervalMiles: number) {
  const lons = points.map(({ lon }) => lon)
  const lats = points.map(({ lat }) => lat)
  const width = (Math.max(...lons) - Math.min(...lons)) * Math.cos(toRadians(average(lats)))
  const height = Math.max(...lats) - Math.min(...lats)
  const diagonal = Math.hypot(width, height) * MILES_PER_DEGREE
  return Math.max(intervalMiles, Math.min(60, Math.max(8, diagonal * 0.05)))
}

/** The intensity at every point. `hour` can have decimals: 1.5 is half way from 1 to 2. */
export function intensitiesAt(points: HeatmapPoint[], kind: WeatherKind, hour: number) {
  const before = Math.floor(hour)
  const after = Math.ceil(hour)
  const valueAt = (point: HeatmapPoint, at: number) =>
    kind === 'all' ? Math.max(point.wind[at], point.rain[at], point.snow[at]) : point[kind][at]
  return points.map((point) => {
    const start = valueAt(point, before)
    return start + (valueAt(point, after) - start) * (hour - before)
  })
}

/** The slow part. It runs once per plan, so moving the slider only has to add numbers. */
export function buildHeatGrid(points: Point[], radiusMiles: number): HeatGrid {
  // The image is flat on the map, so we work in the map's own projection.
  const lonScale = Math.cos(toRadians(average(points.map(({ lat }) => lat))))
  const radius = radiusMiles / MILES_PER_DEGREE / lonScale // In projected degrees.
  const projected = points.map(({ lon, lat }) => ({ x: lon, y: projectLat(lat) }))
  const west = Math.min(...projected.map(({ x }) => x)) - radius
  const east = Math.max(...projected.map(({ x }) => x)) + radius
  const south = Math.min(...projected.map(({ y }) => y)) - radius
  const north = Math.max(...projected.map(({ y }) => y)) + radius

  const pixelSize = Math.max(east - west, north - south) / LONGEST_SIDE
  const width = Math.ceil((east - west) / pixelSize)
  const height = Math.ceil((north - south) / pixelSize)
  const reach = Math.ceil(radius / pixelSize)

  const pixels: number[] = []
  const owners: number[] = []
  const weights: number[] = []
  const total = new Float32Array(width * height)
  const nearest = new Float32Array(width * height).fill(1) // 0 at a point, 1 at the radius.

  projected.forEach(({ x, y }, index) => {
    const column = (x - west) / pixelSize
    const row = (north - y) / pixelSize
    for (let r = Math.max(0, Math.floor(row) - reach); r <= row + reach && r < height; r++) {
      for (let c = Math.max(0, Math.floor(column) - reach); c <= column + reach && c < width; c++) {
        const distance = (Math.hypot(c + 0.5 - column, r + 0.5 - row) * pixelSize) / radius
        if (distance >= 1) continue
        const pixel = r * width + c
        const weight = ((1 - distance) / Math.max(distance, 0.02)) ** 2
        pixels.push(pixel)
        owners.push(index)
        weights.push(weight)
        total[pixel] += weight
        nearest[pixel] = Math.min(nearest[pixel], distance)
      }
    }
  })

  return {
    width,
    height,
    corners: [
      [west, unprojectLat(north)],
      [west + width * pixelSize, unprojectLat(north)],
      [west + width * pixelSize, unprojectLat(north - height * pixelSize)],
      [west, unprojectLat(north - height * pixelSize)],
    ],
    // Solid up to half the radius, then it fades out.
    alpha: Uint8ClampedArray.from(nearest, (distance) => (1 - distance) * 2 * 255),
    pixels: Uint32Array.from(pixels),
    points: Uint16Array.from(owners),
    weights: Float32Array.from(weights, (weight, i) => weight / total[pixels[i]]),
  }
}

/** The fast part. `values` has one intensity per point, from 1 (Low) to 5 (No Travel). */
export function paintHeat(image: ImageData, grid: HeatGrid, values: number[]) {
  const { pixels, points, weights, alpha } = grid
  const intensity = new Float32Array(alpha.length)
  for (let i = 0; i < pixels.length; i++) {
    intensity[pixels[i]] += weights[i] * values[points[i]]
  }
  for (let pixel = 0; pixel < alpha.length; pixel++) {
    if (alpha[pixel] === 0) continue
    const color = colorIndex(intensity[pixel]) * 3
    image.data[pixel * 4] = PALETTE[color]
    image.data[pixel * 4 + 1] = PALETTE[color + 1]
    image.data[pixel * 4 + 2] = PALETTE[color + 2]
    image.data[pixel * 4 + 3] = alpha[pixel]
  }
}

// The first half of each level has its own color, so it can be told apart. The second half
// blends into the next level, which shows where the weather is getting worse.
const STEPS_PER_LEVEL = 50
const BLEND_START = 0.5
const PALETTE = buildPalette()

/** The same colors for the legend, where every level takes the same width. */
export const HEAT_GRADIENT = `linear-gradient(to right, ${RISK_LEVELS.map((level, i) => {
  const width = 100 / RISK_LEVELS.length
  const isLast = i === RISK_LEVELS.length - 1
  return `${RISK[level].color} ${i * width}% ${(i + (isLast ? 1 : BLEND_START)) * width}%`
})})`

function colorIndex(intensity: number) {
  const last = (RISK_LEVELS.length - 1) * STEPS_PER_LEVEL
  return Math.min(last, Math.max(0, Math.round((intensity - 1) * STEPS_PER_LEVEL)))
}

function buildPalette() {
  const colors = RISK_LEVELS.map((level) => hexToRgb(RISK[level].color))
  const palette: number[] = []
  for (let i = 0; i < colors.length - 1; i++) {
    for (let step = 0; step < STEPS_PER_LEVEL; step++) {
      const share = Math.max(0, (step / STEPS_PER_LEVEL - BLEND_START) / (1 - BLEND_START))
      palette.push(...colors[i].map((value, c) => value + (colors[i + 1][c] - value) * share))
    }
  }
  palette.push(...colors[colors.length - 1])
  return Uint8ClampedArray.from(palette)
}

function hexToRgb(hex: string) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}

function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

// Web Mercator, in degrees.
function projectLat(lat: number) {
  return (Math.log(Math.tan(Math.PI / 4 + toRadians(lat) / 2)) * 180) / Math.PI
}

function unprojectLat(y: number) {
  return (Math.atan(Math.exp(toRadians(y))) * 360) / Math.PI - 90
}
