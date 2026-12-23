// Knowledge Dam starts here. Claude Code calls `register` once, and every `on(...)` adds
// a hook: a function that runs when something happens.
//
//   session.ts    what the plugin remembers, and small helpers
//   making.ts     estimate the wait, write an exercise
//   answering.ts  answers, explanations, feedback
//   running.ts    runs the student's Python code
//   sizing.ts     the rules: which wait gets which exercise
//   prompts.ts    what the models are asked
//   missed.ts     when a missed item comes back
//   work.ts       what Claude did during a turn
//   library.ts    the ready-made coding exercises in library/
//   beaver.tsx    the mascot; strip.ts and walker.tsx make it walk
//   log.ts        the text of .knowledge-dam/log.md

import type { Register } from 'claude-code'

import type { Mode, Review } from '../types'
import { afterTurn, answerInFile, chat, explain, handIn, moveOn, submit } from './answering'
import { beaver, COLORS } from './beaver'
import { VERDICT_LABEL } from './log'
import { begin, codingBreak, makeNow } from './making'
import { hasOwnPython, installedPackages, runAnswer, setUpPython } from './running'
import {
  askKey, change, closePane, fieldKey, getCustom, getExercise, getPaneOpen, getParked, getUpNext, memory, isAnswered, modeNow, openPane, PANE,
  prepareFolder, readSettings, researchTopic, setChosenMode, setCustom, setExercise, setOff, setPaneOpen,
  setParked, settings, setUpNext, showPane,
} from './session'
import { isCode, isConsole, KIND_LABEL, withTiming } from './sizing'
import type { Timing } from './sizing'
import { filmSvg, HEIGHT, WIDTH } from './strip'
import { addNote, newTurn, noteFor } from './work'

const HELP = `Knowledge Dam gives you a short exercise while Claude works.

/dam                    open the panel
/dam now [minutes]      get an exercise now (3 minutes if you give no number)
/dam research           exercises about the task you gave Claude
/dam code               ML research, PyTorch, JAX and Python practice
/dam library | custom   coding exercises from the library, or written for you by Claude
/dam setup              get a Python with NumPy, PyTorch and JAX for the exercises (needs conda)
/dam topic <text>       set the research topic for this project
/dam off | on           turn it off or on for this session
/knowledge-dam:review   summary of your log, for a supervisor meeting`

export const register: Register = (on, options) => {
  readSettings(options)

  // ------------------------------------------------- what Claude Code is doing

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'dam',
      description: 'Exercises while Claude works: open, now, research, code, library, custom, setup, topic, off, on, help',
      argumentHint: '[now | research | code | library | custom | setup | topic | off | on | help]',
      immediate: true,
    })
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const isPerson = ['composer', 'bridge', 'sdk', 'unclassified'].includes(e.origin.kind)
    const isTask = isPerson && e.command === undefined && e.isMeta !== true && e.turnId === undefined
    if (isTask) memory.typed = e.text
    const sent = await next(e)
    if (sent.drop !== undefined) memory.typed = null
    return sent
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const turn = newTurn(e.turnId, memory.typed ?? e.text)
      memory.turns.push(turn)
      if (memory.turns.length > 5) memory.turns.shift()
      // On a timer, so Claude never waits for the estimate.
      if (memory.typed !== null) $.clock.after(1, () => void begin($, turn))
      memory.typed = null
    }
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    const turn = memory.turns.at(-1)
    if (turn !== undefined && !turn.isDone && ran.deny === undefined) {
      addNote(turn, noteFor(String(e.tool), e as unknown as Record<string, unknown>, ran.text ?? ''))
    }
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const turn = memory.turns.find(one => one.id === e.turnId)
    if (e.agentId === undefined && turn !== undefined) {
      turn.isDone = true
      turn.answer = e.answer
      const { estimate } = turn
      if (estimate !== null && e.reason === 'answer') {
        const timing = { estimated: Math.max(1, estimate), actual: e.durationMs / 1000 }
        await change<Timing[]>($, 'timings', [], all => withTiming(all, timing))
      }
      $.clock.after(1, () => void afterTurn($, turn))
    }
    return next(e)
  })

  on('ui.close', async ($, e, next) => {
    const closed = await next(e)
    if (e.id === PANE) await setPaneOpen($, () => false)
    return closed
  })

  on('command.run', { command: 'dam' }, async ($, e) => {
    const [word = '', ...rest] = e.args.trim().split(/\s+/)
    const others = rest.join(' ')
    switch (word.toLowerCase()) {
      case '':
      case 'open':
        await openPane($)
        return { text: 'Knowledge Dam panel opened.' }
      case 'now': {
        const minutes = Math.min(60, Math.max(1, Number.parseInt(others, 10) || 3))
        // Open the panel here, as part of the command: a small terminal refuses it later.
        if (!(await getPaneOpen($))) {
          await setExercise($, one => (one?.phase === 'reviewed' ? null : one))
          await showPane($)
        }
        $.clock.after(1, () => void makeNow($, minutes))
        return { text: `An exercise is on its way.` }
      }
      case 'research':
      case 'code': {
        const mode: Mode = word.toLowerCase() === 'code' ? 'code' : 'research'
        await setChosenMode($, () => mode)
        const text = `Knowledge Dam is in ${mode} mode for this session. Change the default in the plugin settings.`
        if (mode === 'research') return { text }
        const packages = await installedPackages($)
        const lacking = ['numpy', 'torch', 'jax'].filter(name => packages !== null && !packages.includes(name))
        return {
          text: lacking.length === 0
            ? text
            : `${text} Your Python has no ${lacking.join(', ')}, so exercises that run without them come first. /dam setup gets them.`,
        }
      }
      case 'library':
      case 'custom': {
        const isCustom = word.toLowerCase() === 'custom'
        await setCustom($, isCustom)
        return { text: isCustom ? 'Claude writes new coding exercises for you, for this session.' : 'Coding exercises come from the library, for this session.' }
      }
      case 'setup':
        if (await hasOwnPython($)) return { text: 'Python for the exercises is already set up.' }
        $.clock.after(1, () => void setUpPython($).then(result => $.ui.toast(result, { timeoutMs: 15_000 })))
        return { text: 'Getting Python with NumPy, PyTorch and JAX. This downloads a few GB and takes some minutes. You can keep working.' }
      case 'topic': {
        if (others === '') {
          const topic = await researchTopic($)
          return { text: topic === '' ? 'No topic yet. Set one with /dam topic <your research>.' : `Topic: ${topic}` }
        }
        await $.fs.write(`${await prepareFolder($)}/topic.md`, `${others}\n`)
        return { text: `Topic for this project: ${others}` }
      }
      case 'off':
        await setOff($, () => true)
        await setExercise($, () => null)
        await setUpNext($, () => null)
        await setParked($, () => null)
        await closePane($)
        return { text: 'Knowledge Dam is off for this session. /dam on turns it back on.' }
      case 'on':
        await setOff($, () => false)
        return { text: 'Knowledge Dam is on.' }
      default:
        return { text: HELP }
    }
  })

  // ------------------------------------------------------- drawing

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const one = await getExercise($)
    const isOpen = await getPaneOpen($)
    if (e.props.hasSurvey || one === null || isOpen || one.phase === 'thinking' || one.phase === 'waiting') return next(e)
    if (one.phase === 'reviewed' && !one.isNew) return next(e)
    if (one.isWriting && one.question === '') return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    const words =
      one.phase === 'reviewed'
        ? `Feedback ready: ${one.title}`
        : one.phase === 'ready'
          ? `Exercise ready, about ${one.minutes} min. ${KIND_LABEL[one.kind]}: ${one.title}`
          : `Exercise open: ${one.title}`
    return (
      <Box gap="md" alignItems="center">
        {beaver(ui, e.surface, 'face')}
        <Box flexDirection="column" flexShrink={1}>
          <Text>{words}</Text>
          <Box gap="sm" flexWrap="wrap">
            <Button key="open" label="Open" variant="primary" hotkey="o" onPress={() => openPane($)} />
            <Button key="skip" label={one.phase === 'reviewed' ? 'Dismiss' : 'Skip'} hotkey="s" onPress={() => moveOn($)} />
            {e.surface === 'terminal' && <Text dimColor>or type /dam</Text>}
          </Box>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Button, Code, Input, Markdown, Text } = ui
    const one = await getExercise($)
    const parked = await getParked($)
    const upNext = await getUpNext($)
    const mode = await modeNow($)
    const isCustom = await getCustom($)
    const isTerminal = e.surface === 'terminal'

    // The little film needs room that a small terminal panel does not have.
    const hasRoom = e.props.bodyColumns >= WIDTH && (!isTerminal || e.props.scroll.bodyRows >= 24)
    const strip = !hasRoom ? null : isTerminal ? (
      settings.isAnimated && 'Client' in ui && (
        <ui.Client key="walker" module="./walker.tsx" props={null} width={WIDTH} height={HEIGHT / 2} />
      )
    ) : 'Svg' in ui && (
      <ui.Svg source={filmSvg(COLORS, settings.isAnimated)} alt="A tiny beaver carrying logs to its dam"
        width={WIDTH * 4} height={HEIGHT * 4} isInteractive={e.surface === 'desktop'} />
    )
    const codingButton = <Button key="coding" label="Quick coding exercise" hotkey="c" onPress={() => codingBreak($)} />

    if (one === null) {
      return (
        <Box flexDirection="column" gap="sm">
          <Box gap="md" alignItems="center">
            {beaver(ui, e.surface, 'full')}
            <Box flexDirection="column" flexShrink={1}>
              <Text weight="bold">Build your knowledge dam</Text>
              <Text>No exercise right now. One appears here when Claude is busy for more than a minute.</Text>
              <Text dimColor>
                Mode: {mode === 'research' ? 'research' : isCustom ? 'code learning, written for you' : 'code learning, from the library'}
              </Text>
            </Box>
          </Box>
          <Box gap="sm" flexWrap="wrap">
            <Button key="now" label="Give me one now" variant="primary" hotkey="n" onPress={() => {
              $.clock.after(1, () => void makeNow($, 3))
            }} />
            {mode === 'research' && codingButton}
            <Button key="mode" label={mode === 'code' ? 'Switch to research' : 'Switch to code learning'} hotkey="m"
              onPress={() => setChosenMode($, () => (mode === 'code' ? 'research' : 'code'))} />
            {mode === 'code' && (
              <Button key="custom" label={isCustom ? 'Use the library' : 'Let Claude write them'} hotkey="w"
                onPress={() => setCustom($, !isCustom)} />
            )}
          </Box>
          {strip}
        </Box>
      )
    }

    if (e.props.placement === 'widget') return <Text>{one.title}</Text>

    const count = one.roundsTotal > 1 ? `, question ${Math.min(one.rounds.length + 1, one.roundsTotal)} of ${one.roundsTotal}` : ''
    const canAsk = isAnswered(one)
    const isAnswering = one.phase === 'answering' && !one.isWriting
    const status =
      one.turnId === null ? '' : one.isClaudeDone ? 'Claude has finished.' : 'Claude is still working.'
    const hasRun = isConsole(one)
    const isHappy = one.phase === 'reviewed' && one.review?.verdict === 'solid'
    const color = { solid: 'success', partly: 'warning', missed: 'error', unsettled: 'inactive' } as const
    const reviewed = (review: Review, heading: string) => (
      <Box flexDirection="column" gap="sm">
        <Text weight="bold" color={color[review.verdict]}>{heading}: {VERDICT_LABEL[review.verdict]}</Text>
        <Markdown text={review.feedback} />
        {review.evidence !== '' && <Text dimColor>From Claude's work:</Text>}
        {review.evidence !== '' && <Code source={review.evidence} />}
        {review.followUp !== '' && <Markdown text={`**Ask your supervisor:** ${review.followUp}`} />}
      </Box>
    )
    const talk = one.chat.map((entry, i) => (
      <Box key={`chat-${i}`} flexDirection="column">
        <Text weight="bold">You: {entry.question}</Text>
        {entry.answer === '' ? <Text dimColor>One moment...</Text> : <Markdown text={entry.answer} />}
      </Box>
    ))
    const onwards = parked !== null
      ? `Back to: ${parked.title}`
      : upNext !== null ? `Next: ${upNext.title}` : 'Done'
    const output = one.run?.output.split('\n') ?? []
    const shownOutput = isTerminal && output.length > 10 ? ['[...]', ...output.slice(-9)] : output

    // A terminal panel is short, so there the question scrolls and the rest stays.
    return (
      <Box flexDirection="column" gap="sm">
        <Box flexDirection="column" gap="sm" overflowY="scroll">
          <Box gap="md" alignItems="center" flexShrink={0}>
            {beaver(ui, e.surface, isHappy ? 'happy' : 'full')}
            <Box flexDirection="column" flexShrink={1}>
              <Text weight="bold">{one.title}</Text>
              <Text dimColor>
                {KIND_LABEL[one.kind]}, about {one.minutes} min{count}{one.repeatOf !== null ? ', back from an earlier miss' : ''}. {status}
              </Text>
            </Box>
          </Box>

          {(canAsk ? one.rounds : one.rounds.slice(-1)).map((round, i) => (
            <Box flexDirection="column">
              <Markdown text={round.question} dimColor={!canAsk} />
              <Text dimColor>Your answer:</Text>
              {isCode(one.kind) && i === 0 && !one.isExplained
                ? <Code source={round.answer} language="python" />
                : <Text>{round.answer}</Text>}
            </Box>
          ))}

          {!canAsk && one.explanation !== '' && <Markdown text={one.explanation} />}
          {!canAsk && one.phase !== 'thinking' && one.question !== '' && <Markdown text={one.question} />}
          {one.isWriting && <Text dimColor>Writing...</Text>}
          {hasRun && isAnswering && one.checks !== '' && <Text dimColor>Run also tries these checks:</Text>}
          {hasRun && isAnswering && one.checks !== '' && <Code source={one.checks} language="python" />}

          {hasRun && isAnswering && one.missing.length > 0 && (
            <Text color="warning">
              Your Python does not have {one.missing.join(', ')}, so Run will not work here. Feedback still does. /dam setup gets them.
            </Text>
          )}

          {one.phase === 'thinking' && (one.live === '' ? <Text dimColor>One moment...</Text> : <Markdown text={one.live} />)}
          {one.phase === 'reviewed' && one.review !== null && <Box key="feedback">{reviewed(one.review, 'Feedback')}</Box>}
          {talk.slice(0, one.comparedAt)}
          {one.phase === 'reviewed' && one.comparison !== null && (
            <Box key="comparison">{reviewed(one.comparison, "Compared with Claude's work")}</Box>
          )}
          {talk.slice(one.comparedAt)}
        </Box>

        {one.problem !== '' && <Text color="error">{one.problem}</Text>}
        {one.phase === 'reviewed' && one.comparing === 'now' && <Text>Claude has finished. Comparing your answer with its work...</Text>}
        {one.phase === 'reviewed' && one.comparing === 'nothing' && (
          <Text dimColor>Claude has finished. Its work has nothing to compare with your answer.</Text>
        )}
        {one.phase === 'waiting' && (
          <Text>Your answer is saved. You will see how it compares when Claude finishes. Ask anything about it meanwhile.</Text>
        )}

        {isAnswering && one.answerFile === '' && (
          <Input key={fieldKey(one)} rows={hasRun ? (isTerminal ? 8 : 12) : 5} value={memory.draft} autoFocus
            placeholder={hasRun ? 'Write Python here. Enter runs it.' : 'Your answer. Enter submits it.'}
            submitLabel={hasRun ? 'run' : 'submit'}
            onInput={value => { memory.draft = value }}
            onSubmit={value => {
              memory.draft = value
              return hasRun ? runAnswer($) : submit($, value)
            }} />
        )}
        {isAnswering && one.answerFile !== '' && (
          <Text>Write your answer in {one.answerFile} and save it.</Text>
        )}
        {isAnswering && hasRun && one.isRunning && <Text dimColor>Running...</Text>}
        {isAnswering && hasRun && !one.isRunning && one.run !== null && (
          <Box flexDirection="column">
            <Text color={one.run.isOk ? 'success' : 'error'}>{one.run.isOk ? 'Output' : 'Output, with a problem'}</Text>
            <Code source={shownOutput.join('\n')} language="text" />
          </Box>
        )}
        {isAnswering && (
          <Box gap="sm" flexWrap="wrap">
            {hasRun && <Button key="run" label="Run" variant="primary" hotkey="r" onPress={() => runAnswer($)} />}
            <Button key="submit" label={hasRun ? 'Get feedback' : 'Submit'} hotkey="g" onPress={() => handIn($)} />
            {one.answerFile === '' && <Button key="file" label="Answer in a file" hotkey="f" onPress={() => answerInFile($)} />}
            {!one.isExplained && <Button key="explain" label="Explain it to me" hotkey="e" onPress={() => explain($)} />}
            <Button key="skip" label="Skip" hotkey="s" onPress={() => moveOn($)} />
          </Box>
        )}
        {one.isWriting && <Button key="skip" label="Skip" hotkey="s" onPress={() => moveOn($)} />}

        {canAsk && (
          <Input key={askKey(one)} label="Ask Claude" autoFocus submitLabel="ask"
            placeholder={one.phase === 'reviewed' ? 'Ask more about this, or disagree' : 'Ask more about this'}
            onSubmit={value => chat($, value)} />
        )}
        {isTerminal && !canAsk && !isAnswering && <Input key="hold" placeholder="One moment..." onSubmit={() => undefined} />}
        {canAsk && (
          <Box gap="sm" flexWrap="wrap">
            {one.phase === 'reviewed' && <Button key="done" label={onwards} variant="primary" hotkey="d" onPress={() => moveOn($)} />}
            {!one.isChatting && (
              <Button key="more" label="Explain more" hotkey="e" onPress={() => chat($, 'Explain this in more depth, with a small example.')} />
            )}
            {codingButton}
          </Box>
        )}
        {strip}
      </Box>
    )
  })
}
