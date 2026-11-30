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

  // Round 2, item 3a: spinner + sentence next to the button
  const loadstat = await p.evaluate(() => {
    const el = document.getElementById('loadstat')
    return el ? { spin: !!el.querySelector('.spin'), txt: !!document.getElementById('loadstatTxt') } : null
  })
  say(!!loadstat?.spin && !!loadstat?.txt, `load-state row wired (${JSON.stringify(loadstat)})`)

  // Round 2, item 3b: plain-text storage notice + opt-out
  const storeUi = await p.evaluate(() => {
    const d = document.querySelector('.nethint.danger')
    const cb = document.getElementById('noStore')
    return {
      danger: d ? d.innerText.replace(/\s+/g, ' ').trim() : '',
      checks: cb ? cb.checked : null,
    }
  })
  say(/localStorage/i.test(storeUi.danger) && /plain text/i.test(storeUi.danger),
    `plain-text storage notice present (${storeUi.danger.slice(0, 60)}…)`)
  say(storeUi.checks === false, `localStorage opt-out defaults to off (checked=${storeUi.checks})`)

  // Round 2, item 1: the subtitle must not contradict the network
  const subChecks = []
  for (const [net, want, banned] of [
    ['regtest', /you run the two containers/, /no Docker/],
    ['signet', /no bitcoind, no Docker, no server/, /you run the two containers/],
  ]) {
    await p.selectOption('#network', net)
    await p.waitForTimeout(200)
    const sub = await p.evaluate(() => document.getElementById('subLine').innerText.replace(/\s+/g, ' ').trim())
    subChecks.push({ net, sub, ok: want.test(sub) && !banned.test(sub) })
  }
  for (const c of subChecks) {
    say(c.ok, `${c.net} subtitle: "${c.sub}"`)
  }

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
  const docsHtml = await p.content()
  say(!/href="\/archive\/docs\.html">Mint</.test(docsHtml), 'no "Mint" link points at the rules document')

  await ctx.close()
}

// ── Round 2, item 4: every archive page carries the banner and sends "Mint" home ──
for (const name of ['docs', 'gallery', 'market', 'founders', 'fund']) {
  const html = await (await fetch(`${BASE}/archive/${name}.html`)).text()
  say(/Archived project\./.test(html), `/archive/${name}.html has the archived banner`)
  const badMint = [...html.matchAll(/href="([^"]*)">\s*Mint\s*</gi)].map((m) => m[1]).filter((h) => h !== '/archive/')
  say(badMint.length === 0,
    `/archive/${name}.html Mint links → ${badMint.length ? badMint.join(', ') : 'all /archive/'}`)
}

// ── Round 2, item 2: exactly one Open Graph set on the homepage ──
{
  const html = await (await fetch(BASE + '/')).text()
  const count = (re) => (html.match(re) || []).length
  say(count(/property="og:title"/g) === 1, `og:title tags = ${count(/property="og:title"/g)}`)
  say(count(/property="og:description"/g) === 1, `og:description tags = ${count(/property="og:description"/g)}`)
  say(count(/property="og:type"/g) === 1, `og:type tags = ${count(/property="og:type"/g)}`)
  say(count(/property="og:url"/g) === 1, `og:url tags = ${count(/property="og:url"/g)}`)
}

// ── Round 2, item 5: the .html spellings of the about anchors ──
for (const [from, to] of [
  ['/privacy.html', '/about.html#privacy'],
  ['/terms.html', '/about.html#terms'],
  ['/contact.html', '/about.html#contact'],
]) {
  const r = await fetch(BASE + from, { redirect: 'manual' })
  const loc = r.headers.get('location') || ''
  // nginx emits the absolute form; accept either spelling of the same target.
  say(r.status === 301 && (loc === to || loc === BASE + to), `${from} → ${r.status} ${loc}`)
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
