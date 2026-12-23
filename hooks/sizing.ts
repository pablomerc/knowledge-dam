// Pure rules: how long is the wait, and which exercise fits it.
// Nothing here talks to Claude Code, so it is easy to read and to test.

import type { Exercise, Kind, Mode, Size, Task } from '../types'

/** One finished task: what was estimated and how long it really took. */
export type Timing = { estimated: number; actual: number }

const MIN_TIMINGS = 5
const KEEP_TIMINGS = 40

/** Under a minute there is no exercise. */
export const sizeFor = (seconds: number): Size | null => {
  if (seconds < 60) return null
  if (seconds < 5 * 60) return 'short'
  if (seconds < 20 * 60) return 'medium'
  if (seconds < 30 * 60) return 'long'
  return 'defence'
}

/** Minutes the exercise should take: a bit less than the wait, 30 at most. */
export const minutesFor = (seconds: number): number =>
  Math.min(30, Math.max(1, Math.round((seconds * 0.75) / 60)))

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle] ?? 1
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? upper) + upper) / 2
}

/** Corrects an estimate by how far off the earlier ones were. */
export const corrected = (seconds: number, history: readonly Timing[]): number => {
  const ratios = history.filter(t => t.estimated > 0 && t.actual > 0).map(t => t.actual / t.estimated)
  if (ratios.length < MIN_TIMINGS) return seconds
  return seconds * Math.min(4, Math.max(0.25, median(ratios)))
}

export const withTiming = (history: readonly Timing[], timing: Timing): Timing[] =>
  [...history, timing].slice(-KEEP_TIMINGS)

const KIND_FOR_TASK: Record<Task, Kind> = {
  analysis: 'concept',
  build: 'design',
  experiment: 'prediction',
  debug: 'diagnosis',
  routine: 'practice',
  other: 'concept',
}

/** `pick` is a number from 0 up to 1 that chooses between equal options. */
export const kindFor = (mode: Mode, size: Size, task: Task, pick: number): Kind => {
  if (mode === 'code') {
    if (size === 'short') return pick < 0.65 ? 'puzzle' : 'concept'
    if (size === 'medium') return 'function'
    if (size === 'long') return 'component'
    return 'build'
  }
  return size === 'short' ? 'practice' : KIND_FOR_TASK[task]
}

/** How many questions the exercise has. */
export const roundsFor = (mode: Mode, size: Size): number => {
  if (size === 'defence') return mode === 'research' ? 4 : 2
  if (size === 'long') return mode === 'research' ? 2 : 1
  return 1
}

/** These can only be judged against what Claude ends up doing. */
export const needsWork = (mode: Mode, kind: Kind): boolean =>
  mode === 'research' && (kind === 'design' || kind === 'prediction' || kind === 'diagnosis')

/** Kinds that make sense to ask again on another day. */
export const canRepeat = (kind: Kind): boolean =>
  kind === 'practice' || kind === 'concept' || kind === 'puzzle' || kind === 'function'

export const isCode = (kind: Kind): boolean =>
  kind === 'practice' || kind === 'function' || kind === 'component' || kind === 'build'

/** Whether the open question gets a Run button: code, and not a follow-up question. */
export const isConsole = (one: Exercise): boolean =>
  isCode(one.kind) && !one.isExplained && one.rounds.length === 0

/** Roughly how long the exercises in the library take. */
export const MINUTES: Record<Kind, number> = {
  puzzle: 2, concept: 3, practice: 3, function: 5, design: 10, prediction: 5, diagnosis: 10, component: 20, build: 30,
}

export const KIND_LABEL: Record<Kind, string> = {
  practice: 'Code practice',
  concept: 'Concept',
  design: 'Design decision',
  prediction: 'Prediction',
  diagnosis: 'Diagnosis',
  puzzle: 'Puzzle',
  function: 'Small function',
  component: 'Component',
  build: 'Mini build',
}

export const topicsFrom = (text: string): string[] => {
  const topics = text.split(',').map(topic => topic.trim()).filter(topic => topic !== '')
  return topics.length > 0 ? topics : ['Python']
}
