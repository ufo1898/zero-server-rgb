import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const OUT = 'C:\\Users\\Administrator\\Desktop\\321\\工具-零服务器RGB发币\\证据'
const BASE = 'https://pixelox.top'

const b = await chromium.launch({ executablePath: EXE, headless: true })

const shots = [
  ['/', '1440x900', '首页-英文版-最终'],
  ['/rgb/', '1440x900', '工具页-助记词遮罩'],
  ['/about.html', '1440x900', '关于页-About'],
  ['/archive/', '1440x900', '归档页-横幅'],
]

for (const [path, vp, name] of shots) {
  const [w, h] = vp.split('x').map(Number)
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(path === '/rgb/' ? 3000 : 900)
  await p.screenshot({ path: `${OUT}\\${name}.png` })
  console.log(`${name}.png`)
  await p.close()
}

// 首页页脚（GitHub 源码链接）
{
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 })
  await p.evaluate(() => document.querySelector('.foot')?.scrollIntoView({ block: 'end' }))
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}\\首页-页脚-源码链接.png` })
  console.log('首页-页脚-源码链接.png')
  await p.close()
}

// 工具页：点开 Show，展示切换后的状态 + 网络提示
{
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
  await p.goto(BASE + '/rgb/', { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(2500)
  await p.selectOption('#network', 'mainnet')
  await p.waitForTimeout(400)
  await p.evaluate(() => document.querySelector('.panel')?.scrollIntoView({ block: 'start' }))
  await p.waitForTimeout(400)
  await p.screenshot({ path: `${OUT}\\工具页-主网警告.png` })
  console.log('工具页-主网警告.png')
  await p.close()
}

// 移动端 390px
for (const [path, name] of [['/', '首页-移动端-最终'], ['/rgb/', '工具页-移动端-最终']]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 60000 })
  await p.waitForTimeout(path === '/rgb/' ? 3000 : 900)
  await p.screenshot({ path: `${OUT}\\${name}.png` })
  console.log(`${name}.png`)
  await p.close()
}

await b.close()
