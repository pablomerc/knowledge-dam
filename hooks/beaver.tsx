// The mascot: an original pixel beaver, drawn from the letters below.
// Each letter is one pixel and one colour, and a dot is empty.

import type { ElementTable, RenderSurface } from 'claude-code'

export const COLORS: Record<string, string> = {
  D: '#6b4226', B: '#a9713f', L: '#e0b27a', // fur: dark, middle, light
  // Plain greys: a terminal with 256 colours turns very dark browns red.
  K: '#1c1c1c', N: '#303030', W: '#fffdf5', // eyes, nose, teeth
  T: '#8a6352', t: '#5a3b2e', //              tail
  O: '#d7af87', o: '#af875f', R: '#ffffd7', // log: top, bottom, cut end
}

const FULL = [
  '..DD......DD......',
  '.DBBDDDDDDBBD.....',
  '.DBBBBBBBBBBD.....',
  '..BBKBBBBKBB......',
  '.BBBKBNNBKBBB.....',
  '.BLLLLNNLLLLB.....',
  '.BLLLLWWLLLLB..tt.',
  '..BBLLWWLLBB..tTTt',
  '.BBDDBBBBDDBB.TtTt',
  'OOODDOOOODDOORtTtT',
  'oooooooooooooRTtT.',
  '..DD......DD......',
]

const FACE = [
  'D......D',
  'BBBBBBBB',
  'BKBBBBKB',
  'LLLNNLLL',
  'BLLWWLLB',
  '.BBWWBB.',
]

/** Eyes closed in a smile, for a right answer. */
const HAPPY = FULL.map((row, y) => (y === 3 ? '..BBBBBBBBBB......' : y === 4 ? '.BBKKBNNBKKBB.....' : row))

export type Pose = 'full' | 'happy' | 'face'

const POSES: Record<Pose, readonly string[]> = { full: FULL, happy: HAPPY, face: FACE }

export type Run = { text: string; color?: string; backgroundColor?: string }

/** Two rows of pixels per line of text: a half block colours the top and the bottom apart. */
export const linesOf = (pixels: readonly string[]): Run[][] => {
  const lines: Run[][] = []
  for (let y = 0; y < pixels.length; y += 2) {
    const line: Run[] = []
    const upper = pixels[y] ?? ''
    for (let x = 0; x < upper.length; x += 1) {
      const top = COLORS[upper[x] ?? '.']
      const bottom = COLORS[pixels[y + 1]?.[x] ?? '.']
      const run: Run =
        top === undefined
          ? bottom === undefined ? { text: ' ' } : { text: '▄', color: bottom }
          : bottom === undefined ? { text: '▀', color: top } : { text: '▀', color: top, backgroundColor: bottom }
      const last = line.at(-1)
      const isSame =
        last !== undefined && last.text[0] === run.text && last.color === run.color && last.backgroundColor === run.backgroundColor
      if (isSame) last.text += run.text
      else line.push(run)
    }
    lines.push(line)
  }
  return lines
}

export const svgOf = (pixels: readonly string[]): string => {
  const width = pixels[0]?.length ?? 0
  const squares = pixels.flatMap((row, y) =>
    [...row].flatMap((letter, x) =>
      COLORS[letter] === undefined ? [] : [`<rect x="${x}" y="${y}" width="1" height="1" fill="${COLORS[letter]}"/>`]))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${pixels.length}" width="${width}" height="${pixels.length}" shape-rendering="crispEdges">${squares.join('')}</svg>`
}

/** Text in a terminal, a small picture everywhere else. */
export const beaver = (ui: ElementTable, surface: RenderSurface, pose: Pose) => {
  const pixels = POSES[pose]
  const columns = pixels[0]?.length ?? 0
  // A terminal has no Svg to draw, though its table answers for the name.
  if (surface !== 'terminal' && 'Svg' in ui) {
    const size = pose === 'face' ? 5 : 6
    return <ui.Svg source={svgOf(pixels)} alt="A pixel beaver" width={columns * size} height={pixels.length * size} />
  }
  return (
    <ui.Box flexDirection="column" width={columns} flexShrink={0}>
      {linesOf(pixels).map(line => (
        <ui.Text>
          {line.map(run => <ui.Text color={run.color} backgroundColor={run.backgroundColor}>{run.text}</ui.Text>)}
        </ui.Text>
      ))}
    </ui.Box>
  )
}
