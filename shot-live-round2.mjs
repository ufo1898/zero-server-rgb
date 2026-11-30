// Round-2 evidence shots against the live site.
import { chromium } from 'playwright-core'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const BASE = 'https://pixelox.top'
const OUT = 'C:\\Users\\Administrator\\Desktop\\321\\工具-零服务器RGB发币\\证据'

const b = await chromium.launch({ executablePath: EXE, headless: true })
const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 })
const p = await ctx.newPage()

// 1) issuer, regtest default — the subtitle that no longer contradicts the hint
await p.goto(BASE + '/rgb/', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(1800)
await p.screenshot({ path: `${OUT}\\工具页-英文版-最终.png`, fullPage: true })

// 2) the load-state row, forced visible (it only shows while the engine downloads)
await p.evaluate(() => {
  const el = document.getElementById('loadstat')
  el.className = 'loadstat on'
  document.getElementById('loadstatTxt').textContent =
    'Fetching the 19.7 MB WebAssembly engine, then opening the wallet. First visit only — the browser caches it afterwards. Expect 25–35 s on the first click.'
})
await p.locator('#btnConnect').scrollIntoViewIfNeeded()
await p.waitForTimeout(300)
await p.locator('.panel').first().screenshot({ path: `${OUT}\\工具页-加载状态与存储提示.png` })

// 3) gallery + market now carry the archived banner
for (const [name, file] of [['gallery', '归档页-Gallery-横幅.png'], ['market', '归档页-Market-横幅.png']]) {
  await p.goto(`${BASE}/archive/${name}.html`, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(900)
  await p.evaluate(() => window.scrollTo(0, 0))
  await p.screenshot({ path: `${OUT}\\${file}`, fullPage: false })
  console.log('shot', name)
}

// 4) docs "Where the money goes" — the corrected referral wording
await p.goto(BASE + '/archive/docs.html', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(800)
const box = await p.locator('#s8').first().boundingBox()
if (box) {
  await p.evaluate((y) => window.scrollTo(0, y - 130), box.y)
  await p.waitForTimeout(400)
  await p.screenshot({ path: `${OUT}\\归档页-规则-资金去向.png`, fullPage: false })
  console.log('shot docs #s8')
}

await b.close()
