import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import { Box, Button, Typography } from '@mui/material'
import type { TripRequest } from '../api'
import { formatLocalTime } from '../time'

export function TripSummary({ trip, onEdit }: { trip: TripRequest; onEdit: () => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="h2">
          {trip.origin.name} to {trip.destination.name}
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.25, color: 'text.secondary' }}>
          Leaves {formatLocalTime(trip.departure, trip.origin)}
          <br />
          {trip.cargo_lb.toLocaleString('en-US')} lb, weather every {trip.interval_miles} miles
        </Typography>
      </Box>
      <Button size="small" startIcon={<EditOutlinedIcon />} onClick={onEdit}>
        Edit
      </Button>
    </Box>
  )
}
