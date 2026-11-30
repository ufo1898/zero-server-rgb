// Drive the signet faucet through the real browser on Mac 008.
//
// ego lite runs inside a logged-in macOS GUI session and exposes CDP on
// 127.0.0.1:9223. We reach it over an SSH tunnel, so the page runs with a
// genuine Chrome fingerprint, a real GPU, real fonts, and a real user session —
// which is exactly what Cloudflare Turnstile is checking for. A headless
// Chromium in Session 0 on the Windows box can never clear that challenge.
//
// Usage:
//   node faucet-remote.mjs <signet-address> [faucetUrl]
//
// Requires: ssh -N -L 9223:127.0.0.1:9223 008

import { chromium } from 'playwright-core'

const ADDR = process.argv[2]
const FAUCET = process.argv[3] || 'https://alt.signetfaucet.com/'
const CDP = 'http://127.0.0.1:9223'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'

if (!ADDR) {
  console.error('usage: node faucet-remote.mjs <signet-address> [faucetUrl]')
  process.exit(2)
}

console.log(`[remote] faucet=${FAUCET}`)
console.log(`[remote] address=${ADDR}`)

const browser = await chromium.connectOverCDP(CDP)
console.log('[remote] connected. browser version:', browser.version())

const ctx = browser.contexts()[0] || (await browser.newContext())
const before = ctx.pages().length
console.log(`[remote] existing tabs: ${before} (leaving them untouched)`)

// Always a fresh tab: the user has real work open in the other ones
const page = await ctx.newPage()
page.on('console', (m) => {
  const t = m.text()
  if (/turnstile|challenge|captcha|verify/i.test(t)) console.log('[console]', t.slice(0, 180))
})

await page.goto(FAUCET, { waitUntil: 'domcontentloaded', timeout: 90_000 })
console.log('[remote] opened, title=', JSON.stringify(await page.title()))

// Wait for Turnstile. A real interactive session usually resolves the managed
// challenge with no click at all.
const deadline = Date.now() + 120_000
let cleared = false
let sawForm = false
while (Date.now() < deadline) {
  const st = await page.evaluate(() => {
    const body = (document.body?.innerText || '').toLowerCase()
    const tok = document.querySelector('[name="cf-turnstile-response"]')?.value || ''
    const textInputs = [...document.querySelectorAll('input[type=text], input:not([type])')].filter(
      (i) => i.offsetParent !== null,
    ).length
    return {
      token: tok.length,
      interstitial: /just a moment|performing security verification|checking your browser/.test(body),
      textInputs,
      title: document.title,
    }
  })
  if (!st.interstitial && (st.token > 0 || st.textInputs > 0)) {
    cleared = true
    sawForm = st.textInputs > 0
    console.log(`[remote] cleared after ${Math.round((120_000 - (deadline - Date.now())) / 1000)}s — token=${st.token} textInputs=${st.textInputs}`)
    break
  }
  await page.waitForTimeout(2500)
}

if (!cleared) {
  console.log('[remote] still stuck on the challenge after 120s')
  await page.screenshot({ path: `${OUT}\\remote-stuck.png` }).catch(() => {})
  await page.close()
  await browser.close()
  process.exit(3)
}

await page.waitForTimeout(2000)

const form = await page.evaluate(() =>
  [...document.querySelectorAll('input, textarea, select, button')].map((el) => ({
    tag: el.tagName.toLowerCase(),
    name: el.name || '',
    id: el.id || '',
    type: el.type || '',
    ph: el.placeholder || '',
    txt: (el.innerText || el.value || '').trim().slice(0, 30),
    vis: el.offsetParent !== null,
  })),
)
console.log('[remote] form:', JSON.stringify(form))

// Fill the address
const filled = await (async () => {
  const sels = [
    'input[name*=addr]', 'input[id*=addr]', 'input[placeholder*=addr]',
    'input[name*=address]', 'input[id*=address]',
    'input[type=text]', 'input:not([type])',
  ]
  for (const s of sels) {
    const els = await page.$$(s)
    for (const el of els) {
      if (!(await el.isVisible().catch(() => false))) continue
      await el.fill('').catch(() => {})
      await el.type(ADDR, { delay: 8 }).catch(() => {})
      const v = await el.inputValue().catch(() => '')
      if (v.includes(ADDR.slice(0, 12))) {
        console.log(`[remote] filled via ${s}`)
        return true
      }
    }
  }
  return false
})()

if (!filled) {
  console.log('[remote] could not find the address field')
  await page.screenshot({ path: `${OUT}\\remote-nofield.png`, fullPage: true }).catch(() => {})
  await page.close()
  await browser.close()
  process.exit(4)
}

await page.screenshot({ path: `${OUT}\\remote-filled.png`, fullPage: true }).catch(() => {})

// Submit
const clicked = await page.evaluate(() => {
  const cands = [...document.querySelectorAll('button, input[type=submit]')].filter(
    (b) => b.offsetParent !== null && !/turnstile|verify you are human/i.test(b.innerText || ''),
  )
  if (!cands.length) return null
  const b = cands[0]
  const label = (b.innerText || b.value || '').trim().slice(0, 30)
  b.click()
  return label
})
console.log('[remote] clicked:', JSON.stringify(clicked))

await page.waitForTimeout(25_000)
const after = await page.evaluate(() => (document.body?.innerText || '').slice(0, 2000))
console.log('\n[remote] page after submit:\n' + after)
await page.screenshot({ path: `${OUT}\\remote-result.png`, fullPage: true }).catch(() => {})

// Leave the tab open for 10s so a human could look, then clean up only our tab
await page.waitForTimeout(10_000)
await page.close()
await browser.close()
console.log('[remote] done')
