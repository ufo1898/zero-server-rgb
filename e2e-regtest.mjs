// End-to-end RGB20 issuance on a self-hosted regtest chain.
//
// Everything is local: bitcoind + electrs live in Docker on the Tokyo box,
// their Esplora REST endpoint is tunneled to 127.0.0.1:30000, and this browser
// wallet talks to it over plain HTTP. No faucet, no Cloudflare, no public
// indexer, no node on the client machine.
//
// Steps: open wallet → mine coins to it → confirm → refresh balance → issue.

import { chromium } from 'playwright-core'
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'
const BASE = 'http://127.0.0.1:5199/'
const SSH = 'ssh -o BatchMode=yes -o ConnectTimeout=20 006'
const CLI = 'sudo docker exec bitcoin bitcoin-cli -regtest -rpcuser=admin1 -rpcpassword=123'
const MINER = 'bcrt1pv4zf3qnvt9fu2pjfahh7r0g96dvdudrp2mkanrlkyn0h5snd84pstr77ww'

function rpc(args) {
  const cmd = `${SSH} "${CLI} ${args}"`
  const out = execSync(cmd, { encoding: 'utf8', timeout: 120_000 })
  return out
    .split('\n')
    .filter((l) => !/WARNING|post-quantum|store now|may need to be upgraded/.test(l))
    .join('\n')
    .trim()
}

const wallet = JSON.parse(readFileSync(`${OUT}\\wallet.json`, 'utf8'))
console.log(`using mnemonic (${wallet.mnemonic.split(' ').length} words), prior signet address ${wallet.address}`)

const report = { at: new Date().toISOString(), steps: [] }
const note = (step, data) => {
  report.steps.push({ step, ...data })
  console.log(`[${step}]`, JSON.stringify(data))
}

const browser = await chromium.launch({ executablePath: EXE, headless: true })
const ctx = await browser.newContext()
const page = await ctx.newPage()
const pageLog = []
page.on('console', (m) => pageLog.push(m.text()))

await page.goto(`${BASE}?mnemonic=${encodeURIComponent(wallet.mnemonic)}`, { waitUntil: 'load' })
await page.selectOption('#network', 'regtest')
await page.waitForTimeout(500)
const idx = await page.inputValue('#indexer')
note('setup', { network: 'regtest', indexer: idx })

// --- open the wallet ------------------------------------------------------
await page.click('#btnConnect')
await page.waitForFunction(
  () => {
    const el = document.getElementById('addr')
    return el && el.textContent.trim() !== '—' && el.textContent.trim().length > 10
  },
  { timeout: 180_000 },
)
const addr = (await page.textContent('#addr')).trim()
note('address', { addr })

// regtest addresses are bcrt1…
if (!addr.startsWith('bcrt1')) {
  console.error(`unexpected prefix, expected bcrt1 got ${addr.slice(0, 8)}`)
  await browser.close()
  process.exit(2)
}

// --- fund it from the miner wallet ---------------------------------------
const before = rpc(`getblockcount`)
const sendOut = rpc(`-rpcwallet=test sendtoaddress ${addr} 1.0`)
note('fund', { txid: sendOut, heightBefore: before })

const mined = rpc(`-rpcwallet=test generatetoaddress 1 ${MINER}`)
const heightAfter = rpc('getblockcount')
note('confirm', { blockhash: mined.split('\n')[0], height: heightAfter })

// let electrs index the new block
let tip = ''
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 2000))
  tip = execSync(`curl -s --max-time 8 http://127.0.0.1:30000/blocks/tip/height`, { encoding: 'utf8' }).trim()
  if (tip === heightAfter) break
}
note('indexed', { esploraTip: tip, expect: heightAfter })

// --- refresh the wallet balance ------------------------------------------
await page.click('#btnRefresh').catch(() => {})
let btcText = ''
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(3000)
  btcText = (await page.textContent('#btc')).trim()
  const m = btcText.match(/settled:\s*(\d+)/)
  if (m && Number(m[1]) > 0) break
}
note('balance', { btc: btcText })

// --- issue an RGB20 asset -------------------------------------------------
// Pass 1 creates a colorable UTXO (one on-chain tx). Regtest needs a block
// before that UTXO is spendable, so mine, refresh, then issue for real.
const readLog = () => page.evaluate(() => document.getElementById('log').innerText)

await page.fill('#ticker', 'ZSRGB')
await page.fill('#precision', '0')
await page.fill('#assetName', 'Zero Server RGB Demo')
await page.fill('#amounts', '1000')
await page.click('#btnIssue')

let pass1 = false
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(3000)
  const t = await readLog()
  if (/createUtxos 完成/.test(t)) { pass1 = true; break }
  if (/发币失败/.test(t.split('\n').slice(-3).join('\n'))) break
}
note('createUtxos', { done: pass1 })

if (pass1) {
  const bh = rpc(`-rpcwallet=test generatetoaddress 1 ${MINER}`)
  const hh = rpc('getblockcount')
  note('confirmUtxo', { height: hh })
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 2000))
    const tip2 = execSync('curl -s --max-time 8 http://127.0.0.1:30000/blocks/tip/height', { encoding: 'utf8' }).trim()
    if (tip2 === hh) break
  }
  await page.click('#btnRefresh')
  await page.waitForTimeout(10_000)

  await page.click('#btnIssue')
}

let issued = null
for (let i = 0; i < 80; i++) {
  await page.waitForTimeout(3000)
  const cid = (await page.textContent('#contractId')).trim()
  if (cid && cid !== '—') { issued = cid; break }
  const txt = await readLog()
  if (/发币失败/.test(txt.split('\n').slice(-3).join('\n'))) break
}
const fullLog = await readLog()
note('issue', { contractId: issued })

// --- confirm the asset shows up in the same wallet instance ---------------
if (issued) {
  await page.click('#btnAssets')
  await page.waitForTimeout(10_000)
  const listed = await page.evaluate(() => (document.getElementById('assets')?.innerText || '').trim())
  const raw = await readLog()
  const m = raw.match(/listAssets 原始返回：(.*)/)
  note('listAssets', { rendered: listed, raw: m ? m[1].slice(0, 400) : null })
}

const assetsText = await page.evaluate(() => (document.getElementById('assets')?.innerText || '').slice(0, 800))
note('assets', { listed: assetsText })

await page.evaluate(() => {
  const el = document.getElementById('mnemonic')
  if (el) el.value = '•••• (12 words, redacted) ••••'
})
await page.screenshot({ path: `${OUT}\\regtest-issued.png`, fullPage: true })

report.addr = addr
report.contractId = issued
report.pageLog = fullLog.split('\n').slice(-40)
report.assets = assetsText
writeFileSync(`${OUT}\\e2e-regtest-report.json`, JSON.stringify(report, null, 2), 'utf8')

console.log('\n========== RESULT ==========')
console.log('address    :', addr)
console.log('btc        :', btcText)
console.log('contractId :', issued || '(none)')
console.log('assets     :', assetsText.replace(/\n/g, ' | ').slice(0, 300))
console.log('\n========== PAGE LOG ==========')
console.log(fullLog.split('\n').slice(-30).join('\n'))

await browser.close()
