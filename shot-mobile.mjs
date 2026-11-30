import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })

// 移动端
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await m.goto('https://pixelox.top/', { waitUntil: 'networkidle', timeout: 60000 })
await m.waitForTimeout(700)
const overflow = await m.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  clientW: document.documentElement.clientWidth,
  heroLines: (() => { const h = document.querySelector('.hero h1'); return Math.round(h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight)) })(),
  specCols: getComputedStyle(document.querySelector('.spec')).gridTemplateColumns,
}))
console.log('移动端:', JSON.stringify(overflow))
await m.screenshot({ path: 'm-hero.png' })
await m.locator('#reality').scrollIntoViewIfNeeded(); await m.waitForTimeout(300)
await m.screenshot({ path: 'm-reality.png' })
await m.close()

// 跳转链路
const d = await b.newPage({ viewport: { width: 1280, height: 900 } })
await d.goto('https://pixelox.top/', { waitUntil: 'networkidle', timeout: 60000 })
const links = await d.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))
const uniq = [...new Set(links)]
for (const h of uniq.filter(x => x.startsWith('/') || x.startsWith('#'))) {
  if (h.startsWith('#')) continue
  try {
    const r = await fetch('https://pixelox.top' + h, { method: 'GET', redirect: 'follow' })
    console.log(`  ${h.padEnd(22)} ${r.status}  ${r.headers.get('content-type')}`)
  } catch (e) { console.log(`  ${h.padEnd(22)} FAIL ${e.message}`) }
}
await d.goto('https://pixelox.top/rgb/', { waitUntil: 'domcontentloaded', timeout: 60000 })
await d.waitForTimeout(1500)
console.log('\n/rgb/ 标题:', await d.title())
console.log('/rgb/ 有连接按钮:', await d.locator('#btnConnect').count())
await b.close()
