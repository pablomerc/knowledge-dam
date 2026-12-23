// Plays the film from strip.ts in a terminal. This file runs where the terminal
// is drawn, with its own clock, so the panel is not redrawn for every step.

import type { ClientModule } from 'claude-code'

import { linesOf } from './beaver'
import { FRAMES, pixelsAt, STILL, TICK } from './strip'

const Walker: ClientModule<null, number> = (_, surface) => {
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    surface.setState(0)
    surface.every(TICK, () => {
      if (surface.isWindowFocused && !surface.isMotionReduced) surface.setState(((surface.state ?? 0) + 1) % FRAMES.length)
    })
  }
  return (
    <Box flexDirection="column">
      {linesOf(pixelsAt(surface.isMotionReduced ? STILL : surface.state ?? 0)).map(line => (
        <Text>{line.map(run => <Text color={run.color} backgroundColor={run.backgroundColor}>{run.text}</Text>)}</Text>
      ))}
    </Box>
  )
}

export default Walker
