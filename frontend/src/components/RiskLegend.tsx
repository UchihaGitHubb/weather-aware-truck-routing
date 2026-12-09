import { Paper, Typography } from '@mui/material'
import { RISK_LEVELS } from '../risk'
import { mapPanelStyle } from './mapPanelStyle'
import { RiskTag } from './RiskTag'

export function RiskLegend() {
  return (
    <Paper sx={mapPanelStyle}>
      <Typography
        variant="caption"
        component="div"
        sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5 }}
      >
        <strong>Risk on arrival</strong>
        {RISK_LEVELS.map((level) => (
          <RiskTag key={level} level={level} />
        ))}
      </Typography>
    </Paper>
  )
}
