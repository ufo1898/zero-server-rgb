// Measure how a browser-side Esplora client actually behaves under the burst
// load rgb-lib generates (it fans out one /scripthash/<hash>/txs per derived
// address — 20+ in the first sync).
//
// The failure mode we are chasing: HTTP 200 with `Access-Control-Allow-Origin: *`
// when tested one request at a time, but `blocked by CORS policy` in the tab.
// That signature means the CDN answered some of the burst with an error
// response (429/503) that carries no CORS header, so the browser reports it as
// a CORS failure rather than a rate limit.
//
// Run: node cors-probe.mjs

import { chromium } from 'playwright-core'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'

const TARGETS = [
  { name: 'mempool.space/signet', base: 'https://mempool.space/signet/api' },
  { name: 'blockstream.info/signet', base: 'https://blockstream.info/signet/api' },
  { name: 'mutinynet', base: 'https://mutinynet.com/api' },
  { name: 'mempool.space/testnet4', base: 'https://mempool.space/testnet4/api' },
]

const browser = await chromium.launch({ executablePath: EXE, headless: true })
const ctx = await browser.newContext()
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:5199/', { waitUntil: 'domcontentloaded' })

const results = []

for (const t of TARGETS) {
  // 24 parallel scripthash lookups, mirroring a fresh wallet sync
  const res = await page.evaluate(async (base) => {
    const hashes = Array.from({ length: 24 }, (_, i) => {
      const buf = new Uint8Array(32)
      for (let j = 0; j < 32; j++) buf[j] = (i * 37 + j * 11 + 7) & 0xff
      return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('')
    })
    const t0 = performance.now()
    const settled = await Promise.allSettled(
      hashes.map((h) =>
        fetch(`${base}/scripthash/${h}/txs`, { headers: { Accept: 'application/json' } }).then(async (r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          await r.text()
          return r.status
        }),
      ),
    )
    const ms = Math.round(performance.now() - t0)
    const ok = settled.filter((s) => s.status === 'fulfilled').length
    const errs = {}
    for (const s of settled) {
      if (s.status === 'rejected') {
        const msg = String(s.reason?.message || s.reason)
        errs[msg] = (errs[msg] || 0) + 1
      }
    }
    return { ok, fail: settled.length - ok, ms, errs }
  }, t.base)

  const row = { target: t.name, ...res }
  results.push(row)
  console.log(`${t.name.padEnd(26)} ok=${String(res.ok).padStart(2)}/24  fail=${String(res.fail).padStart(2)}  ${res.ms}ms  ${JSON.stringify(res.errs)}`)
}

// Second pass: single sequential request, to separate "burst" from "broken"
console.log('\n--- sequential single request (control) ---')
for (const t of TARGETS) {
  const r = await page.evaluate(async (base) => {
    try {
      const h = '00'.repeat(32)
      const res = await fetch(`${base}/scripthash/${h}/txs`, { headers: { Accept: 'application/json' } })
      return `HTTP ${res.status}`
    } catch (e) {
      return 'BLOCKED: ' + e.message
    }
  }, t.base)
  console.log(`${t.name.padEnd(26)} ${r}`)
}

await browser.close()
console.log('\nJSON ' + JSON.stringify(results))
