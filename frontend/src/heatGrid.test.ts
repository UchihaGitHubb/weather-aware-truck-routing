import { expect, test } from 'vitest'
import { buildHeatGrid, corridorRadius, intensitiesAt, paintHeat } from './heatGrid'

const WEST = { lon: -101, lat: 40 }
const EAST = { lon: -100, lat: 40 } // 53 miles away.

/** The color painted on a place, as [red, green, blue, alpha]. */
function colorAt({ lon, lat }: typeof WEST, points: (typeof WEST)[], values: number[]) {
  const grid = buildHeatGrid(points, 60)
  const data = new Uint8ClampedArray(grid.width * grid.height * 4)
  paintHeat({ data } as ImageData, grid, values)

  const [[west, north], , [east, south]] = grid.corners
  const column = Math.floor(((lon - west) / (east - west)) * grid.width)
  const row = Math.floor(((north - lat) / (north - south)) * grid.height)
  return [...data.slice((row * grid.width + column) * 4).slice(0, 4)]
}

const GREEN = [26, 158, 118, 255]
const PURPLE = [87, 26, 107, 255]

test('each point has the color of its own weather', () => {
  expect(colorAt(WEST, [WEST, EAST], [1, 5])).toEqual(GREEN)
  expect(colorAt(EAST, [WEST, EAST], [1, 5])).toEqual(PURPLE)
})

test('more checkpoints do not make the same weather look worse', () => {
  const middle = { lon: -100.5, lat: 40 }
  const few = colorAt(middle, [WEST, EAST], [3, 3])
  const many = colorAt(middle, [WEST, middle, middle, middle, EAST], [3, 3, 3, 3, 3])
  expect(many).toEqual(few)
})

test('nothing is painted far from the road', () => {
  const grid = buildHeatGrid([WEST], 60)
  expect(grid.alpha[0]).toBe(0)
})

test('the colored area has no gaps between checkpoints', () => {
  const middle = { lon: -100.5, lat: 40 }
  expect(colorAt(middle, [WEST, EAST], [1, 1])).toEqual(GREEN)
})

test('the radius reaches the next checkpoint and is visible on long trips', () => {
  expect(corridorRadius([WEST, EAST], 50)).toBe(50)
  expect(corridorRadius([WEST, EAST], 10)).toBe(10)
  expect(corridorRadius([{ lon: -118, lat: 34 }, { lon: -74, lat: 41 }], 10)).toBe(60)
})

test('between two hours the intensity changes little by little', () => {
  const points = [{ ...WEST, wind: [1, 3], rain: [2, 2], snow: [1, 1] }]
  expect(intensitiesAt(points, 'wind', 0)).toEqual([1])
  expect(intensitiesAt(points, 'wind', 0.25)).toEqual([1.5])
  expect(intensitiesAt(points, 'wind', 1)).toEqual([3])
  expect(intensitiesAt(points, 'all', 0)).toEqual([2]) // The worst of the three.
})
