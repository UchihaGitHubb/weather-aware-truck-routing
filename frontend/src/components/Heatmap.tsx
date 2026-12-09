import type { CanvasSource } from 'maplibre-gl'
import { useEffect, useMemo } from 'react'
import { Layer, Source, type SourceProps, useMap } from 'react-map-gl/maplibre'
import type { Plan } from '../api'
import {
  buildHeatGrid,
  corridorRadius,
  intensitiesAt,
  paintHeat,
  type WeatherKind,
} from '../heatGrid'

interface Props {
  plan: Plan
  kind: WeatherKind
  hour: number
}

/** The weather around the routes at one hour, drawn on a canvas that the map shows as a layer. */
export function Heatmap({ plan, kind, hour }: Props) {
  const { current: map } = useMap()

  const { grid, canvas } = useMemo(() => {
    const [first, second] = plan.routes[0].checkpoints
    const grid = buildHeatGrid(
      plan.heatmap,
      corridorRadius(plan.heatmap, second.mile - first.mile),
    )
    const canvas = document.createElement('canvas')
    canvas.width = grid.width
    canvas.height = grid.height
    return { grid, canvas }
  }, [plan])

  useEffect(() => {
    const context = canvas.getContext('2d')
    if (!context) return
    const image = context.createImageData(grid.width, grid.height)
    paintHeat(image, grid, intensitiesAt(plan.heatmap, kind, hour))
    context.putImageData(image, 0, 0)

    // The map only reads the canvas again while it plays, so we play just this frame.
    const layer = map?.getSource<CanvasSource>('heatmap')
    layer?.play()
    layer?.pause()
  }, [map, plan, grid, canvas, kind, hour])

  // Below the names of the cities, so they can still be read.
  const firstLabel = useMemo(
    () => map?.getStyle().layers.find((layer) => layer.type === 'symbol')?.id,
    [map],
  )

  // Canvas sources work, but the types of react-map-gl do not include them.
  const source = { type: 'canvas', canvas, coordinates: grid.corners, animate: false }

  return (
    <Source id="heatmap" {...(source as unknown as SourceProps)}>
      <Layer
        id="heatmap"
        type="raster"
        beforeId={firstLabel}
        paint={{ 'raster-opacity': 0.75, 'raster-fade-duration': 0 }}
      />
    </Source>
  )
}
