import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import {
  Box,
  IconButton,
  Paper,
  Slider,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { Marker } from 'react-map-gl/maplibre'
import type { Plan, PlannedRoute } from '../api'
import { HEAT_GRADIENT, type WeatherKind } from '../heatGrid'
import { truckTracker } from '../mapData'
import { RISK, RISK_LEVELS } from '../risk'
import { formatDuration, formatLocalTime } from '../time'
import { Heatmap } from './Heatmap'
import { mapPanelStyle } from './mapPanelStyle'

const LAST_HOUR = 48
const HOURS_PER_SECOND = 4
const WEEKDAY_LENGTH = 'Mon, '.length
const HOUR_MARKS = [0, 12, 24, 36, 48].map((value) => ({ value, label: `${value} h` }))
const KINDS: { value: WeatherKind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'wind', label: 'Wind' },
  { value: 'rain', label: 'Rain' },
  { value: 'snow', label: 'Snow' },
]

interface Props {
  plan: Plan
  route: PlannedRoute
}

/** The heatmap, its slider and the truck. Everything it needs is already in the plan. */
export function ForecastView({ plan, route }: Props) {
  const [hour, setHour] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [kind, setKind] = useState<WeatherKind>('all')

  useEffect(() => {
    if (!isPlaying) return
    let previous = performance.now()
    let frame = requestAnimationFrame(function advance(now) {
      // The limit avoids a jump when the user comes back from another tab.
      const elapsed = Math.min(100, Math.max(0, now - previous)) / 1000
      previous = now
      setHour((current) => Math.min(LAST_HOUR, current + elapsed * HOURS_PER_SECOND))
      frame = requestAnimationFrame(advance)
    })
    return () => cancelAnimationFrame(frame)
  }, [isPlaying])

  const hasEnded = hour === LAST_HOUR
  if (isPlaying && hasEnded) setIsPlaying(false)

  function togglePlay() {
    if (hasEnded) setHour(0)
    setIsPlaying(!isPlaying)
  }

  const origin = route.checkpoints[0]
  const findTruck = useMemo(() => truckTracker(route), [route])
  const moment = Date.parse(origin.eta) + hour * 3_600_000
  const truck = findTruck(moment)
  const minutes = Math.round(hour * 4) * 15 // The text moves in steps of 15 minutes.
  const clock = formatLocalTime(
    new Date(Date.parse(origin.eta) + minutes * 60_000).toISOString(),
    origin,
  )

  return (
    <>
      <Heatmap plan={plan} kind={kind} hour={hour} />
      <Marker longitude={truck.lon} latitude={truck.lat} style={{ pointerEvents: 'none', zIndex: 1 }}>
        <Box
          sx={{
            display: 'flex',
            p: 0.75,
            color: '#fff',
            bgcolor: 'primary.main',
            border: '2px solid #fff',
            borderRadius: '50%',
          }}
        >
          <LocalShippingIcon titleAccess="Truck" sx={{ fontSize: 18 }} />
        </Box>
      </Marker>

      <Paper
        component="section"
        aria-label="Weather forecast"
        sx={{ ...mapPanelStyle, width: 'calc(100% - 20px)', maxWidth: 560, py: 1 }}
      >
        <Box
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}
        >
          <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {/* A phone has no room for the day of the week. */}
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              {clock.slice(0, WEEKDAY_LENGTH)}
            </Box>
            {clock.slice(WEEKDAY_LENGTH)}
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            aria-label="Weather to show"
            value={kind}
            onChange={(_, next: WeatherKind | null) => next && setKind(next)}
          >
            {KINDS.map(({ value, label }) => (
              <ToggleButton
                key={value}
                value={value}
                sx={{ py: 0.25, px: { xs: 0.625, md: 1.25 }, fontSize: { xs: 12, md: 13 } }}
              >
                {label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
        <Typography
          variant="caption"
          component="div"
          sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
        >
          {minutes === 0 ? 'At departure' : `${formatDuration(minutes)} after departure`},{' '}
          {truck.hasArrived
            ? 'truck has arrived'
            : `truck at mile ${Math.round(truck.mile).toLocaleString('en-US')}`}
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, pr: 1.5 }}>
          <IconButton
            color="primary"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause the forecast' : 'Play the forecast'}
            edge="start"
            size="small"
          >
            {isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
          </IconButton>
          <Slider
            size="small"
            aria-label="Hours after departure"
            value={hour}
            min={0}
            max={LAST_HOUR}
            step={0.25}
            shiftStep={1}
            marks={HOUR_MARKS}
            // With a transition, the thumb would fall behind while the forecast plays.
            sx={{ '& .MuiSlider-thumb, & .MuiSlider-track': { transition: 'none' } }}
            getAriaValueText={() => clock}
            onChange={(_, value) => {
              setIsPlaying(false)
              setHour(value)
            }}
          />
        </Box>

        <Box aria-hidden sx={{ mt: { md: 0.75 }, height: 8, borderRadius: 1, background: HEAT_GRADIENT }} />
        <Typography
          variant="caption"
          component="div"
          sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', mt: 0.25 }}
        >
          {RISK_LEVELS.map((level) => (
            <span key={level}>{RISK[level].label}</span>
          ))}
        </Typography>
      </Paper>
    </>
  )
}
