import SwapVertIcon from '@mui/icons-material/SwapVert'
import {
  Box,
  Button,
  FormHelperText,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import { DateTimePicker } from '@mui/x-date-pickers'
import dayjs, { type Dayjs } from 'dayjs'
import { type FormEvent, useMemo, useState } from 'react'
import type { Place, TripRequest } from '../api'
import { browserTimeZone, moveToTimeZone, nextFullHour, timeZoneAt } from '../time'
import { PlaceField } from './PlaceField'

// The same limits the API validates.
const MAX_CARGO_LB = 80_000
const MAX_DAYS_AHEAD = 10
const INTERVALS = [10, 25, 50]

const EXAMPLE = {
  origin: { name: 'Chicago, Illinois', lat: 41.85003, lon: -87.65005 },
  destination: { name: 'Denver, Colorado', lat: 39.73915, lon: -104.9847 },
  cargo: '42000',
}

type Errors = Partial<Record<'origin' | 'destination' | 'departure' | 'cargo', string>>

interface Props {
  isLoading: boolean
  onSubmit: (trip: TripRequest) => void
}

export function TripForm({ isLoading, onSubmit }: Props) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  // Until the user picks a time, the departure is the next full hour at the origin.
  const [chosenDeparture, setChosenDeparture] = useState<Dayjs | null>(null)
  const [cargo, setCargo] = useState('')
  const [interval, setInterval] = useState(25)
  const [errors, setErrors] = useState<Errors>({})

  const zone = origin ? timeZoneAt(origin) : browserTimeZone()
  const defaultDeparture = useMemo(() => nextFullHour(zone), [zone])
  const departure = chosenDeparture ?? defaultDeparture

  function changeOrigin(place: Place | null) {
    setOrigin(place)
    if (place && chosenDeparture) {
      setChosenDeparture(moveToTimeZone(chosenDeparture, timeZoneAt(place)))
    }
  }

  function swapPlaces() {
    changeOrigin(destination)
    setDestination(origin)
  }

  function fillExample() {
    changeOrigin(EXAMPLE.origin)
    setDestination(EXAMPLE.destination)
    setCargo(EXAMPLE.cargo)
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = validate(origin, destination, departure, cargo)
    setErrors(found)
    if (!origin || !destination || Object.keys(found).length > 0) return
    onSubmit({
      origin,
      destination,
      departure: departure.toISOString(),
      cargo_lb: Number(cargo),
      interval_miles: interval,
    })
  }

  return (
    <Stack component="form" noValidate onSubmit={submit} spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
          <PlaceField label="Origin" value={origin} error={errors.origin} onChange={changeOrigin} />
          <PlaceField
            label="Destination"
            value={destination}
            error={errors.destination}
            onChange={setDestination}
          />
        </Stack>
        <Tooltip title="Swap origin and destination">
          <IconButton onClick={swapPlaces} aria-label="Swap origin and destination" edge="end">
            <SwapVertIcon />
          </IconButton>
        </Tooltip>
      </Stack>

      <DateTimePicker
        label="Departure"
        value={departure}
        timezone={zone}
        minDateTime={dayjs().tz(zone).startOf('hour')}
        maxDateTime={dayjs().tz(zone).add(MAX_DAYS_AHEAD, 'day')}
        onChange={setChosenDeparture}
        slotProps={{
          textField: {
            size: 'small',
            fullWidth: true,
            error: Boolean(errors.departure),
            helperText:
              errors.departure ??
              (origin ? `Local time in ${origin.name}` : 'Local time at the origin'),
          },
        }}
      />

      <TextField
        label="Cargo weight"
        value={cargo && Number(cargo).toLocaleString('en-US')}
        onChange={(event) => setCargo(event.target.value.replace(/\D/g, '').slice(0, 6))}
        size="small"
        error={Boolean(errors.cargo)}
        helperText={errors.cargo ?? 'Heavy loads raise the risk when the wind is strong'}
        slotProps={{
          htmlInput: { inputMode: 'numeric' },
          input: { endAdornment: <InputAdornment position="end">lb</InputAdornment> },
        }}
      />

      <Box>
        <Typography id="interval-label" variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
          Check the weather every
        </Typography>
        <ToggleButtonGroup
          value={interval}
          exclusive
          fullWidth
          size="small"
          color="primary"
          aria-labelledby="interval-label"
          onChange={(_, next: number | null) => next && setInterval(next)}
        >
          {INTERVALS.map((miles) => (
            <ToggleButton key={miles} value={miles}>
              {miles} miles
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <FormHelperText sx={{ mx: 1.75 }}>A shorter distance finds smaller storms</FormHelperText>
      </Box>

      <Button type="submit" variant="contained" size="large" loading={isLoading}>
        Compare routes
      </Button>
      {!origin && !destination && (
        <Button size="small" onClick={fillExample}>
          Fill in an example trip
        </Button>
      )}
    </Stack>
  )
}

function validate(
  origin: Place | null,
  destination: Place | null,
  departure: Dayjs,
  cargo: string,
): Errors {
  const errors: Errors = {}
  if (!origin) errors.origin = 'Choose a city from the list'
  if (!destination) errors.destination = 'Choose a city from the list'
  else if (origin && origin.lat === destination.lat && origin.lon === destination.lon) {
    errors.destination = 'Choose a city different from the origin'
  }
  const now = dayjs()
  if (!departure.isValid()) errors.departure = 'Enter a valid date and time'
  else if (departure.isBefore(now.subtract(1, 'hour'))) {
    errors.departure = 'This time has already passed at the origin'
  } else if (departure.isAfter(now.add(MAX_DAYS_AHEAD, 'day'))) {
    errors.departure = `Choose a time within the next ${MAX_DAYS_AHEAD} days`
  }
  if (cargo === '') errors.cargo = 'Enter the weight, or 0 if the truck is empty'
  else if (Number(cargo) > MAX_CARGO_LB) {
    errors.cargo = `The maximum is ${MAX_CARGO_LB.toLocaleString('en-US')} lb`
  }
  return errors
}
