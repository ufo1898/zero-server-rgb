import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\Desktop\\321\\工具-零服务器RGB发币\\证据'
const BASE = 'https://pixelox.top'
const b = await chromium.launch({ executablePath: EXE, headless: true })

// 首页页脚：滚到底
{
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(1200)
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await p.waitForTimeout(900)
  await p.screenshot({ path: `${OUT}\\首页-页脚-源码链接.png` })
  const y = await p.evaluate(() => window.scrollY)
  const max = await p.evaluate(() => document.body.scrollHeight - window.innerHeight)
  console.log(`首页页脚: scrollY=${y} max=${max}`)
  await p.close()
}

// 工具页顶部
{
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  await p.goto(BASE + '/rgb/', { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(2500)
  const sel = await p.evaluate(() => {
    const s = document.querySelector('#network')
    return { w: s.clientWidth, scrollW: s.scrollWidth, text: s.options[s.selectedIndex].text }
  })
  console.log('network select:', JSON.stringify(sel), sel.scrollW > sel.w ? '⚠ 仍截断' : 'OK')
  await p.screenshot({ path: `${OUT}\\工具页-助记词遮罩.png` })
  await p.close()
}

// 工具页底部（页脚 + loadbar 位置）
{
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  await p.goto(BASE + '/rgb/', { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(2500)
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}\\工具页-页脚.png` })
  console.log('工具页-页脚.png')
  await p.close()
}

await b.close()
