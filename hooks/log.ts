// The text of .knowledge-dam/log.md, the record a student can read before a meeting.

import type { Chat, Exercise, Review, Verdict } from '../types'
import { KIND_LABEL } from './sizing'

export const VERDICT_LABEL: Record<Verdict, string> = {
  solid: 'Solid',
  partly: 'Partly there',
  missed: 'Missed',
  unsettled: "Not settled by Claude's work",
}

export const LOG_HEADER = `# Knowledge Dam log

Your exercises in this project: what you answered, the feedback, and what to follow up.
Run /knowledge-dam:review for a summary before a supervisor meeting.
`

const two = (value: number): string => String(value).padStart(2, '0')

export const dayOf = (ms: number): string => {
  const date = new Date(ms)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

const fence = (body: string): string => {
  const longest = Math.max(2, ...[...body.matchAll(/`+/g)].map(run => run[0].length))
  const marks = '`'.repeat(longest + 1)
  return `${marks}\n${body}\n${marks}`
}

const reviewLines = (review: Review): string[] => [
  `**Feedback:** ${review.feedback}`,
  ...(review.evidence === '' ? [] : [`**From Claude's work:**\n\n${fence(review.evidence)}`]),
  ...(review.followUp === '' ? [] : [`**Ask your supervisor:** ${review.followUp}`]),
]

const chatLines = (chat: readonly Chat[]): string[] =>
  chat.map(one => `**You asked:** ${one.question}\n\n${one.answer}`)

export const logEntry = (exercise: Exercise, review: Review, now: number): string => {
  const facts = [
    `- Result: **${VERDICT_LABEL[review.verdict]}**`,
    `- Type: ${KIND_LABEL[exercise.kind]} (${exercise.mode} mode, about ${exercise.minutes} min)`,
    ...(exercise.mode === 'code' ? [`- Topic: ${exercise.topic}`] : []),
    ...(exercise.isExplained ? ['- Needed an explanation first'] : []),
    ...(exercise.isLate ? ['- Answered after Claude had finished'] : []),
    ...(exercise.repeatOf === null ? [] : ['- Came back from an earlier miss']),
  ]
  const before = exercise.isExplained ? [`**First question:** ${exercise.original.question}`] : []
  const rounds = exercise.rounds.flatMap((round, i) => {
    const mark = exercise.rounds.length > 1 ? ` ${i + 1}` : ''
    return [`**Question${mark}:** ${round.question}`, `**Your answer${mark}:**\n\n${fence(round.answer)}`]
  })
  return `\n## ${dayOf(now)}: ${exercise.title}\n\n${facts.join('\n')}\n\n${[...before, ...rounds, ...reviewLines(review), ...chatLines(exercise.chat.filter(one => one.answer !== ''))].join('\n\n')}\n`
}

/** A second note on an exercise already in the log. */
export const logNote = (heading: string, exercise: Exercise, review: Review): string =>
  `\n### ${heading}: ${exercise.title}\n\n- Result: **${VERDICT_LABEL[review.verdict]}**\n\n${reviewLines(review).join('\n\n')}\n`

/** A question asked after the feedback. `verdict` is given when the answer changed it. */
export const logChat = (exercise: Exercise, chat: Chat, verdict: Verdict | null): string => {
  const changed = verdict === null ? '' : `- Result: **${VERDICT_LABEL[verdict]}**\n\n`
  return `\n### Your question: ${exercise.title}\n\n${changed}${chatLines([chat]).join('')}\n`
}
