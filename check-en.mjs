import { chromium } from 'playwright-core'
const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const b = await chromium.launch({ executablePath: EXE, headless: true })
const CJK = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/

for (const [name, url] of [['首页','https://pixelox.top/'], ['报告','https://pixelox.top/report.html'], ['工具','https://pixelox.top/rgb/']]) {
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
  const errs = []
  p.on('pageerror', e => errs.push(e.message))
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)) })
  await p.goto(url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {})
  await p.waitForTimeout(name === '工具' ? 8000 : 900)
  const r = await p.evaluate(() => {
    const t = document.body.innerText
    return { title: document.title, len: t.length, cjk: t.match(/[\u4e00-\u9fff]/g) || [] }
  })
  console.log(`[${name}] title="${r.title}" textLen=${r.len} 中文残留=${r.cjk.length}个字符`)
  if (r.cjk.length) {
    const uniq = [...new Set(r.cjk)].slice(0, 40).join('')
    console.log(`         出现的汉字: ${uniq}`)
  }
  console.log(`         JS错误: ${errs.length ? errs.join(' | ') : '(无)'}`)
  if (name === '工具') { await p.screenshot({ path: 'en-issuer.png' }); console.log('         WASM就绪:', await p.locator('#log').innerText().then(t => t.includes('ready') ? 'yes' : 'pending')) }
  if (name === '报告') await p.screenshot({ path: 'en-report.png' })
  await p.close()
}
await b.close()
