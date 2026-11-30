// Reopen the wallet on regtest, list assets, and capture the final screenshot.
// Uses the same mnemonic so it must show the ZSRGB holding issued earlier.

import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync } from 'node:fs'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'
const wallet = JSON.parse(readFileSync(`${OUT}\\wallet.json`, 'utf8'))

const browser = await chromium.launch({ executablePath: EXE, headless: true })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto(
  `http://127.0.0.1:5199/?mnemonic=${encodeURIComponent(wallet.mnemonic)}`,
  { waitUntil: 'load' },
)
await page.selectOption('#network', 'regtest')
await page.waitForTimeout(400)

await page.click('#btnConnect')
await page.waitForFunction(
  () => {
    const el = document.getElementById('addr')
    const t = el ? el.textContent.trim() : ''
    return t.length > 10 && t !== '-'
  },
  { timeout: 180_000 },
)
await page.waitForFunction(() => document.getElementById('btc').textContent.trim().length > 3, {
  timeout: 180_000,
}).catch(() => {})

const assetsDisabled = await page.isDisabled('#btnAssets').catch(() => 'n/a')
console.log('btnAssets disabled?', assetsDisabled)
await page.click('#btnAssets', { force: true })
await page.waitForTimeout(15_000)

const log = await page.evaluate(() => document.getElementById('log').innerText)
const at = log.lastIndexOf('listAssets')
console.log('\n--- log window ---')
console.log(at > 0 ? log.slice(Math.max(0, at - 300)) : log.slice(-1500))

const assets = await page.evaluate(() => (document.getElementById('assets')?.innerText || '').trim())
const addr = (await page.textContent('#addr')).trim()
const btc = (await page.textContent('#btc')).trim()
const cid = (await page.textContent('#contractId')).trim()

console.log('\naddress    :', addr)
console.log('btc        :', btc)
console.log('contractId :', cid)
console.log('assets     :\n' + assets)

// mask the mnemonic before the screenshot leaves the box
await page.evaluate(() => {
  const el = document.getElementById('mnemonic')
  if (el) el.value = '•••• (12 words, redacted in screenshot) ••••'
})
await page.screenshot({ path: `${OUT}\\regtest-assets.png`, fullPage: true })

writeFileSync(
  `${OUT}\\asset-list.json`,
  JSON.stringify({ addr, btc, contractId: cid, assetsText: assets, logTail: log.split('\n').slice(-18) }, null, 2),
  'utf8',
)

await browser.close()
