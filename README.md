# Zero-Server RGB

Issue RGB20 assets on Bitcoin from a browser tab. The full `rgb-lib` engine compiled to WebAssembly, wallet state in IndexedDB, and no backend of any kind — no bitcoind, no Docker, no proxy, no Lightning node.

**Live:** <https://pixelox.top/rgb/> · **Field report:** <https://pixelox.top/report.html>

---

## Why this exists

RGB's official toolchain assumes you already run infrastructure. Want to issue an asset? Run `rgb-lightning-node`. Want a browser wallet? Run `rgb-proxy-server` and point at it. Either way, "serverless" ends at the first sentence.

This is the smallest thing that actually works in a tab. Roughly 340 lines of frontend plus a 19.7 MB WASM blob.

## The three things that will cost you an afternoon

### 1. The SDK's defaults point at dead hosts

`@utexo/rgb-sdk-web` (MIT, `1.0.0-beta.16`) defaults `indexer`, `vssUrl` and `proxyEndpoint` to Utexo-hosted services. Every runtime subdomain — `esplora-mainnet`, `esplora-api`, `esplora-testnet3`, `esplora-testnet4`, `lsp-signet`, `vss-server`, `api` — returns NXDOMAIN. `RgbLibWeb.create({ network, mnemonic })` fails on the first call and nothing in the error mentions DNS.

```js
const wallet = await RgbLibWeb.create({
  network: 'regtest',
  mnemonic,
  dataDir: 'zero-server-rgb',
  indexer: { type: 'esplora', url: 'http://127.0.0.1:30000' },
  vssUrl: null,          // omit this and it phones a dead host
})
```

### 2. `Insufficient allocations` means you have no colorable UTXO

That is the entire error message. No stack hint, no mention of UTXOs.

```
RgbLibWebError: Insufficient allocations
```

RGB commitments cannot sit on ordinary Bitcoin UTXOs. A UTXO must be explicitly marked colorable first, which broadcasts a real on-chain transaction, which needs a real confirmation. So issuance is inherently two-phase:

```js
// phase 1 — reserve allocations (broadcasts a tx)
await wallet.createUtxos({ upTo: true, num: 1, size: 2000, feeRate: 1 })
// ... wait for a block ...

// phase 2 — issue
const asset = await wallet.issueAssetNia({
  ticker: 'ZSRGB', name: 'Zero Server RGB Demo', precision: 0, amounts: [1000],
})
```

This is `ensureColorable()` in [`src/main.js`](src/main.js). It is a protocol-level property, not an SDK bug — but the SDK gives you no way to discover it short of reading rgb-lib's source.

### 3. Public Esplora endpoints fail under burst

Measured at 24-way concurrency:

| Indexer | Pass | Wall time |
|---|---|---|
| `blockstream.info/signet` | 24/24 | 2,975 ms |
| `mempool.space/signet` | 21/24 | 474 ms |
| `mutinynet` | 21/24 | 1,402 ms |
| `mempool.space/testnet4` | 21/24 | 65,330 ms |

The mempool.space failures are not real CORS problems: **rate-limit error responses omit the `Access-Control-Allow-Origin` header**, so the browser surfaces a 429 as a CORS failure. Sequential requests are all 200.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

Pick a network. **regtest is the default** because it is the only configuration verified end to end and it needs no faucet — but it does require a local Esplora on `:30000`:

```bash
# Two containers, no accounts, no third-party dependencies
sudo -E docker compose -f docker-compose.yml up -d bitcoin electrs
CLI="docker exec bitcoin bitcoin-cli -regtest -rpcuser=admin1 -rpcpassword=123"
$CLI createwallet test
$CLI generatetoaddress 101 "$($CLI -rpcwallet=test getnewaddress '' bech32m)"
```

`electrs` serves the Esplora REST API on `:30000` with `--cors "*"`. Two gotchas: regtest addresses are `bcrt1…` not `tb1p…` (same mnemonic, different prefix), and electrs hangs on `waiting for bitcoind sync to finish: 0/0 blocks` until you mine at least one block.

If you only want to poke at it, pick **signet** — it uses `blockstream.info` over HTTPS and needs no local infrastructure. You will need test coins, and every public signet faucet was unreachable when this was verified on 2026-11-30.

## Build and deploy

```bash
npm run build        # → dist/
```

`vite.config.js` sets `base: './'` so `dist/` works under any subdirectory, and excludes the SDK packages from `optimizeDeps` — esbuild mangles the WASM load otherwise.

`dist/` is three files: `index.html`, a ~209 KB JS bundle, and the 19.7 MB `.wasm`. Serve them as static files. That is the whole deployment.

### Before every deploy

```bash
python deploy-check.py dist/index.html landing/*.html
```

This is not ceremony. A `Get-Content | Set-Content -Encoding UTF8` round-trip in PowerShell 5.1 decoded a UTF-8 file as GBK and re-encoded it — the result had mojibake in the visible text **and** lost `<` characters off closing tags, collapsing the DOM. The page still returned HTTP 200 and still parsed as HTML. Only counting `<div` against `</div>` catches that.

The gate checks strict UTF-8, replacement characters, BOM, and tag balance per HTML file. It exits non-zero, so a `&&` chain stops.

### After every deploy

```bash
node verify-audit.mjs
```

49 checks against the live site: HTTP status, CJK count (this site is deliberately all-English), JS errors, dead `href="#"` anchors, mobile overflow at 390 px, and the functional behaviours — mnemonic masking toggles, per-network hints swap, archive links resolve.


## Architecture

```
your browser tab
├── rgb-lib  (compiled to WebAssembly, 19.7 MB)
│   ├── RGB state machine, client-side validation
│   └── wallet state → IndexedDB
├── @utexo/rgb-sdk-web  (JS bindings)
└── HTTPS → Esplora REST → Bitcoin
```

One network dependency: an Esplora endpoint for UTXO lookups. It can be remote, local, or anything in between. It cannot be the Utexo default, because that host does not exist.

## Repository layout

```
index.html            issuer UI (vite entry)
src/main.js           all the app logic, ~340 lines
vite.config.js        base: './' + optimizeDeps exclusions
docker-compose.yml    minimal regtest stack: bitcoind + electrs, nothing else

landing/              static pages that are not the issuer
  index.html          overview, the three problems, reality-check table
  report.html         the field report — raw evidence, measured numbers
  about.html          who / contact / privacy / terms
  rgb.css             shared design tokens
  agent.json          capability card for agents
  llms.txt            machine-readable summary
  favicon.svg         the spectrum mark

deploy-check.py       strict UTF-8 + tag-balance gate, run before deploying
verify-audit.mjs      49 live checks, run after deploying
e2e-regtest.mjs       spins a local chain, issues, asserts the result
cors-probe.mjs        the indexer burst test that produced the latency table
```

`landing/` is here because the deployed site is a single static directory: `dist/` goes to `/rgb/`, and these files go to the site root one level up.

## Status

**Not audited.** This is a working field report, not a product. Treat it as a reference implementation and read the source before you trust it with anything valuable.

Known gaps:

- **Consignment import/export is missing.** An asset is only visible in the browser profile that created it. Everything on-chain is correct; the client-side state just isn't portable yet. This is the gap between "can issue" and "can send".
- **RGB21 / NFT** — `issueAssetIfa` exists in the SDK, no UI here.
- **Lightning** — `rgb-lightning-node` is the right path for actual RGB payments. This build is on-chain only.

Verified on local regtest, bitcoind v30.0 + electrs-esplora 0.4.1. Four consecutive issuance runs, four distinct contract IDs.

## License

MIT — see [LICENSE](LICENSE).

Depends on `@utexo/rgb-sdk-web@1.0.0-beta.16`, `@utexo/rgb-lib-wasm@1.0.0-beta.7`, `vite@6.4.6`.
