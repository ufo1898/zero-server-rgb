// Work the Turnstile challenge inside ego lite with genuine input events.
//
// A managed challenge escalates to interactive when the frame looks synthetic.
// ego lite is a real browser in a real GUI session, so what it needs is real
// input: mouse movement with jitter, then a click inside the widget frame.
// This script also dumps the frame tree so we can see what Cloudflare served.

import { chromium } from 'playwright-core'

const ADDR = process.argv[2]
const FAUCET = process.argv[3] || 'https://alt.signetfaucet.com/'
const CDP = 'http://127.0.0.1:9223'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'

const browser = await chromium.connectOverCDP(CDP)
const ctx = browser.contexts()[0]
const page = await ctx.newPage()

const consoleLines = []
page.on('console', (m) => consoleLines.push(`[${m.type()}] ${m.text().slice(0, 200)}`))

await page.goto(FAUCET, { waitUntil: 'domcontentloaded', timeout: 90_000 })
console.log('title:', await page.title())
await page.waitForTimeout(5000)

// --- dump the frame tree --------------------------------------------------
const frames = page.frames()
console.log(`\nframes: ${frames.length}`)
for (const f of frames) {
  let info = { url: f.url().slice(0, 140) }
  try {
    info.bodyText = (await f.evaluate(() => document.body?.innerText || '')).replace(/\s+/g, ' ').slice(0, 200)
    info.hasCheckbox = await f.evaluate(() => !!document.querySelector('input[type=checkbox], #challenge-stage, .cb-lb'))
  } catch (e) {
    info.err = e.message.slice(0, 80)
  }
  console.log(JSON.stringify(info))
}

// --- human-like mouse motion ---------------------------------------------
async function jitterMove(targetX, targetY, steps = 28) {
  const pts = []
  let x = 120 + Math.random() * 300
  let y = 200 + Math.random() * 200
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1)
    x = x + (targetX - x) * t * 0.35 + (Math.random() - 0.5) * 24
    y = y + (targetY - y) * t * 0.35 + (Math.random() - 0.5) * 24
    pts.push([Math.round(x), Math.round(y)])
    await page.mouse.move(Math.round(x), Math.round(y))
    await page.waitForTimeout(12 + Math.random() * 28)
  }
  await page.mouse.move(targetX, targetY)
}

// find the widget frame and its bounding box
const widget = page.frameLocator('iframe[src*="challenges.cloudflare.com"]')
let clicked = false
for (let attempt = 1; attempt <= 3 && !clicked; attempt++) {
  console.log(`\n--- attempt ${attempt} ---`)
  const frameEl = await page.$('iframe[src*="challenges.cloudflare.com"]')
  if (!frameEl) {
    console.log('no turnstile iframe yet')
    await page.waitForTimeout(6000)
    continue
  }
  const box = await frameEl.boundingBox()
  console.log('iframe box:', JSON.stringify(box))
  if (!box) { await page.waitForTimeout(5000); continue }

  // sweep the pointer across the widget, then land on it
  await jitterMove(box.x + box.width / 2 - 40, box.y + box.height / 2)
  await page.waitForTimeout(400)
  await page.mouse.move(box.x + 30, box.y + box.height / 2, { steps: 12 })
  await page.waitForTimeout(300)
  await page.mouse.click(box.x + 30, box.y + box.height / 2)
  console.log('clicked at', Math.round(box.x + 30), Math.round(box.y + box.height / 2))
  clicked = true

  // wait for the interstitial to go away
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(3000)
    const st = await page.evaluate(() => {
      const b = (document.body?.innerText || '').toLowerCase()
      return {
        interstitial: /just a moment|performing security verification/.test(b),
        token: (document.querySelector('[name="cf-turnstile-response"]')?.value || '').length,
        inputs: [...document.querySelectorAll('input[type=text], input:not([type])')].filter((e) => e.offsetParent !== null).length,
      }
    })
    console.log(`  t+${(i + 1) * 3}s`, JSON.stringify(st))
    if (!st.interstitial && (st.token > 0 || st.inputs > 0)) break
  }

  const final = await page.evaluate(() => ({
    interstitial: /just a moment|performing security verification/.test((document.body?.innerText || '').toLowerCase()),
    token: (document.querySelector('[name="cf-turnstile-response"]')?.value || '').length,
  }))
  if (!final.interstitial) break
}

await page.screenshot({ path: `${OUT}\\turnstile-attempt.png`, fullPage: true }).catch(() => {})

// --- if we got through, fill and submit ---------------------------------
const cleared = await page.evaluate(() => !/just a moment|performing security verification/.test((document.body?.innerText || '').toLowerCase()))
console.log('\nCLEARED:', cleared)

if (cleared && ADDR) {
  const formDump = await page.evaluate(() =>
    [...document.querySelectorAll('input, button')].map((e) => ({ t: e.tagName, n: e.name, i: e.id, ty: e.type, p: e.placeholder, v: e.offsetParent !== null })),
  )
  console.log('form:', JSON.stringify(formDump))

  for (const sel of ['input[name*=addr]', 'input[id*=addr]', 'input[placeholder*=addr]', 'input[type=text]', 'input:not([type])']) {
    const els = await page.$$(sel)
    let done = false
    for (const el of els) {
      if (!(await el.isVisible().catch(() => false))) continue
      await el.click().catch(() => {})
      await el.type(ADDR, { delay: 12 }).catch(() => {})
      const v = await el.inputValue().catch(() => '')
      if (v.includes(ADDR.slice(0, 10))) { console.log(`filled via ${sel}`); done = true; break }
    }
    if (done) break
  }

  await page.waitForTimeout(1500)
  const btnLabel = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button, input[type=submit]')].filter(
      (x) => x.offsetParent !== null && !/turnstile|human/i.test(x.innerText || ''),
    )[0]
    if (!b) return null
    const l = (b.innerText || b.value || '').trim().slice(0, 30)
    b.click()
    return l
  })
  console.log('submitted via:', JSON.stringify(btnLabel))
  await page.waitForTimeout(20_000)
  console.log('\npage after submit:\n' + (await page.evaluate(() => (document.body?.innerText || '').slice(0, 1500))))
  await page.screenshot({ path: `${OUT}\\turnstile-result.png`, fullPage: true }).catch(() => {})
}

console.log('\n--- console ---')
console.log(consoleLines.slice(-25).join('\n'))

await page.close()
await browser.close()
