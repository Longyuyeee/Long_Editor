import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ channel: process.env.LONGEDIT_BROWSER_CHANNEL || undefined, headless: true })
try {
  // Advance the real recovery script's timer without waiting 15 seconds.
  for (const failure of [false, true]) {
    const page = await browser.newPage()
    await page.clock.install()
    await page.setContent('<main id="app"><section id="app-startup-screen"></section></main>')
    await page.addScriptTag({ path: 'public/app-recovery.js' })
    await page.clock.fastForward(16000)
    assert.equal(await page.locator('#app-startup-screen h2').innerText(), '界面暂时无法打开')
    const reports = await page.evaluate(async actualError => {
      const messages = []
      const recovery = window.__longeditRecovery
      recovery.setRuntimeHandler(error => messages.push(String(error)))
      if (actualError) recovery.report('资料库目录暂不可用')
      await Promise.resolve()
      document.getElementById('app').innerHTML = '<div class="app-container"></div>'
      recovery.markReady()
      return messages
    }, failure)
    assert.deepEqual(reports, failure ? ['资料库目录暂不可用'] : [])
    assert.equal(await page.locator('#app-startup-screen').count(), 0)
    await page.close()
  }
  console.log('OK slow startup recovers without replaying timeout, genuine errors survive')
} finally {
  await browser.close()
}
