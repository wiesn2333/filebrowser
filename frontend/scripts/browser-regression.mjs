import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = (process.env.FB_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '')
const USER = process.env.FB_USER || 'admin'
const PASS = process.env.FB_PASS || 'testpass123'
const SOURCE = process.env.FB_SOURCE || 'Test'
const officeDebugExpected = process.env.FB_EXPECT_OFFICE || ''
const EPUB_B64 = 'UEsDBBQAAAAAAC8Snl1vYassFAAAABQAAAAIAAAAbWltZXR5cGVhcHBsaWNhdGlvbi9lcHViK3ppcFBLAwQUAAAAAAAvEp5d+I9+fN4AAADeAAAAFgAAAE1FVEEtSU5GL2NvbnRhaW5lci54bWw8P3htbCB2ZXJzaW9uPSIxLjAiPz4KPGNvbnRhaW5lciB2ZXJzaW9uPSIxLjAiIHhtbG5zPSJ1cm46b2FzaXM6bmFtZXM6dGM6b3BlbmRvY3VtZW50OnhtbG5zOmNvbnRhaW5lciI+PHJvb3RmaWxlcz48cm9vdGZpbGUgZnVsbC1wYXRoPSJPRUJQUy9jb250ZW50Lm9wZiIgbWVkaWEtdHlwZT0iYXBwbGljYXRpb24vb2VicHMtcGFja2FnZSt4bWwiLz48L3Jvb3RmaWxlcz48L2NvbnRhaW5lcj5QSwMEFAAAAAAALxKeXWvlzsqFAgAAhQIAABEAAABPRUJQUy9jb250ZW50Lm9wZjw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9InV0Zi04Ij8+CjxwYWNrYWdlIHhtbG5zPSJodHRwOi8vd3d3LmlkcGYub3JnLzIwMDcvb3BmIiB2ZXJzaW9uPSIzLjAiIHVuaXF1ZS1pZGVudGlmaWVyPSJib29raWQiPjxtZXRhZGF0YSB4bWxuczpkYz0iaHR0cDovL3B1cmwub3JnL2RjL2VsZW1lbnRzLzEuMS8iPjxkYzppZGVudGlmaWVyIGlkPSJib29raWQiPnVybjp1dWlkOnJlZy1lcHViPC9kYzppZGVudGlmaWVyPjxkYzp0aXRsZT5SZWdyZXNzaW9uIEVQVUI8L2RjOnRpdGxlPjxkYzpsYW5ndWFnZT5lbjwvZGM6bGFuZ3VhZ2U+PC9tZXRhZGF0YT48bWFuaWZlc3Q+PGl0ZW0gaWQ9Im5hdiIgaHJlZj0ibmF2LnhodG1sIiBtZWRpYS10eXBlPSJhcHBsaWNhdGlvbi94aHRtbCt4bWwiIHByb3BlcnRpZXM9Im5hdiIvPjxpdGVtIGlkPSJjaGFwMSIgaHJlZj0iY2hhcHRlcjEueGh0bWwiIG1lZGlhLXR5cGU9ImFwcGxpY2F0aW9uL3hodG1sK3htbCIvPjxpdGVtIGlkPSJjaGFwMiIgaHJlZj0iY2hhcHRlcjIueGh0bWwiIG1lZGlhLXR5cGU9ImFwcGxpY2F0aW9uL3hodG1sK3htbCIvPjwvbWFuaWZlc3Q+PHNwaW5lPjxpdGVtcmVmIGlkcmVmPSJjaGFwMSIvPjxpdGVtcmVmIGlkcmVmPSJjaGFwMiIvPjwvc3BpbmU+PC9wYWNrYWdlPlBLAwQUAAAAAAAvEp5dYrbh8zABAAAwAQAADwAAAE9FQlBTL25hdi54aHRtbDw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9InV0Zi04Ij8+PGh0bWwgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkveGh0bWwiIHhtbG5zOmVwdWI9Imh0dHA6Ly93d3cuaWRwZi5vcmcvMjAwNy9vcHMiPjxoZWFkPjx0aXRsZT5OYXY8L3RpdGxlPjwvaGVhZD48Ym9keT48bmF2IGVwdWI6dHlwZT0idG9jIj48b2w+PGxpPjxhIGhyZWY9ImNoYXB0ZXIxLnhodG1sIj5DaGFwdGVyIDE8L2E+PC9saT48bGk+PGEgaHJlZj0iY2hhcHRlcjIueGh0bWwiPkNoYXB0ZXIgMjwvYT48L2xpPjwvb2w+PC9uYXY+PC9ib2R5PjwvaHRtbD5QSwMEFAAAAAAALxKeXYOp1dLDAAAAwwAAABQAAABPRUJQUy9jaGFwdGVyMS54aHRtbDw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9InV0Zi04Ij8+PGh0bWwgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkveGh0bWwiPjxoZWFkPjx0aXRsZT5DaGFwdGVyIDE8L3RpdGxlPjwvaGVhZD48Ym9keT48aDE+Q2hhcHRlciBPbmU8L2gxPjxwPkZpcnN0IGJyb3dzZXIgcmVncmVzc2lvbiBwYWdlLjwvcD48L2JvZHk+PC9odG1sPlBLAwQUAAAAAAAvEp5dwGX2QMQAAADEAAAAFAAAAE9FQlBTL2NoYXB0ZXIyLnhodG1sPD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0idXRmLTgiPz48aHRtbCB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94aHRtbCI+PGhlYWQ+PHRpdGxlPkNoYXB0ZXIgMjwvdGl0bGU+PC9oZWFkPjxib2R5PjxoMT5DaGFwdGVyIFR3bzwvaDE+PHA+U2Vjb25kIGJyb3dzZXIgcmVncmVzc2lvbiBwYWdlLjwvcD48L2JvZHk+PC9odG1sPlBLAQIUAxQAAAAAAC8Snl1vYassFAAAABQAAAAIAAAAAAAAAAAAAACAAQAAAABtaW1ldHlwZVBLAQIUAxQAAAAAAC8Snl34j3583gAAAN4AAAAWAAAAAAAAAAAAAACAAToAAABNRVRBLUlORi9jb250YWluZXIueG1sUEsBAhQDFAAAAAAALxKeXWvlzsqFAgAAhQIAABEAAAAAAAAAAAAAAIABTAEAAE9FQlBTL2NvbnRlbnQub3BmUEsBAhQDFAAAAAAALxKeXWK24fMwAQAAMAEAAA8AAAAAAAAAAAAAAIABAAQAAE9FQlBTL25hdi54aHRtbFBLAQIUAxQAAAAAAC8Snl2DqdXSwwAAAMMAAAAUAAAAAAAAAAAAAACAAV0FAABPRUJQUy9jaGFwdGVyMS54aHRtbFBLAQIUAxQAAAAAAC8Snl3AZfZAxAAAAMQAAAAUAAAAAAAAAAAAAACAAVIGAABPRUJQUy9jaGFwdGVyMi54aHRtbFBLBQYAAAAABgAGAHoBAABIBwAAAAA='
const DOCX_B64 = 'UEsDBBQAAAAAAC8Snl3JTxqwrgEAAK4BAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbDw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9IlVURi04IiBzdGFuZGFsb25lPSJ5ZXMiPz4KPFR5cGVzIHhtbG5zPSJodHRwOi8vc2NoZW1hcy5vcGVueG1sZm9ybWF0cy5vcmcvcGFja2FnZS8yMDA2L2NvbnRlbnQtdHlwZXMiPjxEZWZhdWx0IEV4dGVuc2lvbj0icmVscyIgQ29udGVudFR5cGU9ImFwcGxpY2F0aW9uL3ZuZC5vcGVueG1sZm9ybWF0cy1wYWNrYWdlLnJlbGF0aW9uc2hpcHMreG1sIi8+PERlZmF1bHQgRXh0ZW5zaW9uPSJ4bWwiIENvbnRlbnRUeXBlPSJhcHBsaWNhdGlvbi94bWwiLz48T3ZlcnJpZGUgUGFydE5hbWU9Ii93b3JkL2RvY3VtZW50LnhtbCIgQ29udGVudFR5cGU9ImFwcGxpY2F0aW9uL3ZuZC5vcGVueG1sZm9ybWF0cy1vZmZpY2Vkb2N1bWVudC53b3JkcHJvY2Vzc2luZ21sLmRvY3VtZW50Lm1haW4reG1sIi8+PC9UeXBlcz5QSwMEFAAAAAAALxKeXbmBRHEqAQAAKgEAAAsAAABfcmVscy8ucmVsczw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9IlVURi04IiBzdGFuZGFsb25lPSJ5ZXMiPz4KPFJlbGF0aW9uc2hpcHMgeG1sbnM9Imh0dHA6Ly9zY2hlbWFzLm9wZW54bWxmb3JtYXRzLm9yZy9wYWNrYWdlLzIwMDYvcmVsYXRpb25zaGlwcyI+PFJlbGF0aW9uc2hpcCBJZD0icklkMSIgVHlwZT0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL29mZmljZURvY3VtZW50LzIwMDYvcmVsYXRpb25zaGlwcy9vZmZpY2VEb2N1bWVudCIgVGFyZ2V0PSJ3b3JkL2RvY3VtZW50LnhtbCIvPjwvUmVsYXRpb25zaGlwcz5QSwMEFAAAAAAALxKeXfD+akPhAAAA4QAAABEAAAB3b3JkL2RvY3VtZW50LnhtbDw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9IlVURi04IiBzdGFuZGFsb25lPSJ5ZXMiPz4KPHc6ZG9jdW1lbnQgeG1sbnM6dz0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL3dvcmRwcm9jZXNzaW5nbWwvMjAwNi9tYWluIj48dzpib2R5Pjx3OnA+PHc6cj48dzp0PkJyb3dzZXIgUmVncmVzc2lvbiBET0NYPC93OnQ+PC93OnI+PC93OnA+PC93OmJvZHk+PC93OmRvY3VtZW50PlBLAQIUAxQAAAAAAC8Snl3JTxqwrgEAAK4BAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAAALxKeXbmBRHEqAQAAKgEAAAsAAAAAAAAAAAAAAIAB3wEAAF9yZWxzLy5yZWxzUEsBAhQDFAAAAAAALxKeXfD+akPhAAAA4QAAABEAAAAAAAAAAAAAAIABMgMAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAADAAMAuQAAAEIEAAAAAA=='
const here = path.dirname(fileURLToPath(import.meta.url))
const oldDir = path.resolve(here, '../../frontend_old')

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate
  }
  for (const base of [path.join(process.env.HOME || '', '.cache/ms-playwright'), path.join(oldDir, 'node_modules/playwright-core/.local-browsers')]) {
    try {
      for (const entry of fs.readdirSync(base)) {
        if (!entry.startsWith('chromium')) continue
        for (const rel of ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-linux/headless_shell']) {
          const full = path.join(base, entry, rel)
          if (fs.existsSync(full)) return full
        }
      }
    } catch { /* ignore */ }
  }
  return ''
}

const executablePath = findChrome()
if (!executablePath) {
  console.log('BLOCKED: no Chromium/Chrome executable found. Set CHROME_BIN to run browser-regression.mjs.')
  process.exit(2)
}

let chromiumModule
try {
  chromiumModule = await import(path.join(oldDir, 'node_modules/playwright-core/index.mjs'))
} catch {
  try {
    chromiumModule = await import('playwright-core')
  } catch {
    console.log('BLOCKED: playwright-core is not available. Install it or run from a workspace with frontend_old dependencies.')
    process.exit(2)
  }
}
const chromium = chromiumModule.chromium || chromiumModule.default?.chromium

let cookie = ''
async function api(pathname, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const opts = { method, headers: { ...headers } }
  if (cookie) opts.headers.Cookie = cookie
  if (body !== undefined) {
    if (raw) opts.body = body
    else {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
  }
  const res = await fetch(`${BASE}/api/${pathname}`, opts)
  const setCookies = res.headers.getSetCookie?.() || []
  if (setCookies.length) cookie = setCookies.map((c) => c.split(';')[0]).join('; ')
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { res, data }
}

let passed = 0
function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`)
  passed += 1
  console.log(`PASS ${message}`)
}

let shareHash = ''
let debugOfficePatched = false
let originalViewMode = null
let viewModePatched = false
const login = await api(`auth/login?username=${USER}`, { method: 'POST', headers: { 'X-Password': PASS }, raw: true, body: '' })
assert(login.res.status === 200, 'admin login')
const selfBefore = (await api('users?username=self')).data
originalViewMode = selfBefore?.viewMode || 'normal'
if (originalViewMode !== 'normal') {
  await api(`users?username=${USER}`, { method: 'PATCH', body: { which: ['viewMode'], data: { viewMode: 'normal' } } })
  viewModePatched = true
}
if (officeDebugExpected) {
  const patch = await api(`users?username=${USER}`, { method: 'PATCH', body: { which: ['debugOffice'], data: { debugOffice: true } } })
  assert(patch.res.status === 204, 'enable debugOffice for office debug test')
  debugOfficePatched = true
}

const mp3Path = path.join(oldDir, 'tests/playwright-files/subfolderExclusions/endsWithTest.mp3')
const mp4Path = path.join(oldDir, 'tests/playwright-files/myfolder/testdata/sample-640x480.mp4')
const fixtures = [
  ['/browser-reg-audio.mp3', mp3Path],
  ['/browser-reg-video.mp4', mp4Path],
  ['/browser-reg-video.vtt', null, 'WEBVTT\n\n00:00.000 --> 00:02.000\nBrowser subtitle line\n'],
  ['/browser-reg-audio.lrc', null, '[00:00.00]Browser regression line one\n[00:02.00]Browser regression line two\n'],
  ['/browser-reg.html', null, '<!doctype html><html><head><link rel="stylesheet" href="browser-reg.css"></head><body><h1 id="title">HTML Preview Regression</h1><script>parent.__htmlScriptExecuted = true</script></body></html>'],
  ['/browser-reg.css', null, '#title { color: rgb(200, 30, 30); }'],
  ['/browser-reg.epub', null, Buffer.from(EPUB_B64, 'base64')],
  ['/browser-reg-model.stl', null, 'solid triangle\nfacet normal 0 0 1\n outer loop\n  vertex 0 0 0\n  vertex 1 0 0\n  vertex 0 1 0\n endloop\nendfacet\nendsolid triangle\n'],
  ['/browser-reg-model.gltf', null, JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ uri: 'browser-reg-tri.bin', byteLength: 36 }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36, target: 34962 }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }] })],
  ['/browser-reg-tri.bin', null, Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer)],
  ['/browser-reg.docx', null, Buffer.from(DOCX_B64, 'base64')],
  ['/browser-reg-math.md', null, '# Math and Code\n\nInline $E=mc^2$ formula.\n\n$$\\int_0^1 x dx$$\n\n```js\nconst value = 42\n```\n'],
  ['/browser-reg.json', null, '{\n  "b": 2,\n  "a": 1\n}\n'],
  ['/browser-reg-grid.js', null, 'const answer = 42\nfunction run() { return answer }\n'],
  ['/browser-reg-hello.txt', null, 'Browser regression text file\nSecond line\n'],
  ['/browser-reg-slide.png', null, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z2ZkAAAAASUVORK5CYII=', 'base64')],
]
if (officeDebugExpected) {
  fixtures.push(['/browser-reg-office.docx', null, Buffer.from(DOCX_B64, 'base64')])
}
for (const [target, filePath, content] of fixtures) {
  const body = filePath ? fs.readFileSync(filePath) : Buffer.from(content)
  const up = await api(`resources?source=${SOURCE}&path=${target}`, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' }, raw: true })
  assert(up.res.status === 200, `upload fixture ${target}`)
}
await new Promise((resolve) => setTimeout(resolve, 1200))

const browser = await chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: async (data) => { window.__sharedPayload = data },
  })
})
const page = await context.newPage()
const consoleErrors = []
page.on('pageerror', (err) => consoleErrors.push(String(err)))

try {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(async ({ user, pass }) => {
    await fetch(`/api/auth/login?username=${encodeURIComponent(user)}`, { method: 'POST', headers: { 'X-Password': encodeURIComponent(pass) } })
  }, { user: USER, pass: PASS })

  const openPreviewDetails = async () => {
    if ((await page.locator('.preview-details').count()) === 0) {
      await page.getByRole('button', { name: /details|详情/i }).click()
      await page.waitForSelector('.preview-details')
    }
  }

  // PWA install prompt + realtime SSE indicator.
  await page.goto(`${BASE}/files/${SOURCE}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => {
    const ev = new Event('beforeinstallprompt')
    ev.prompt = async () => { window.__pwaPrompted = true }
    ev.userChoice = Promise.resolve({ outcome: 'accepted' })
    window.dispatchEvent(ev)
  })
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: /main menu|主菜单/i }).click()
  const installItem = page.locator('.menu-popover .menu-item').filter({ hasText: /install app|安装应用/i })
  assert(await installItem.count() > 0, 'PWA install action appears when prompt is available')
  await installItem.click()
  await page.waitForTimeout(150)
  assert(await page.evaluate(() => window.__pwaPrompted === true), 'PWA install prompt is invoked')
  await page.waitForSelector('.realtime-status-dot', { timeout: 10000 })
  assert(await page.locator('.realtime-status-dot').isVisible(), 'realtime SSE connection starts and indicator is shown')

  // Audio: synced lyrics lock, EQ, visualizer.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg-audio.mp3`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.media-player--audio')
  await page.getByRole('button', { name: /switch lyrics|切换歌词/i }).click()
  assert(await page.locator('.media-lyric-line').count() >= 2, 'LRC lyrics rendered as timed lines')
  assert(await page.locator('.media-lyric-word').count() >= 4, 'lyrics include word-level karaoke spans')
  await page.evaluate(() => {
    const audio = document.querySelector('.media-audio-element')
    if (audio) {
      audio.currentTime = 1
      audio.dispatchEvent(new Event('timeupdate', { bubbles: true }))
    }
  })
  await page.waitForTimeout(120)
  assert(await page.locator('.media-lyric-word.sung').count() >= 1, 'karaoke lyrics highlight sung words')
  await page.locator('.media-lyrics-controls .adw-dropdown-button').click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^L$/ }).click()
  const offsetRange = page.locator('.media-lyrics-offset input[type=range]')
  await offsetRange.evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(el, '0.5')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.waitForTimeout(100)
  assert(await page.evaluate(() => {
    const style = JSON.parse(localStorage.getItem('filebrowser:lyrics-style') || '{}')
    return style.size === 'large' && Number(style.offset) === 0.5 && Boolean(document.querySelector('.media-lyrics-panel.lyrics-size-large'))
  }), 'lyrics font size and offset controls persist')
  const lockBtn = page.locator('.media-lyrics-header button')
  await lockBtn.click()
  assert((await lockBtn.getAttribute('aria-pressed')) === 'true', 'lyrics lock toggles')
  await page.getByRole('button', { name: 'EQ' }).click()
  await page.waitForSelector('.media-eq-panel')
  assert(await page.locator('.media-eq-row').count() === 5, '5-band equalizer panel opens')
  const firstRange = page.locator('.media-eq-row input[type=range]').first()
  await firstRange.evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(el, '5')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  const eqStored = await page.evaluate(() => JSON.parse(localStorage.getItem('filebrowser:audio-eq') || '[]'))
  assert(eqStored[0] === 5, 'equalizer gain persists and applies')
  await page.locator('.media-eq-presets button').filter({ hasText: 'bass' }).click()
  const eqPresetStored = await page.evaluate(() => JSON.parse(localStorage.getItem('filebrowser:audio-eq') || '[]'))
  assert(eqPresetStored[0] === 7 && eqPresetStored[1] === 4, 'equalizer preset applies')
  await page.locator('.media-eq-header button').click()
  await page.getByRole('button', { name: /可视化工具$|^Visualizer$/i }).click()
  await page.waitForSelector('.media-visualizer')
  await page.getByRole('button', { name: /可视化工具设置|Visualizer settings/i }).click()
  await page.waitForSelector('.media-visualizer-panel')
  assert(await page.locator('.media-visualizer-panel .media-eq-row').count() >= 5, 'visualizer advanced settings panel opens')
  const barRange = page.locator('.media-visualizer-panel input[type=range]').first()
  await barRange.evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(el, '48')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.locator('.media-visualizer-panel .adw-dropdown-button').nth(1).click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^Green$/ }).click()
  await page.locator('.media-visualizer-panel .adw-dropdown-button').nth(2).click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^Stereo$/ }).click()
  await page.waitForTimeout(100)
  const visStored = await page.evaluate(() => JSON.parse(localStorage.getItem('filebrowser:visualizer') || '{}'))
  assert(Number(visStored.barCount) === 48 && visStored.color === 'green' && visStored.channels === 'stereo', 'visualizer settings persist color and channel mode')
  await page.locator('.media-visualizer-panel .media-eq-header button').click()

  // Video: playback modes, queue, speed, subtitles, caption/style.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg-video.mp4`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.media-player--video video')
  const modeButton = page.locator('.media-player-toolbar .adw-dropdown-button').first()
  await modeButton.click()
  assert(await page.locator('.adw-dropdown-option').count() >= 4, 'four playback modes available')
  await page.keyboard.press('Escape')
  const speedButton = page.locator('.media-player-toolbar .adw-dropdown-button').filter({ hasText: '1×' }).first()
  await speedButton.click()
  await page.locator('.adw-dropdown-option').filter({ hasText: '1.5×' }).click()
  assert(await page.locator('.media-player--video video').evaluate((el) => el.playbackRate) === 1.5, 'playback speed applies')
  const subtitleButton = page.locator('.media-player-toolbar .adw-dropdown-button').filter({ hasText: /off|关闭/i }).first()
  await subtitleButton.click()
  await page.locator('.adw-dropdown-option').filter({ hasText: 'browser-reg-video.vtt' }).click()
  await page.waitForTimeout(150)
  assert(await page.locator('.media-player--video video').evaluate((el) => el.textTracks?.[0]?.mode) === 'showing', 'subtitle track can be enabled')
  const captionButton = page.locator('.media-player-toolbar .adw-dropdown-button').filter({ hasText: /^M$/ }).first()
  await captionButton.click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^L$/ }).click()
  assert(await page.locator('.media-player--video video').evaluate((el) => el.classList.contains('caption-size-large')), 'caption size applies')
  const captionStyleButton = page.locator('.media-player-toolbar .adw-dropdown-button').filter({ hasText: /^Dark$/ }).first()
  await captionStyleButton.click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^Light$/ }).click()
  assert(await page.locator('.media-player--video video').evaluate((el) => el.classList.contains('caption-style-light')), 'caption style applies')
  const captionFontButton = page.locator('.media-player-toolbar .adw-dropdown-button').filter({ hasText: /^Sans$/ }).first()
  await captionFontButton.click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^Serif$/ }).click()
  const captionMarginButton = page.locator('.media-player-toolbar .adw-dropdown-button').filter({ hasText: /^Medium$/ }).first()
  await captionMarginButton.click()
  await page.locator('.adw-dropdown-option').filter({ hasText: /^Low$/ }).click()
  await page.waitForTimeout(100)
  assert(await page.locator('.media-player--video video').evaluate((el) => el.classList.contains('caption-font-serif') && el.classList.contains('caption-margin-low')), 'caption font and margin apply')
  const queueButton = page.getByRole('button', { name: /queue|队列/i })
  await queueButton.click()
  await page.waitForSelector('.media-queue-item')
  const queueBefore = await page.locator('.media-queue-item').allTextContents()
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('.media-queue-item')]
    const dt = new DataTransfer()
    items[1].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }))
    items[0].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }))
    items[0].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  })
  await page.waitForTimeout(120)
  const queueAfter = await page.locator('.media-queue-item').allTextContents()
  assert(queueBefore.length >= 2 && queueAfter[0] === queueBefore[1], 'playback queue supports drag reordering')
  await queueButton.click()

  // Slideshow options and editor settings.
  await page.goto(`${BASE}/files/${SOURCE}`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /main menu|主菜单/i }).click()
  await page.locator('.menu-popover .menu-item').filter({ hasText: /slideshow|幻灯片/i }).click()
  await page.waitForSelector('.slideshow-overlay')
  await page.getByRole('button', { name: /slideshow options|幻灯片选项/i }).click()
  const slideLabels = await page.locator('.slideshow-options .check-row').allTextContents()
  assert(slideLabels.some((x) => /fullscreen|全屏/i.test(x)) && slideLabels.some((x) => /enlarge|放大/i.test(x)), 'slideshow fullscreen/enlarge options visible')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.goto(`${BASE}/files/${SOURCE}?slideshow=1`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.slideshow-overlay')
  await page.waitForSelector('.slideshow-layer.active')
  assert(await page.locator('.slideshow-layer.active').count() === 1, 'slideshow starts from ?slideshow=1 and uses crossfade layers')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  await page.goto(`${BASE}/files/${SOURCE}?slideshow=1&start=browser-reg-video.mp4`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.slideshow-overlay')
  await page.waitForFunction(() => document.querySelector('.slideshow-filename')?.textContent?.includes('browser-reg-video.mp4'), { timeout: 10000 })
  assert(true, 'slideshow start query opens requested file')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(120)

  // Grid code highlighting in inline text preview.
  await page.goto(`${BASE}/files/${SOURCE}`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(document.querySelector('.file-card[aria-label="browser-reg-grid.js"] .file-card-text-preview .hljs-keyword')), { timeout: 15000 })
  assert(true, 'grid inline code preview applies syntax highlighting')
  await page.waitForSelector('.file-card-folder-badge')
  assert(await page.locator('.file-card-folder-badge').count() >= 1, 'folder cards show folder badge over preview')

  await page.goto(`${BASE}/settings?category=appearance`, { waitUntil: 'networkidle' })
  assert(await page.locator('.prefs-group').filter({ hasText: /editor settings|编辑器设置/i }).count() > 0, 'editor settings section visible')

  // Ace editor save flow.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg-hello.txt`, { waitUntil: 'networkidle' })
  assert(await page.locator('.preview-details').count() === 0, 'file details are hidden by default')
  await openPreviewDetails()
  await page.getByRole('button', { name: /^edit$|^编辑$/i }).click()
  await page.waitForSelector('.code-editor.ace_editor')
  const original = await api(`resources?source=${SOURCE}&path=/browser-reg-hello.txt&content=true`)
  await page.evaluate(() => {
    const editor = document.querySelector('.code-editor')?.env?.editor
    editor?.setValue('browser regression edited', -1)
  })
  await page.locator('.preview-text-actions button').filter({ hasText: /save|保存/i }).click()
  await page.waitForTimeout(400)
  const after = await api(`resources?source=${SOURCE}&path=/browser-reg-hello.txt&content=true`)
  assert(after.data?.content === 'browser regression edited', 'Ace editor saves content through backend')
  await openPreviewDetails()
  await page.getByRole('button', { name: /^edit$|^编辑$/i }).click()
  await page.waitForSelector('.code-editor.ace_editor')
  await page.evaluate(() => {
    const editor = document.querySelector('.code-editor')?.env?.editor
    editor?.setValue('save and exit value', -1)
  })
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: /cancel|取消/i }).click()
  await page.waitForSelector('dialog[open]')
  const dialogButtons = await page.locator('dialog[open] .response-area .btn').allTextContents()
  assert(dialogButtons.length === 3 && dialogButtons.some((x) => /save and exit|保存并退出/i.test(x)), 'unsaved dialog offers save-and-exit branch')
  await page.locator('dialog[open] .response-area .btn').filter({ hasText: /save and exit|保存并退出/i }).click()
  await page.waitForTimeout(500)
  const savedExit = await api(`resources?source=${SOURCE}&path=/browser-reg-hello.txt&content=true`)
  assert(savedExit.data?.content === 'save and exit value' && !page.url().endsWith('/browser-reg-hello.txt'), 'save-and-exit saves then leaves editor')
  await api(`resources?source=${SOURCE}&path=/browser-reg-hello.txt`, { method: 'PUT', body: original.data?.content ?? 'hello from test', headers: { 'Content-Type': 'text/plain' }, raw: true })
  // HTML sandbox preview.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg.html`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('.html-preview-frame')?.contentDocument?.querySelector('#title'))
  const htmlPreview = await page.evaluate(() => {
    const frame = document.querySelector('.html-preview-frame')
    const doc = frame?.contentDocument
    const title = doc?.querySelector('#title')
    return { title: title?.textContent || '', color: title ? getComputedStyle(title).color : '', scriptRan: window.__htmlScriptExecuted === true }
  })
  assert(htmlPreview.title === 'HTML Preview Regression' && htmlPreview.color === 'rgb(200, 30, 30)' && !htmlPreview.scriptRan, 'HTML preview renders styles in sandbox without scripts')

  if (!officeDebugExpected) {
    // EPUB reader.
    await page.goto(`${BASE}/files/${SOURCE}/browser-reg.epub`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.epub-viewer-stage.ready')
    await page.waitForFunction(() => /Chapter One/.test(document.querySelector('.epub-viewer-stage iframe')?.contentDocument?.body?.innerText || ''))
    await page.getByRole('button', { name: /next|下一页/i }).click()
    await page.waitForFunction(() => /Chapter Two/.test(document.querySelector('.epub-viewer-stage iframe')?.contentDocument?.body?.innerText || ''))
    await page.getByRole('button', { name: /table of contents|目录/i }).click()
    await page.waitForSelector('.epub-toc-item')
    await page.locator('.epub-toc-item').filter({ hasText: 'Chapter 1' }).click()
    await page.waitForFunction(() => /Chapter One/.test(document.querySelector('.epub-viewer-stage iframe')?.contentDocument?.body?.innerText || ''))
    assert(await page.locator('.epub-toc-panel').count() === 0, 'EPUB table of contents navigates chapters')
    await page.getByRole('button', { name: /next|下一页/i }).click()
    await page.waitForFunction(() => /Chapter Two/.test(document.querySelector('.epub-viewer-stage iframe')?.contentDocument?.body?.innerText || ''))
    await page.waitForFunction(() => location.hash.includes('epubcfi='))
    await page.waitForTimeout(600)
    const cfiHash = await page.evaluate(() => location.hash)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('.epub-viewer-stage.ready')
    await page.waitForFunction(() => /Chapter Two/.test(document.querySelector('.epub-viewer-stage iframe')?.contentDocument?.body?.innerText || ''))
    assert(cfiHash.includes('epubcfi='), 'EPUB CFI is persisted in URL and restored after reload')
  }

  // 3D viewer.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg-model.stl`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.three-viewer-stage canvas')
  const modelText = await page.locator('.three-viewer-toolbar').innerText()
  assert(/reset|重置/i.test(modelText) && /auto-rotate|自动旋转/i.test(modelText), '3D viewer renders model with controls')
  assert(await page.locator('.three-viewer-toolbar').evaluate((el) => getComputedStyle(el).borderRadius === '14px'), '3D toolbar radii are concentric')
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg-model.gltf`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.three-viewer-stage canvas')
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((entry) => entry.name.includes('browser-reg-tri.bin')), { timeout: 15000 })
  assert(await page.locator('.three-viewer-state.error').count() === 0, '3D glTF external buffer resolves through file API')

  // Markdown math and code highlighting.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg-math.md`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.preview-markdown')
  await page.waitForSelector('.preview-markdown .katex')
  assert(await page.locator('.preview-markdown .katex').count() >= 2, 'Markdown renders inline and block math')
  assert(await page.locator('.preview-markdown .hljs-keyword').count() >= 1, 'Markdown highlights fenced code')
  await openPreviewDetails()
  await page.getByRole('button', { name: /^edit$|^编辑$/i }).click()
  await page.waitForSelector('.editor-md-toolbar')
  const mdEditorWidth = await page.locator('.preview-markdown-split .code-editor').evaluate((el) => el.getBoundingClientRect().width)
  assert(mdEditorWidth > 360, 'Markdown split editor uses available width')
  await page.getByRole('button', { name: /bold|加粗/i }).click()
  const mdValue = await page.evaluate(() => document.querySelector('.code-editor')?.env?.editor?.getValue() || '')
  assert(mdValue.includes('**'), 'Markdown toolbar inserts formatting')
  await page.getByRole('button', { name: /cancel|取消/i }).click()
  await page.locator('dialog[open] .response-area .btn').filter({ hasText: /discard|放弃/i }).click()

  // JSON formatting and editor stats.
  await page.goto(`${BASE}/files/${SOURCE}/browser-reg.json`, { waitUntil: 'networkidle' })
  await openPreviewDetails()
  await page.getByRole('button', { name: /^edit$|^编辑$/i }).click()
  await page.waitForSelector('.code-editor.ace_editor')
  await page.evaluate(() => {
    const editor = document.querySelector('.code-editor')?.env?.editor
    editor?.setValue('{"b":2,"a":1}', -1)
  })
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: /format json|json 格式/i }).click()
  await page.waitForTimeout(150)
  const formattedValue = await page.evaluate(() => document.querySelector('.code-editor')?.env?.editor?.getValue() || '')
  assert(formattedValue.includes('\n  "a": 1'), 'JSON format inserts indentation')
  await page.getByRole('button', { name: /cancel|取消/i }).click()
  await page.locator('dialog[open] .response-area .btn').filter({ hasText: /discard|放弃/i }).click()

  if (!officeDebugExpected) {
    // DOCX fallback preview.
    await page.goto(`${BASE}/files/${SOURCE}/browser-reg.docx`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.docx-preview')
    assert((await page.locator('.docx-preview').innerText()).includes('Browser Regression DOCX'), 'DOCX fallback renders document')
  }

  // Appearance preview settings group.
  await page.goto(`${BASE}/settings?category=appearance`, { waitUntil: 'networkidle' })
  const previewGroupRows = await page.locator('.prefs-group').filter({ hasText: /previews|预览/i }).first().locator('.switch-row').count()
  assert(previewGroupRows >= 7, 'preview settings group exposes thumbnail/popup/autoplay options')

  // Native system share action in file context menu.
  await page.goto(`${BASE}/files/${SOURCE}`, { waitUntil: 'networkidle' })
  const helloCard = page.locator('.file-row, .file-card').filter({ hasText: 'browser-reg-hello.txt' }).first()
  await helloCard.dispatchEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })
  await page.waitForSelector('.context-menu .menu-item')
  const nativeShareItem = page.locator('.context-menu .menu-item').filter({ hasText: /share via system|通过系统分享/i })
  assert(await nativeShareItem.count() > 0, 'native system share action appears in context menu')
  await nativeShareItem.click()
  await page.waitForTimeout(300)
  const shared = await page.evaluate(() => window.__sharedPayload || null)
  assert(shared && String(shared.url || '').includes('/api/resources/download'), 'native share passes download URL to system share sheet')

  // Halloween event theme.
  await page.goto(`${BASE}/settings?category=appearance`, { waitUntil: 'networkidle' })
  const themeCombo = page.locator('.prefs-group').first().locator('.combo-row').first()
  await themeCombo.click()
  await page.locator('.combo-option').filter({ hasText: /halloween|万圣节/i }).click()
  await page.waitForTimeout(200)
  assert(await page.evaluate(() => document.documentElement.classList.contains('halloween-theme') && Boolean(document.querySelector('.halloween-lightning'))), 'Halloween event theme applies class and lightning overlay')
  await themeCombo.click()
  await page.locator('.combo-option').filter({ hasText: /follow system|跟随系统/i }).click()
  await page.waitForTimeout(150)

  // Public share sidebar and info dialog.
  const shareCreate = await api('share', {
    method: 'POST',
    body: {
      path: '/', source: SOURCE, expires: '', unit: 'hours', shareType: 'normal',
      title: 'Browser Regression Share', description: 'Share description',
      allowCreate: false, allowModify: false, allowDelete: false, allowReplacements: false,
      maxBandwidth: 0, downloadsLimit: 0, showHidden: false, hash: '',
      sidebarLinks: [
        { name: 'Info', category: 'shareInfo', target: '#', icon: 'info' },
        { name: 'Example', category: 'custom', target: 'https://example.com', icon: 'folder' },
      ],
    },
  })
  shareHash = shareCreate.data?.hash || ''
  assert(shareCreate.res.status === 200 && Boolean(shareHash), 'create public share for browser check')
  await page.goto(`${BASE}/public/share/${shareHash}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.public-share-sidebar')
  const sidebarText = await page.locator('.public-share-sidebar').innerText()
  assert(sidebarText.includes('Example') && sidebarText.includes('Info'), 'public share sidebar links render')
  await page.locator('.public-share-sidebar .sidebar-item').filter({ hasText: 'Info' }).click()
  await page.waitForSelector('dialog[open]')
  assert((await page.locator('dialog[open]').innerText()).includes(`/public/share/${shareHash}`), 'public share info dialog shows share URL')
  await page.locator('dialog[open] .response-area .btn').first().click()

  // Optional Office/WOPI debug checks against a configured backend/stub.
  if (officeDebugExpected) {
    await page.goto(`${BASE}/files/${SOURCE}/browser-reg-office.docx`, { waitUntil: 'networkidle' })
    await page.waitForSelector('dialog[open]', { timeout: 15000 })
    const debugText = await page.locator('dialog[open]').innerText()
    assert(/OnlyOffice debug|OnlyOffice 调试/i.test(debugText), 'office debug dialog opens')
    assert(officeDebugExpected === 'collabora' ? /WOPI/.test(debugText) && /collabora/i.test(debugText) : /OnlyOffice/i.test(debugText), 'office debug shows expected product')
    assert(/browser-reg-office\.docx/.test(debugText), 'office debug shows document name')
  }

  assert(consoleErrors.length === 0, `no uncaught page errors${consoleErrors.length ? `: ${consoleErrors[0]}` : ''}`)
  console.log(`ALL BROWSER PASS (${passed} checks)`)
} finally {
  await browser.close()
  if (shareHash) {
    try { await api(`share?hash=${encodeURIComponent(shareHash)}`, { method: 'DELETE' }) } catch { /* ignore */ }
  }
  if (debugOfficePatched) {
    try { await api(`users?username=${USER}`, { method: 'PATCH', body: { which: ['debugOffice'], data: { debugOffice: false } } }) } catch { /* ignore */ }
  }
  if (viewModePatched) {
    try { await api(`users?username=${USER}`, { method: 'PATCH', body: { which: ['viewMode'], data: { viewMode: originalViewMode } } }) } catch { /* ignore */ }
  }
  if (fixtures.length) {
    try { await api('resources/bulk', { method: 'DELETE', body: fixtures.map(([target]) => ({ source: SOURCE, path: target })) }) } catch { /* ignore */ }
  }
}
