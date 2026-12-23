// Collects what Claude does during a turn, so an answer can be compared with it.

import type { Task } from '../types'

export type Turn = {
  id: string
  prompt: string
  isDone: boolean
  /** Seconds the small model estimated, before any correction. */
  estimate: number | null
  task: Task
  notes: string[]
  /** Claude's final message. */
  answer: string
}

const MAX_NOTE = 4000
const MAX_ALL = 60_000

export const newTurn = (id: string, prompt: string): Turn => ({
  id,
  prompt,
  isDone: false,
  estimate: null,
  task: 'other',
  notes: [],
  answer: '',
})

const cut = (body: string): string =>
  body.length <= MAX_NOTE ? body : `${body.slice(0, MAX_NOTE / 2)}\n[...]\n${body.slice(-MAX_NOTE / 2)}`

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

/** One line of the record for a tool call, or '' for calls that change nothing. */
export const noteFor = (tool: string, input: Readonly<Record<string, unknown>>, output: string): string => {
  const path = str(input.file_path) || str(input.notebook_path)
  if (path.includes('/.knowledge-dam/')) return ''
  switch (tool) {
    case 'Write':
      return `Wrote ${path}:\n${cut(str(input.content))}`
    case 'Edit':
      return `Changed ${path} to:\n${cut(str(input.new_string))}`
    case 'NotebookEdit':
      return `Changed a cell of ${path} to:\n${cut(str(input.new_source))}`
    case 'Bash':
      return `Ran: ${cut(str(input.command))}\nOutput:\n${cut(output)}`
    default:
      return ''
  }
}

export const addNote = (turn: Turn, note: string): void => {
  if (note === '') return
  turn.notes.push(note)
  let size = turn.notes.reduce((sum, one) => sum + one.length, 0)
  while (size > MAX_ALL && turn.notes.length > 1) size -= turn.notes.shift()?.length ?? 0
}

export const workOf = (turn: Turn | undefined): string =>
  turn === undefined
    ? ''
    : [...turn.notes, ...(turn.answer === '' ? [] : [`Final message:\n${turn.answer}`])].join('\n\n')
