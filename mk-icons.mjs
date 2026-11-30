import { chromium } from 'playwright-core'
import { readFileSync } from 'fs'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const svg = readFileSync('landing/favicon.svg', 'utf8')
const b = await chromium.launch({ executablePath: EXE, headless: true })
for (const [size, name] of [[180, 'apple-touch-icon.png'], [64, 'favicon-64.png'], [32, 'favicon-32.png']]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(`<body style="margin:0;background:#06070a">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`)
  await p.waitForTimeout(200)
  await p.screenshot({ path: `landing/${name}`, omitBackground: false })
  await p.close()
  console.log(`生成 ${name} (${size}x${size})`)
}
await b.close()
