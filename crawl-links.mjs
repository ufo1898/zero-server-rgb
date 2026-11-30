// Crawl every internal link on the site and report any that do not resolve.
// Follows redirects but records them, so an unexpected 301 is visible rather
// than silently counted as a pass.
const BASE = 'https://pixelox.top'
const SEEDS = ['/', '/report.html', '/rgb/', '/about.html', '/archive/']
const ASSET_EXT = /\.(png|svg|ico|css|js|wasm|json|txt|map|webmanifest)$/i

const seen = new Map()   // url -> { status, redirect }
const queue = [...SEEDS]
const fromMap = new Map()  // url -> first page that linked it

function norm(href, base) {
  try {
    const u = new URL(href, base)
    if (u.origin !== new URL(BASE).origin) return null
    u.hash = ''
    return u.pathname + u.search
  } catch {
    return null
  }
}

async function head(url) {
  const r = await fetch(BASE + url, { redirect: 'follow' })
  return { status: r.status, finalUrl: r.url.replace(BASE, ''), ct: r.headers.get('content-type') || '' }
}

let hops = 0
while (queue.length && hops < 400) {
  const url = queue.shift()
  if (seen.has(url)) continue
  hops++

  let res
  try {
    res = await head(url)
  } catch (e) {
    seen.set(url, { status: 'ERR', err: e.message })
    continue
  }
  seen.set(url, res)

  // Only HTML pages get parsed for more links
  if (!/text\/html/i.test(res.ct)) continue
  if (res.status !== 200) continue

  let html
  try {
    html = await (await fetch(BASE + url)).text()
  } catch {
    continue
  }

  const matches = [...html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1])
  for (const raw of matches) {
    if (/^(mailto:|javascript:|data:|#)/i.test(raw)) continue
    const n = norm(raw, BASE + url)
    if (!n) continue           // external, ignored by design
    if (seen.has(n) || queue.includes(n)) continue
    fromMap.set(n, url)
    queue.push(n)
  }
}

// ── report ──
const rows = [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]))
let fails = 0
let redirects = 0

console.log(`crawled ${rows.length} internal URLs\n`)

for (const [url, r] of rows) {
  if (r.status === 200) {
    if (r.finalUrl && r.finalUrl !== url) {
      redirects++
      console.log(`REDIR  ${url}  →  ${r.finalUrl}`)
    }
    continue
  }
  fails++
  console.log(`FAIL   ${url}  ${r.status}${r.err ? ' ' + r.err : ''}   (linked from ${fromMap.get(url) || 'seed'})`)
}

console.log(`\n${rows.length} URLs · ${redirects} redirect(s) · ${fails} failure(s)`)

// Verify every asset under /rgb/assets/ with a sane minimum size. The list comes
// from the crawl itself, so a rebuild that changes the content hash cannot leave
// a stale filename behind in this check.
const assetUrls = rows.map(([u]) => u).filter((u) => u.startsWith('/rgb/assets/'))
if (assetUrls.length === 0) {
  console.log('FAIL  no /rgb/assets/ URL discovered — the issuer page referenced nothing?')
  fails++
}
for (const a of assetUrls) {
  const r = seen.get(a)
  const len = (await (await fetch(BASE + a)).arrayBuffer()).byteLength
  const need = /\.wasm$/i.test(a) ? 1_000_000 : 10_000
  const ok = !!r && r.status === 200 && len >= need
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${a}  ${r ? r.status : '—'}  ${len} B`)
  if (!ok) fails++
}

// The 19.7 MB wasm is fetched by the bundle at runtime, so no <a>/<script> tag
// points at it. Pull its hashed name out of the bundle and probe that.
const bundle = assetUrls.find((u) => /\/index-[^/]+\.js$/.test(u))
if (bundle) {
  const js = await (await fetch(BASE + bundle)).text()
  const wasm = (js.match(/rgb_lib_wasm_bindings_bg-[A-Za-z0-9_-]+\.wasm/) || [])[0]
  if (!wasm) {
    console.log('FAIL  no wasm filename found inside the bundle')
    fails++
  } else {
    const path = '/rgb/assets/' + wasm
    const r = await fetch(BASE + path)
    const len = (await r.arrayBuffer()).byteLength
    const ok = r.status === 200 && len > 1_000_000
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${path}  ${r.status}  ${len} B`)
    if (!ok) fails++
  }
}

process.exit(fails === 0 ? 0 : 1)
