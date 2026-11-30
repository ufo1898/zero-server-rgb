// Probe signet faucets from a real browser: dump the form, the buttons, and any
// Cloudflare interstitial. The goal is to find a faucet that can be driven
// headlessly, because a funding tx is the last thing standing between this
// wallet and a real RGB20 issuance.

import { chromium } from 'playwright-core'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\WorkBuddy\\2026-08-17-21-24-06\\_tw\\zero-server-rgb'

const SITES = [
  'https://signetfaucet.com/',
  'https://alt.signetfaucet.com/',
  'https://signet.bublina.eu.org/',
  'https://signetfaucet.bublina.eu.org/',
]

const browser = await chromium.launch({
  executablePath: EXE,
  headless: true,
  args: ['--disable-blink-features=AutomationControlled'],
})
const ctx = await browser.newContext({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  viewport: { width: 1280, height: 900 },
  locale: 'en-US',
})
await ctx.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
})

for (const url of SITES) {
  const page = await ctx.newPage()
  const rec = { url, status: null, title: null, error: null, inputs: [], buttons: [], text: '', cf: false }
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
    rec.status = resp?.status() ?? null
    await page.waitForTimeout(6000)
    rec.title = await page.title()
    rec.text = ((await page.evaluate(() => document.body?.innerText || '')) || '').slice(0, 600).replace(/\s+/g, ' ')
    rec.cf = /just a moment|checking your browser|cloudflare/i.test(rec.text + ' ' + rec.title)
    rec.inputs = await page.evaluate(() =>
      [...document.querySelectorAll('input')].map((i) => ({
        name: i.name, id: i.id, type: i.type, placeholder: i.placeholder,
      })),
    )
    rec.buttons = await page.evaluate(() =>
      [...document.querySelectorAll('button, input[type=submit], a.btn')].map((b) => (b.innerText || b.value || '').trim()).filter(Boolean),
    )
    const slug = url.replace(/https?:\/\//, '').replace(/[^a-z0-9]/gi, '_')
    await page.screenshot({ path: `${OUT}\\faucet-${slug}.png`, fullPage: true }).catch(() => {})
  } catch (e) {
    rec.error = e.message.slice(0, 200)
  }
  console.log(JSON.stringify(rec, null, 1))
  await page.close()
}

await browser.close()
