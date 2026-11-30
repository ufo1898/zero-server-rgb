// Mint a persistent test wallet: create it once, capture the mnemonic and the
// address, save them, then reload the page with ?mnemonic=… and confirm the
// same address comes back. Proves the wallet is reproducible before we spend
// any faucet coins on it.

import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'
const BASE = 'http://127.0.0.1:5199/'
const NETWORK = 'signet'

const browser = await chromium.launch({ executablePath: EXE, headless: true })

// --- pass 1: fresh wallet -------------------------------------------------
const ctx1 = await browser.newContext()
const p1 = await ctx1.newPage()
await p1.goto(BASE, { waitUntil: 'load' })
await p1.selectOption('#network', NETWORK)
await p1.click('#btnConnect')
await p1.waitForFunction(() => {
  const el = document.getElementById('addr')
  return el && el.textContent.trim() !== '—' && el.textContent.trim().length > 10
}, { timeout: 180_000 })

const addr1 = (await p1.textContent('#addr')).trim()
const mnemonic = await p1.evaluate(() => window.__zsrgb.lastMnemonic)
const fingerprint = (await p1.evaluate(() => document.getElementById('log').innerText)).match(/masterFingerprint=(\w+)/)?.[1]

// wait for the first sync so the balance is settled
await p1.waitForFunction(() => document.getElementById('btc').textContent.trim() !== '—', { timeout: 180_000 }).catch(() => {})
const bal1 = (await p1.textContent('#btc')).trim()
const log1 = await p1.evaluate(() => document.getElementById('log').innerText)

console.log('PASS1 address   :', addr1)
console.log('PASS1 mnemonic  :', mnemonic ? `${mnemonic.split(' ').length} words` : 'MISSING')
console.log('PASS1 fingerprint:', fingerprint)
console.log('PASS1 balance   :', bal1)

writeFileSync(
  `${OUT}\\wallet.json`,
  JSON.stringify({ network: NETWORK, mnemonic, address: addr1, fingerprint, indexer: 'https://blockstream.info/signet/api', createdAt: new Date().toISOString() }, null, 2),
  'utf8',
)
await ctx1.close()

// --- pass 2: reopen with the same mnemonic, different profile -------------
const ctx2 = await browser.newContext()
const p2 = await ctx2.newPage()
await p2.goto(`${BASE}?mnemonic=${encodeURIComponent(mnemonic)}`, { waitUntil: 'load' })
await p2.selectOption('#network', NETWORK)
await p2.click('#btnConnect')
await p2.waitForFunction(() => {
  const el = document.getElementById('addr')
  return el && el.textContent.trim() !== '—' && el.textContent.trim().length > 10
}, { timeout: 180_000 })
const addr2 = (await p2.textContent('#addr')).trim()

console.log('PASS2 address   :', addr2)
console.log('DETERMINISTIC   :', addr1 === addr2 ? 'YES ✅' : 'NO ❌')

await browser.close()
