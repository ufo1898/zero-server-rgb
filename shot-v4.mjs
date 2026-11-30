import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto('https://pixelox.top/?v=' + Date.now(), { waitUntil: 'networkidle', timeout: 60000 })
await p.waitForTimeout(900)

const audit = await p.evaluate(() => {
  const txt = document.body.innerText
  return {
    hasFFFD: txt.includes('\uFFFD'),
    emDash: (txt.match(/—/g) || []).length,
    arrow: (txt.match(/→/g) || []).length,
    ellipsis: (txt.match(/…/g) || []).length,
    steps: [...document.querySelectorAll('.step')].map(e => e.offsetHeight),
    stepCount: document.querySelectorAll('.step').length,
    navCta: document.querySelector('.nav-cta')?.innerText,
    height: document.body.scrollHeight,
  }
})
console.log(JSON.stringify(audit, null, 1))
console.log('JS 错误:', errs.length ? errs.join(' | ') : '(无)')

await p.locator('#how').scrollIntoViewIfNeeded(); await p.waitForTimeout(400)
await p.screenshot({ path: 'v4-how.png' })
await p.locator('#reality').scrollIntoViewIfNeeded(); await p.waitForTimeout(400)
await p.screenshot({ path: 'v4-reality.png' })
await b.close()
