import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const browser = await chromium.launch({ executablePath: EXE, headless: true })
const page = await browser.newPage()
const errs = []
page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message))
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0,160)) })

const t0 = Date.now()
await page.goto('https://pixelox.top/rgb/', { waitUntil: 'load', timeout: 90000 })
console.log('页面加载:', Date.now() - t0, 'ms')

// 等 WASM 模块注册
await page.waitForTimeout(4000)
const wasm = await page.evaluate(() => {
  const p = performance.getEntriesByType('resource').filter(r => r.name.includes('.wasm'))
  return p.map(r => ({ name: r.name.split('/').pop(), size: r.transferSize, ms: Math.round(r.duration) }))
})
console.log('WASM 资源:', JSON.stringify(wasm))

// 连钱包（选 signet + blockstream，看 WASM 引擎能不能起来）
await page.selectOption('#network', 'signet').catch(()=>{})
const opts = await page.evaluate(() => [...document.querySelectorAll('#indexer option')].map(o => o.value))
console.log('索引器选项:', opts.length)

await page.click('#btnConnect').catch(()=>{})
await page.waitForFunction(() => /钱包已打开|失败|Error/.test(document.getElementById('log')?.innerText || ''), { timeout: 120000 }).catch(()=>{})
const log = await page.evaluate(() => document.getElementById('log').innerText)
console.log('\n--- 日志 ---')
console.log(log.slice(0, 1600))

console.log('\n--- 错误 ---')
console.log(errs.slice(0, 6).join('\n') || '(无)')

await page.evaluate(() => { const e = document.getElementById('mnemonic'); if (e) e.value = '•••• redacted ••••' })
await page.screenshot({ path: 'live-pixelox.png', fullPage: true })
await browser.close()
