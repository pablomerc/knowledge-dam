// Everything after the exercise is open: answers, explanations and feedback.

import type { EngineInterface } from 'claude-code'

import type { Exercise, Review } from '../types'
import { logChat, logEntry, logNote } from './log'
import { afterRepeat, withMissed } from './missed'
import type { Missed } from './missed'
import * as prompts from './prompts'
import {
  ANSWER_LINE, readAnswer,
  appendLog, ask, change, closePane, edit, find, focusField, getExercise, getPaneOpen, getParked, getUpNext, isAnswered, memory,
  prepareFolder, reveal, setExercise, setParked, settings, setUpNext, turnOf, workFor,
} from './session'
import { canRepeat, isCode, needsWork } from './sizing'
import type { Turn } from './work'

export async function remember($: EngineInterface, one: Exercise, review: Review, isReply: boolean): Promise<void> {
  if (one.kind !== undefined && !canRepeat(one.kind)) return
  const now = await $.clock.now()
  const project = await $.session.root()
  const isRight = review.verdict === 'solid' && !one.isExplained
  await change<Missed[]>($, 'missed', [], all => {
    if (one.repeatOf !== null) return isReply ? all : afterRepeat(all, one.repeatOf, isRight, now)
    if (isRight || review.verdict === 'unsettled') return all.filter(item => item.id !== one.id)
    const { id, mode, kind, topic, title, original } = one
    return withMissed(all, { id, mode, kind, topic, title, project, ...original }, now)
  })
}

/** Shows a text that is still being written. Answers false once the exercise is gone. */
async function showLive($: EngineInterface, id: string, live: string | undefined): Promise<boolean> {
  if (live === undefined) return true
  await edit($, id, now => ({ ...now, live }))
  return (await find($, id)) !== null
}

/** Gives feedback on the finished answer. */
export async function judge($: EngineInterface, id: string): Promise<void> {
  await edit($, id, one => ({ ...one, phase: 'thinking', problem: '', live: '' }))
  const one = await find($, id)
  if (one === null) return
  const usesWork = one.mode === 'research' && one.turnId !== null && one.isClaudeDone
  const work = usesWork ? await workFor($, one) : null
  const reply = await ask($, settings.questionModel, prompts.reviewAsk(one, work),
    soFar => showLive($, id, prompts.readPartial(soFar).fields.feedback))
  const review = prompts.readReview(reply, work)
  const isOpen = await getPaneOpen($)
  const isInFront = (await getExercise($))?.id === id
  if (review === null) {
    if (isInFront) memory.draft = one.rounds.at(-1)?.answer ?? ''
    await edit($, id, now => ({
      ...now, phase: 'answering', live: '', rounds: now.rounds.slice(0, -1),
      question: now.rounds.at(-1)?.question ?? now.question, problem: 'No feedback came back. Try again.', isNew: !isOpen,
    }))
    await focusField($, id)
    return
  }
  if (isInFront) memory.draft = ''
  await edit($, id, now => ({ ...now, phase: 'reviewed', live: '', review, comparing: usesWork ? 'done' : now.comparing, isNew: !isOpen }))
  const latest = (await find($, id)) ?? one
  await appendLog($, logEntry(latest, review, await $.clock.now()))
  await remember($, latest, review, false)
  if (isInFront) await reveal($, 'feedback')
  else $.ui.toast(`Feedback is ready: ${one.title}`)
  await compare($, id)
}

/** After instant feedback, adds what Claude's finished work shows. */
export async function compare($: EngineInterface, id: string): Promise<void> {
  const one = await find($, id)
  if (one === null || one.phase !== 'reviewed') return
  if (one.mode !== 'research' || one.turnId === null || !one.isClaudeDone || one.comparing !== 'not yet') return
  const work = await workFor($, one)
  await edit($, id, now => ({ ...now, comparing: work === '' ? 'nothing' : 'now' }))
  if (work === '') return
  const comparison = prompts.readReview(await ask($, settings.questionModel, prompts.reviewAsk(one, work)), work)
  // Only worth showing when Claude's work really has something to compare.
  if (comparison === null || comparison.verdict === 'unsettled' || comparison.evidence === '') {
    await edit($, id, now => ({ ...now, comparing: 'nothing' }))
    return
  }
  const isOpen = await getPaneOpen($)
  await edit($, id, now => ({ ...now, comparison, comparing: 'done', comparedAt: now.chat.length, isNew: !isOpen }))
  const shown = await getExercise($)
  if (shown?.id === id && !shown.isChatting) await reveal($, 'comparison')
  await appendLog($, logNote("Compared with Claude's work", one, comparison))
}

/** The student asks more about an exercise they answered, or disagrees with the feedback. */
export async function chat($: EngineInterface, message: string): Promise<void> {
  const one = await getExercise($)
  const question = message.trim()
  if (one === null || question === '' || !isAnswered(one)) return
  if (one.isChatting) {
    $.ui.toast('Claude is still answering. Ask again in a moment.')
    return
  }
  const { id } = one
  const at = one.chat.length
  const say = (answer: string) =>
    edit($, id, now => ({ ...now, chat: now.chat.map((entry, i) => (i === at ? { ...entry, answer } : entry)) }))
  await edit($, id, now => ({ ...now, isChatting: true, problem: '', chat: [...now.chat, { question, answer: '' }] }))
  await focusField($, id)
  await reveal($, `chat-${at}`)

  const asked = (await find($, id)) ?? one
  const work = one.mode === 'research' && one.turnId !== null ? await workFor($, one) : ''
  const found = prompts.readChat(await ask($, settings.questionModel, prompts.chatAsk(asked, work, question), async soFar => {
    const { answer } = prompts.readPartial(soFar).fields
    if (answer !== undefined) await say(answer)
    await reveal($, `chat-${at}`)
    return (await find($, id)) !== null
  }))
  if (found === null) {
    await edit($, id, now => ({ ...now, isChatting: false, chat: now.chat.slice(0, at), problem: 'No answer came back. Try again.' }))
    return
  }
  await say(found.answer)
  const latest = await find($, id)
  const review = latest?.review ?? null
  const verdict = review !== null && found.verdict !== null && found.verdict !== review.verdict ? found.verdict : null
  await edit($, id, now => ({
    ...now, isChatting: false, review: now.review !== null && verdict !== null ? { ...now.review, verdict } : now.review,
  }))
  // Before the feedback there is no log entry yet; that entry will include this.
  if (latest === null || review === null) return
  await appendLog($, logChat(latest, { question, answer: found.answer }, verdict))
  if (verdict !== null) await remember($, latest, { ...review, verdict }, true)
}

export async function nextQuestion($: EngineInterface, id: string): Promise<void> {
  const one = await find($, id)
  if (one === null) return
  const reply = await ask($, settings.questionModel, prompts.nextQuestionAsk(one, turnOf(one)?.prompt ?? '', await workFor($, one)),
    soFar => showLive($, id, prompts.readPartial(soFar).fields.question))
  const found = prompts.readNextQuestion(reply)
  if (found === null) {
    // No further question came, so finish with the ones already answered.
    await edit($, id, now => ({ ...now, live: '', roundsTotal: now.rounds.length }))
    await finish($, id)
    return
  }
  await edit($, id, now => ({
    ...now, phase: 'answering', live: '', question: found.question, starter: '', checks: '', run: null, explanation: '',
    reference: `${now.reference}\n\n${found.reference}`,
  }))
  await focusField($, id)
}

export async function finish($: EngineInterface, id: string): Promise<void> {
  await edit($, id, one => ({
    ...one, phase: needsWork(one.mode, one.kind) && !one.isClaudeDone ? 'waiting' : 'thinking',
  }))
  if ((await find($, id))?.phase === 'thinking') await judge($, id)
}

export async function submit($: EngineInterface, answer: string): Promise<void> {
  const one = await getExercise($)
  if (one === null || one.phase !== 'answering' || one.isWriting || answer.trim() === '') return
  memory.draft = ''
  await edit($, one.id, now => ({
    ...now, phase: 'thinking', problem: '', live: '', answerFile: '',
    rounds: [...now.rounds, { question: now.question, answer: answer.trim() }],
    isLate: now.isLate || (now.turnId !== null && now.isClaudeDone && now.rounds.length === 0),
  }))
  await focusField($, one.id)
  if (one.rounds.length + 1 < one.roundsTotal) await nextQuestion($, one.id)
  else await finish($, one.id)
}

export async function explain($: EngineInterface): Promise<void> {
  const one = await getExercise($)
  if (one === null || one.phase !== 'answering' || one.isWriting) return
  await edit($, one.id, now => ({ ...now, phase: 'thinking', problem: '', live: '' }))
  await focusField($, one.id)
  const found = prompts.readExplanation(await ask($, settings.questionModel, prompts.explainAsk(one, settings.level),
    soFar => showLive($, one.id, prompts.readPartial(soFar).fields.explanation)))
  if (found === null) {
    await edit($, one.id, now => ({ ...now, phase: 'answering', live: '', problem: 'No explanation came back. Try again.' }))
    await focusField($, one.id)
    return
  }
  memory.draft = ''
  await edit($, one.id, now => ({
    ...now, phase: 'answering', live: '', isExplained: true, explanation: found.explanation,
    question: found.check, starter: '', checks: '', run: null, answerFile: '', reference: `${now.reference}\n\n${found.reference}`,
  }))
  await focusField($, one.id)
}

/** Longer code is nicer in the editor: write a file, then read it back. */
export async function answerInFile($: EngineInterface): Promise<void> {
  const one = await getExercise($)
  if (one === null || one.phase !== 'answering') return
  const isPython = isCode(one.kind) || one.kind === 'puzzle'
  const path = `${await prepareFolder($)}/answers/${one.id}-${one.rounds.length + 1}${one.isExplained ? 'b' : ''}.${isPython ? 'py' : 'md'}`
  if (!(await $.fs.exists(path))) {
    const question = one.question.split('\n').map(line => `${isPython ? '#' : '>'} ${line}`.trimEnd()).join('\n')
    await $.fs.write(path, `${question}\n\n${ANSWER_LINE}\n\n${(memory.draft || one.starter).trimEnd()}\n`)
  }
  await edit($, one.id, now => ({ ...now, answerFile: path, problem: '' }))
}

/** Hands in what is in the field, or in the answer file. */
export async function handIn($: EngineInterface): Promise<void> {
  const one = await getExercise($)
  if (one === null) return
  const answer = await readAnswer($, one)
  if (answer.trim() === '' || answer.trim() === one.starter.trim()) {
    const problem = one.answerFile === '' ? 'Write an answer first.' : 'The file has no answer yet. Write it and save the file first.'
    await edit($, one.id, now => ({ ...now, problem }))
    return
  }
  await submit($, answer)
}

/** Clears the exercise and moves on: back to a parked one, else to the next one, else close. */
export async function moveOn($: EngineInterface): Promise<void> {
  const waiting = await getParked($)
  const next = waiting ?? (await getUpNext($))
  if (waiting !== null) await setParked($, () => null)
  else await setUpNext($, () => null)
  memory.draft = next?.starter ?? ''
  await setExercise($, () => (next === null ? null : { ...next, phase: next.phase === 'ready' ? 'answering' : next.phase, isNew: false }))
  if (next === null) await closePane($)
}

/** Claude finished: compare what was waiting for it. */
export async function afterTurn($: EngineInterface, turn: Turn): Promise<void> {
  const all = [await getExercise($), await getUpNext($), await getParked($)]
  for (const one of all) {
    if (one === null || one.turnId !== turn.id) continue
    await edit($, one.id, now => ({ ...now, isClaudeDone: true }))
    if (one.phase === 'waiting') await judge($, one.id)
    else await compare($, one.id)
  }
}
