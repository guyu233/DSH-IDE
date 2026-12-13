/**
 * Forward file and folder mention candidates in original text, without Facts or discovery.
 * The node components decide whether a candidate names an existing path.
 */
import type { UserTextRule } from '@deepseek-ai/dsh-client-ui-conversation/client'

interface PathReferenceData {
  readonly path: string
  readonly label: string
}

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface UserTextDataMap {
    file: PathReferenceData
    folder: PathReferenceData
  }
}

/**
 * Decode the path a complete `@path` or `@"quoted path"` mention names.
 * Strips Markdown-compatible `#L12` / `#L12-L18` fragments (IDE selection attach).
 * @param mention - mention spelling starting with `@`, without trailing sentence punctuation.
 * @returns the path that file and folder nodes carry.
 */
export function mentionPath(mention: string): string {
  const raw = mention.slice(1).replace(/^"|"$/gu, '')
  const hash = raw.indexOf('#')
  if (hash < 0) return raw
  if (/^L\d+/iu.test(raw.slice(hash + 1))) return raw.slice(0, hash)
  return raw
}

/**
 * Parse `#L12` / `#L12-L18` from an `@mention` (IDE Chip open-back).
 * @param mention - full mention including optional fragment.
 * @returns line range, or undefined when absent / invalid.
 */
export function lineRangeFromMention(mention: string): { line: number; endLine?: number } | undefined {
  const raw = mention.slice(1).replace(/^"|"$/gu, '')
  const hash = raw.indexOf('#')
  if (hash < 0) return undefined
  const match = /^L(\d+)(?:-L(\d+))?$/iu.exec(raw.slice(hash + 1))
  if (match === null) return undefined
  const line = Number(match[1])
  if (!Number.isSafeInteger(line) || line < 1) return undefined
  const endRaw = match[2] !== undefined ? Number(match[2]) : undefined
  const endLine = endRaw !== undefined && Number.isSafeInteger(endRaw) && endRaw >= line ? endRaw : undefined
  return endLine === undefined || endLine === line ? { line } : { line, endLine }
}

/**
 * Chip labels from IDE selection attach look like `foo.ts (12)` or `foo.ts (12-18)`.
 * @returns line range for openIdeFile, or undefined when the label has no range.
 */
export function lineRangeFromChipLabel(label: string | undefined): { line: number; endLine?: number } | undefined {
  if (typeof label !== 'string' || label.length === 0) return undefined
  const match = /\((\d+)(?:-(\d+))?\)\s*$/u.exec(label)
  if (match === null) return undefined
  const line = Number(match[1])
  if (!Number.isSafeInteger(line) || line < 1) return undefined
  const endRaw = match[2] !== undefined ? Number(match[2]) : undefined
  const endLine = endRaw !== undefined && Number.isSafeInteger(endRaw) && endRaw >= line ? endRaw : undefined
  return endLine === undefined || endLine === line ? { line } : { line, endLine }
}

function nextPath(text: string, from: number, folder: boolean) {
  const tokens = /(?<!\S)(@"[^"\n]+"|@[^\s]+)/gu
  tokens.lastIndex = from
  for (let match = tokens.exec(text); match !== null; match = tokens.exec(text)) {
    const token = match[0]
    const raw = token.startsWith('@"') ? token : token.replace(/[.,;:!?，。；：！？]+$/u, '')
    if (raw.length <= 1) continue
    const path = mentionPath(raw)
    if (path.endsWith('/') !== folder) continue
    const label = path.split(/[\\/]/u).filter(Boolean).at(-1) ?? raw.slice(1)
    return { start: match.index, end: match.index + raw.length, data: { path, label } }
  }
  return undefined
}

/** Return the nearest complete file reference using original whitespace boundaries. */
export const fileReferenceRule: UserTextRule<'file'> = {
  id: 'file',
  order: 30,
  match(text, from) {
    const candidate = nextPath(text, from, false)
    return candidate === undefined ? undefined : { id: 'file', ...candidate }
  },
}

/** Return the nearest trailing-slash directory using the file-reference grammar. */
export const folderReferenceRule: UserTextRule<'folder'> = {
  id: 'folder',
  order: 30,
  match(text, from) {
    const candidate = nextPath(text, from, true)
    return candidate === undefined ? undefined : { id: 'folder', ...candidate }
  },
}
