// Deciding whether the wait deserves an exercise, and getting one: back from an
// earlier miss, out of the library, or written by a model.

import type { EngineInterface } from 'claude-code'

import type { Exercise, Kind, Mode, Size, Task } from '../types'
import { fileFor, parseLibrary, pick } from './library'
import { nextDue } from './missed'
import type { Missed } from './missed'
import * as prompts from './prompts'
import { installedPackages, missingPackages, safeChecks } from './running'
import {
  ask, change, edit, FAST_MODEL, find, focusField, getCustom, getExercise, getOff, getPaneOpen, list, memory, modeNow,
  openPane, recentTalk, researchTopic, setExercise, setParked, settings, setUpNext,
} from './session'
import { corrected, isCode, KIND_LABEL, kindFor, minutesFor, MINUTES, needsWork, roundsFor, sizeFor } from './sizing'
import type { Timing } from './sizing'
import type { Turn } from './work'

type Want = { mode: Mode; size: Size; task: Task; minutes: number; turn: Turn | undefined; kind?: Kind }
/** Puts an exercise on screen. Called as soon as there is something to read. */
type Show = (made: Exercise) => Promise<void>

/** Gets an exercise and shows it. False if there was nothing to ask, or no model answered. */
export async function make($: EngineInterface, want: Want, show: Show): Promise<boolean> {
  const { mode, turn } = want
  const now = await $.clock.now()
  const blank: Exercise = {
    id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
    mode, size: want.size, kind: 'concept', topic: '', title: '', minutes: want.minutes,
    isWriting: false, question: '', starter: '', reference: '', checks: '', rounds: [], roundsTotal: 1,
    explanation: '', isExplained: false, phase: 'ready',
    turnId: mode === 'research' && turn ? turn.id : null, isClaudeDone: turn === undefined || turn.isDone,
    isLate: false, repeatOf: null, answerFile: '', isRunning: false, missing: [], runs: 0, run: null,
    live: '', chat: [], isChatting: false, review: null, comparison: null, comparing: 'not yet', comparedAt: 0, isNew: true,
    original: { question: '', starter: '', reference: '', checks: '' }, problem: '',
  }

  // A short wait is a good moment for something missed before.
  const due = want.size === 'short' ? nextDue(await list<Missed>($, 'missed'), now, mode, await $.session.root()) : undefined
  if (due !== undefined) {
    const { kind, topic, title, question, starter, reference, checks } = due
    await show({
      ...blank, kind, topic, title, question, starter, reference, checks,
      turnId: null, repeatOf: due.id, original: { question, starter, reference, checks },
    })
    return true
  }

  const topics = mode === 'code' ? await topicsInTurn($) : []
  if (mode === 'code' && !(await getCustom($)) && (await fromLibrary($, want, topics, blank, show))) return true
  return write($, want, topics[0] ?? '', blank, show)
}

/** The topics in the settings, starting with the one whose turn it is. */
async function topicsInTurn($: EngineInterface): Promise<string[]> {
  const index = Number((await $.store.get('topicIndex')) ?? 0) % settings.codeTopics.length
  await change($, 'topicIndex', 0, n => n + 1)
  return [...settings.codeTopics.slice(index), ...settings.codeTopics.slice(0, index)]
}

async function fromLibrary(
  $: EngineInterface, want: Want, topics: readonly string[], blank: Exercise, show: Show,
): Promise<boolean> {
  // A topic of the student's own has no library file, so Claude writes that one.
  if (fileFor(topics[0] ?? '') === null) return false
  const items = []
  for (const topic of topics) {
    const file = fileFor(topic)
    if (file === null) continue
    if (!memory.library.has(file)) {
      const text = await $.fs.read(`${$.plugin.root}/library/${file}.md`).catch(() => '')
      memory.library.set(file, parseLibrary(text, file, topic))
    }
    items.push(...(memory.library.get(file) ?? []))
  }
  const kind = want.kind ?? kindFor('code', want.size, want.task, Math.random())
  const packages = isCode(kind) ? await installedPackages($) : null
  const found = pick(items, { kind, level: settings.level, topics, seen: await list<string>($, 'seen'), packages })
  if (found === undefined) return false
  await change<string[]>($, 'seen', [], all => [...all.filter(id => id !== found.id), found.id])
  const { topic, title, question, starter, reference, checks } = found
  await show({
    ...blank, kind, topic, title, question, starter, reference, checks, minutes: MINUTES[kind],
    missing: packages === null ? [] : missingPackages(starter, packages),
    roundsTotal: roundsFor('code', want.size), original: { question, starter, reference, checks },
  })
  return true
}

/** A model writes the exercise. The question appears while it is being written. */
async function write($: EngineInterface, want: Want, codeTopic: string, blank: Exercise, show: Show): Promise<boolean> {
  const { mode, turn } = want
  const { id } = blank
  const request = turn?.prompt ?? ''
  const recent = await recentTalk($)
  const field = await researchTopic($)
  const topic = mode === 'code' ? codeTopic : field
  if (mode === 'research' && request === '' && recent === '' && topic === '') return false

  const picked = want.kind ?? kindFor(mode, want.size, want.task, Math.random())
  // With no task to compare against, a concept question still works.
  const kind = needsWork(mode, picked) && turn === undefined ? 'concept' : picked
  const packages = isCode(kind) ? await installedPackages($) : null
  const early: Exercise = { ...blank, kind, topic, isWriting: true, roundsTotal: roundsFor(mode, want.size) }
  let isShown = false

  const reply = await ask($, settings.questionModel, prompts.exerciseAsk({
    mode, size: want.size, kind, topic, field, minutes: want.minutes, level: settings.level, request, recent,
    avoid: await list<string>($, 'titles'), packages,
  }), async soFar => {
    const { fields, done } = prompts.readPartial(soFar)
    if (!done.includes('title')) return true
    const { title = '', question = '' } = fields
    if (!isShown) {
      isShown = true
      await show({ ...early, title, question, isClaudeDone: turn === undefined || turn.isDone })
      return true
    }
    // Skipped meanwhile: stop, so it costs nothing more.
    if ((await find($, id)) === null) return false
    if (done.includes('starter')) await openField($, id, question, prompts.starterOf(fields.starter))
    else await edit($, id, now => ({ ...now, question }))
    return true
  })

  const drafted = prompts.readDraft(reply)
  if (drafted === null) {
    if (isShown) await dropUnfinished($, id)
    return false
  }
  await change<string[]>($, 'titles', [], all => [...all, `${KIND_LABEL[kind]}: ${drafted.title}`].slice(-25))
  const { title, question, starter, reference } = drafted
  const checks = isCode(kind) ? safeChecks(drafted.checks) : ''
  const missing = packages === null ? [] : missingPackages(`${starter}\n${reference}\n${checks}`, packages)
  const rest = { title, reference, checks, missing, original: { question, starter, reference, checks } }
  if (isShown) {
    await openField($, id, question, starter)
    await edit($, id, now => ({ ...now, ...rest }))
  } else {
    await show({ ...early, ...rest, isWriting: false, question, starter, isClaudeDone: turn === undefined || turn.isDone })
  }
  return true
}

/** The question is complete, so the student can start answering. */
async function openField($: EngineInterface, id: string, question: string, starter: string): Promise<void> {
  const one = await find($, id)
  if (one === null || !one.isWriting) return
  if ((await getExercise($))?.id === id) memory.draft = starter
  await edit($, id, now => ({ ...now, isWriting: false, question, starter }))
  await focusField($, id)
}

/** The model stopped halfway. A question that is complete can stay. */
async function dropUnfinished($: EngineInterface, id: string): Promise<void> {
  const gone = (one: Exercise | null) => (one !== null && one.id === id && one.isWriting ? null : one)
  await setExercise($, gone)
  await setUpNext($, gone)
}

/** Shows a new exercise, without pushing away one the student is busy with. */
export async function place($: EngineInterface, made: Exercise): Promise<void> {
  const current = await getExercise($)
  const isOpen = await getPaneOpen($)
  const isBusy = current !== null && current.phase !== 'ready' && (current.phase !== 'reviewed' || isOpen)
  if (isBusy) {
    await setUpNext($, () => made)
    return
  }
  memory.draft = made.starter
  await setExercise($, () => made)
  if (settings.opensByItself || isOpen) await openPane($)
}

/** Runs beside Claude's turn: estimate first, then maybe an exercise. */
export async function begin($: EngineInterface, turn: Turn): Promise<void> {
  if (await getOff($)) return
  // A session with no screen (claude -p) has nobody to ask.
  if ((await $.session.surfaces()).length === 0) return
  const found = prompts.readEstimate(
    await ask($, FAST_MODEL, prompts.estimateAsk(turn.prompt, await recentTalk($))))
  if (found === null || turn.isDone) return
  turn.estimate = found.seconds
  turn.task = found.task
  const seconds = corrected(found.seconds, await list<Timing>($, 'timings'))
  const size = sizeFor(seconds)
  if (size === null) return
  const mode = await modeNow($)
  await make($, { mode, size, task: found.task, minutes: minutesFor(seconds), turn }, async made => {
    if (!turn.isDone && !(await getOff($))) await place($, made)
  })
}

/** The student asked for one: /dam now, or the button. */
export async function makeNow($: EngineInterface, minutes: number): Promise<void> {
  const turn = memory.turns.at(-1)
  const mode = await modeNow($)
  const size = sizeFor(Math.max(60, minutes * 60)) ?? 'short'
  const isMade = await make($, { mode, size, task: turn?.task ?? 'other', minutes, turn }, async made => {
    await place($, made)
    if ((await getExercise($))?.id === made.id) await openPane($)
  })
  if (!isMade) $.ui.toast('There is nothing to ask about yet. Set your topic with /dam topic, or try /dam code.')
}

/** A quick coding exercise in between. One that waits for Claude is kept for later. */
export async function codingBreak($: EngineInterface): Promise<void> {
  if (memory.isFetching) return
  memory.isFetching = true
  try {
    const kind = Math.random() < 0.35 ? 'puzzle' : 'function'
    const isMade = await make($, { mode: 'code', size: 'short', task: 'other', minutes: MINUTES[kind], turn: undefined, kind }, async made => {
      const current = await getExercise($)
      if (current !== null && (current.phase === 'waiting' || current.phase === 'thinking')) await setParked($, () => current)
      memory.draft = made.starter
      await setExercise($, () => made)
      await openPane($)
    })
    if (!isMade) $.ui.toast('No coding exercise came back. Try again.')
  } finally {
    memory.isFetching = false
  }
}
