// Disposable installed WebView, with the real updater and its own release channel.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { connect } from './lib/installed-continuity.mjs'

const env = process.env
assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted')
assert.equal(env.RUNNER_OS, 'Windows')
assert.ok(!env.GH_TOKEN && !env.GITHUB_TOKEN)
const key = name => env['LONGEDIT_MANAGED_UPDATER_' + name]
const discovery = key('MODE') === 'discover-install'
assert.ok(discovery || key('MODE') === 'post-upgrade')
const current = key('CURRENT_VERSION'), previous = key('PREVIOUS_VERSION')
const installed = discovery ? previous : current
const errors = []
const page = await connect('http://127.0.0.1:9343', false, errors, 'http://tauri.localhost')
const file = name => path.join(key('OUTPUT'), name)
const write = (name, result) => fs.writeFile(file(name), JSON.stringify({
  status: 'passed', sourceUserContentIncluded: false, ...result,
}, null, 2) + '\n', { flag: 'wx' })
const panel = '[data-testid="app-update-settings"]'
const badge = '[data-testid="main-app-version"]'

try {
  assert.equal(await page.evaluate("window.__TAURI_INTERNALS__.invoke('plugin:app|version')"), installed)
  // Read-only native metadata corroborates the UI. The only install trigger is the visible button.
  const info = await page.evaluate("window.__TAURI_INTERNALS__.invoke('check_community_update')")
  const release = {
    currentVersion: installed, latestVersion: current, available: discovery, releaseUrl: key('RELEASE_URL'),
    installerName: key('INSTALLER_NAME'), installerSize: Number(key('INSTALLER_SIZE')), installerSha256: key('INSTALLER_SHA256'),
  }
  for (const [name, value] of Object.entries(release)) assert.equal(info[name], value, name)
  if (discovery) {
    await page.waitFor('document.querySelector(".update-modal .version-line")?.innerText', 'automatic update proposal')
    const text = await page.evaluate('document.querySelector(".update-modal").innerText')
    for (const term of ['v' + previous, 'v' + current, 'SHA-256', '下载并安装', '未知发布者']) assert.ok(text.includes(term), term)
    await page.capture(file('before-confirmation.png'))
    const cache = path.join(env.TEMP, 'LongEdit', 'updates')
    const entries = await fs.readdir(cache).catch(error => {
      if (error.code !== 'ENOENT') throw error
      return []
    })
    assert.deepEqual(entries, [], 'Download started before confirmation')
    assert.deepEqual(errors, [])
    await page.clickText('.update-modal button', '下载并安装')
    await write('managed-updater-discovery-evidence.json', {
      release, confirmation: { userActionRequired: true, installerStartedBeforeConfirmation: false, clicked: true },
    })
  } else {
    await page.waitFor('document.querySelector(".app-navigation")', 'main navigation')
    if (!await page.evaluate('!!document.querySelector(' + JSON.stringify(badge) + ')')) {
      await page.click('.app-navigation [aria-label="资料库"]')
    }
    await page.waitFor('document.querySelector(' + JSON.stringify(badge) + ')?.textContent.trim() === "v' + current + '"', 'installed version')
    await page.click(badge)
    await page.waitFor('document.querySelector(' + JSON.stringify(panel) + ')', 'update settings')
    await page.clickText(panel + ' button', '检查更新')
    await page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    await page.waitFor(
      '(() => {const root=document.querySelector(' + JSON.stringify(panel) + ');' +
      'const b=[...root.querySelectorAll("button")].find(b=>b.textContent.includes("检查更新"));' +
      'return b && !b.disabled && !b.querySelector(".n-base-loading") && root.querySelector(".update-status")?.innerText.includes("当前已是最新版本 v' + current + '")})()',
      'manual update check reports latest version')
    await page.capture(file('after-relaunch.png'))
    assert.deepEqual(errors, [])
    await write('managed-updater-post-upgrade-evidence.json', { release, manualCheckVisible: true })
  }
} catch (error) {
  await page.capture(file('failure.png')).catch(() => {})
  throw error
} finally { page.disconnect() }
