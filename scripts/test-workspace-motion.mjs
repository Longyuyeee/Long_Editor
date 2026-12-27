// Run the real Vue transitions against the in-memory library. No user files or app data.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer, loadConfigFromFile } from 'vite'

const { chromium } = createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const { config } = await loadConfigFromFile({ command: 'serve', mode: 'development' })
const server = await createServer({
  ...config, configFile: false, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  cacheDir: '.tmp/motion-testcache',
  optimizeDeps: { ...config.optimizeDeps, entries: ['scripts/fixtures/batch-rename-browser.html'] },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.LONGEDIT_BROWSER_CHANNEL || 'msedge', headless: true })
  const page = await browser.newPage({ viewport: { width: 1240, height: 790 }, reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(20000)
  await page.goto(server.resolvedUrls.local[0] + 'scripts/fixtures/batch-rename-browser.html', { timeout: 60000 })
  await page.getByRole('link', { name: '资料库', exact: true }).click()
  await page.locator('#tab-files').waitFor()
  await page.locator('[data-drop-path="C:/workflow-fixture/项目方案.md"]').click()
  await page.locator('.vditor-wysiwyg:visible h1').first().waitFor()
  // The fixture starts with app-level reduced motion enabled.
  await page.locator('#vditor-lib[data-markdown-motion="reduced"].markdown-motion-idle').waitFor()
  await page.evaluate(() => { window.workflowAudit.store.motionSpeed = 'calm' })
  await page.locator('#vditor-lib[data-markdown-motion="full"]').waitFor()
  // Real pseudo-element animations, scroll clipping and DOM replacement.
  // Keep the test content separate from Vditor's active editing session.
  await page.evaluate(async () => {
    const { observeMarkdownDecorations } = await import('/src/services/markdownDecorations.ts')
    const root = document.createElement('div')
    root.dataset.markdownMotion = 'full'
    root.style.cssText = 'position:fixed;inset:0 auto auto 0;height:160px;width:320px;overflow:auto'
    root.innerHTML = '<div class="vditor-reset"><pre>one</pre><div style="height:800px"></div><pre>two</pre></div>'
    document.body.append(root)
    const last = root.querySelector('pre:last-child')
    const original = root.innerHTML
    const decorations = observeMarkdownDecorations(root)
    const states = () => Array.from(root.querySelectorAll('pre'), el =>
      el.getAnimations({subtree:true}).find(a => a.animationName === 'shimmer')?.playState)
    window.decorationTest = { root, last, original, decorations, states }
    decorations.setActive(true)
  })
  const waitForBlocks = (first, last) => page.waitForFunction(expected =>
    window.decorationTest.states().join() === expected, [first, last].join())
  await waitForBlocks('running', 'paused')
  await page.evaluate(() => {
    const { root } = window.decorationTest
    root.scrollTop = root.scrollHeight
  })
  await waitForBlocks('paused', 'running')
  assert.equal(await page.evaluate(() => {
    const { root, original, last } = window.decorationTest
    const intact = root.innerHTML === original
    last.replaceWith(last.cloneNode(true))
    return intact
  }), true)
  await waitForBlocks('paused', 'running')
  await page.evaluate(() => window.decorationTest.decorations.setActive(false))
  await waitForBlocks('paused', 'paused')
  await page.evaluate(() => window.decorationTest.decorations.setActive(true))
  await waitForBlocks('paused', 'running')
  await page.evaluate(() => window.decorationTest.decorations.disconnect())
  await waitForBlocks('paused', 'paused')
  await page.evaluate(() => { window.decorationTest.root.remove(); delete window.decorationTest })
  const tab = key => page.locator('#tab-' + key)
  const modal = page.locator('.file-relation-dialog')
  const open = page.getByTestId('library-add-relation')
  const configure = (layout, speed) => page.evaluate(([layout, speed]) => {
    const s = window.workflowAudit.store
    s.displayPreferences = { ...s.displayPreferences, workspaceLayout: layout }
    s.motionSpeed = speed
  }, [layout, speed])
  await configure('island', 'expressive')
  const disclosures = await page.evaluate(() => {
    if (!CSS.supports('selector(details::details-content)') || !CSS.supports('interpolate-size:allow-keywords')) return null
    const modal = document.createElement('div')
    modal.className = 'n-modal'
    modal.innerHTML = '<details><summary>更多</summary>详细内容</details>'
    document.body.append(modal)
    const details = modal.firstElementChild
    const duration = () => getComputedStyle(details, '::details-content').transitionDuration
    const normal = duration()
    modal.classList.add('markdown-motion-reduced')
    const reduced = duration()
    details.open = true
    const expanded = details.clientHeight > details.firstElementChild.clientHeight
    modal.remove()
    return { normal, reduced, expanded }
  })
  if (disclosures) {
    assert.ok(parseFloat(disclosures.normal) > 0)
    assert.equal(parseFloat(disclosures.reduced), 0)
    assert.ok(disclosures.expanded)
  }
  await page.evaluate(() => {
    window.timings = []
    document.addEventListener('transitionrun', event => {
      const el = event.target
      if (!el.matches('.file-relation-dialog,.n-modal-mask') || event.propertyName !== 'opacity') return
      const motion = el.getAnimations().find(a => a.transitionProperty === 'opacity')
      if (motion) window.timings.push([el.matches('.n-modal-mask') ? 'mask' : 'card', motion.effect.getTiming().duration])
    })
  })
  for (const [layout, speed, enter, leave] of [['island','expressive',210,130], ['studio','swift',140,90], ['folio','calm',240,160]]) {
    await configure(layout, speed)
    assert.equal(await page.evaluate(async () => (await import('/src/services/selectionMotion.ts')).workspaceScrollBehavior()), 'smooth')
    await tab('files').focus()
    const switching = await page.evaluate(async () => {
      const selected = () => document.querySelector('.icon-tab.active')
      const group = selected().parentElement
      const markers = () => group.getAnimations({ subtree: true }).filter(a => a.effect.pseudoElement === '::after')
      const press = key => selected().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      press('ArrowRight')
      await Promise.resolve()
      const result = { focused: document.activeElement.id, inert: document.querySelector('#panel-files')?.inert,
        duration: markers()[0]?.effect.getTiming().duration }
      press('End')
      await Promise.resolve()
      press('ArrowLeft')
      await Promise.resolve()
      result.target = document.activeElement.id
      result.count = markers().length
      result.direction = document.querySelector('.sidebar-tab-content').dataset.step
      window.workflowAudit.store.motionSpeed = 'reduced'
      await Promise.resolve()
      result.remaining = markers().length
      return result
    })
    assert.deepEqual(switching, { focused:'tab-outline', inert:true, duration:enter, target:'tab-links',
      count:1, direction:'previous', remaining:0 })
    await page.keyboard.press('Home')
    await page.locator('.tab-pane[inert]').first().waitFor({ state:'detached' })
    assert.equal(await page.locator('.sidebar-tab-content .tab-pane').count(), 1)
    assert.equal(await tab('files').getAttribute('aria-selected'), 'true')
    await configure(layout, speed)
    await page.evaluate(() => { window.timings = [] })
    await open.click()
    await modal.waitFor()
    await page.waitForFunction(() => window.timings.length >= 2)
    await page.waitForFunction(() => !document.querySelector('.file-relation-dialog.fade-in-scale-up-transition-enter-active,.n-modal-mask.fade-in-transition-enter-active'))
    await page.evaluate(() => Promise.all([...document.querySelectorAll('.file-relation-dialog,.n-modal-mask')]
      .flatMap(el => el.getAnimations().map(animation => animation.finished.catch(() => {})))))
    await page.keyboard.press('Escape')
    await modal.waitFor({ state:'detached' })
    await page.locator('.n-modal-mask').waitFor({state:'detached'})
    const timings = await page.evaluate(() => window.timings)
    for (const target of ['card', 'mask']) {
      assert.deepEqual(timings.filter(([name]) => name === target).map(([,ms]) => Math.round(ms)), [enter, leave], JSON.stringify(timings))
    }
    console.log('OK', layout, speed, switching, timings)
  }
  for (const mode of ['system', 'app', 'adaptive', 'classic']) {
    await configure(mode === 'classic' ? 'classic' : 'island', mode === 'app' ? 'reduced' : 'expressive')
    await page.emulateMedia({ reducedMotion: mode === 'system' ? 'reduce' : 'no-preference' })
    const remaining = await page.evaluate(mode => {
      const group = document.querySelector('.sidebar-tabs-header')
      group.classList.toggle('markdown-motion-reduced', mode === 'adaptive')
      group.querySelector('#tab-quick').click()
      return Promise.resolve().then(() => group.getAnimations({ subtree:true }).filter(a => a.effect.pseudoElement === '::after').length)
    },mode)
    assert.equal(remaining, 0)
    await tab('files').click()
    if (mode !== 'classic') {
      assert.equal(await page.evaluate(async () => (await import('/src/services/selectionMotion.ts')).workspaceScrollBehavior()), 'instant')
      await page.evaluate(() => { window.timings = [] })
      await open.click()
      await modal.waitFor()
      await page.keyboard.press('Escape')
      await modal.waitFor({state:'detached'})
      const timings = await page.evaluate(() => window.timings)
      assert.ok(timings.every(([,ms]) => ms <= 1), JSON.stringify(timings))
    }
    console.log('OK', mode)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
