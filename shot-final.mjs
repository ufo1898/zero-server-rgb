// Verify the two polish items on the built issuer page:
//   1. the subtitle follows #network instead of contradicting it
//   2. the load-state spinner + localStorage opt-out exist and behave
import { chromium } from 'playwright'

const URL = process.env.SHOT_URL || 'http://127.0.0.1:8099/'
const OUT = process.env.SHOT_DIR || '.'

const browser = await chromium.launch({
  executablePath: 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe',
})
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))

await page.goto(URL, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(600)

const read = async () => page.evaluate(() => ({
  sub: document.getElementById('subLine').innerText.replace(/\s+/g, ' ').trim(),
  idx: document.getElementById('subIdx').textContent,
  note: document.getElementById('subNote').textContent,
  esplora: document.getElementById('esploraLabel').textContent,
  hint: document.getElementById('netHint').innerText.replace(/\s+/g, ' ').trim().slice(0, 90),
}))

const rows = []
rows.push(['default (regtest)', await read()])
for (const net of ['signet', 'testnet4', 'testnet', 'mainnet', 'regtest']) {
  await page.selectOption('#network', net)
  await page.waitForTimeout(120)
  rows.push([net, await read()])
}

console.log('--- subtitle follows network ---')
for (const [net, r] of rows) {
  console.log(`${net.padEnd(18)} idx="${r.idx}" note="${r.note}" esplora=${r.esplora}`)
}

// The exact contradiction the audit reported: regtest must not claim "no Docker".
await page.selectOption('#network', 'regtest')
await page.waitForTimeout(150)
const reg = await read()
const contradiction = /no bitcoind, no Docker, no server/.test(reg.sub)
console.log('\nregtest subtitle:', reg.sub)
console.log('regtest claims "no bitcoind, no Docker, no server":', contradiction, contradiction ? 'FAIL' : 'PASS')

// Load-state element + opt-out checkbox
const ui = await page.evaluate(() => {
  const ls = document.getElementById('loadstat')
  const cb = document.getElementById('noStore')
  return {
    loadstatExists: !!ls,
    loadstatDisplay: getComputedStyle(ls).display,
    hasSpin: !!ls.querySelector('.spin'),
    loadstatTxt: (document.getElementById('loadstatTxt') || {}).textContent || '',
    noStoreExists: !!cb,
    noStoreChecked: cb ? cb.checked : null,
    dangerNotice: !!document.querySelector('.nethint.danger'),
    dangerText: (document.querySelector('.nethint.danger') || {}).innerText?.replace(/\s+/g, ' ').trim().slice(0, 80),
  }
})
console.log('\n--- load state + storage notice ---')
console.log(JSON.stringify(ui, null, 2))

// Ticking the box must warn in the log
if (ui.noStoreExists) {
  await page.check('#noStore')
  await page.waitForTimeout(200)
  const logged = await page.evaluate(() => document.getElementById('log').innerText)
  console.log('opt-out logged:', /persistence OFF/.test(logged) ? 'PASS' : 'FAIL')
  console.log('flag persisted:', await page.evaluate(() => localStorage.getItem('zsrgb.noStore')))
}

// Force the spinner visible so the screenshot shows what a first click looks like
await page.check(   '#noStore').catch(() => {})
await page.evaluate(() => {
  const ls = document.getElementById('loadstat')
  ls.className = 'loadstat on'
  document.getElementById('loadstatTxt').textContent =
    'Fetching the 19.7 MB WebAssembly engine, then opening the wallet. First visit only — the browser caches it afterwards. Expect 25–35 s on the first click.'
})
await page.locator('#btnConnect').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.locator('.panel').first().screenshot({ path: `${OUT}\\工具页-加载状态-英文.png` })
await page.screenshot({ path: `${OUT}\\工具页-全页-最终.png`, fullPage: true })
console.log('\nscreenshots written')

await browser.close()
