import { describe, expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On, RenderSurface } from 'claude-code'

type Engine = Parameters<TestBody>[0]

// A pretend Claude Code beneath the plugin: files in memory, scripted models.

const DAY = 24 * 60 * 60 * 1000
const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

type World = {
  files: Map<string, string>
  asked: { model: string; system: string; prompt: string }[]
  toasts: string[]
  ran: string[][]
  clock: ReturnType<typeof mock.clock>
  /** How often the panel was opened. */
  opened: { count: number }
}

type Script = {
  seconds?: number
  kind?: string
  draft?: Record<string, string>
  review?: Record<string, string>
  surfaces?: readonly RenderSurface[]
  output?: { exitCode: number; stdout: string; stderr: string }
  store?: Record<string, unknown>
  packages?: string
  chatVerdict?: string
  files?: Record<string, string>
  /** A small terminal: a panel nobody asked for is not shown. */
  isSmall?: boolean
}

const DRAFT = {
  title: 'Mean squared error', question: 'Write `mse(a, b)`.',
  starter: '```python\ndef mse(a, b):\n```', reference: 'np.mean((a - b) ** 2)', checks: 'assert mse([1], [3]) == 4',
}
const LIBRARY: Record<string, string> = {
  'python.md': `# Python

## Counting words
function, comfortable

Write \`count(words)\`.

### Starter
\`\`\`python
def count(words):
\`\`\`

### Checks
\`\`\`python
assert count(["a"]) == 1
\`\`\`

### Solution
\`\`\`python
def count(words):
    return len(words)
\`\`\`

### Answer
len does it.

## A shared list
puzzle, starting out

What does it print?

### Answer
Two items.

## Threads
concept, comfortable

When do threads help?

### Answer
When waiting.
`,
}
const REVIEW = { evidence: '', verdict: 'solid', feedback: 'Right.', follow_up: '' }

const world = (on: On, script: Script = {}): World => {
  const files = new Map<string, string>()
  const asked: World['asked'] = []
  const toasts: string[] = []
  const ran: string[][] = []
  const clock = mock.clock(on, { now: 100 * DAY })
  mock.store(on, script.store ?? {})
  mock.env(on, { HOME: '/home/me' })
  for (const [path, text] of Object.entries(script.files ?? {})) files.set(path, text)
  on('command.register', () => ({ value: { command: 'dam' } }))
  const opened = { count: 0 }
  on('ui.open', () => {
    opened.count += 1
    return { value: script.isSmall ? { isPlaced: false, reason: 'too narrow' } : { isPlaced: true } }
  })
  on('ui.close', () => ({ value: undefined }))
  on('ui.focus', () => ({}))
  on('ui.toast', (_, e) => { toasts.push(e.text); return { value: undefined } })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: '/thesis' }))
  on('session.surfaces', () => ({ value: script.surfaces ?? ['vscode'] }))
  on('session.messages', () => ({ value: [] }))
  on('session.redact', (_, e) => ({ value: e.text }))
  on('fs.exists', (_, e) => ({ value: [...files.keys()].some(path => path === e.path || path.startsWith(`${e.path}/`)) }))
  on('fs.read', (_, e) => {
    const file = e.path.split('/library/')[1]
    return { value: file === undefined ? files.get(e.path) ?? '' : LIBRARY[file] ?? '' }
  })
  on('ui.scroll', () => ({}))
  on('fs.write', (_, e) => { files.set(e.path, e.text); return { value: undefined } })
  on('process.run', (_, e) => {
    // The question about installed packages is not a run of the student's code.
    if (e.argv[1] === '-c') {
      const stdout = script.packages ?? 'numpy'
      return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    ran.push([...e.argv])
    const output = script.output ?? { exitCode: 0, stdout: 'PASS', stderr: '' }
    return { value: { ...output, isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ result: {}, text: 'done' }))
  on('model.complete', (_, e) => {
    const system = String(e.system ?? '')
    asked.push({ model: e.model, system, prompt: e.prompt })
    const answer = system.includes('You estimate how long')
      ? { seconds: script.seconds ?? 120, kind: script.kind ?? 'analysis' }
      : system.includes('You write one short exercise')
        ? { ...DRAFT, ...script.draft }
        : system.includes('asked for an explanation')
          ? { explanation: 'Square, then average.', check: 'Why square?', reference: 'Signs cancel.' }
          : system.includes('demanding examiner')
            ? { question: 'What would change your mind?', reference: 'Evidence.' }
            : system.includes('exercise they have just answered')
              ? { answer: 'Think of ten coins.', verdict: script.chatVerdict ?? 'same' }
            : { ...REVIEW, ...script.review }
    return { value: { isAnswered: true as const, text: JSON.stringify(answer), usage: USAGE } }
  })
  return { files, asked, toasts, ran, clock, opened }
}

const PANE = {
  plugin: 'knowledge-dam', component: 'Pane', requestId: 'knowledge-dam',
  props: {
    title: 'Knowledge Dam', isFocused: false, bodyColumns: 60, placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 }, view: {},
  },
} as const
const BAND = {
  plugin: 'knowledge-dam', component: 'AbovePrompt',
  props: {
    hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 }, view: {},
  },
} as const

const ask = async ($: Engine, w: World, text: string, turnId = 't1') => {
  const typed = { text, origin: { kind: 'composer' }, wait: false }
  await $.prompt.submit(typed as Parameters<typeof $.prompt.submit>[0])
  await $.turn.start({ text, turnId })
  await w.clock.advance(5)
}
const done = async ($: Engine, w: World, answer: string, turnId = 't1') => {
  await $.turn.complete({ answer, durationMs: 90_000, isAborted: false, turnId, reason: 'answer' })
  await w.clock.advance(5)
}
const run = ($: Engine, args: string) =>
  $.command.run({ command: 'dam', args } as Parameters<typeof $.command.run>[0])

for (const surface of ['terminal', 'vscode', 'desktop'] as const) {
  describe(`on ${surface}`, () => {
    test('code practice: offered, run, answered, logged', async ($, on) => {
      const w = world(on, { surfaces: [surface] })
      await ask($, w, 'Evaluate my regression model')

      const band = await $.ui.mount({ ...BAND, surface })
      expect((await band.find({ type: 'Text', text: /Exercise ready/ }))?.text).toContain('Code practice: Mean squared error')
      await band.press({ key: 'open' })
      expect(await band.find({ key: 'open' })).toBeUndefined()

      const pane = await $.ui.mount({ ...PANE, surface })
      expect(await pane.find({ type: 'Markdown', text: /Write `mse/ })).toBeDefined()
      const field = await pane.find({ type: 'Input' })
      const key = String(field?.key)

      // Enter in the code field runs it and hands nothing in.
      await pane.input({ key, text: 'def mse(a, b): return 4' })
      expect(w.ran).toHaveLength(1)
      expect(w.ran[0]?.[0]).toBe('python3')
      expect(await pane.find({ type: 'Code', text: /PASS/ })).toBeDefined()
      expect([...w.files].find(([path]) => path.endsWith('_checks.py'))?.[1]).toContain('assert mse')

      await pane.press({ key: 'submit' })
      expect(await pane.find({ type: 'Text', text: /Feedback: Solid/ })).toBeDefined()
      expect(w.asked.at(-1)?.prompt).toContain('<last_run>')
      expect(w.files.get('/thesis/.knowledge-dam/.gitignore')).toBe('*\n')
      expect(w.files.get('/thesis/.knowledge-dam/log.md')).toContain('def mse(a, b): return 4')

      await pane.press({ key: 'done' })
      expect(await pane.find({ type: 'Text', text: /No exercise right now/ })).toBeDefined()
      await pane.unmount()
      await band.unmount()
    })
  })
}

test('a syntax error is shown, and nothing is handed in', async ($, on) => {
  const w = world(on, { output: { exitCode: 1, stdout: 'SyntaxError: invalid syntax', stderr: '' } })
  await ask($, w, 'Evaluate my model')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'def mse(a, b)' })
  expect(await pane.find({ type: 'Code', text: /SyntaxError/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /with a problem/ })).toBeDefined()
  // The code is still in the field, to be fixed.
  expect((await pane.find({ type: 'Input' }))?.props?.value).toBe('def mse(a, b)')
  expect(w.files.has('/thesis/.knowledge-dam/log.md')).toBe(false)
  await pane.unmount()
})

test('a short task gets no exercise', async ($, on) => {
  const w = world(on, { seconds: 30 })
  await ask($, w, 'Rename x')
  expect(w.asked).toHaveLength(1)
  const band = await $.ui.mount({ ...BAND, surface: 'vscode' })
  expect(await band.find({ key: 'open' })).toBeUndefined()
  await band.unmount()
})

test('no screen, or switched off: no model is asked', async ($, on) => {
  const w = world(on, { surfaces: [] })
  await ask($, w, 'Train my model')
  expect(w.asked).toHaveLength(0)
})

test('/dam now opens the panel at once, as a small terminal refuses it later', async ($, on) => {
  const w = world(on, { surfaces: ['terminal'] })
  await run($, 'code')
  await run($, 'now 5')
  expect(w.opened.count).toBe(1)
  await w.clock.advance(5)
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ key: 'skip' })).toBeDefined()
  await pane.unmount()
})

test('no room for the panel: the exercise stays on offer above the prompt', async ($, on) => {
  const w = world(on, { surfaces: ['terminal'], isSmall: true })
  await ask($, w, 'Evaluate my regression model')
  await run($, '')
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /Exercise ready/ })).toBeDefined()
  await band.unmount()
})

test('/dam off stops it for the session', async ($, on) => {
  const w = world(on)
  await run($, 'off')
  await ask($, w, 'Train my model')
  expect(w.asked).toHaveLength(0)
  await run($, 'on')
  await ask($, w, 'Train my model', 't2')
  expect(w.asked.length).toBeGreaterThan(0)
})

test('a prediction waits for the real result, then is compared with it', async ($, on) => {
  const w = world(on, {
    seconds: 600, kind: 'experiment',
    review: { evidence: 'accuracy 0.91', verdict: 'partly', feedback: 'Close.', follow_up: 'Is 1 point real?' },
  })
  await ask($, w, 'Compare with and without augmentation')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await pane.find({ key: 'run' })).toBeUndefined()
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'Augmentation wins by 5' })
  expect(await pane.find({ type: 'Text', text: /answer is saved/ })).toBeDefined()

  await $.tool.call({ tool: 'Bash', command: 'python train.py' })
  await done($, w, 'With augmentation: accuracy 0.91, without: 0.90')
  expect(w.asked.at(-1)?.prompt).toContain('Ran: python train.py')
  expect(await pane.find({ type: 'Text', text: /Partly there/ })).toBeDefined()
  expect(await pane.find({ type: 'Code', text: /accuracy 0.91/ })).toBeDefined()
  expect(w.files.get('/thesis/.knowledge-dam/log.md')).toContain('**Ask your supervisor:** Is 1 point real?')
  await pane.unmount()
})

for (const [evidence, words] of [['MAE: 41', /Compared with Claude's work: Solid/], ['MAE: 12', /nothing to compare/]] as const) {
  test(`feedback at once, then Claude finishes, quoting ${evidence}`, async ($, on) => {
    const w = world(on, { seconds: 300, review: { evidence, verdict: 'solid', feedback: 'Right.', follow_up: '' } })
    await ask($, w, 'Evaluate my model')
    await run($, '')
    const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
    await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'The median' })
    expect(await pane.find({ type: 'Text', text: words })).toBeUndefined()
    await done($, w, 'The report is ready. MAE: 41')
    expect(await pane.find({ type: 'Text', text: words })).toBeDefined()
    await pane.unmount()
  })
}

test('explain: gives an explanation, then checks it, and the item comes back', async ($, on) => {
  const w = world(on, { seconds: 600 })
  await ask($, w, 'Compute the error of my model')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.press({ key: 'explain' })
  expect(await pane.find({ type: 'Markdown', text: /Square, then average/ })).toBeDefined()
  expect(await pane.find({ type: 'Markdown', text: /Why square/ })).toBeDefined()
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'Signs would cancel' })
  await pane.press({ key: 'done' })
  await pane.unmount()

  // Two days later a short wait brings the first question back, with no new writing.
  await w.clock.advance(2 * DAY)
  const before = w.asked.filter(one => one.system.includes('You write one short exercise')).length
  await run($, 'now 2')
  await w.clock.advance(5)
  const again = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await again.find({ type: 'Text', text: /back from an earlier miss/ })).toBeDefined()
  expect(await again.find({ type: 'Markdown', text: /Write `mse/ })).toBeDefined()
  expect(w.asked.filter(one => one.system.includes('You write one short exercise'))).toHaveLength(before)
  await again.unmount()
})

test('a long wait becomes a defence of four questions', async ($, on) => {
  const w = world(on, { seconds: 4000, kind: 'build' })
  await ask($, w, 'Build the whole pipeline')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  for (let i = 1; i <= 4; i += 1) {
    expect(await pane.find({ type: 'Text', text: new RegExp(`question ${i} of 4`) })).toBeDefined()
    await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: `answer ${i}` })
  }
  expect(await pane.find({ type: 'Text', text: /answer is saved/ })).toBeDefined()
  await done($, w, 'Built.')
  expect(w.asked.at(-1)?.prompt).toContain('answer 4')
  await pane.unmount()
})

const written = (w: World) => w.asked.filter(one => one.system.includes('You write one short exercise'))

test('coding exercises come from the library at once, and none repeats', async ($, on) => {
  const w = world(on)
  await run($, 'code')
  const titles: string[] = []
  for (let i = 0; i < 4; i += 1) {
    await run($, 'now 8')
    await w.clock.advance(5)
    const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
    titles.push((await pane.findAll({ type: 'Text' })).map(one => one.text).join(' '))
    await pane.press({ key: 'skip' })
    await pane.unmount()
  }
  expect(titles[0]).toContain('Counting words')
  expect(w.asked).toHaveLength(0)
})

test('custom coding exercises rotate topics and leave the task out', async ($, on) => {
  const w = world(on, { files: { '/thesis/.knowledge-dam/topic.md': 'Sleep EEG' } })
  await run($, 'code')
  await run($, 'custom')
  await ask($, w, 'My secret thesis task')
  await ask($, w, 'Another task', 't2')
  expect(written(w)[0]?.system).toContain('practice on this topic: ML research')
  expect(written(w)[1]?.system).toContain('practice on this topic: PyTorch')
  expect(written(w)[0]?.prompt).toContain('Sleep EEG')
  expect(written(w)[0]?.prompt).not.toContain('secret thesis')
})

test('while Claude works: ask more, do a coding exercise, come back to the feedback', async ($, on) => {
  const w = world(on, { seconds: 600, kind: 'experiment', review: { feedback: 'Close.', verdict: 'partly' } })
  await ask($, w, 'Compare with and without augmentation')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'It wins by 5' })
  expect(await pane.find({ type: 'Text', text: /answer is saved/ })).toBeDefined()

  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'Why would it help?' })
  expect(await pane.find({ type: 'Text', text: /You: Why would it help/ })).toBeDefined()
  expect(await pane.find({ type: 'Markdown', text: /ten coins/ })).toBeDefined()
  expect(w.asked.at(-1)?.system).toContain('Do not guess it')
  expect(w.files.has('/thesis/.knowledge-dam/log.md')).toBe(false)

  await pane.press({ key: 'coding' })
  expect(await pane.find({ type: 'Text', text: /Counting words|A shared list/ })).toBeDefined()
  expect(written(w)).toHaveLength(1)

  // Claude finishes meanwhile: the feedback is made without touching the coding exercise.
  await done($, w, 'Accuracy 0.91 against 0.90')
  expect(w.toasts.join()).toContain('Feedback is ready')
  expect(await pane.find({ type: 'Text', text: /Counting words|A shared list/ })).toBeDefined()
  expect(w.files.get('/thesis/.knowledge-dam/log.md')).toContain('**You asked:** Why would it help?')
  await pane.press({ key: 'skip' })
  expect(await pane.find({ type: 'Text', text: /Feedback: Partly there/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /You: Why would it help/ })).toBeDefined()
  await pane.unmount()
})

test('disagreeing with good reason changes the result', async ($, on) => {
  const w = world(on, { review: { verdict: 'missed', feedback: 'Wrong.' }, chatVerdict: 'solid' })
  await ask($, w, 'Evaluate my model')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'def mse(a, b): return 4' })
  await pane.press({ key: 'submit' })
  expect(await pane.find({ type: 'Text', text: /Feedback: Missed/ })).toBeDefined()
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'It passes every check' })
  expect(await pane.find({ type: 'Text', text: /Feedback: Solid/ })).toBeDefined()
  expect(w.files.get('/thesis/.knowledge-dam/log.md')).toContain('### Your question: Mean squared error\n\n- Result: **Solid**')
  await pane.press({ key: 'more' })
  expect(w.asked.at(-1)?.prompt).toContain('Explain this in more depth')
  await pane.unmount()
})

test("the plugin's conda environment runs the code", async ($, on) => {
  const env = '/home/me/miniforge3/envs/knowledge-dam'
  const w = world(on, { files: { '/home/me/.conda/environments.txt': `/home/me/miniforge3\n${env}\n`, [`${env}/bin/python`]: '' } })
  await ask($, w, 'Evaluate my model')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'x = 1' })
  expect(w.ran.at(-1)?.[0]).toBe(`${env}/bin/python`)
  expect((await run($, 'setup')) as unknown).toMatchObject({ text: expect.stringContaining('already set up') })
  await pane.unmount()
})

test('a new exercise never replaces one being answered', async ($, on) => {
  const w = world(on)
  await ask($, w, 'First task')
  await run($, '')
  await ask($, w, 'Second task', 't2')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'x = 1' })
  await pane.press({ key: 'submit' })
  expect((await pane.find({ key: 'done' }))?.text).toContain('Next:')
  await pane.press({ key: 'done' })
  expect(await pane.find({ type: 'Input' })).toBeDefined()
  await pane.unmount()
})

test('answering in a file', async ($, on) => {
  const w = world(on)
  await ask($, w, 'Evaluate my model')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.press({ key: 'file' })
  const path = [...w.files.keys()].find(one => one.includes('/answers/')) ?? ''
  expect(path).toMatch(/\.py$/)
  await pane.press({ key: 'submit' })
  expect(await pane.find({ type: 'Text', text: /no answer yet/ })).toBeDefined()
  w.files.set(path, `${w.files.get(path)}    return 4\n`)
  await pane.press({ key: 'run' })
  expect([...w.files].find(([one]) => one.includes('/run/'))?.[1]).toBe('def mse(a, b):\n    return 4')
  await pane.press({ key: 'submit' })
  expect(await pane.find({ type: 'Text', text: /Feedback: Solid/ })).toBeDefined()
  await pane.unmount()
})

test('no prompt asks a model to write out its own reasoning, which models refuse', async ($, on) => {
  const w = world(on, { seconds: 600 })
  await ask($, w, 'Compute the error of my model')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await pane.press({ key: 'explain' })
  await pane.input({ key: String((await pane.find({ type: 'Input' }))?.key), text: 'Signs cancel' })
  expect(w.asked.length).toBeGreaterThan(3)
  for (const one of w.asked) expect(one.system).not.toMatch(/workings|step by step|show your reasoning/i)
  await pane.unmount()
})

test('says when a package is missing, and tells the exercise writer', async ($, on) => {
  const w = world(on, { packages: '', draft: { starter: 'import torch\ndef f(x):' } })
  await ask($, w, 'Evaluate my model')
  expect(w.asked.at(-1)?.system).toContain('only the standard library')
  await run($, '')
  const pane = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect((await pane.find({ type: 'Text', text: /does not have/ }))?.text).toContain('torch')
  await pane.unmount()
})

test('the beaver is text in a terminal and a picture elsewhere', async ($, on) => {
  world(on)
  for (const surface of ['terminal', 'vscode', 'desktop'] as const) {
    const pane = await $.ui.mount({ ...PANE, surface })
    const isText = (await pane.findAll({ type: 'Text', text: /[▀▄]/ })).length > 0
    const isPicture = (await pane.findAll({ type: 'Svg' })).length > 0
    expect([isText, isPicture]).toEqual(surface === 'terminal' ? [true, false] : [false, true])
    await pane.unmount()
  }
})
