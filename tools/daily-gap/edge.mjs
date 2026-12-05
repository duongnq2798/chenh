// Headless Edge over the DevTools protocol (same approach as e2e/fixtures/boards/tools/phoneshot.mjs), desktop width.
// openEdge() starts one browser; grab(url) loads a page in a fresh tab and returns document.body.innerText of that load.
import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const EDGE_PATH = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function cdpSocket(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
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
    new Promise((resolve, reject) => {
      const i = ++id
      const timer = setTimeout(() => {
        pending.delete(i)
        reject(new Error(`CDP ${method} timed out`))
      }, 30_000)
      pending.set(i, (m) => {
        clearTimeout(timer)
        if (m.error) reject(new Error(`CDP ${method}: ${m.error.message}`))
        else resolve(m.result)
      })
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  return { send, close: () => ws.close() }
}

/**
 * @returns {Promise<{ grab: (url: string, opts?: { minWaitMs?: number, maxWaitMs?: number, ready?: (text: string) => boolean, stopEarly?: (text: string) => boolean, expression?: string, screenshot?: boolean }) => Promise<{ text: string, loadedAt: string, textAt: string, finalUrl: string, extra?: unknown, shot?: Buffer, shotAt?: string }>, close: () => void }>}
 */
export async function openEdge() {
  const profile = mkdtempSync(join(tmpdir(), 'daily-gap-edge-'))
  const port = 9300 + Math.floor(Math.random() * 500)
  const edge = spawn(
    EDGE_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--window-size=1440,2000',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  let version
  for (let i = 0; i < 60 && !version; i++) {
    try {
      version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    } catch {
      await sleep(300)
    }
  }
  if (!version) {
    edge.kill()
    throw new Error('headless Edge did not start')
  }

  async function grab(
    url,
    { minWaitMs = 5000, maxWaitMs = 25_000, ready = () => true, stopEarly = () => false, expression, screenshot } = {},
  ) {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
    const cdp = await cdpSocket(target.webSocketDebuggerUrl)
    try {
      await cdp.send('Page.enable')
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 2000,
        deviceScaleFactor: 1,
        mobile: false,
      })
      const loadedAt = new Date().toISOString()
      await cdp.send('Page.navigate', { url })
      const started = Date.now()
      let last = ''
      let stable = 0
      let text = ''
      // Poll the rendered text until it stops changing (two polls in a row) and the page-specific check passes.
      while (Date.now() - started < maxWaitMs) {
        await sleep(1000)
        const r = await cdp.send('Runtime.evaluate', {
          expression: 'document.body ? document.body.innerText : ""',
          returnByValue: true,
        })
        text = r.result?.value ?? ''
        stable = text === last ? stable + 1 : 0
        last = text
        // stopEarly: e.g. a bot-check interstitial. We take it as the answer and never wait for it to clear.
        if (stopEarly(text)) break
        if (Date.now() - started >= minWaitMs && stable >= 2 && ready(text)) break
      }
      const textAt = new Date().toISOString()
      const href = await cdp.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true })
      let extra
      if (expression) extra = (await cdp.send('Runtime.evaluate', { expression, returnByValue: true })).result?.value
      // The same load as the text, top of the page down to the end of its content (at most 6000 px), as JPEG.
      let shot
      let shotAt
      if (screenshot) {
        const m = await cdp.send('Page.getLayoutMetrics')
        const size = m.cssContentSize ?? m.contentSize
        const height = Math.min(Math.ceil(size?.height ?? 2000), 6000)
        const r = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 82,
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: 1440, height, scale: 1 },
        })
        shot = Buffer.from(r.data, 'base64')
        shotAt = new Date().toISOString()
      }
      return { text, loadedAt, textAt, finalUrl: href.result?.value ?? url, extra, shot, shotAt }
    } finally {
      cdp.close()
      await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {})
    }
  }

  function close() {
    edge.kill()
    // Edge may still hold the profile for a moment; leftovers in the temp folder are harmless.
    setTimeout(() => {
      try {
        rmSync(profile, { recursive: true, force: true })
      } catch {
        /* ignore */
      }
    }, 1500).unref()
  }

  return { grab, close }
}
