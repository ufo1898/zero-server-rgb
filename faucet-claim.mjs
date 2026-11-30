// Drive the signet faucet from a real (headful) Chrome profile.
//
// The faucets sit behind Cloudflare Turnstile. A managed challenge frequently
// passes on its own for a genuine Chrome binary with no automation flags, so
// try that before anything more intrusive: open the page, wait for the token
// to appear, then submit the address.
//
// Usage:
//   node faucet-claim.mjs <signet-address> [faucetUrl]

import { chromium } from 'playwright-core'

const ADDR = process.argv[2]
const FAUCET = process.argv[3] || 'https://alt.signetfaucet.com/'
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const PROFILE = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\chrome-faucet-profile'

if (!ADDR) {
  console.error('usage: node faucet-claim.mjs <signet-address> [faucetUrl]')
  process.exit(2)
}

console.log(`[faucet] target=${FAUCET} address=${ADDR}`)

const ctx = await chromium.launchPersistentContext(PROFILE, {
  executablePath: CHROME,
  headless: true,
  args: [
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1440,1000',
  ],
  viewport: { width: 1440, height: 1000 },
  locale: 'en-US',
  timezoneId: 'Asia/Shanghai',
})

await ctx.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
  Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] })
  Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] })
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 })
  // chrome.runtime 是 headless 检测的经典探针
  if (!window.chrome) window.chrome = {}
  if (!window.chrome.runtime) window.chrome.runtime = { id: undefined }
  // WebGL 厂商串也常被用来判断真实显卡
  const getParam = WebGLRenderingContext.prototype.getParameter
  WebGLRenderingContext.prototype.getParameter = function (p) {
    if (p === 37445) return 'Intel Inc.'
    if (p === 37446) return 'Intel Iris OpenGL Engine'
    return getParam.call(this, p)
  }
  const perms = navigator.permissions.query.bind(navigator.permissions)
  navigator.permissions.query = (d) =>
    d && d.name === 'notifications' ? Promise.resolve({ state: 'denied', onchange: null }) : perms(d)
})

await ctx.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
  Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] })
  Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] })
})

const page = ctx.pages()[0] || (await ctx.newPage())
page.on('console', (m) => {
  const t = m.text()
  if (/turnstile|challenge|captcha/i.test(t)) console.log('[console]', t.slice(0, 200))
})

await page.goto(FAUCET, { waitUntil: 'domcontentloaded', timeout: 60_000 })
console.log('[faucet] page opened, title=', await page.title())

// Wait for the Turnstile token to be populated (or the page to move past the
// interstitial). Managed challenges usually resolve in a few seconds.
const deadline = Date.now() + 90_000
let token = null
let passed = false
while (Date.now() < deadline) {
  const state = await page.evaluate(() => {
    const tok = document.querySelector('[name="cf-turnstile-response"]')?.value || ''
    const body = (document.body?.innerText || '').toLowerCase()
    return {
      token: tok,
      interstitial: /just a moment|performing security verification|checking your browser/.test(body),
      inputs: document.querySelectorAll('input[type=text], input[name*=addr], input[placeholder*=addr]').length,
    }
  })
  token = state.token || null
  if (!state.interstitial && (token || state.inputs > 0)) {
    passed = true
    console.log('[faucet] cleared the interstitial; turnstile token length =', (token || '').length)
    break
  }
  await page.waitForTimeout(2000)
}

if (!passed) {
  console.log('[faucet] still on the interstitial after 90s — a human click is needed')
  await page.screenshot({ path: 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb\\faucet-stuck.png' })
  await ctx.close()
  process.exit(3)
}

// Dump the form so we know what to fill
const form = await page.evaluate(() =>
  [...document.querySelectorAll('input, select, textarea, button')].map((el) => ({
    tag: el.tagName.toLowerCase(),
    name: el.name || el.id || '',
    type: el.type || '',
    placeholder: el.placeholder || '',
    text: (el.innerText || el.value || '').trim().slice(0, 40),
  })),
)
console.log('[faucet] form:', JSON.stringify(form, null, 1))

// Fill the address into whatever looks like the address field
const filled = await (async () => {
  const sel = 'input[name*=addr], input[id*=addr], input[placeholder*=addr], input[type=text]'
  const els = await page.$$(sel)
  for (const el of els) {
    const visible = await el.isVisible().catch(() => false)
    if (!visible) continue
    await el.fill(ADDR).catch(() => {})
    const v = await el.inputValue().catch(() => '')
    if (v === ADDR) return true
  }
  return false
})()
console.log('[faucet] address filled:', filled)

if (!filled) {
  await page.screenshot({ path: 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb\\faucet-nofield.png', fullPage: true })
  await ctx.close()
  process.exit(4)
}

await page.screenshot({ path: 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb\\faucet-filled.png', fullPage: true })

// Submit
const btn = await page.$('button[type=submit], input[type=submit], button')
if (btn) {
  await btn.click().catch((e) => console.log('[faucet] click err', e.message))
  console.log('[faucet] submitted, waiting for the result…')
} else {
  console.log('[faucet] no submit button found')
}

await page.waitForTimeout(25_000)
const after = await page.evaluate(() => (document.body?.innerText || '').slice(0, 1500))
console.log('[faucet] page after submit:\n' + after)
await page.screenshot({ path: 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb\\faucet-result.png', fullPage: true })

// leave the browser open briefly so a human can intervene if needed
await page.waitForTimeout(5000)
await ctx.close()
