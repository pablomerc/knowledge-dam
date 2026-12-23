// Things you missed come back later, further apart each time you get them right.

import type { Kind, Mode } from '../types'

export type Missed = {
  id: string
  mode: Mode
  kind: Kind
  topic: string
  title: string
  question: string
  starter: string
  reference: string
  checks: string
  /** Research items only come back in the project they came from. */
  project: string
  /** Which wait in DAYS it is on. */
  stage: number
  dueAt: number
}

const DAY = 24 * 60 * 60 * 1000
const DAYS = [1, 3, 7, 14, 30] as const
const KEEP = 200

const dueAfter = (now: number, stage: number): number => now + (DAYS[stage] ?? 30) * DAY

export const nextDue = (
  list: readonly Missed[],
  now: number,
  mode: Mode,
  project: string,
): Missed | undefined =>
  list
    .filter(item => item.mode === mode && item.dueAt <= now)
    .filter(item => item.mode === 'code' || item.project === project)
    .sort((a, b) => a.dueAt - b.dueAt)[0]

export const withMissed = (
  list: readonly Missed[],
  item: Omit<Missed, 'stage' | 'dueAt'>,
  now: number,
): Missed[] =>
  [...list.filter(one => one.id !== item.id), { ...item, stage: 0, dueAt: dueAfter(now, 0) }].slice(-KEEP)

/** Got it right: wait longer, and drop it after the last wait. Missed: start over. */
export const afterRepeat = (
  list: readonly Missed[],
  id: string,
  isRight: boolean,
  now: number,
): Missed[] =>
  list.flatMap(item => {
    if (item.id !== id) return [item]
    const stage = isRight ? item.stage + 1 : 0
    return stage >= DAYS.length ? [] : [{ ...item, stage, dueAt: dueAfter(now, stage) }]
  })
