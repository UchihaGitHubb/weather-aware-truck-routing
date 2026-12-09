import { Alert, AlertTitle, Button, Stack, Typography } from '@mui/material'
import type { Plan } from '../api'
import { CheckpointList } from './CheckpointList'
import { RouteCard } from './RouteCard'

interface Props {
  plan: Plan
  selectedId: number
  activeCheckpoint: number | null
  onSelectRoute: (id: number) => void
  onSelectCheckpoint: (index: number) => void
  onEditTrip: () => void
}

export function Results({
  plan,
  selectedId,
  activeCheckpoint,
  onSelectRoute,
  onSelectCheckpoint,
  onEditTrip,
}: Props) {
  const selected = plan.routes.find((route) => route.id === selectedId) ?? plan.routes[0]

  return (
    <Stack spacing={2.5}>
      {plan.recommended_id === null ? (
        <Alert severity="error">
          <AlertTitle>Do not travel at this time</AlertTitle>
          {plan.reason}
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            onClick={onEditTrip}
            sx={{ display: 'block', mt: 1.25 }}
          >
            Change departure time
          </Button>
        </Alert>
      ) : (
        <Alert severity="success">
          <AlertTitle>Take Route {plan.recommended_id}</AlertTitle>
          {plan.reason}
        </Alert>
      )}
      {plan.routes.length < 3 && (
        <Alert severity="info">
          We did not find three different routes for this trip. The other options were too similar
          or much slower.
        </Alert>
      )}

      <Stack spacing={1.25}>
        {plan.routes.map((route) => (
          <RouteCard
            key={route.id}
            route={route}
            isRecommended={route.id === plan.recommended_id}
            isSelected={route.id === selected.id}
            onSelect={() => onSelectRoute(route.id)}
          />
        ))}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Driving time does not include stops or the driver&apos;s required breaks.
        </Typography>
      </Stack>

      <CheckpointList
        route={selected}
        activeIndex={activeCheckpoint}
        onSelect={onSelectCheckpoint}
      />
    </Stack>
  )
}
