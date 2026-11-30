const BASE = 'https://pixelox.top'
const pages = ['/', '/report.html', '/rgb/', '/about.html', '/archive/', '/archive/index.html',
               '/archive/docs.html', '/archive/founders.html', '/archive/fund.html',
               '/archive/gallery.html', '/archive/market.html', '/archive/agent.json']

for (const p of pages) {
  try {
    const r = await fetch(BASE + p, { redirect: 'follow' })
    const body = await r.text()
    const links = [...body.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m => m[1])
    const internal = [...new Set(links.filter(h => h.startsWith('/')))]
    const dead = internal.filter(h => h === '#' || h === '' || h.startsWith('javascript'))
    console.log(`${String(r.status).padEnd(4)} ${p.padEnd(26)} ${String(body.length).padStart(6)} B  ${internal.length} internal link(s)${dead.length ? '  DEAD:' + dead.join(',') : ''}`)
  } catch (e) {
    console.log(`ERR  ${p}  ${e.message}`)
  }
}
