// The built-in coding exercises: reading library/*.md and choosing one.
// They are ready-made, so they open at once and no model is asked.

import type { Kind } from '../types'
import { missingPackages } from './running'
import { isCode } from './sizing'

export type LibraryItem = {
  id: string
  topic: string
  kind: Kind
  level: string
  title: string
  question: string
  starter: string
  checks: string
  reference: string
}

/** The library file for a topic in the settings, or null if there is none. */
export const fileFor = (topic: string): string | null => {
  const name = topic.toLowerCase()
  if (name.includes('torch')) return 'pytorch'
  if (name.includes('jax')) return 'jax'
  if (name.includes('python')) return 'python'
  return /\b(ml|ai|machine|deep|research)\b/.test(name) ? 'ml-research' : null
}

const codeOf = (part: string | undefined): string => {
  const code = (part ?? '').trim().replace(/^```python\n|\n?```$/g, '')
  return code === '' ? '' : `${code}\n`
}

export const parseLibrary = (text: string, file: string, topic: string): LibraryItem[] =>
  text.replace(/\r\n/g, '\n').split(/^## /m).slice(1).flatMap(block => {
    const [head = '', ...rest] = block.split(/^### (\w+)$/m)
    const parts = new Map<string, string>()
    for (let i = 0; i < rest.length; i += 2) parts.set(rest[i] ?? '', rest[i + 1] ?? '')
    const [title = '', about = '', ...question] = head.split('\n')
    const [kind = '', level = ''] = about.split(', ')
    if (question.length === 0) return []
    return [{
      id: `${file}: ${title}`, topic, kind: kind as Kind, level, title,
      question: question.join('\n').trim(),
      starter: codeOf(parts.get('Starter')),
      checks: codeOf(parts.get('Checks')).trim(),
      reference: `${(parts.get('Solution') ?? '').trim()}\n\n${(parts.get('Answer') ?? '').trim()}`.trim(),
    }]
  })

const LEVELS = ['starting out', 'comfortable', 'advanced']

/**
 * The best next exercise. In order: one that can run here, one not done yet (or
 * longest ago), the topic whose turn it is, and a fitting level.
 */
export const pick = (
  items: readonly LibraryItem[],
  want: { kind: Kind; level: string; topics: readonly string[]; seen: readonly string[]; packages: readonly string[] | null },
): LibraryItem | undefined => {
  const rank = (item: LibraryItem): number[] => [
    want.packages !== null && isCode(item.kind) && missingPackages(item.starter, want.packages).length > 0 ? 1 : 0,
    want.seen.lastIndexOf(item.id) + 1,
    want.topics.indexOf(item.topic),
    Math.abs(LEVELS.indexOf(item.level) - LEVELS.indexOf(want.level)),
  ]
  const isBefore = (a: number[], b: number[]): boolean => {
    const at = a.findIndex((value, i) => value !== b[i])
    return at >= 0 && (a[at] ?? 0) < (b[at] ?? 0)
  }
  return items
    .filter(item => item.kind === want.kind)
    .reduce<LibraryItem | undefined>((best, item) => (best === undefined || isBefore(rank(item), rank(best)) ? item : best), undefined)
}
