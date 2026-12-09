import { List, ListItemButton, Stack, Typography } from '@mui/material'
import { memo } from 'react'
import type { Checkpoint, PlannedRoute } from '../api'
import { formatLocalTime } from '../time'
import { Conditions } from './Conditions'
import { RiskTag } from './RiskTag'

interface Props {
  route: PlannedRoute
  activeIndex: number | null
  onSelect: (index: number) => void
}

export function CheckpointList({ route, activeIndex, onSelect }: Props) {
  return (
    <section>
      <Typography variant="h2">Checkpoints on Route {route.id}</Typography>
      <Typography variant="body2" sx={{ mt: 0.25, mb: 1.25, color: 'text.secondary' }}>
        Forecast at the arrival time, shown in local time
      </Typography>
      <List
        disablePadding
        sx={{
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          overflow: 'hidden',
        }}
      >
        {route.checkpoints.map((checkpoint, index) => (
          <CheckpointRow
            key={checkpoint.mile}
            checkpoint={checkpoint}
            index={index}
            isActive={index === activeIndex}
            onSelect={onSelect}
          />
        ))}
      </List>
    </section>
  )
}

interface RowProps {
  checkpoint: Checkpoint
  index: number
  isActive: boolean
  onSelect: (index: number) => void
}

// Memoized because a long trip has almost 300 rows and selecting one changes only two.
const CheckpointRow = memo(function CheckpointRow({
  checkpoint,
  index,
  isActive,
  onSelect,
}: RowProps) {
  return (
    <ListItemButton
      selected={isActive}
      divider
      onClick={() => onSelect(index)}
      sx={{
        display: 'block',
        px: 2,
        py: 1,
        '&:last-child': { borderBottom: 0 },
        '&.Mui-selected': { boxShadow: (theme) => `inset 4px 0 ${theme.palette.primary.main}` },
      }}
    >
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Mile {checkpoint.mile.toLocaleString('en-US')}
        </Typography>
        <Typography variant="body2" component="div">
          <RiskTag level={checkpoint.level} />
        </Typography>
      </Stack>
      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
        {formatLocalTime(checkpoint.eta, checkpoint)}
      </Typography>
      <Typography variant="caption" component="div">
        <Conditions checkpoint={checkpoint} />
      </Typography>
    </ListItemButton>
  )
})
