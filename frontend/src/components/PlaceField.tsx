import { Autocomplete, CircularProgress, TextField } from '@mui/material'
import { useEffect, useState } from 'react'
import { type Place, searchPlaces } from '../api'

const MIN_LETTERS = 2
const TYPING_PAUSE_MS = 250

interface Props {
  label: string
  value: Place | null
  error?: string
  onChange: (place: Place | null) => void
}

interface Search {
  query: string
  places: Place[]
  failed: boolean
}

export function PlaceField({ label, value, error, onChange }: Props) {
  const [text, setText] = useState('')
  const [search, setSearch] = useState<Search | null>(null)

  const query = text.trim()
  const needsSearch = query.length >= MIN_LETTERS && query !== value?.name
  const isLoading = needsSearch && search?.query !== query

  useEffect(() => {
    if (!needsSearch) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        setSearch({ query, places: await searchPlaces(query, controller.signal), failed: false })
      } catch {
        if (!controller.signal.aborted) setSearch({ query, places: [], failed: true })
      }
    }, TYPING_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, needsSearch])

  let emptyText = 'No US city found with that name'
  if (!needsSearch) emptyText = 'Type the name of a US city'
  else if (search?.failed) emptyText = 'City search is not available. Please try again.'

  return (
    <Autocomplete
      value={value}
      inputValue={text}
      options={needsSearch && !isLoading ? (search?.places ?? []) : []}
      loading={isLoading}
      loadingText="Searching…"
      noOptionsText={emptyText}
      filterOptions={(options) => options} // The server already filtered them.
      getOptionLabel={(place) => place.name}
      getOptionKey={(place) => `${place.lat},${place.lon}`}
      isOptionEqualToValue={(a, b) => a.lat === b.lat && a.lon === b.lon}
      onInputChange={(_, next) => setText(next)}
      onChange={(_, place) => onChange(place)}
      autoHighlight
      fullWidth
      size="small"
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder="City, State"
          error={Boolean(error)}
          helperText={error}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: (
                <>
                  {isLoading && <CircularProgress size={16} />}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  )
}
