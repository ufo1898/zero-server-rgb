import { RgbLibWeb, generateKeys } from '@utexo/rgb-sdk-web'

// ---------------------------------------------------------------------------
// Zero-Server RGB
//
// Everything below runs in the browser tab. There is no backend, no bitcoind,
// no Esplora instance, no RGB proxy. The wallet engine is rgb-lib compiled to
// WebAssembly, its state lives in IndexedDB, and the only network dependency
// is a public Esplora HTTP endpoint for UTXO lookups.
//
// The one non-obvious detail: @utexo/rgb-sdk-web defaults both `indexerUrl`
// and `vssUrl` to Utexo-hosted services. Those hostnames (esplora-mainnet,
// esplora-api, vss-server, lsp-signet under utexo.com) do not resolve any
// more — verified 2026-11-30, DNS Status=3 on every one of them. So we set an
// explicit `indexer` and pass `vssUrl: null` to keep the SDK from reaching
// for a dead cloud backup.
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id)

const els = {
  network: $('network'),
  indexer: $('indexer'),
  mnemonic: $('mnemonic'),
  btnRevealMn: $('btnRevealMn'),
  badge: $('walletBadge'),
  esploraLabel: $('esploraLabel'),
  subIdx: $('subIdx'),
  subNote: $('subNote'),
  netHint: $('netHint'),
  loadbar: $('loadbar'),
  loadstat: $('loadstat'),
  loadstatTxt: $('loadstatTxt'),
  noStore: $('noStore'),
  seedBox: $('seedBox'),
  addr: $('addr'),
  btc: $('btc'),
  faucet: $('faucetHint'),
  ticker: $('ticker'),
  precision: $('precision'),
  assetName: $('assetName'),
  amounts: $('amounts'),
  contractId: $('contractId'),
  assets: $('assets'),
  log: $('log'),
  btnConnect: $('btnConnect'),
  btnRefresh: $('btnRefresh'),
  btnIssue: $('btnIssue'),
  btnAssets: $('btnAssets'),
}

let wallet = null
let busy = false

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

function log(msg, cls = '') {
  const ts = new Date().toTimeString().slice(0, 8)
  const line = document.createElement('div')
  line.innerHTML = `<span class="t">${ts}</span> <span class="${cls}">${escapeHtml(String(msg))}</span>`
  els.log.appendChild(line)
  els.log.scrollTop = els.log.scrollHeight
  return line
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

/** Safe printer for bigint / nested objects / undefined */
function repr(v, depth = 0) {
  if (v === null || v === undefined) return String(v)
  if (typeof v === 'bigint') return v.toString()
  if (typeof v !== 'object') return String(v)
  if (depth > 2) return '{…}'
  if (Array.isArray(v)) return '[' + v.map((x) => repr(x, depth + 1)).join(', ') + ']'
  return '{' + Object.entries(v).map(([k, x]) => `${k}: ${repr(x, depth + 1)}`).join(', ') + '}'
}

function setBusy(on, why = '') {
  busy = on
  for (const b of [els.btnConnect, els.btnRefresh, els.btnIssue, els.btnAssets]) {
    b.disabled = on || (b !== els.btnConnect && !wallet)
  }
  if (on) log(`… ${why}`, 'info')
}

function badge(text, on) {
  els.badge.textContent = text
  els.badge.className = 'badge' + (on ? ' on' : '')
}

function syncIndexerToNetwork() {
  const net = els.network.value
  const opts = [...els.indexer.options]
  const match = opts.find((o) => o.dataset.net === net)
  if (match) els.indexer.value = match.value
  els.esploraLabel.textContent = els.indexer.value
}

// Each network has a different prerequisite, and saying so up front is the
// difference between "this is broken" and "I have not set that up yet".
const NET_HINTS = {
  regtest: {
    cls: '',
    html: '<b>Zero third-party dependencies — and the default because of it.</b> '
      + 'Requires a local Esplora/electrs on <code>:30000</code> (two containers, no accounts, no faucets). '
      + 'This is the only configuration that was verified end to end; the field report has the compose file. '
      + 'If you have not set that up, pick <b>signet</b> instead — it talks to a public indexer.',
  },
  signet: {
    cls: 'warn',
    html: '<b>Public indexer, but you need test coins.</b> '
      + 'Every public signet faucet returned 522 or sat behind a broken Turnstile on 2026-11-30 — '
      + 'see the field report. If a faucet is still down for you, regtest is faster than waiting.',
  },
  testnet4: {
    cls: 'warn',
    html: '<b>Public indexer.</b> <code>mempool.space/testnet4</code> was the slowest endpoint measured '
      + '(65 s for 24 parallel requests). Expect the balance refresh to stall.',
  },
  testnet: {
    cls: 'warn',
    html: '<b>Legacy testnet3.</b> Public indexer, no faucet verified. Fine for read-only checks.',
  },
  mainnet: {
    cls: 'danger',
    html: '<b>Real Bitcoin.</b> Fees are real and an issuance is irreversible. '
      + 'Do not paste a mnemonic that holds savings — generate a throwaway wallet, fund it with the '
      + 'minimum, and expect to pay a fee for both the UTXO preparation and the issuance.',
  },
}

function updateNetHint() {
  const h = NET_HINTS[els.network.value] || { cls: '', html: '' }
  els.netHint.className = 'nethint' + (h.cls ? ' ' + h.cls : '')
  els.netHint.innerHTML = h.html
  updateSubLine()
}

// The one-line subtitle under the <h1> has to agree with the hint box below it,
// otherwise regtest reads as "no Docker, no server" while the panel says "two
// containers". Same source of truth: the selected network.
const SUB_LINE = {
  regtest: { idx: 'Local regtest Esplora', note: 'you run the two containers' },
  signet: { idx: 'Esplora indexer', note: 'no bitcoind, no Docker, no server' },
  testnet4: { idx: 'Esplora indexer', note: 'no bitcoind, no Docker, no server' },
  testnet: { idx: 'Esplora indexer', note: 'no bitcoind, no Docker, no server' },
  mainnet: { idx: 'Esplora indexer', note: 'no bitcoind, no Docker, no server — real BTC' },
}

function updateSubLine() {
  const s = SUB_LINE[els.network.value] || SUB_LINE.signet
  els.subIdx.textContent = s.idx
  els.subNote.textContent = s.note
}

// The WASM blob is 19.7 MB. fetch cannot report progress on something the SDK
// loads internally, so this is an honest indeterminate bar plus a size notice
// rather than a fake percentage.
function loadbarStart() {
  els.loadbar.className = 'on'
  els.loadbar.firstElementChild.style.width = ''
  els.loadbar.firstElementChild.style.animation = ''
}
function loadbarDone() {
  els.loadbar.className = 'on done'
  setTimeout(() => { els.loadbar.className = 'done' }, 900)
  setTimeout(() => { els.loadbar.className = '' }, 1600)
}

// A spinner plus a sentence next to the button. The bar further down the page is
// easy to miss while the tab is blank and the engine is downloading.
function loadstat(text) {
  els.loadstat.className = 'loadstat' + (text && text.cls ? ' ' + text.cls : '')
  els.loadstatTxt.textContent = text && text.msg ? text.msg : ''
}
const loadstatRun = (msg) => loadstat({ msg })
const loadstatOk = (msg) => loadstat({ msg, cls: 'ok' })
const loadstatErr = (msg) => loadstat({ msg, cls: 'err' })

// --------------------------------------------------------------------------
// Create / open wallet
// --------------------------------------------------------------------------

async function doConnect() {
  if (busy) return
  const t0 = performance.now()
  setBusy(true, 'Loading the WASM engine (19.7 MB on first visit, cached after that) and opening the wallet…')
  loadbarStart()
  loadstatRun('Fetching the 19.7 MB WebAssembly engine, then opening the wallet. '
    + 'First visit only — the browser caches it afterwards. Expect 25–35 s on the first click.')

  try {
    const network = els.network.value
    const indexerUrl = els.indexer.value
    let mnemonic = els.mnemonic.value.trim()
    let generated = false

    if (!mnemonic) {
      log('Generating a new mnemonic…')
      const keys = await generateKeys(network)
      mnemonic = keys.mnemonic
      generated = true
      els.mnemonic.value = mnemonic // write back so reloads and automation can reuse it
      log(`Mnemonic generated, masterFingerprint=${keys.masterFingerprint}`, 'ok')
    }

    if (generated) {
      // The field itself is type="password", so the words stay masked until the
      // operator explicitly clicks Show. No second copy is rendered anywhere.
      const storeNote = els.noStore.checked
        ? 'It is <b>not</b> being written to localStorage, so after a reload you have to paste it back in yourself.'
        : "It is also kept in this browser's localStorage as plain text, so a reload returns to the same wallet."
      els.seedBox.innerHTML =
        `<div class="seed">⚠️ New mnemonic generated. It is masked in the field above — click <b>Show</b> to read it and write it down if you want to keep this wallet.
           <div class="seedrow" style="color:#c9a45c;opacity:.85">${storeNote} Clearing site data or switching browsers loses it — funds already on-chain are unaffected, but without the twelve words the wallet cannot be restored anywhere else.</div>
         </div>`
    }

    log(`RgbLibWeb.create({ network: '${network}', indexer: '${indexerUrl}', vssUrl: null })`)

    wallet = await RgbLibWeb.create({
      network,
      mnemonic,
      dataDir: 'zero-server-rgb',
      indexer: { type: 'esplora', url: indexerUrl },
      // Defaults to vss-server.utexo.com, which is NXDOMAIN — must be disabled
      vssUrl: null,
    })

    log('Wallet open — WASM engine ready, state persisted to IndexedDB', 'ok')
    badge('connected · ' + network, true)
    loadbarDone()
    const secs = ((performance.now() - t0) / 1000).toFixed(1)
    loadstatOk(`Engine ready in ${secs} s. Wallet open on ${network}.`)

    // Persist the mnemonic so a reload returns to the same wallet.
    // Fine for a test tool; not something to do in production. The operator can
    // turn it off with the checkbox above, in which case nothing is written and
    // any value left over from an earlier visit is removed.
    try {
      if (els.noStore.checked) {
        localStorage.removeItem('zsrgb.mnemonic')
      } else {
        localStorage.setItem('zsrgb.mnemonic', mnemonic)
      }
    } catch {}

    const addr = await wallet.getAddress()
    els.addr.textContent = addr
    log(`Receive address: ${addr}`, 'ok')

    els.faucet.innerHTML =
      network === 'signet'
        ? `Signet needs test coins, and every public faucet was already down when this build was verified (2026-11-30): `
          + `<a href="https://signetfaucet.com/" target="_blank" rel="noreferrer">signetfaucet.com</a> returned 522, and the `
          + `<a href="https://alt.signetfaucet.com/" target="_blank" rel="noreferrer">alt.</a> mirrors sat behind a Turnstile whose `
          + `postMessage target does not match the parent origin, so it never clears. `
          + `<b>Regtest needs no faucet at all</b> — that is why it is the default.`
        : ''

    await refreshBalance()
  } catch (e) {
    log(`Failed: ${e && e.message ? e.message : e}`, 'err')
    if (e && e.stack) log(e.stack.split('\n').slice(0, 6).join('\n'), 'err')
    badge('connection failed', false)
    loadstatErr(`Engine or wallet failed after ${((performance.now() - t0) / 1000).toFixed(1)} s — the reason is in the log below.`)
    wallet = null
  } finally {
    setBusy(false)
    loadbarDone()
  }
}

// --------------------------------------------------------------------------
// Balance / assets
// --------------------------------------------------------------------------

async function refreshBalance() {
  if (!wallet) return
  const t0 = performance.now()
  try {
    // A fresh sync fans out one Esplora lookup per derived address. On a
    // rate-limiting indexer some of those come back as CORS-less error
    // responses and the promise can sit there, so bound it.
    const bal = await Promise.race([
      wallet.getBtcBalance(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('getBtcBalance timed out (120s) — the indexer is probably rate-limiting you; try blockstream.info')), 120_000)),
    ])
    const ms = Math.round(performance.now() - t0)
    const vanilla = bal && bal.vanilla !== undefined ? bal.vanilla : bal
    const colored = bal && bal.colored !== undefined ? bal.colored : null
    els.btc.textContent = `${repr(vanilla)} sats` + (colored !== null ? ` / colored ${repr(colored)}` : '')
    log(`BTC balance vanilla=${repr(vanilla)} colored=${repr(colored)} (${ms}ms)`, 'info')
    if (Number(vanilla) === 0) {
      log('Balance is zero: fund the wallet first, otherwise there is no UTXO to pay the issuance fee with.', 'warn')
    }
  } catch (e) {
    const ms = Math.round(performance.now() - t0)
    log(`Balance read failed (${ms}ms): ${e && e.message ? e.message : e}`, 'err')
    els.btc.textContent = 'read failed'
  }
}

async function listAssets() {
  if (!wallet) return
  if (busy) return
  setBusy(true, 'Querying the asset list…')
  try {
    const res = await wallet.listAssets()
    // rgb-lib returns a schema-grouped object: { nia: [...], ifa: [...], cfa: [...], uda: [...] }
    log(`listAssets raw return: ${repr(res)}`, 'info')
    let arr = []
    if (Array.isArray(res)) {
      arr = res
    } else if (res && typeof res === 'object') {
      for (const k of ['nia', 'ifa', 'cfa', 'uda', 'assets']) {
        if (Array.isArray(res[k])) arr = arr.concat(res[k])
      }
    }
    els.assets.innerHTML = ''
    if (!arr.length) {
      log('No RGB assets in this wallet yet.', 'warn')
    } else {
      for (const a of arr) {
        const d = document.createElement('div')
        d.className = 'asset'
        const bal = a.balance && typeof a.balance === 'object'
          ? `${repr(a.balance.settled)}/${repr(a.balance.spendable)}`
          : repr(a.balance ?? '—')
        d.innerHTML =
          `<span class="ticker">${escapeHtml(String(a.ticker ?? a.name ?? '?'))}</span> ` +
          `id=${escapeHtml(String(a.assetId ?? a.asset_id ?? '?'))} ` +
          `supply=${escapeHtml(repr(a.issuedSupply ?? a.issued_supply))} ` +
          `balance=${escapeHtml(bal)}`
        els.assets.appendChild(d)
      }
      log(`${arr.length} asset(s)`, 'ok')
    }
  } catch (e) {
    log(`Listing assets failed: ${e && e.message ? e.message : e}`, 'err')
  } finally {
    setBusy(false)
  }
}

// --------------------------------------------------------------------------
// Issuance
// --------------------------------------------------------------------------

// Issuing an RGB asset cannot spend a plain vanilla UTXO — a colorable
// allocation must exist first. Without one, issueAssetNia throws
// "Insufficient allocations" and nothing else.
async function ensureColorable() {
  log('Checking for colorable allocations…')
  let unspents = []
  try {
    unspents = (await wallet.listUnspents({})) || []
  } catch (e) {
    log(`listUnspents failed (ignored, attempting creation anyway): ${e && e.message ? e.message : e}`, 'warn')
  }
  const colorable = unspents.filter((u) => {
    const inner = u && u.utxo ? u.utxo : u
    return inner && inner.colorable === true
  })
  if (colorable.length > 0) {
    log(`${colorable.length} colorable UTXO(s) available (out of ${unspents.length} total)`, 'ok')
    return true
  }
  log(`${unspents.length} UTXO(s), none of them colorable. Creating a dedicated RGB UTXO…`, 'warn')
  const n = await wallet.createUtxos({ upTo: true, num: 1, size: 2000, feeRate: 1 })
  log(`createUtxos finished (returned ${n}). This transaction needs one block confirmation before it can be used for issuance.`, 'ok')
  return false
}

async function issue() {
  if (!wallet || busy) return
  setBusy(true, 'Building the RGB20 issuance — this costs a Bitcoin fee and needs a confirmed colorable UTXO…')

  try {
    const ready = await ensureColorable()
    if (!ready) {
      log('UTXO submitted. Once it confirms, hit "Refresh balance" and then "Issue" again.', 'warn')
      await refreshBalance()
      return
    }

    const ticker = els.ticker.value.trim().toUpperCase()
    const name = els.assetName.value.trim()
    const precision = Number(els.precision.value)
    const amounts = els.amounts.value.split(',').map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n))

    log(`issueAssetNia({ ticker: '${ticker}', name: '${name}', precision: ${precision}, amounts: [${amounts}] })`)

    const res = await wallet.issueAssetNia({ ticker, name, precision, amounts })

    log(`Issuance succeeded: ${repr(res)}`, 'ok')
    const cid = res && (res.assetId ?? res.asset_id ?? res.contractId ?? res.contract_id)
    els.contractId.textContent = cid ? String(cid) : repr(res)
    if (cid) log(`Contract ID: ${cid}`, 'ok')

    await refreshBalance()
  } catch (e) {
    log(`Issuance failed: ${e && e.message ? e.message : e}`, 'err')
    if (e && e.stack) log(e.stack.split('\n').slice(0, 8).join('\n'), 'err')
  } finally {
    setBusy(false)
  }
}

// --------------------------------------------------------------------------
// Wiring
// --------------------------------------------------------------------------

els.btnConnect.addEventListener('click', doConnect)
els.btnRevealMn.addEventListener('click', () => {
  const masked = els.mnemonic.type === 'password'
  els.mnemonic.type = masked ? 'text' : 'password'
  els.btnRevealMn.textContent = masked ? 'Hide' : 'Show'
  els.btnRevealMn.setAttribute('aria-pressed', masked ? 'true' : 'false')
})
els.btnRefresh.addEventListener('click', async () => {
  setBusy(true, 'Refreshing…')
  await refreshBalance()
  setBusy(false)
})
els.btnIssue.addEventListener('click', issue)
els.btnAssets.addEventListener('click', listAssets)
els.network.addEventListener('change', () => {
  syncIndexerToNetwork()
  updateNetHint()
})
els.indexer.addEventListener('change', () => {
  els.esploraLabel.textContent = els.indexer.value
})

// localStorage opt-out. Persisted as its own flag so the choice survives a
// reload; the mnemonic itself is deleted the moment the box is ticked.
try {
  els.noStore.checked = localStorage.getItem('zsrgb.noStore') === '1'
} catch {}
els.noStore.addEventListener('change', () => {
  try {
    localStorage.setItem('zsrgb.noStore', els.noStore.checked ? '1' : '0')
    if (els.noStore.checked) {
      localStorage.removeItem('zsrgb.mnemonic')
      log('localStorage persistence OFF. No mnemonic is stored from now on, and the copy left by an earlier visit has been deleted.', 'warn')
    } else {
      log('localStorage persistence ON. The mnemonic is written on the next wallet open.', 'info')
    }
  } catch {}
})

badge('disconnected', false)
updateNetHint()
log('Zero-Server RGB is ready. Pick a network, then hit "Create / open wallet".')
log('Note: @utexo/rgb-sdk-web defaults both its indexer and its VSS to Utexo hosts that no longer resolve — this tool overrides both explicitly.', 'warn')
log('First load pulls a 19.7 MB WebAssembly engine. It is cached by the browser afterwards.', 'info')

// Mnemonic precedence: URL parameter > localStorage (left over from last time) > fresh
// The URL parameter exists for reproducible automation, e.g. ?mnemonic=word1 word2 …
const qsMnemonic = new URLSearchParams(location.search).get('mnemonic')
if (qsMnemonic) {
  els.mnemonic.value = qsMnemonic
  log('Mnemonic came from the URL parameter (automation only)', 'info')
} else if (els.noStore.checked) {
  log('localStorage persistence is off, so no mnemonic was restored. Paste one or leave the field blank to generate a fresh wallet.', 'info')
} else {
  const saved = localStorage.getItem('zsrgb.mnemonic')
  if (saved) {
    els.mnemonic.value = saved
    log('Found the previous mnemonic in localStorage and filled it in. Hit "Create / open wallet" to keep using the same address.', 'info')
  }
}

// Exposed for headless automation
window.__zsrgb = {
  doConnect,
  issue,
  listAssets,
  refreshBalance,
  get lastMnemonic() {
    return els.mnemonic.value.trim()
  },
  get wallet() {
    return wallet
  },
}
