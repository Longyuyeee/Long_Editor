import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref, shallowRef, computed } from 'vue'
import {createRequire} from 'node:module'
const nativeRequire=createRequire(import.meta.url),chapterContext=vm.createContext({exports:{},URL})
vm.runInContext(ts.transpileModule(fs.readFileSync('src/utils/portableChapterLinks.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,chapterContext)
const sectionContext=vm.createContext({exports:{},require:name=>name==='./portableChapterLinks.ts'?chapterContext.exports:nativeRequire(name)})
vm.runInContext(ts.transpileModule(fs.readFileSync('src/utils/markdownSections.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,sectionContext)
const {markdownSections,headingSlug}=sectionContext.exports
import { test } from 'node:test'
import * as sass from 'sass'

const source = fs.readFileSync('src/composables/useOutline.ts', 'utf8')
function outline() {
  const timers = new Map()
  const observers = []
  let nextTimer = 0
  const headings = [{ id: 'first', tagName: 'H2', textContent: 'Title', dataset:{}, parentElement:null,
    getBoundingClientRect:()=>({top:10}),cloneNode(){return {textContent:this.textContent,querySelectorAll:()=>[]}},
    get innerText() { throw Error('Outline must not force layout') } }]
  const element={querySelectorAll:()=>headings,getClientRects:()=>[{}],getBoundingClientRect:()=>({top:0}),addEventListener(){},removeEventListener(){}}
  const editor = {getCurrentMode:()=> 'wysiwyg',getValue:()=> '## '+headings[0].textContent+'\n',vditor:{wysiwyg:{element},preview:{element:{getClientRects:()=>[]}}}}
  const context = vm.createContext({ ref, shallowRef, computed, markdownSections, headingSlug, exports: {},
    setTimeout: callback => { timers.set(++nextTimer, callback); return nextTimer },
    clearTimeout: id => timers.delete(id),
    MutationObserver: class {
      constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this) }
      observe() {}
      disconnect() { this.disconnected = true }
    },
  })
  const compiled = ts.transpileModule(source.replace(/^import .*$/gm, '').replace('export function', 'function'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText
  vm.runInContext(compiled + '\nglobalThis.create = useOutline', context)
  return { api: context.create(() => editor), headings, observers, timers,
    flush() { const pending = [...timers.values()]; timers.clear(); pending.forEach(callback => callback()) } }
}

test('outline reads text without layout and preserves unchanged tree identity', () => {
  const { api, headings } = outline()
  api.syncOutlineManual()
  const items = api.outlineItems.value
  const tree = api.outlineTreeData.value
  api.syncOutlineManual()
  assert.equal(api.outlineItems.value, items)
  assert.equal(api.outlineTreeData.value, tree)
  headings[0].textContent = 'Edited title'
  api.syncOutlineManual()
  assert.equal(api.outlineTreeData.value[0].label, 'Edited title')
})

test('rapid mutations coalesce and destroy cancels stale refresh work', () => {
  const { api, observers, timers, flush } = outline()
  let refreshed = 0
  api.setupOutlineObserver(() => refreshed++)
  for (let i = 0; i < 30; i++) observers[0].callback()
  assert.equal(timers.size, 1)
  flush()
  assert.equal(refreshed, 1)
  observers[0].callback()
  api.destroyOutlineObserver()
  assert.equal(timers.size, 0)
  assert.equal(observers[0].disconnected, true)
  flush()
  assert.equal(refreshed, 1)
})

test('replacing an outline observer disconnects the previous document', () => {
  const { api, observers, timers } = outline()
  api.setupOutlineObserver()
  observers[0].callback()
  api.setupOutlineObserver()
  assert.equal(observers[0].disconnected, true)
  assert.equal(observers[1].disconnected, false)
  assert.equal(timers.size, 0)
})

for (const view of ['LibraryMode', 'TempMode']) {
  test(`${view} stops observation while the outline is hidden`, () => {
    const text = fs.readFileSync(`src/views/${view}.vue`, 'utf8')
    const start = text.indexOf('const refreshVisibleOutline =')
    const end = text.indexOf('\nwatch(', start)
    let scans = 0, starts = 0, stops = 0
    const context = vm.createContext({
      activeSidebarTab: { value: 'files' }, isSidebarCollapsed: { value: false }, store: { isZen: false },
      showOutline: { value: false }, vditor: {},
      destroyOutlineObserver: () => stops++, syncOutlineManual: () => scans++, setupOutlineObserver: () => starts++,
    })
    vm.runInContext(text.slice(start, end) + '\nglobalThis.refresh = refreshVisibleOutline', context)
    context.refresh()
    assert.equal(starts, 0)
    context.activeSidebarTab.value = 'outline'
    context.showOutline.value = true
    context.refresh()
    assert.equal(scans, 1)
    assert.equal(starts, 1)
    if (view === 'LibraryMode') context.store.isZen = true
    else context.showOutline.value = false
    context.refresh()
    assert.equal(starts, 1)
    assert.equal(stops, 3)
  })
}

test('compiled shared Markdown styles preserve effects unless adaptive reduction is active', () => {
  const css = sass.compile('src/styles/vditor-content-themes.scss').css
  const rule = css.slice(css.lastIndexOf('.markdown-motion-reduced .vditor-reset,')).trim()
  assert.match(rule, /^\.markdown-motion-reduced/)
  assert.ok(css.includes('animation: twinkle 3s ease-in-out infinite'))
  assert.match(rule, /\.vditor-reset \*::before/)
  assert.match(rule, /\.vditor-reset \*::after/)
  for (const declaration of ['animation: none !important', 'transition: none !important', 'backdrop-filter: none !important']) {
    assert.ok(rule.includes(declaration))
  }
})

function frameMonitor() {
  const context = vm.createContext({ exports: {} })
  const source = fs.readFileSync('src/utils/markdownMotion.ts', 'utf8')
  vm.runInContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context)
  let reductions = 0
  const monitor = context.exports.createMarkdownFrameMonitor(() => reductions++)
  let now = 0
  monitor.reset(now)
  return { monitor, reductions: () => reductions,
    run(count, delta) { for (let i = 0; i < count; i++) { now += delta; monitor.frame(now) } },
    resume() { now += 60000; monitor.reset(now) } }
}

test('smooth frames keep normal effects even for a long-running document', () => {
  const m = frameMonitor(); m.run(1800, 16.7); assert.equal(m.reductions(), 0)
})
test('startup and isolated stalls do not reduce effects', () => {
  const m = frameMonitor(); m.run(10, 100); m.run(120, 16); m.run(1, 400); m.run(240, 16)
  assert.equal(m.reductions(), 0)
})
test('persistent slow frames reduce once, including severe one-FPS stalls', () => {
  for (const interval of [50, 1000]) {
    const m = frameMonitor(); m.run(160, interval); assert.equal(m.reductions(), 1)
  }
})
test('foreground resume discards background time and rewarms', () => {
  const m = frameMonitor(); m.run(45, 50); m.resume(); m.run(240, 16)
  assert.equal(m.reductions(), 0)
})

test('adaptive lifecycle preserves normal motion, degrades, resets per document and cleans up', () => {
  const events = new Map(), windowEvents = new Map(), frames = new Map(), classes = new Set()
  const editorEvents = new Map()
  let appReduced = false, appChanged
  let now = 0, nextFrame = 0, intersection, dispose, prefChange, disconnected = false
  const root = { dataset: {}, classList: { toggle(key, active) { active ? classes.add(key) : classes.delete(key) }, remove: key => classes.delete(key) },
    addEventListener: (name, fn) => editorEvents.set(name, fn), removeEventListener: name => editorEvents.delete(name),
    querySelectorAll: () => [] }
  const preference = { matches: false, addEventListener(_name, fn) { prefChange = fn }, removeEventListener() { prefChange = null } }
  const document = { hidden: false, hasFocus: () => true, addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) }
  const monitorContext = vm.createContext({ exports: {} })
  let cancelledSelections = 0
  const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInContext(compile('src/utils/markdownMotion.ts'), monitorContext)
  const decorations = vm.createContext({ exports: {},
    MutationObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
  })
  vm.runInContext(compile('src/services/markdownDecorations.ts'), decorations)
  const visibility = vm.createContext({ exports: {}, document })
  vm.runInContext(compile('src/services/windowVisibility.ts'), visibility)
  const context = vm.createContext({ exports: {}, document, performance: { now: () => now },
    window: { matchMedia: () => preference, addEventListener: (name, fn) => windowEvents.set(name, fn), removeEventListener: name => windowEvents.delete(name) },
    requestAnimationFrame: fn => { frames.set(++nextFrame, fn); return nextFrame }, cancelAnimationFrame: id => frames.delete(id),
    IntersectionObserver: class { constructor(fn) { intersection = fn } observe() {} disconnect() { disconnected = true } },
    require: name => name === 'vue' ? { onUnmounted: fn => dispose = fn,
      watch: (_, fn) => { appChanged = fn; return () => { appChanged = null } } }
      : name === '../services/selectionMotion' ? { stopSelectionMotion: () => cancelledSelections++ }
      : name === '../services/windowVisibility' ? visibility.exports
      : name === '../services/markdownDecorations' ? decorations.exports
      : monitorContext.exports,
  })
  vm.runInContext(compile('src/composables/useAdaptiveMarkdownMotion.ts'), context)
  const api = context.exports.useAdaptiveMarkdownMotion(() => ({ vditor: { element: root } }), () => appReduced)
  const run = (count, delta) => { for (let i = 0; i < count; i++) { now += delta; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now)) } }
  api.startAdaptiveMotion(); intersection([{ isIntersecting: true }])
  run(250, 16)
  assert.equal(cancelledSelections, 0)
  assert.equal(root.dataset.markdownMotion, 'full')
  assert.equal(frames.size, 1)
  run(40, 16)
  assert.equal(frames.size, 0)
  assert.ok(classes.has('markdown-motion-idle'))
  for (const event of ['input', 'wheel', 'pointerdown', 'scroll', 'keydown']) {
    assert.equal(windowEvents.has(event), false)
    editorEvents.get(event)()
  }
  assert.equal(frames.size, 1)
  assert.ok(!classes.has('markdown-motion-idle'))
  run(50, 16)
  assert.equal(frames.size, 0)
  assert.ok(classes.has('markdown-motion-idle'))
  editorEvents.get('input')()
  assert.equal(frames.size, 1)
  windowEvents.get('blur')()
  assert.equal(frames.size, 0)
  windowEvents.get('focus')()
  assert.equal(frames.size, 1)
  visibility.exports.setHostVisible(false)
  windowEvents.get('resize')()
  assert.equal(frames.size, 0)
  document.hidden = true; events.get('visibilitychange')()
  visibility.exports.setHostVisible(true)
  assert.equal(frames.size, 0)
  now += 60000; document.hidden = false; events.get('visibilitychange')()
  run(60, 16)
  assert.equal(root.dataset.markdownMotion, 'full')
  for (let i = 0; i < 12; i++) { editorEvents.get('wheel')(); run(10, 50) }
  assert.equal(root.dataset.markdownMotion, 'reduced')
  assert.equal(root.dataset.markdownMotionReason, 'sustained-slow-frames')
  assert.equal(cancelledSelections, 1)
  assert.equal(frames.size, 0)
  api.startAdaptiveMotion(); intersection([{ isIntersecting: true }])
  assert.equal(root.dataset.markdownMotion, 'full')
  preference.matches = true; prefChange()
  assert.equal(root.dataset.markdownMotionReason, 'preference')
  assert.equal(cancelledSelections, 2)
  assert.equal(frames.size, 0)
  preference.matches = false; prefChange()
  assert.equal(frames.size, 1)
  appReduced = true; appChanged()
  editorEvents.get('scroll')()
  assert.equal(frames.size, 0)
  assert.equal(root.dataset.markdownMotionReason, 'preference')
  appReduced = false; appChanged()
  assert.equal(frames.size, 1)
  dispose()
  assert.equal(appChanged, null)
  assert.equal(disconnected, true)
  assert.equal(events.size + windowEvents.size + frames.size + classes.size, 0)
  assert.equal(editorEvents.size, 0)
  assert.equal(root.dataset.markdownMotion, undefined)
})

test('display polling pauses on host hide, coalesces restore and releases pending work', async () => {
  const events = new Map(), timers = new Map()
  let mounted, unmount, changed, seq = 0, reads = 0, finish, enabled = true
  const document = { hidden: false, addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) }
  const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const visibility = vm.createContext({ exports: {}, document })
  vm.runInContext(compile('src/services/windowVisibility.ts'), visibility)
  const { setHostVisible } = visibility.exports
  const context = vm.createContext({ exports: {},
    require: name => name === 'vue' ? {
      onMounted: fn => mounted = fn, onBeforeUnmount: fn => unmount = fn, watch: (_, fn) => changed = fn,
    } : visibility.exports,
    setTimeout: (fn, delay) => { timers.set(++seq, {fn, delay}); return seq },
    clearTimeout: id => timers.delete(id),
  })
  vm.runInContext(compile('src/composables/useVisiblePoll.ts'), context)
  const fire = delay => {
    assert.equal(timers.size, 1)
    const [[id, timer]] = timers
    assert.equal(timer.delay, delay)
    timers.delete(id)
    return timer.fn()
  }
  setHostVisible(false)
  context.exports.useVisiblePoll(() => enabled, 2000, () => new Promise(resolve => { reads++; finish = resolve }))
  mounted()
  assert.equal(timers.size, 0)
  setHostVisible(true)
  const first = fire(0)
  setHostVisible(false); setHostVisible(true); setHostVisible(true)
  assert.equal(timers.size, 0)
  finish(); await first
  const next = fire(0)
  finish(); await next
  document.hidden = true; events.get('visibilitychange')()
  assert.equal(timers.size, 0)
  enabled = false; changed()
  document.hidden = false; events.get('visibilitychange')()
  assert.equal(timers.size, 0)
  enabled = true; changed()
  const last = fire(2000)
  unmount()
  finish(); await last
  setHostVisible(false); setHostVisible(true)
  assert.equal(reads, 3)
  assert.equal(events.size + timers.size, 0)
})
