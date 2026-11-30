// Full audit verification against the live site.
// Checks every defect from the external audit report, on the deployed pages.
import { chromium } from 'playwright-core'

const EXE = 'C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe'
const BASE = 'https://pixelox.top'
const PAGES = ['/', '/report.html', '/rgb/', '/archive/', '/about.html']

const b = await chromium.launch({ executablePath: EXE, headless: true })
let fails = 0
const say = (ok, msg) => {
  if (!ok) fails++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
}

for (const path of PAGES) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })

  const resp = await p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForTimeout(path === '/rgb/' ? 2500 : 700)

  say(resp?.status() === 200, `${path} HTTP ${resp?.status()}`)

  const txt = await p.evaluate(() => document.body.innerText)
  const cjk = (txt.match(/[\u4e00-\u9fff]/g) || []).length
  say(cjk === 0, `${path} CJK chars = ${cjk}`)

  const errFiltered = errs.filter((e) => !/favicon|net::ERR_|Failed to load resource/i.test(e))
  say(errFiltered.length === 0, `${path} JS errors = ${errFiltered.length}${errFiltered.length ? ' :: ' + errFiltered[0].slice(0, 110) : ''}`)

  const links = await p.evaluate(() =>
    [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')))
  const deadAnchors = links.filter((h) => h === '#' || h === '' || h === 'javascript:void(0)')
  say(deadAnchors.length === 0, `${path} dead anchors = ${deadAnchors.length}`)

  const hasGh = links.some((h) => h.includes('github.com/ufo1898/zero-server-rgb'))
  const expectGh = path !== '/archive/'
  say(hasGh === expectGh, `${path} GitHub source link ${hasGh ? 'present' : 'absent'}${expectGh ? ' (expected)' : ''}`)

  // mobile overflow
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(500)
  const ov = await p.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  say(ov.scroll <= ov.client + 1, `${path} @390px overflow = ${ov.scroll - ov.client}px`)

  await ctx.close()
}

// ── P0-1: mnemonic masking on the issuer ──
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  await p.goto(BASE + '/rgb/', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForTimeout(2000)

  const t0 = await p.getAttribute('#mnemonic', 'type')
  say(t0 === 'password', `#mnemonic starts masked (type="${t0}")`)

  const btn = await p.$('#btnRevealMn')
  say(!!btn, '#btnRevealMn exists')
  if (btn) {
    const label0 = (await btn.innerText()).trim()
    await btn.click()
    await p.waitForTimeout(250)
    const t1 = await p.getAttribute('#mnemonic', 'type')
    const label1 = (await btn.innerText()).trim()
    const pressed = await btn.getAttribute('aria-pressed')
    say(t1 === 'text', `after click type="${t1}"`)
    say(label0 === 'Show' && label1 === 'Hide', `label "${label0}" → "${label1}"`)
    say(pressed === 'true', `aria-pressed="${pressed}"`)
    await btn.click()
    await p.waitForTimeout(250)
    say((await p.getAttribute('#mnemonic', 'type')) === 'password', 'toggles back to password')
  }

  // P1-2b: per-network hint
  const hint0 = await p.evaluate(() => document.getElementById('netHint')?.innerText.trim() || '')
  say(hint0.length > 60, `#netHint populated at boot (${hint0.length} chars)`)
  const net = await p.$('#network')
  if (net) {
    await net.selectOption('mainnet')
    await p.waitForTimeout(300)
    const hintM = await p.evaluate(() => ({
      text: document.getElementById('netHint').innerText,
      cls: document.getElementById('netHint').className,
    }))
    say(/Real Bitcoin/i.test(hintM.text), `mainnet hint swaps ("${hintM.text.slice(0, 40)}…")`)
    say(hintM.cls.includes('danger'), `mainnet hint class = "${hintM.cls}"`)
    await net.selectOption('signet')
    await p.waitForTimeout(300)
    const hintS = await p.evaluate(() => document.getElementById('netHint').innerText)
    say(/faucet/i.test(hintS), 'signet hint mentions faucets')
    await net.selectOption('regtest')
  }

  // P2-2: progress bar element + size notice
  const lb = await p.$('#loadbar')
  say(!!lb, '#loadbar exists')
  const lbText = await p.evaluate(() => document.getElementById('loadbar')?.innerText || '')
  const logText = await p.evaluate(() => document.getElementById('log')?.innerText || '')
  say(/19\.7 MB/.test(logText), 'log states the 19.7 MB first-load cost')

  await ctx.close()
}

// ── P1-3: archive page contract links ──
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  await p.goto(BASE + '/archive/docs.html', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForTimeout(800)

  const scan = await p.getAttribute('#scanBtn', 'href')
  say(scan?.includes('bscscan.com/token/0xff5c3878d5577c4178654196e1db4c511d2dfd27'),
    `scanBtn href = ${scan}`)

  const fAddr = await p.evaluate(() => document.getElementById('fAddr')?.innerText || '')
  say(fAddr.includes('0xff5c3878d5577c4178654196e1db4c511d2dfd27') && !fAddr.includes('—'),
    `footer contract = "${fAddr}"`)

  const body = await p.evaluate(() => document.body.innerText)
  say(/Archived project/i.test(body), 'archive banner present')
  const hasConflict = /no referral programme\./.test(body) && /20%/.test(body)
  say(!hasConflict, 'no "20%" vs "no referral programme" contradiction')
  say(!/Mint<\/a>/.test(await p.content()), 'footer "Mint" self-link renamed')

  await ctx.close()
}

await b.close()

// ── machine-readable endpoints ──
for (const [path, probe] of [['/llms.txt', /Pixelox RGB/], ['/agent.json', /"name": "Pixelox RGB"/]]) {
  const r = await fetch(BASE + path)
  const body = await r.text()
  say(r.status === 200 && probe.test(body), `${path} HTTP ${r.status}, ${body.length} B, content matches`)
}

console.log(`\n${fails === 0 ? 'ALL CHECKS PASSED' : fails + ' CHECK(S) FAILED'}`)
process.exit(fails === 0 ? 0 : 1)
