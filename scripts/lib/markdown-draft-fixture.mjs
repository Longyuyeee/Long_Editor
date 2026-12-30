import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { Lexer } from 'marked'

// Exercise the same source anchors and save/undo rules as LibraryMode. Each
// test owns its WeakMaps, just as a fresh WebView owns its open tabs.
export function installMarkdownDrafts(context, librarySource) {
  const read = file => fs.readFileSync(file, 'utf8')
  const section = (source, start, end) => {
    const from = source.indexOf(start), to = source.indexOf(end, from + start.length)
    if (from < 0 || to < 0) throw Error(`Missing Markdown fixture boundary: ${start} … ${end}`)
    return source.slice(from, to)
  }
  const code = [
    read('src/utils/markdownSourceSave.ts'),
    section(read('src/services/markdownForSave.ts'), 'export const markdownSources', 'export async function markdownForSave'),
    section(librarySource, 'const markdownAnchor =', 'const externalConflictOwner ='),
    section(librarySource, 'function syncMarkdownDraft(', 'const captureLiveMarkdown ='),
    'Object.assign(globalThis, { markdownAnchor, syncMarkdownDraft })',
  ].join('\n')
  const { outputText } = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } })
  context.exports = {}
  context.require = name => {
    if (name === 'marked') return { Lexer }
    throw Error(`Unexpected dependency: ${name}`)
  }
  context.textWrites = new WeakMap()
  vm.runInContext(outputText, context)
  Object.assign(context, context.exports)
}
