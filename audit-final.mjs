import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })

// 1) 收集全站内链并逐个探测
const p = await b.newPage({ viewport: { width: 1280, height: 900 } })
const seen = new Set()
const BASE = 'https://pixelox.top'
for (const path of ['/', '/report.html', '/rgb/']) {
  await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 60000 })
  const hrefs = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))
  hrefs.filter(h => h && h.startsWith('/')).forEach(h => seen.add(h))
}
console.log('=== 内链可达性 ===')
const targets = [...seen].sort()
for (const h of targets) {
  try {
    const r = await fetch(BASE + h, { redirect: 'follow' })
    console.log(`  ${h.padEnd(22)} ${r.status}`)
  } catch (e) { console.log(`  ${h.padEnd(22)} FAIL ${e.message}`) }
}

// 2) 移动端三页
console.log('\n=== 移动端 390px ===')
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true })
for (const [n, path] of [['首页','/'], ['长文','/report.html'], ['工具','/rgb/']]) {
  await m.goto(BASE + path, { waitUntil: n === '工具' ? 'domcontentloaded' : 'networkidle', timeout: 60000 })
  await m.waitForTimeout(n === '工具' ? 6000 : 600)
  const r = await m.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cjk: (document.body.innerText.match(/[\u4e00-\u9fff]/g) || []).length,
    h: document.body.scrollHeight,
  }))
  console.log(`  ${n.padEnd(6)} 横向溢出=${r.overflow}px 中文=${r.cjk} 高度=${r.h}px`)
  if (n === '长文') await m.screenshot({ path: 'm-report.png', fullPage: false })
  if (n === '工具') await m.screenshot({ path: 'm-issuer.png', fullPage: false })
}
await b.close()
