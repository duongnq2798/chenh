// usage: node phoneshot.mjs URL OUTPREFIX [scrollJS] [waitMs]
// Launches headless Edge, emulates a 412x915 @2.625 Android phone over CDP, loads URL, then from the SAME load
// saves OUTPREFIX.html (outerHTML), OUTPREFIX.txt (innerText), OUTPREFIX.png (viewport screenshot), OUTPREFIX.json (times, metrics).
import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [url, out, scrollJs = '', waitArg = '8000'] = process.argv.slice(2)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const prof = mkdtempSync(join(tmpdir(), 'edgecdp-'))
const port = 9300 + Math.floor(Math.random() * 500)
const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${prof}`,
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let targets
for (let i = 0; i < 50; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    if (targets.some((t) => t.type === 'page')) break
  } catch {}
  await sleep(300)
}
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  }
})
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id
    pending.set(i, r)
    ws.send(JSON.stringify({ id: i, method, params }))
  })
const UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
await send('Page.enable')
await send('Emulation.setUserAgentOverride', { userAgent: UA, platform: 'Linux armv8l' })
await send('Emulation.setDeviceMetricsOverride', {
  width: 412,
  height: 915,
  deviceScaleFactor: 2.625,
  mobile: true,
  screenWidth: 412,
  screenHeight: 915,
})
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
await send('Page.navigate', { url })
await sleep(Number(waitArg))
if (scrollJs) {
  const r = await send('Runtime.evaluate', { expression: scrollJs, returnByValue: true })
  console.log('scroll:', JSON.stringify(r.result?.result?.value))
  await sleep(800)
}
const t0 = new Date().toISOString()
const html = (await send('Runtime.evaluate', { expression: 'document.documentElement.outerHTML', returnByValue: true }))
  .result.result.value
const text = (await send('Runtime.evaluate', { expression: 'document.body.innerText', returnByValue: true })).result
  .result.value
const shot = await send('Page.captureScreenshot', { format: 'png' })
const t1 = new Date().toISOString()
const metrics = (await send('Page.getLayoutMetrics')).result
writeFileSync(out + '.html', html)
writeFileSync(out + '.txt', text)
writeFileSync(out + '.png', Buffer.from(shot.result.data, 'base64'))
writeFileSync(
  out + '.json',
  JSON.stringify(
    {
      url,
      domAt: t0,
      shotDoneAt: t1,
      metrics: { css: metrics.cssLayoutViewport, visual: metrics.cssVisualViewport, content: metrics.cssContentSize },
    },
    null,
    1,
  ),
)
console.log(t0, t1, JSON.stringify(metrics.cssVisualViewport), JSON.stringify(metrics.cssContentSize))
ws.close()
edge.kill()
process.exit(0)
