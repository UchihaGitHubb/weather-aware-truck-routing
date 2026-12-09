import { Box } from '@mui/material'
import { RISK, type RiskLevel } from '../risk'

/** A colored dot with the name of the level, so color is never the only signal. */
export function RiskTag({ level, text }: { level: RiskLevel; text?: string }) {
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap' }}
    >
      <Box
        component="span"
        sx={{
          width: 10,
          height: 10,
          flexShrink: 0,
          borderRadius: '50%',
          bgcolor: RISK[level].color,
        }}
      />
      {text ?? RISK[level].label}
    </Box>
  )
}
