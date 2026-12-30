// Tauri's untagged FrontendDist tries URL before directory. A Windows
// drive letter can therefore produce a valid installer with no offline UI.
// Check the exact Vite asset keys in the native binary, not its version alone.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const [, , exe = 'src-tauri/target/release/tauri-app.exe', dist = 'dist'] = process.argv
const [application, index, files] = await Promise.all([
  readFile(exe),
  readFile(join(dist, 'index.html'), 'utf8'),
  readdir(join(dist, 'assets')),
])
const entry = [...index.matchAll(/(?:src|href)=["'](?:\.?\/)?assets\/([^"'?#]+)["']/g)].map(match => match[1])
assert.ok(entry.some(name => name.endsWith('.js')), 'No built application entry in ' + dist)
const chunks = files.filter(name => /\.(?:css|js)$/.test(name))
const expected = new Set(['index.html', ...[...entry, ...chunks].map(name => 'assets/' + name)])
const missing = []
for (const key of expected) {
  if (!application.includes(key)) missing.push(key)
  if (missing.length === 5) break
}
assert.ok(!missing.length, exe + ' has missing or stale UI assets: ' + missing.join(', ')
  + '. Check build.frontendDist. Use a path relative to src-tauri, without a Windows drive prefix.')
console.log('OK', exe, expected.size, 'embedded application asset keys match', dist)
