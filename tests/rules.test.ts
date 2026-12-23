import { describe, expect, test } from 'claude-code/testing'

import { logEntry } from '../hooks/log'
import { afterRepeat, nextDue, withMissed } from '../hooks/missed'
import type { Missed } from '../hooks/missed'
import { COLORS, linesOf, svgOf } from '../hooks/beaver'
import { fileFor, parseLibrary, pick } from '../hooks/library'
import { readEstimate, readPartial, readReview } from '../hooks/prompts'
import { missingPackages, safeChecks } from '../hooks/running'
import { corrected, kindFor, minutesFor, needsWork, roundsFor, sizeFor, topicsFrom } from '../hooks/sizing'
import { filmSvg, FRAMES, pixelsAt, WIDTH } from '../hooks/strip'

const DAY = 24 * 60 * 60 * 1000

describe('sizing', () => {
  test('the wait decides the size', () => {
    expect([30, 59, 60, 299, 300, 1199, 1200, 1799, 1800, 9999].map(sizeFor)).toEqual([
      null, null, 'short', 'short', 'medium', 'medium', 'long', 'long', 'defence', 'defence',
    ])
    expect(minutesFor(60)).toBe(1)
    expect(minutesFor(600)).toBe(8)
    expect(minutesFor(10_800)).toBe(30)
  })

  test('the task decides the kind, except for short waits', () => {
    expect(kindFor('research', 'short', 'analysis', 0)).toBe('practice')
    expect(kindFor('research', 'medium', 'analysis', 0)).toBe('concept')
    expect(kindFor('research', 'medium', 'build', 0)).toBe('design')
    expect(kindFor('research', 'long', 'experiment', 0)).toBe('prediction')
    expect(kindFor('research', 'medium', 'debug', 0)).toBe('diagnosis')
    expect(kindFor('code', 'short', 'debug', 0.1)).toBe('puzzle')
    expect(kindFor('code', 'short', 'debug', 0.9)).toBe('concept')
    expect(kindFor('code', 'medium', 'debug', 0)).toBe('function')
    expect(roundsFor('research', 'defence')).toBe(4)
    expect(needsWork('research', 'prediction')).toBe(true)
    expect(needsWork('research', 'concept')).toBe(false)
  })

  test('estimates learn from real times, after a few tasks', () => {
    const slow = { estimated: 100, actual: 200 }
    expect(corrected(100, [slow, slow])).toBe(100)
    expect(corrected(100, [slow, slow, slow, slow, slow])).toBe(200)
    const wild = { estimated: 1, actual: 1000 }
    expect(corrected(100, [wild, wild, wild, wild, wild])).toBe(400)
  })

  test('topics come from a comma-separated setting', () => {
    expect(topicsFrom(' PyTorch, JAX ,,')).toEqual(['PyTorch', 'JAX'])
    expect(topicsFrom('')).toEqual(['Python'])
  })
})

describe('missed items', () => {
  const item: Omit<Missed, 'stage' | 'dueAt'> = {
    id: 'a', mode: 'research', kind: 'concept', topic: '', title: 'MSE', question: 'q',
    starter: '', reference: 'r', checks: '', project: '/thesis',
  }

  test('come back after a day, in the same project', () => {
    const list = withMissed([], item, 0)
    expect(nextDue(list, DAY - 1, 'research', '/thesis')).toBeUndefined()
    expect(nextDue(list, DAY, 'research', '/other')).toBeUndefined()
    expect(nextDue(list, DAY, 'research', '/thesis')?.id).toBe('a')
  })

  test('wait longer each time, then go away', () => {
    let list = afterRepeat(withMissed([], item, 0), 'a', true, 0)
    expect(list[0]?.dueAt).toBe(3 * DAY)
    list = afterRepeat(list, 'a', false, 0)
    expect(list[0]?.dueAt).toBe(DAY)
    for (let i = 0; i < 5; i += 1) list = afterRepeat(list, 'a', true, 0)
    expect(list).toEqual([])
  })
})

describe('reading what the models say', () => {
  test('an estimate, also with words around it', () => {
    expect(readEstimate('Sure: {"seconds": 90, "kind": "debug"}')).toEqual({ seconds: 90, task: 'debug' })
    expect(readEstimate('{"seconds": 90, "kind": "??"}')).toEqual({ seconds: 90, task: 'other' })
    expect(readEstimate('about a minute')).toBeNull()
  })

  test('a quote that is not in the work is dropped', () => {
    const reply = (evidence: string) =>
      JSON.stringify({ evidence, verdict: 'solid', feedback: 'Yes.', follow_up: '' })
    const work = 'Wrote a.py:\nmse = np.mean(\n    (y - p) ** 2)'
    expect(readReview(reply('mse = np.mean( (y - p) ** 2)'), work)?.evidence).toBe('mse = np.mean( (y - p) ** 2)')
    expect(readReview(reply('accuracy was 99%'), work)?.evidence).toBe('')
    // Lines may be left out or lose their Markdown, but each one must be there.
    const report = '- **Baseline:** the median\n- something else\n- RMSE: 41.2'
    expect(readReview(reply('- Baseline: the median\n- RMSE: 41.2'), report)?.evidence).toBe('- Baseline: the median\n- RMSE: 41.2')
    expect(readReview(reply('- Baseline: the median\n- RMSE: 9.9'), report)?.evidence).toBe('')
    expect(readReview('not json', work)).toBeNull()
  })

  test('checks that reach outside the exercise are thrown away', () => {
    expect(safeChecks('assert mse([1], [1]) == 0')).toBe('assert mse([1], [1]) == 0')
    expect(safeChecks('import numpy as np\nassert f(np.ones(2)).shape == (2,)')).not.toBe('')
    for (const bad of ['import os', 'open("x")', '__import__("x")', 'import subprocess as s', 'eval("1")']) {
      expect(safeChecks(bad)).toBe('')
    }
  })
})

test('packages the exercise needs are compared with what is installed', () => {
  const code = 'import torch\nimport numpy as np\nfrom jax import grad\n# import scipy'
  expect(missingPackages(code, ['numpy'])).toEqual(['torch', 'jax'])
  expect(missingPackages('x = 1', [])).toEqual([])
})

test('the log keeps code fences whole', () => {
  const question = 'What does `f` do?'
  const entry = logEntry({
    id: 'x', mode: 'code', size: 'short', kind: 'puzzle', topic: 'Python', title: 'Lists', minutes: 3,
    question, starter: '', reference: '', checks: '', rounds: [{ question, answer: '```\nx\n```' }],
    roundsTotal: 1, explanation: '', isExplained: false, phase: 'reviewed', turnId: null, isClaudeDone: true,
    isLate: false, repeatOf: null, answerFile: '', isRunning: false, isWriting: false, live: '', chat: [], isChatting: false, missing: [], runs: 0, run: null, review: null, comparison: null,
    comparing: 'not yet', comparedAt: 0, isNew: false, original: { question, starter: '', reference: '', checks: '' }, problem: '',
  }, { verdict: 'partly', feedback: 'Close.', evidence: '', followUp: '' }, 0)
  expect(entry).toContain('````\n```\nx\n```\n````')
  expect(entry).toContain('Partly there')
})

test('the beaver keeps its shape as text and as a picture', () => {
  const lines = linesOf(['D.', '.B', 'BB', 'BB'])
  expect(lines.map(line => line.map(run => run.text).join(''))).toEqual(['▀▄', '▀▀'])
  expect(svgOf(['D.', '.B']).match(/<rect/g)?.length).toBe(2)
})

test('a reply can be read while it is being written', () => {
  const whole = JSON.stringify({ title: 'A "b"', question: 'Line 1\nx: "y"', starter: '' })
  expect(readPartial('{"tit')).toEqual({ fields: {}, done: [] })
  expect(readPartial(whole.slice(0, whole.indexOf('Line') + 6))).toEqual({
    fields: { title: 'A "b"', question: 'Line 1' }, done: ['title'],
  })
  expect(readPartial('{"title":"caf\\u00').fields).toEqual({ title: 'caf' })
  expect(readPartial(whole)).toEqual({
    fields: { title: 'A "b"', question: 'Line 1\nx: "y"', starter: '' }, done: ['title', 'question', 'starter'],
  })
  // However it is cut, reading never fails and never shows broken text.
  for (let i = 0; i <= whole.length; i += 1) expect('Line 1\nx: "y"').toContain(readPartial(whole.slice(0, i)).fields.question ?? '')
})

test('the library is read and the best next exercise is picked', () => {
  const file = (name: string, needs: string) => `# X

## ${name} one
function, comfortable

Question with \`code\`.

### Starter
\`\`\`python
${needs}def f():
\`\`\`

### Solution
\`\`\`python
def f(): pass
\`\`\`

### Answer
Because.

## ${name} two
function, advanced

Another.

### Answer
Yes.
`
  const torch = parseLibrary(file('T', 'import torch\n'), 'pytorch', 'PyTorch')
  const python = parseLibrary(file('P', ''), 'python', 'Python')
  expect(torch[0]).toMatchObject({
    id: 'pytorch: T one', kind: 'function', level: 'comfortable', title: 'T one', question: 'Question with `code`.',
    starter: 'import torch\ndef f():\n',
  })
  expect(torch[0]?.reference).toContain('Because.')
  const items = [...torch, ...python]
  const want = { kind: 'function' as const, level: 'comfortable', topics: ['PyTorch', 'Python'], seen: [] as string[], packages: ['torch'] }
  expect(pick(items, want)?.title).toBe('T one')
  expect(pick(items, { ...want, packages: [] })?.title).toBe('T two')
  expect(pick(items, { ...want, seen: ['pytorch: T one'] })?.title).toBe('T two')
  expect(pick(items, { ...want, seen: ['pytorch: T one', 'pytorch: T two'] })?.title).toBe('P one')
  expect(pick(items, { ...want, seen: items.map(one => one.id) })?.title).toBe('T one')
  expect(pick(items, { ...want, kind: 'puzzle' })).toBeUndefined()
  expect(['ML research concepts', 'PyTorch', 'jax', 'Python 3', 'Rust'].map(fileFor)).toEqual(['ml-research', 'pytorch', 'jax', 'python', null])
})

test('the little film keeps its shape and stays small', () => {
  for (let i = 0; i < FRAMES.length; i += 1) {
    expect(pixelsAt(i).map(row => row.length)).toEqual(Array(6).fill(WIDTH))
  }
  expect(pixelsAt(0).join('')).not.toContain('W')
  expect(FRAMES.at(-1)?.logs).toBe(3)
  const film = filmSvg(COLORS, true)
  expect(film.length).toBeLessThan(40_000)
  expect(filmSvg(COLORS, false)).not.toContain('<animate')
})
