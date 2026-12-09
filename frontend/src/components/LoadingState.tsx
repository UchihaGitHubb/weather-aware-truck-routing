import { Button, LinearProgress, Skeleton, Stack, Typography } from '@mui/material'
import { useEffect, useState } from 'react'

/** The real progress is unknown, so we explain the wait instead of inventing a percentage. */
const MESSAGES = [
  { after: 25, text: 'Still working. The free server may be waking up, which takes about a minute.' },
  { after: 10, text: 'This trip needs more searching than usual.' },
  { after: 0, text: 'A new trip usually takes 5 to 10 seconds.' },
]

export function LoadingState({ onCancel }: { onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <Stack spacing={2}>
      <div role="status">
        <Typography variant="h2">Finding routes and checking the weather</Typography>
        <Typography variant="body2" sx={{ mt: 0.25, color: 'text.secondary' }}>
          {MESSAGES.find(({ after }) => seconds >= after)?.text}
        </Typography>
      </div>
      <LinearProgress aria-label="Loading" />
      {[1, 2, 3].map((item) => (
        <Skeleton key={item} variant="rounded" height={150} />
      ))}
      <Button onClick={onCancel}>Cancel</Button>
    </Stack>
  )
}
