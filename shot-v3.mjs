import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto('https://pixelox.top/?v=' + Date.now(), { waitUntil: 'networkidle', timeout: 60000 })
await p.waitForTimeout(900)
await p.locator('#how').scrollIntoViewIfNeeded(); await p.waitForTimeout(400)
await p.screenshot({ path: 'v3-how.png' })
// 检查三个 step 卡片高度是否一致
const h = await p.evaluate(() => [...document.querySelectorAll('.step')].map(e => e.offsetHeight))
console.log('step 卡片高度:', h, h.every(x => x === h[0]) ? '✓ 一致' : '✗ 不齐')
await p.screenshot({ path: 'v3-full.png', fullPage: true })
console.log('错误:', errs.length ? errs.join(' | ') : '(无)')
await b.close()
