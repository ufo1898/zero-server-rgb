import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
const errs = []
p.on('pageerror', e => errs.push(e.message))
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0,120)) })
await p.goto('https://pixelox.top/', { waitUntil: 'networkidle', timeout: 60000 })
await p.waitForTimeout(1200)
await p.screenshot({ path: 'landing-full.png', fullPage: true })
await p.screenshot({ path: 'landing-hero.png' })
console.log('页面高度:', await p.evaluate(() => document.body.scrollHeight))
console.log('错误:', errs.length ? errs.join(' | ') : '(无)')
await b.close()
