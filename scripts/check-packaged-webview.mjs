// Read-only smoke test of the installed binary's embedded UI on a fresh runner.
import { setTimeout as delay } from 'node:timers/promises'
if (process.env.RUNNER_ENVIRONMENT !== 'github-hosted') throw Error('Isolated runner required')
const expression = `({
  origin: location.origin,
  ready: Boolean(document.querySelector('#app')?.children.length),
  note: document.body.innerText.includes("LongEdit release verification") ||
    [...document.querySelectorAll('textarea')].some(el => el.value.includes("LongEdit release verification"))
})`
async function inspect(page) {
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('WebView not responding')), 3500)
      socket.onopen = () => socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))
      socket.onerror = () => reject(Error('WebView starting'))
      socket.onmessage = event => {
        const reply = JSON.parse(event.data)
        if (reply.id !== 1) return
        clearTimeout(timeout)
        resolve(reply.result?.result?.value)
      }
    })
  } finally { socket.close() }
}
const end = Date.now() + 65000
let last
while (Date.now() < end) {
  try {
    const pages = await (await fetch('http://127.0.0.1:9343/json/list', {signal:AbortSignal.timeout(2500)})).json()
    last = pages.map(p => p.url)
    for (const page of pages.filter(p => p.type === 'page' && p.webSocketDebuggerUrl)) {
      const state = await inspect(page)
      if (state?.ready && state.note && /^https?:\/\/tauri\.localhost$/.test(state.origin)) {
        console.log('Rendered the original Markdown using bundled resources', state)
        process.exit(0)
      }
    }
  } catch (error) { last = error.message }
  await delay(500)
}
throw Error('No rendered note at the Tauri origin. Last observation: ' + JSON.stringify(last))
