import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\Desktop\\321\\工具-零服务器RGB发币\\证据'
const b = await chromium.launch({ executablePath: EXE, headless: true })

for (const [path, name, vp] of [
  ['/archive/', '归档页-首页', { width: 1440, height: 900 }],
  ['/archive/docs.html', '归档页-规则文档', { width: 1440, height: 900 }],
]) {
  const p = await b.newPage({ viewport: vp })
  const errs = []
  p.on('pageerror', e => errs.push('pageerror: ' + e.message.slice(0, 140)))
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 140)) })
  await p.goto('https://pixelox.top' + path, { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `${OUT}\\${name}.png` })

  const info = await p.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    banner: document.body.innerText.includes('Archived project'),
    h1: (document.querySelector('h1')?.innerText || '').slice(0, 60),
    cssLoaded: getComputedStyle(document.body).backgroundColor,
  }))
  console.log(`${path}`)
  console.log(`  overflow=${info.overflow}px  banner=${info.banner}  bg=${info.cssLoaded}`)
  console.log(`  h1: ${info.h1}`)
  console.log(`  errors: ${errs.length ? errs.join(' | ') : 'none'}`)
  await p.close()
}
await b.close()
