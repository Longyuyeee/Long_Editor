import { Lexer } from 'marked'

// WYSIWYG can move all definitions to the end on the first keystroke.
// Normalize that renderer-only relocation before computing the user's delta.
// The original source (including definition titles) stays untouched.
function alignDefinitions(before: string, after: string): [string, string] {
  const unchanged: [string, string] = [before, after]
  if (!/^ {0,3}\[[^\n]+\]:/m.test(before)) return unchanged
  const tokens = Lexer.lex(before)
  const definitions = tokens.filter(token => token.type === 'def')
  if (!definitions.length || tokens.map(token => token.raw).join('') !== before) return unchanged
  const block = definitions.map(token => token.raw.trimEnd()).join('\n') + '\n'
  if (!after.endsWith('\n\n' + block)) return unchanged
  const next = Lexer.lex(after).filter(token => token.type === 'def')
  if (next.length !== definitions.length || next.some((token, i) => token.raw.trimEnd() !== definitions[i].raw.trimEnd())) return unchanged
  // Exclude the identical definitions from BOTH sides. Otherwise when the
  // definition is longer than the trailing paragraph it can absorb that edit.
  const body = tokens.filter(token => token.type !== 'def').map(token => token.raw).join('')
  // Vditor may insert another blank line before the block when an
  // unrelated heading is edited. Compare the same boundary on both sides.
  const bodyEnd = (value: string) => value.replace(/\n+$/, '\n')
  return [bodyEnd(body), bodyEnd(after.slice(0, -block.length))]
}

// The rendered editor can normalize hard breaks and move reference definitions.
// Replay only the user's edits on the disk source, never a fuzzy patch.
type Diff = [number, string]
interface Differ { diff_main(a: string, b: string, checkLines: boolean, deadline: number): Diff[] }
export interface MarkdownSource { raw: string; display: string }

export function projectMarkdownEdit(source: MarkdownSource, value: string, differ?: Differ, wysiwyg = true): string | undefined {
  const lf = (s: string) => s.replace(/\r\n?/g, '\n')
  const raw = lf(source.raw)
  let before = lf(source.display), after = lf(value)
  if (before === after) return source.raw
  if (raw === before) return value
  if (!raw.endsWith('\n') && raw + '\n' === before) return value
  if (wysiwyg) [before, after] = alignDefinitions(before, after)
  if (!differ) return
  const deadline = Date.now() + 100
  const ranges: { start: number; end: number; offset: number }[] = []
  let a = 0, b = 0
  for (const [op, text] of differ.diff_main(before, raw, true, deadline)) {
    if (op === 0) ranges.push({ start: a, end: a + text.length, offset: b - a })
    if (op <= 0) a += text.length
    if (op >= 0) b += text.length
  }
  const edits = differ.diff_main(before, after, true, deadline)
  if (Date.now() > deadline) return
  let at = 0, index = 0, copied = 0
  const out: string[] = []
  for (let i = 0; i < edits.length;) {
    if (edits[i][0] === 0) { at += edits[i++][1].length; continue }
    const start = at
    let insert = ''
    while (i < edits.length && edits[i][0] !== 0) {
      const [op, text] = edits[i++]
      if (op < 0) at += text.length
      else insert += text
    }
    while (ranges[index] && (ranges[index].end < start || (ranges[index].end === start && at > start))) index++
    const span = ranges[index]
    if (!span || start < span.start || at > span.end) return
    // An insertion between two differently mapped spans has no unique side.
    if (start === at && start === span.end && ranges[index + 1]?.start === start && !/^ {2,}\n/.test(raw.slice(start + span.offset))) return
    const pos = start + span.offset
    if (pos < copied || raw.slice(pos, at + span.offset) !== before.slice(start, at)) return
    out.push(raw.slice(copied, pos), insert)
    copied = at + span.offset
  }
  return out.join('') + raw.slice(copied)
}
