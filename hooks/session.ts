// What the plugin remembers, and small helpers that talk to Claude Code.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions } from 'claude-code'

import type { Exercise, Mode } from '../types'
import type { LibraryItem } from './library'
import { LOG_HEADER } from './log'
import { clip } from './prompts'
import type { Ask } from './prompts'
import { topicsFrom } from './sizing'
import { workOf } from './work'
import type { Turn } from './work'

export const PANE = 'knowledge-dam'
export const ANSWER_LINE = '# --- write your answer below this line ---'
export const FAST_MODEL = 'haiku'

// Values the panel draws from. Changing one redraws whatever read it.
const exercise = atom({ plugin: 'knowledge-dam', key: 'exercise' } as const, null, { shape: 'exercise-2' })
const upNext = atom({ plugin: 'knowledge-dam', key: 'upNext' } as const, null, { shape: 'exercise-2' })
const parked = atom({ plugin: 'knowledge-dam', key: 'parked' } as const, null, { shape: 'exercise-2' })
const isOff = atom({ plugin: 'knowledge-dam', key: 'isOff' } as const, false)
const isPaneOpen = atom({ plugin: 'knowledge-dam', key: 'isPaneOpen' } as const, false)
const chosenMode = atom({ plugin: 'knowledge-dam', key: 'mode' } as const, null)
const isCustom = atom({ plugin: 'knowledge-dam', key: 'isCustom' } as const, null)

export async function getExercise($: EngineInterface): Promise<Exercise | null> {
  return read($, exercise)
}
export async function setExercise($: EngineInterface, fn: (now: Exercise | null) => Exercise | null): Promise<void> {
  await update($, exercise, fn)
}
export async function getUpNext($: EngineInterface): Promise<Exercise | null> {
  return read($, upNext)
}
export async function setUpNext($: EngineInterface, fn: (now: Exercise | null) => Exercise | null): Promise<void> {
  await update($, upNext, fn)
}
export async function getParked($: EngineInterface): Promise<Exercise | null> {
  return read($, parked)
}
export async function setParked($: EngineInterface, fn: (now: Exercise | null) => Exercise | null): Promise<void> {
  await update($, parked, fn)
}
/** Whether Claude writes the coding exercises, instead of taking them from the library. */
export async function getCustom($: EngineInterface): Promise<boolean> {
  return (await read($, isCustom)) ?? settings.isCustom
}
export async function setCustom($: EngineInterface, value: boolean): Promise<void> {
  await update($, isCustom, () => value)
}
export async function getOff($: EngineInterface): Promise<boolean> {
  return read($, isOff)
}
export async function setOff($: EngineInterface, fn: (now: boolean) => boolean): Promise<void> {
  await update($, isOff, fn)
}
export async function getPaneOpen($: EngineInterface): Promise<boolean> {
  return read($, isPaneOpen)
}
export async function setPaneOpen($: EngineInterface, fn: (now: boolean) => boolean): Promise<void> {
  await update($, isPaneOpen, fn)
}
export async function getChosenMode($: EngineInterface): Promise<Mode | null> {
  return read($, chosenMode)
}
export async function setChosenMode($: EngineInterface, fn: (now: Mode | null) => Mode | null): Promise<void> {
  await update($, chosenMode, fn)
}

// Values nothing draws from. A reload of the plugin clears them.
export const memory = {
  /** The last few turns, newest last, with what Claude did in each. */
  turns: [] as Turn[],
  /** What the person just typed, until its turn starts. */
  typed: null as string | null,
  /** What is in the answer field, so a redraw does not lose it. */
  draft: '',
  hasWarned: false,
  /** What the student's Python has installed; null until asked. */
  packages: null as string[] | null,
  /** The library files read so far. */
  library: new Map<string, LibraryItem[]>(),
  /** A coding exercise is on its way, so a second press does nothing. */
  isFetching: false,
}

/** The choices made in the plugin settings (userConfig in plugin.json). */
export const settings = {
  mode: 'research' as Mode,
  level: 'comfortable',
  researchTopic: '',
  questionModel: 'sonnet',
  codeTopics: ['Python'],
  opensByItself: false,
  isCustom: false,
  isAnimated: true,
  /** The Python for running exercises; empty means find one. */
  python: '',
}

export const readSettings = (options: PluginOptions): void => {
  const setting = (key: string, fallback: string): string => {
    const value = options[key]
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
  }
  settings.mode = options.mode === 'code' ? 'code' : 'research'
  settings.level = setting('level', 'comfortable')
  settings.researchTopic = setting('research_topic', '')
  settings.questionModel = setting('question_model', 'sonnet')
  settings.codeTopics = topicsFrom(setting('code_topics', 'ML research, PyTorch, JAX, Python'))
  settings.opensByItself = options.open_panel === true
  settings.isCustom = options.custom_code_exercises === true
  settings.isAnimated = options.animated_beaver !== false
  settings.python = setting('python_path', '')
}

/** How often the screen follows a reply that is being written. */
const REDRAW_MS = 120

/**
 * Asks a model. With `onText` the reply is followed while it is written, and
 * `onText` can answer false to stop it.
 */
export async function ask(
  $: EngineInterface, model: string, request: Ask, onText?: (soFar: string) => Promise<boolean>,
): Promise<string> {
  const { thinks = false, ...rest } = request
  const call = { ...rest, model, thinking: thinks, effort: 'low', timeoutMs: 120_000 } as const
  const follow = async () => {
    const stream = $.model.stream(call)
    let soFar = ''
    let drawnAt = 0
    for await (const { text } of stream) {
      soFar += text
      const now = await $.clock.now()
      if (onText === undefined || now - drawnAt < REDRAW_MS) continue
      drawnAt = now
      if (!(await onText(soFar))) return 'stopped' as const
    }
    return stream.result
  }
  const reply = await (onText === undefined ? $.model.complete(call) : follow()).catch(() => null)
  if (reply === 'stopped') return ''
  if (reply !== null && reply.isAnswered) return reply.text
  if (!memory.hasWarned && model !== FAST_MODEL) {
    memory.hasWarned = true
    const why = reply === null ? 'the request was refused' : reply.reason
    $.ui.toast(`Knowledge Dam got no answer from "${model}" (${why}). Check the model in its settings if this keeps happening.`)
  }
  return ''
}

export async function change<T>($: EngineInterface, key: string, initial: T, fn: (value: T) => T): Promise<void> {
  for (let tries = 0; tries < 4; tries += 1) {
    const held = await $.store.get(key, { isVersioned: true })
    const { isSet } = await $.store.set(key, fn((held.value as T | undefined) ?? initial), { ifVersion: held.version })
    if (isSet) return
  }
}

export async function list<T>($: EngineInterface, key: string): Promise<T[]> {
  const value = await $.store.get(key)
  return Array.isArray(value) ? (value as T[]) : []
}

export async function modeNow($: EngineInterface): Promise<Mode> {
  return (await getChosenMode($)) ?? settings.mode
}

export async function folder($: EngineInterface): Promise<string> {
  return `${await $.session.root()}/.knowledge-dam`
}

/** Makes .knowledge-dam the first time, with a .gitignore that keeps it out of git. */
export async function prepareFolder($: EngineInterface): Promise<string> {
  const path = await folder($)
  if (!(await $.fs.exists(path))) await $.fs.write(`${path}/.gitignore`, '*\n')
  return path
}

export async function researchTopic($: EngineInterface): Promise<string> {
  const path = `${await folder($)}/topic.md`
  const own = (await $.fs.exists(path)) ? (await $.fs.read(path)).trim() : ''
  return own === '' ? settings.researchTopic : own
}

export async function appendLog($: EngineInterface, entry: string): Promise<void> {
  try {
    const path = `${await prepareFolder($)}/log.md`
    const before = (await $.fs.exists(path)) ? await $.fs.read(path) : LOG_HEADER
    await $.fs.write(path, before + entry)
  } catch {
    $.ui.toast('Knowledge Dam could not write to .knowledge-dam/log.md')
  }
}

export async function recentTalk($: EngineInterface): Promise<string> {
  const rows = await $.session.messages({ last: 8 })
  if (!Array.isArray(rows)) return ''
  return rows
    .filter(row => row.text.trim() !== '')
    .map(row => `${row.role}: ${clip(row.text, 1200)}`)
    .join('\n\n')
}

export const turnOf = (one: Exercise): Turn | undefined => memory.turns.find(turn => turn.id === one.turnId) ?? memory.turns.at(-1)

export async function workFor($: EngineInterface, one: Exercise): Promise<string> {
  const work = workOf(turnOf(one))
  return work === '' ? '' : await $.session.redact(work)
}

/** Names the answer field. A new name gives a fresh field. */
export const fieldKey = (one: Exercise): string =>
  `answer-${one.id}-${one.rounds.length}-${one.isExplained ? 'b' : 'a'}-${one.runs}`

/** Names the field for questions afterwards. */
export const askKey = (one: Exercise): string => `ask-${one.id}-${one.chat.length}`

/** Every question of the exercise has an answer. */
export const isAnswered = (one: Exercise): boolean =>
  one.phase === 'waiting' || one.phase === 'reviewed' || (one.phase === 'thinking' && one.rounds.length >= one.roundsTotal)

/**
 * Moves the keyboard to the field that is on screen now. Without this, what the
 * student types next could land in Claude's own prompt.
 */
export async function focusField($: EngineInterface, id: string): Promise<void> {
  const one = await getExercise($)
  if (one === null || one.id !== id || !(await getPaneOpen($))) return
  const key = isAnswered(one) ? askKey(one) : one.phase === 'answering' && !one.isWriting && one.answerFile === '' ? fieldKey(one) : 'hold'
  await $.ui.focus({ requestId: PANE, key }).catch(() => undefined)
}

const only = (id: string, fn: (one: Exercise) => Exercise) => (one: Exercise | null): Exercise | null =>
  one !== null && one.id === id ? fn(one) : one

/** Changes an exercise wherever it is: open, up next or parked. If it is gone, nothing happens. */
export async function edit($: EngineInterface, id: string, fn: (one: Exercise) => Exercise): Promise<void> {
  await setExercise($, only(id, fn))
  await setUpNext($, only(id, fn))
  await setParked($, only(id, fn))
}

export async function find($: EngineInterface, id: string): Promise<Exercise | null> {
  const all = [await getExercise($), await getUpNext($), await getParked($)]
  return all.find(one => one?.id === id) ?? null
}

/** Brings something in the panel into view. */
export async function reveal($: EngineInterface, key: string): Promise<void> {
  if (await getPaneOpen($)) await $.ui.scroll({ in: PANE, to: { key }, block: 'start' }).catch(() => undefined)
}

/** False where the panel has no room: a small terminal shows one only when the student asks. */
export async function showPane($: EngineInterface): Promise<boolean> {
  await setPaneOpen($, () => true)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Knowledge Dam', focus: true, rows: 40, columns: 64 })
  if (!isPlaced) await closePane($)
  return isPlaced
}

/** Without room the exercise stays ready, so the line above the prompt offers it. */
export async function openPane($: EngineInterface): Promise<void> {
  if (!(await showPane($))) return
  await setExercise($, one =>
    one === null ? one : { ...one, isNew: false, phase: one.phase === 'ready' ? 'answering' : one.phase })
}

export async function closePane($: EngineInterface): Promise<void> {
  await setPaneOpen($, () => false)
  await $.ui.close({ id: PANE })
}

/** The student's answer so far: from the answer file if there is one. */
export async function readAnswer($: EngineInterface, one: Exercise): Promise<string> {
  if (one.answerFile === '') return memory.draft
  const whole = await $.fs.read(one.answerFile).catch(() => '')
  return (whole.split(ANSWER_LINE)[1] ?? whole).replace(/^\n+/, '').trimEnd()
}
