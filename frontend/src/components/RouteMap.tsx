import PlaceIcon from '@mui/icons-material/Place'
import TripOriginIcon from '@mui/icons-material/TripOrigin'
import {
  Box,
  Button,
  Paper,
  type Theme,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from '@mui/material'
import type { ExpressionSpecification } from 'maplibre-gl'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Layer,
  Map,
  type MapLayerMouseEvent,
  type MapRef,
  Marker,
  NavigationControl,
  Popup,
  Source,
} from 'react-map-gl/maplibre'
import type { Plan } from '../api'
import { checkpointFeatures, labelPosition, planBounds, stretchFeatures } from '../mapData'
import { formatDuration, formatLocalTime } from '../time'
import { Conditions } from './Conditions'
import { ForecastView } from './ForecastView'
import { RiskLegend } from './RiskLegend'
import { RiskTag } from './RiskTag'

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'
const UNITED_STATES: [number, number, number, number] = [-125, 24, -66, 50]
const ROUTE_COLOR = '#12394a'
const OTHER_ROUTE_COLOR = '#54666f'
const ROUND_LINE = { 'line-join': 'round', 'line-cap': 'round' } as const

export interface ActiveCheckpoint {
  routeId: number
  index: number
}

interface Props {
  plan: Plan | null
  selectedId: number
  active: ActiveCheckpoint | null
  onSelectRoute: (id: number) => void
  onActivate: (checkpoint: ActiveCheckpoint | null) => void
}

export function RouteMap({ plan, selectedId, active, onSelectRoute, onActivate }: Props) {
  const mapRef = useRef<MapRef>(null)
  const [isReady, setIsReady] = useState(false)
  const [isOverRoute, setIsOverRoute] = useState(false)
  // Arrival risk and hourly weather share the same colors, so the map shows one at a time.
  const [view, setView] = useState<'risk' | 'forecast'>('risk')
  const isForecast = view === 'forecast'
  // Phones zoom with two fingers and have no room for the buttons.
  const isWide = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'))

  const stretches = useMemo(() => plan && stretchFeatures(plan), [plan])
  const checkpoints = useMemo(() => plan && checkpointFeatures(plan), [plan])
  const labels = useMemo(
    () => plan?.routes.map((route) => ({ route, at: labelPosition(route, plan) })) ?? [],
    [plan],
  )
  const activeRoute = plan?.routes.find((route) => route.id === active?.routeId)
  const activeData = active && activeRoute?.checkpoints[active.index]

  useEffect(() => {
    if (!plan || !isReady) return
    mapRef.current?.fitBounds(planBounds(plan), {
      // Leaves room for the buttons above and the forecast controls below.
      padding: { top: 88, bottom: 205, left: 48, right: 48 },
      duration: 900,
    })
  }, [plan, isReady])

  // A checkpoint chosen in the list may be outside the visible area.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !activeData) return
    const position: [number, number] = [activeData.lon, activeData.lat]
    if (!map.getBounds().contains(position)) map.easeTo({ center: position })
  }, [activeData])

  function handleClick({ features = [] }: MapLayerMouseEvent) {
    // Checkpoints go before lines and, where routes overlap, the selected one goes first.
    const score = ({ properties }: (typeof features)[number]) =>
      ('index' in properties ? 2 : 0) + (properties.route === selectedId ? 1 : 0)
    const [hit] = features.toSorted((a, b) => score(b) - score(a))
    if (!hit) return onActivate(null)
    const { route, index } = hit.properties as { route: number; index?: number }
    onSelectRoute(route)
    if (index !== undefined) onActivate({ routeId: route, index })
  }

  const isSelected: ExpressionSpecification = ['==', ['get', 'route'], selectedId]
  const isOther: ExpressionSpecification = ['!=', ['get', 'route'], selectedId]
  const selectedRoute = plan?.routes.find((route) => route.id === selectedId)
  const origin = plan?.routes[0].checkpoints[0]
  const destination = plan?.routes[0].checkpoints.at(-1)

  return (
    <div style={{ position: 'relative', height: '100%' }}>
      <Map
        ref={mapRef}
        initialViewState={{ bounds: UNITED_STATES, fitBoundsOptions: { padding: 12 } }}
        mapStyle={MAP_STYLE}
        interactiveLayerIds={plan ? ['checkpoints', 'other-checkpoints', 'route-touch-area'] : []}
        cursor={isOverRoute ? 'pointer' : 'grab'}
        dragRotate={false}
        touchPitch={false}
        attributionControl={{ compact: true }}
        onLoad={() => setIsReady(true)}
        onClick={handleClick}
        onMouseEnter={() => setIsOverRoute(true)}
        onMouseLeave={() => setIsOverRoute(false)}
      >
        {isWide && <NavigationControl showCompass={false} />}
        {stretches && checkpoints && (
          <>
            <Source id="stretches" type="geojson" data={stretches}>
              <Layer
                id="route-touch-area"
                type="line"
                paint={{ 'line-width': 22, 'line-opacity': 0 }}
              />
              <Layer
                id="other-routes"
                type="line"
                filter={isOther}
                layout={ROUND_LINE}
                paint={{
                  'line-color': isForecast ? OTHER_ROUTE_COLOR : ['get', 'color'],
                  'line-width': 3,
                  'line-opacity': 0.6,
                }}
              />
              <Layer
                id="selected-outline"
                type="line"
                filter={isSelected}
                layout={ROUND_LINE}
                paint={{ 'line-color': ROUTE_COLOR, 'line-width': 10 }}
              />
              <Layer
                id="selected-gap"
                type="line"
                filter={isSelected}
                layout={ROUND_LINE}
                paint={{ 'line-color': '#fff', 'line-width': 7.5 }}
              />
              <Layer
                id="selected-route"
                type="line"
                filter={isSelected}
                layout={ROUND_LINE}
                paint={{
                  'line-color': isForecast ? ROUTE_COLOR : ['get', 'color'],
                  'line-width': 5,
                }}
              />
            </Source>
            <Source id="checkpoints" type="geojson" data={checkpoints}>
              <Layer
                id="other-checkpoints"
                type="circle"
                filter={isOther}
                beforeId="selected-outline"
                layout={{ visibility: isForecast ? 'none' : 'visible' }}
                paint={{
                  'circle-color': ['get', 'color'],
                  'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.5, 8, 5],
                  'circle-stroke-color': '#fff',
                  'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, 0, 6, 1],
                }}
              />
              <Layer
                id="checkpoints"
                type="circle"
                filter={isSelected}
                layout={{ visibility: isForecast ? 'none' : 'visible' }}
                paint={{
                  'circle-color': ['get', 'color'],
                  'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.5, 8, 8],
                  'circle-stroke-color': '#fff',
                  'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, 0, 6, 2],
                }}
              />
            </Source>
          </>
        )}

        {origin && (
          <Marker longitude={origin.lon} latitude={origin.lat} style={{ pointerEvents: 'none' }}>
            <TripOriginIcon titleAccess="Origin" sx={{ ...markerStyle, fontSize: 24 }} />
          </Marker>
        )}
        {destination && (
          <Marker
            longitude={destination.lon}
            latitude={destination.lat}
            anchor="bottom"
            style={{ pointerEvents: 'none' }}
          >
            <PlaceIcon titleAccess="Destination" sx={{ ...markerStyle, fontSize: 38 }} />
          </Marker>
        )}
        {labels.map(({ route, at }) => (
          <Marker
            key={route.id}
            longitude={at.lon}
            latitude={at.lat}
            anchor="bottom"
            offset={[0, -10]}
            style={{ zIndex: route.id === selectedId ? 1 : 0 }}
          >
            <Button
              size="small"
              variant="contained"
              color={route.id === selectedId ? 'primary' : 'inherit'}
              onClick={(event) => {
                event.stopPropagation()
                onSelectRoute(route.id)
              }}
              sx={{ py: 0.25, px: 1, fontSize: 12, whiteSpace: 'nowrap' }}
            >
              Route {route.id}
              <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>
                : {formatDuration(route.minutes)}
              </Box>
            </Button>
          </Marker>
        ))}

        {activeData && (
          <Popup
            longitude={activeData.lon}
            latitude={activeData.lat}
            offset={12}
            maxWidth="300px"
            closeOnClick={false}
            focusAfterOpen={false}
            onClose={() => onActivate(null)}
            style={{ zIndex: 2 }}
          >
            <Typography variant="body2" component="div" sx={{ pr: 2 }}>
              <strong>Mile {activeData.mile.toLocaleString('en-US')}</strong>
              <div>{formatLocalTime(activeData.eta, activeData)}</div>
              <RiskTag level={activeData.level} />
            </Typography>
            <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>
              <Conditions checkpoint={activeData} />
            </Typography>
          </Popup>
        )}

        {isForecast && plan && selectedRoute && <ForecastView plan={plan} route={selectedRoute} />}
      </Map>

      {!(isForecast && plan) && <RiskLegend />}
      {plan && (
        <Paper sx={{ position: 'absolute', zIndex: 1, top: 10, left: 10 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            aria-label="What the map shows"
            value={view}
            onChange={(_, next: typeof view | null) => next && setView(next)}
          >
            <ToggleButton value="risk">Route risk</ToggleButton>
            <ToggleButton value="forecast">Weather heatmap</ToggleButton>
          </ToggleButtonGroup>
        </Paper>
      )}
    </div>
  )
}

const markerStyle = {
  display: 'block',
  color: ROUTE_COLOR,
  filter: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)',
}
