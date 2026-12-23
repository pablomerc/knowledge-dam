// The little film at the bottom of the panel: a tiny beaver carries three logs
// to its dam, one after the other. Letters are colours, as in beaver.tsx.

const WALK = [
  [
    '.......DBBB..',
    '.T....BBKBBN.',
    'TtT..BBBBLLL.',
    'tTtBBBBBBLW..',
    '.TtBBBBBBBB..',
    '....D.D.D.D..',
  ],
  [
    '.......DBBB..',
    'TT....BBKBBN.',
    'tTt..BBBBLLL.',
    'TtTBBBBBBLW..',
    '.tTBBBBBBBB..',
    '...D..D..D...',
  ],
] as const
const LOG = ['OOOOOOR', 'ooooooR']
/** Where each log of the dam lies: left edge, width, top. */
const DAM = [[40, 16, 4], [42, 12, 2], [44, 8, 0]] as const

export const WIDTH = 56
export const HEIGHT = 6
/** Milliseconds per frame. */
export const TICK = 120

export type Frame = { x: number; isLeft: boolean; step: 0 | 1; hasLog: boolean; logs: number }

const START = -19
const STOP = 21

const film = (): Frame[] => {
  const frames: Frame[] = []
  const add = (x: number, isLeft: boolean, hasLog: boolean, logs: number): void => {
    frames.push({ x, isLeft, step: (Math.floor(frames.length / 2) % 2) as 0 | 1, hasLog, logs })
  }
  for (let logs = 0; logs < DAM.length; logs += 1) {
    for (let x = START; x <= STOP; x += 1) add(x, false, true, logs)
    if (logs + 1 < DAM.length) for (let x = STOP; x >= START; x -= 1) add(x, true, false, logs + 1)
  }
  // The dam is finished: a little dance next to it.
  for (let i = 0; i < 24; i += 1) add(STOP, false, false, DAM.length)
  return frames
}

export const FRAMES: readonly Frame[] = film()
/** The finished dam, for people who prefer no motion. */
export const STILL = FRAMES.length - 1

const mirrored = (rows: readonly string[]): string[] => rows.map(row => [...row].reverse().join(''))
const damLog = (width: number): string[] => [`${'O'.repeat(width - 1)}R`, `${'o'.repeat(width - 1)}R`]

type Sprite = { rows: readonly string[]; x: number; y: number; isShown: (frame: Frame) => boolean; moves: boolean }

const SPRITES: readonly Sprite[] = [
  ...DAM.map(([x, width, y], i) => ({ rows: damLog(width), x, y, isShown: (f: Frame) => f.logs > i, moves: false })),
  ...([0, 1] as const).flatMap(step => [
    { rows: WALK[step], x: 0, y: 0, isShown: (f: Frame) => !f.isLeft && f.step === step, moves: true },
    { rows: mirrored(WALK[step]), x: 0, y: 0, isShown: (f: Frame) => f.isLeft && f.step === step, moves: true },
  ]),
  { rows: LOG, x: 12, y: 1, isShown: (f: Frame) => f.hasLog, moves: true },
]

/** One frame as rows of letters, for a terminal. */
export const pixelsAt = (index: number): string[] => {
  const frame = FRAMES[index % FRAMES.length] ?? { x: STOP, isLeft: false, step: 0, hasLog: false, logs: 3 }
  const grid = Array.from({ length: HEIGHT }, () => Array.from({ length: WIDTH }, () => '.'))
  for (const sprite of SPRITES) {
    if (!sprite.isShown(frame)) continue
    sprite.rows.forEach((row, dy) => [...row].forEach((letter, dx) => {
      const line = grid[sprite.y + dy]
      const x = sprite.x + dx + (sprite.moves ? frame.x : 0)
      if (letter !== '.' && line !== undefined && x >= 0 && x < WIDTH) line[x] = letter
    }))
  }
  return grid.map(line => line.join(''))
}

/** The whole film as one animated picture, for everywhere else. */
export const filmSvg = (colors: Record<string, string>, isMoving: boolean): string => {
  const time = `calcMode="discrete" dur="${(FRAMES.length * TICK) / 1000}s" repeatCount="indefinite"`
  const squares = (rows: readonly string[], x: number, y: number): string =>
    rows.flatMap((row, dy) =>
      [...row.matchAll(/([A-Za-z])\1*/g)].map(run =>
        `<rect x="${x + run.index}" y="${y + dy}" width="${run[0].length}" height="1" fill="${colors[run[0][0] ?? ''] ?? 'none'}"/>`)).join('')
  const still = SPRITES.filter(one => one.isShown(FRAMES[STILL] as Frame))
    .map(one => squares(one.rows, one.x + (one.moves ? STOP : 0), one.y)).join('')
  const moving = SPRITES.map(one => {
    const seen = `<animate attributeName="visibility" values="${FRAMES.map(f => (one.isShown(f) ? 'visible' : 'hidden')).join(';')}" ${time}/>`
    const place = one.moves
      ? `<animateTransform attributeName="transform" type="translate" values="${FRAMES.map(f => f.x).join(';')}" ${time}/>`
      : ''
    return `<g visibility="hidden">${seen}${place}${squares(one.rows, one.x, one.y)}</g>`
  }).join('')
  const body = isMoving
    ? `<style>@media (prefers-reduced-motion: reduce){.film{display:none}.still{display:inline}}</style><g class="still" display="none">${still}</g><g class="film">${moving}</g>`
    : still
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" shape-rendering="crispEdges">${body}</svg>`
}
