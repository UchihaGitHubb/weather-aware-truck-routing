import { Box } from '@mui/material'
import type { Checkpoint } from '../api'
import { RISK } from '../risk'

/** Wind, rain and snow. The ones that cause the risk stand out. */
export function Conditions({ checkpoint }: { checkpoint: Checkpoint }) {
  const { wind, rain, snow, level } = checkpoint
  const items = [
    { name: 'Wind', text: `${wind.mph} mph`, level: wind.level },
    { name: 'Rain', text: `${rain.in_per_hour} in/h`, level: rain.level },
    { name: 'Snow', text: `${snow.in_per_hour} in/h`, level: snow.level },
  ]
  return (
    <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5 }}>
      {items.map((item) => {
        const isCause = level !== 'low' && item.level === level
        return (
          <Box
            key={item.name}
            component="span"
            title={`${item.name} risk: ${RISK[item.level].label}`}
            sx={isCause ? { color: 'text.primary', fontWeight: 700 } : { color: 'text.secondary' }}
          >
            {item.name} {item.text}
          </Box>
        )
      })}
    </Box>
  )
}
