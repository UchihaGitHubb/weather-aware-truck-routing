import { Alert, Box, Stack, Typography } from '@mui/material'
import { useCallback, useRef, useState } from 'react'
import { type Plan, planTrip, type TripRequest } from './api'
import { LoadingState } from './components/LoadingState'
import { Results } from './components/Results'
import { type ActiveCheckpoint, RouteMap } from './components/RouteMap'
import { TripForm } from './components/TripForm'
import { TripSummary } from './components/TripSummary'

export default function App() {
  const [trip, setTrip] = useState<TripRequest | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isEditing, setIsEditing] = useState(true)
  const [selectedId, setSelectedId] = useState(1)
  const [active, setActive] = useState<ActiveCheckpoint | null>(null)
  const search = useRef<AbortController>(null)
  const panel = useRef<HTMLDivElement>(null)

  async function compareRoutes(nextTrip: TripRequest) {
    const controller = new AbortController()
    search.current = controller
    setTrip(nextTrip)
    setPlan(null)
    setActive(null)
    setError(null)
    setIsLoading(true)
    setIsEditing(false)
    panel.current?.scrollTo({ top: 0 })
    try {
      setPlan(await planTrip(nextTrip, controller.signal))
      setSelectedId(1)
    } catch (reason) {
      if (controller.signal.aborted) return // The user cancelled; `cancel` did the rest.
      setError((reason as Error).message)
      setIsEditing(true)
    }
    setIsLoading(false)
  }

  function cancel() {
    search.current?.abort()
    setIsLoading(false)
    setIsEditing(true)
  }

  function editTrip() {
    setIsEditing(true)
    panel.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const selectRoute = useCallback((id: number) => {
    setSelectedId(id)
    setActive(null)
  }, [])

  const selectCheckpoint = useCallback(
    (index: number) => setActive({ routeId: selectedId, index }),
    [selectedId],
  )

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column-reverse', md: 'row' },
        height: '100dvh',
        overflow: 'hidden',
      }}
    >
      <Box
        ref={panel}
        component="main"
        sx={{
          width: { xs: '100%', md: 420 },
          // On a phone the form needs more room, and then the map does.
          height: { xs: isEditing ? '60%' : '42%', md: '100%' },
          flexShrink: 0,
          overflowY: 'auto',
          p: { xs: 2, md: 2.5 },
          borderColor: 'divider',
          borderStyle: 'solid',
          borderWidth: { xs: '1px 0 0', md: '0 1px 0 0' },
        }}
      >
        <Stack spacing={2.5}>
          <header>
            <Typography variant="h1">Weather-Aware Truck Routing</Typography>
            <Typography variant="body2" sx={{ mt: 0.25, color: 'text.secondary' }}>
              Compares routes by the weather along the way
            </Typography>
          </header>

          {error && <Alert severity="error">{error}</Alert>}
          {trip && !isEditing && <TripSummary trip={trip} onEdit={editTrip} />}
          {/* Hidden instead of removed, so the answers are still there when editing. */}
          <Box sx={{ display: isEditing ? 'block' : 'none' }}>
            <TripForm isLoading={isLoading} onSubmit={compareRoutes} />
          </Box>

          {isLoading && <LoadingState onCancel={cancel} />}
          {plan && (
            <Results
              plan={plan}
              selectedId={selectedId}
              activeCheckpoint={active && active.index}
              onSelectRoute={selectRoute}
              onSelectCheckpoint={selectCheckpoint}
              onEditTrip={editTrip}
            />
          )}
        </Stack>
      </Box>

      <Box
        component="section"
        aria-label="Map of the routes"
        sx={{ flex: 1, minWidth: 0, minHeight: 0 }}
      >
        <RouteMap
          plan={plan}
          selectedId={selectedId}
          active={active}
          onSelectRoute={selectRoute}
          onActivate={setActive}
        />
      </Box>
    </Box>
  )
}
