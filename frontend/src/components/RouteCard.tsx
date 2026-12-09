import { Box, ButtonBase, Chip, Stack, Typography } from '@mui/material'
import type { PlannedRoute } from '../api'
import { RISK, RISK_LEVELS } from '../risk'
import { formatDuration, formatLocalTime } from '../time'
import { RiskTag } from './RiskTag'

interface Props {
  route: PlannedRoute
  isRecommended: boolean
  isSelected: boolean
  onSelect: () => void
}

export function RouteCard({ route, isRecommended, isSelected, onSelect }: Props) {
  const levels = RISK_LEVELS.filter((level) => route.miles_by_level[level] > 0)
  const destination = route.checkpoints[route.checkpoints.length - 1]

  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={isSelected}
      sx={{
        display: 'block',
        width: '100%',
        p: 2,
        textAlign: 'left',
        bgcolor: 'background.paper',
        borderRadius: 1,
        border: 1,
        borderColor: isSelected ? 'primary.main' : 'divider',
        boxShadow: isSelected ? (theme) => `0 0 0 1px ${theme.palette.primary.main}` : 'none',
        '&:hover': { borderColor: 'primary.main' },
        '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.light' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.25 }}>
        <Typography component="span" sx={{ fontWeight: 700 }}>
          Route {route.id}
        </Typography>
        {isRecommended && <Chip label="Recommended" color="primary" size="small" />}
        <Typography variant="body2" component="span" sx={{ ml: 'auto' }}>
          <RiskTag level={route.worst_level} text={`Worst: ${RISK[route.worst_level].label}`} />
        </Typography>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1, mb: 1.5 }}>
        <Figure label="Driving time" value={formatDuration(route.minutes)} />
        <Figure label="Distance" value={`${Math.round(route.miles).toLocaleString('en-US')} mi`} />
        <Figure label="Average risk" value={`${route.average_risk} of 5`} />
      </Box>

      <Box
        aria-hidden
        sx={{ display: 'flex', gap: '2px', height: 8, borderRadius: 1, overflow: 'hidden' }}
      >
        {levels.map((level) => (
          <Box
            key={level}
            sx={{
              flex: `${route.miles_by_level[level]} 0 0`,
              minWidth: 4,
              bgcolor: RISK[level].color,
            }}
          />
        ))}
      </Box>
      <Typography
        variant="caption"
        component="div"
        sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5, mt: 0.75 }}
      >
        {levels.map((level) => (
          <RiskTag
            key={level}
            level={level}
            text={`${RISK[level].label} ${route.miles_by_level[level].toLocaleString('en-US')} mi`}
          />
        ))}
      </Typography>

      <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
        Arrives {formatLocalTime(destination.eta, destination)}
      </Typography>
    </ButtonBase>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Stack component="span">
      <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" component="span" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Stack>
  )
}
