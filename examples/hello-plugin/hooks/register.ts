import type { Register } from 'claude-code'

export const register: Register = on => {
  // Runs every time Claude finishes answering.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e) // let Claude Code do its normal work first
    const seconds = Math.round(e.durationMs / 1000)
    await $.ui.toast(`Claude worked for ${seconds} s`)
    return result
  })
}
