import assert from 'node:assert/strict'
import test from 'node:test'
import { motionMilliseconds, selectionFrames } from '../src/services/selectionMotion.ts'
import {
  DEFAULT_DISPLAY_PREFERENCES, normalizeDisplayPreferences, resolveWorkspaceDesign,
} from '../src/config/displayPreferences.ts'

test('minified CSS durations preserve normal and reduced motion speeds', () => {
  for (const [time, expected] of [
    ['140ms',140],[' .14s ',140],['0.24s',240],['210ms',210],['1ms',1],['.001s',1],['0s',0],
    ['',0],['bad',0],['-2s',0],['140',0],
  ]) assert.equal(motionMilliseconds(time),expected)
})

test('selection markers follow the painted position, limit stretch and avoid sweeping across the window', () => {
  const start = { x: 26, y: 42, width: 48, height: 2 }
  const end = { ...start, x: 126, width: 96 }
  const frames = selectionFrames(start, end, 'studio')
  assert.equal(frames[0].translate, '-100px 0px')
  assert.equal(frames[0].scale, '0.5 1')
  assert.ok(parseFloat(frames[1].scale) <= 1 + 4 / end.width)
  assert.equal(frames[2].scale, '1 1')
  const vertical = { x: 0, y: 80, width: 3, height: 18 }
  assert.equal(selectionFrames(vertical, { ...vertical, y: 8 }, 'folio')[0].translate, '0px 72px')
  assert.equal(selectionFrames(vertical, { ...vertical, y: 980 }, 'island')[0].translate, '0px -16px')
  for (const point of [start, { ...end, width: 0 }, { ...end, x: NaN }]) {
    assert.deepEqual(selectionFrames(start, point, 'studio'), [])
  }
})

test('old display settings keep their typography and file choices while following the current style', () => {
  const legacy = { documentFont: 'serif', fileRowStyle: 'flat', documentFontSize: 22, fileDensity: 'spacious' }
  assert.deepEqual(normalizeDisplayPreferences(legacy), { ...DEFAULT_DISPLAY_PREFERENCES, ...legacy })
  assert.deepEqual(normalizeDisplayPreferences({
    workspaceLayout: 'future-layout', navigationPosition: true, tabPosition: 17, actionLabels: null,
  }), DEFAULT_DISPLAY_PREFERENCES)
})

test('automatic layouts differ in both navigation and document placement', () => {
  for (const [style, layout, position, tabs] of [
    ['soft', 'island', 'side', 'top'], ['glass', 'island', 'top', 'top'],
    ['airy', 'folio', 'top', 'bottom'], ['minimal', 'folio', 'side', 'bottom'],
    ['sharp', 'studio', 'side', 'side'], ['neo', 'studio', 'top', 'side'],
  ]) {
    const actual = resolveWorkspaceDesign(style, DEFAULT_DISPLAY_PREFERENCES)
    assert.deepEqual(actual, { layout, position, tabs, labels: layout === 'folio' ? 'icons' : 'text' })
  }
})

test('manual geometry and explicit action labels survive changes of theme', () => {
  for (const workspaceLayout of ['classic','studio','island','folio']) {
    for (const tabPosition of ['side', 'top', 'bottom']) {
      const prefs = normalizeDisplayPreferences({workspaceLayout, navigationPosition:'top', tabPosition, actionLabels:'icons'})
      for (const style of ['soft','neo','glass','airy','minimal','sharp']) {
        assert.deepEqual(resolveWorkspaceDesign(style, prefs), {
          layout:workspaceLayout, position:'top', tabs:tabPosition, labels:'icons',
        })
      }
    }
  }
})
