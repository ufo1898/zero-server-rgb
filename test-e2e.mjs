// End-to-end check for Zero-Server RGB.
// Launches a real Chromium, opens the built app, creates a wallet against a
// public Esplora endpoint, and reports what actually happened.
//
// Run: node test-e2e.mjs [network]

import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'

const EXE = process.argv[3] || 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const URL = 'http://127.0.0.1:5199/'
const NETWORK = process.argv[2] || 'signet'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'

const logs = []
const t0 = Date.now()
const stamp = () => `[${((Date.now() - t0) / 1000).toFixed(1)}s]`

const browser = await chromium.launch({
  executablePath: EXE,
  headless: true,
  args: ['--enable-features=SharedArrayBuffer', '--disable-dev-shm-usage'],
})

const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
const page = await ctx.newPage()

page.on('console', (m) => {
  const t = m.text()
  if (/favicon|Download the React/i.test(t)) return
  logs.push(`${stamp()} [console:${m.type()}] ${t}`)
})
page.on('pageerror', (e) => {
  logs.push(`${stamp()} [pageerror] ${e.message}`)
})
page.on('requestfailed', (r) => {
  const u = r.url()
  logs.push(`${stamp()} [reqfail] ${u} — ${r.failure()?.errorText}`)
})
page.on('response', async (r) => {
  const u = r.url()
  if (/esplora|mempool|blockstream|utexo/i.test(u)) {
    logs.push(`${stamp()} [net] ${r.status()} ${u.slice(0, 130)}`)
  }
})

console.log(JSON.stringify({ step: 'goto', network: NETWORK }))
await page.goto(URL, { waitUntil: 'load', timeout: 60_000 })
logs.push(`${stamp()} page loaded, title=${await page.title()}`)

// WASM engine is fetched on first create(); give the tab time to settle.
await page.waitForTimeout(1200)

// pick network
await page.selectOption('#network', NETWORK)
logs.push(`${stamp()} network selected: ${NETWORK} (indexer follows)`)

// click connect
console.log(JSON.stringify({ step: 'connect' }))
await page.click('#btnConnect')

// wait for an address to appear
let addr = null
try {
  await page.waitForFunction(
    () => {
      const el = document.getElementById('addr')
      return el && el.textContent && el.textContent.trim() !== '—' && el.textContent.trim().length > 10
    },
    { timeout: 180_000 },
  )
  addr = (await page.textContent('#addr'))?.trim()
  logs.push(`${stamp()} ADDRESS: ${addr}`)
} catch {
  logs.push(`${stamp()} TIMEOUT waiting for address`)
}

// rgb-lib syncs by fanning out one Esplora lookup per derived address, so the
// balance lands well after the address does. Wait for it rather than sampling
// too early.
let btc = null
try {
  await page.waitForFunction(
    () => {
      const el = document.getElementById('btc')
      return el && el.textContent && el.textContent.trim() !== '—'
    },
    { timeout: 180_000 },
  )
  btc = (await page.textContent('#btc'))?.trim()
  logs.push(`${stamp()} BALANCE: ${btc}`)
} catch {
  btc = (await page.textContent('#btc'))?.trim()
  logs.push(`${stamp()} TIMEOUT waiting for balance (still ${btc})`)
}
const badge = (await page.textContent('#walletBadge'))?.trim()
const seedText = (await page.evaluate(() => document.getElementById('seedBox')?.innerText || ''))?.trim()
const domLog = (await page.evaluate(() => document.getElementById('log')?.innerText || '')).trim()

// try listing assets too
if (addr) {
  console.log(JSON.stringify({ step: 'listAssets' }))
  try {
    await page.click('#btnAssets', { timeout: 5000 })
    await page.waitForTimeout(8000)
  } catch (e) {
    logs.push(`${stamp()} listAssets click failed: ${e.message}`)
  }
}
const assetsText = (await page.evaluate(() => document.getElementById('assets')?.innerText || '')).trim()

await page.screenshot({ path: `${OUT}\\shot-${NETWORK}.png`, fullPage: true })

const report = { network: NETWORK, address: addr, btcBalance: btc, badge, seedShown: !!seedText, assetsText, domLog, logs }
await browser.close()

writeFileSync(`${OUT}\\e2e-report-${NETWORK}.json`, JSON.stringify(report, null, 2), 'utf8')

console.log('\n========== RESULT ==========')
console.log('badge   :', badge)
console.log('address :', addr)
console.log('btc     :', btc)
console.log('assets  :', assetsText || '(none)')
console.log('\n========== PAGE LOG ==========')
console.log(domLog)
console.log('\n========== BROWSER EVENTS ==========')
console.log(logs.join('\n'))
