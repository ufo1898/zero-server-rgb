import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\Desktop\\321\\工具-零服务器RGB发币\\证据'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.goto('https://pixelox.top/', { waitUntil: 'networkidle', timeout: 60000 })
await p.waitForTimeout(1500)
const el = await p.$('.foot')
await el.scrollIntoViewIfNeeded()
await p.waitForTimeout(600)
await el.screenshot({ path: `${OUT}\\首页-页脚-源码链接.png` })
console.log('footer element shot saved')
await b.close()
