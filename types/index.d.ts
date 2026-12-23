// The values the plugin keeps while a session runs, and their shapes.

/** research: about the task you gave Claude. code: separate coding practice. */
export type Mode = 'research' | 'code'

/** How big the exercise is, decided by the expected wait. */
export type Size = 'short' | 'medium' | 'long' | 'defence'

/** What Claude was asked to do, as the small model judged it. */
export type Task = 'analysis' | 'build' | 'experiment' | 'debug' | 'routine' | 'other'

export type Kind =
  | 'practice'
  | 'concept'
  | 'design'
  | 'prediction'
  | 'diagnosis'
  | 'puzzle'
  | 'function'
  | 'component'
  | 'build'

/** unsettled: Claude's work does not answer the question. */
export type Verdict = 'solid' | 'partly' | 'missed' | 'unsettled'

export type Review = {
  verdict: Verdict
  feedback: string
  /** Copied word for word from Claude's work, or empty. */
  evidence: string
  /** A question worth taking to a supervisor, or empty. */
  followUp: string
}

/** One press of Run: the code, what it printed, and whether all went well. */
export type Run = { code: string; output: string; isOk: boolean }

export type Round = { question: string; answer: string }

/** Something the student asked after answering. The answer grows while it is written. */
export type Chat = { question: string; answer: string }

/**
 * ready: waiting for the student to open it. answering: the question is open.
 * thinking: a model call is running. waiting: answered, Claude still works.
 * reviewed: feedback is shown.
 */
export type Phase = 'ready' | 'answering' | 'thinking' | 'waiting' | 'reviewed'

export type Exercise = {
  id: string
  mode: Mode
  size: Size
  kind: Kind
  topic: string
  title: string
  minutes: number
  /** The question is still being written; it grows on screen. */
  isWriting: boolean
  /** The question open now; earlier ones are in `rounds`. */
  question: string
  starter: string
  reference: string
  /** Python asserts that Run tries on the student's code, or empty. */
  checks: string
  rounds: Round[]
  roundsTotal: number
  explanation: string
  isExplained: boolean
  phase: Phase
  /** The turn it belongs to; null when asked for with /dam now. */
  turnId: string | null
  isClaudeDone: boolean
  isLate: boolean
  /** The id of the missed item it repeats, or null. */
  repeatOf: string | null
  answerFile: string
  isRunning: boolean
  /** Packages the exercise needs that the student's Python lacks. */
  missing: string[]
  /** How many times the code was run. */
  runs: number
  run: Run | null
  /** An explanation or feedback while it is being written. */
  live: string
  chat: Chat[]
  isChatting: boolean
  review: Review | null
  /** What Claude's work added after the first feedback. */
  comparison: Review | null
  /** Claude's work has been used for the feedback. */
  /** Where the comparison with Claude's finished work stands. */
  comparing: 'not yet' | 'now' | 'done' | 'nothing'
  /** How many questions the student had asked when it arrived. */
  comparedAt: number
  /** Something changed while the panel was closed. */
  isNew: boolean
  /** The first question, before an explanation replaced it. */
  original: { question: string; starter: string; reference: string; checks: string }
  problem: string
}

declare module 'claude-code' {
  interface PluginState {
    'knowledge-dam': {
      exercise: Shaped<Exercise | null>
      upNext: Shaped<Exercise | null>
      /** Answered, but Claude is still working: kept while the student does something else. */
      parked: Shaped<Exercise | null>
      isOff: boolean
      isPaneOpen: boolean
      mode: Mode | null
      isCustom: boolean | null
    }
  }
}
