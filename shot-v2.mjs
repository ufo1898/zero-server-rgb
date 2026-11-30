import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
await p.goto('https://pixelox.top/?v=' + Date.now(), { waitUntil: 'networkidle', timeout: 60000 })
await p.waitForTimeout(900)
await p.screenshot({ path: 'v2-hero.png' })
// 抓 section 标题实际折几行
const check = await p.evaluate(() => {
  const out = []
  document.querySelectorAll('.hero h1, .sec-head h2').forEach(el => {
    const lh = parseFloat(getComputedStyle(el).lineHeight)
    out.push({ t: el.innerText.replace(/\n/g, ' | '), lines: Math.round(el.offsetHeight / lh) })
  })
  return out
})
console.log(JSON.stringify(check, null, 1))
await p.locator('#how').scrollIntoViewIfNeeded(); await p.waitForTimeout(400)
await p.screenshot({ path: 'v2-how.png' })
await b.close()
