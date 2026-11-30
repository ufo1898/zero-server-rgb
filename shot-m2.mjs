import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await m.goto('https://pixelox.top/?v=' + Date.now(), { waitUntil: 'networkidle', timeout: 60000 })
await m.waitForTimeout(700)
await m.locator('#reality').scrollIntoViewIfNeeded(); await m.waitForTimeout(400)
await m.screenshot({ path: 'm2-reality.png' })
console.log('横向溢出:', await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
await b.close()
