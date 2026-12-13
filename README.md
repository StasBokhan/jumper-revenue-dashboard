# Jumper revenue dashboard

Revenue, fees and volume of [Jumper](https://jumper.xyz) (LI.FI powered), built from DefiLlama data, with the fee schedule taken from the Jumper docs.

![Dashboard screenshot](docs/screenshot.png)

## What it shows

- Revenue over the last 7 and 30 days, the total since fees started and the annualized run rate
- Weekly and monthly revenue by product: swaps, bridges and perps (Hyperliquid builder code, Lighter partner fees)
- The effective fee rate (fees ÷ volume) against the 0 / 2 / 5 bps schedule
- Revenue by chain
- Volume before and after the fees, and the Jumper share of bridge-aggregator volume
- The fee schedule, with the date each tier appeared in the docs and the first on-chain payouts
- A timeline and the JUMP token facts relevant to revenue

## Data sources

| What | Source |
| --- | --- |
| Daily revenue by product and chain | DefiLlama free API: [jumper-dex-aggregator](https://api.llama.fi/summary/fees/jumper-dex-aggregator?dataType=dailyFees), [jumper-bridge-aggregator](https://api.llama.fi/summary/fees/jumper-bridge-aggregator?dataType=dailyFees), [jumper-perps](https://api.llama.fi/summary/fees/jumper-perps?dataType=dailyFees) |
| Daily volume | DefiLlama: [swaps](https://api.llama.fi/summary/aggregators/jumper-(li.fi-powered)?dataType=dailyVolume), [bridges](https://api.llama.fi/summary/bridge-aggregators/jumper-(li.fi-powered)?dataType=dailyBridgeVolume) |
| Category totals (market share) | DefiLlama: [DEX aggregators](https://api.llama.fi/overview/aggregators), [bridge aggregators](https://api.llama.fi/overview/bridge-aggregators) |
| How DefiLlama counts Jumper fees | [fees/jumper-exchange](https://github.com/DefiLlama/dimension-adapters/blob/master/fees/jumper-exchange/index.ts), [fees/lifi/feeSources.ts](https://github.com/DefiLlama/dimension-adapters/blob/master/fees/lifi/feeSources.ts), [dexs/jumper-perps](https://github.com/DefiLlama/dimension-adapters/blob/master/dexs/jumper-perps/index.ts), [PR #9833](https://github.com/DefiLlama/dimension-adapters/pull/9833), [PR #10989](https://github.com/DefiLlama/dimension-adapters/pull/10989) |
| Fee schedule | [docs.jumper.xyz/jumper-fees](https://docs.jumper.xyz/jumper-fees) and its [edit history](https://github.com/lifinance/jumper-docs/commits/main/jumper-fees.mdx) |
| JUMP token | [JUMP crypto-asset white paper (MiCA)](https://github.com/lifinance/jumper-docs/blob/main/jump-crypto-asset-white-paper.mdx) |
| Timeline extras | [Jumper on X](https://x.com/jumperapp/status/2131376799443820893), [MEXC blog](https://blog.mexc.com/crypto-knowledge/jumper-airdrop-xperps-points-xp-linking-guide/) |

Protocol page: [DefiLlama · Jumper (LI.FI powered)](https://defillama.com/protocol/jumper-(li.fi-powered)).

## Live data

The page loads revenue and volume straight from the DefiLlama API (it allows requests from browsers) when it opens and again every 15 minutes, and the line under the title says when it last checked. DefiLlama caches its answers for 10–30 minutes and recomputes Jumper numbers less often than that, so many checks return the same figures. The current UTC day is partial: it stays out of every total and shows only as "today so far".

If DefiLlama cannot be reached, the page shows the saved snapshot in `data/` and keeps retrying. The fee schedule, timeline and token facts always come from `data/`.

## Run it locally

The page loads files with `fetch`, which browsers block on `file://` pages, so serve the folder:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Rebuild the snapshot in data/

Python 3.11 or newer, no extra packages:

```
python scripts/fetch_defillama.py data/raw
python scripts/build_jumper_data.py data/raw data
python scripts/build_reference_data.py data
```

`build_reference_data.py` holds the fee schedule, the timeline and the token facts, typed in from the sources above. Edit it when Jumper changes its fees. `js/live-data.js` applies the same rules as `build_jumper_data.py` in the browser, so change both if you change how revenue is split.

## Daily snapshot update (optional)

`.github/workflows/update-data.yml` rebuilds the `data/` snapshot every day at 06:17 UTC and commits it. The live page does not need it; it only keeps the fallback fresh. To run it once by hand: **Actions → Update data → Run workflow**. If the push step fails with a permission error, open **Settings → Actions → General → Workflow permissions** and choose **Read and write permissions**. Delete the file if you do not want automatic commits.

## Publish with GitHub Pages (optional)

**Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, folder `/ (root)` → Save.** The site then appears at `https://<your-user>.github.io/<repo-name>/`.

## Methodology and caveats

- Revenue comes from three DefiLlama adapters: `fees/jumper-exchange` (swaps), `fees/jumper-exchange-bridge` (bridges) and `dexs/jumper-perps` (perps). Only transactions tagged with a Jumper integrator count (`jumper.exchange`, `jumper.exchange.gas`, `jumperadvanced`, `jumperrwa`). Jumper keeps its whole platform fee, so fees equal revenue.
- On EVM chains the Jumper fee arrives as a single payment to a LI.FI wallet through the FeeForwarder contracts. DefiLlama counts all of it as Jumper revenue, with no LI.FI share; how the two companies settle it is not public.
- Main-app swap and bridge fees took full effect on 2026-09-24. Earlier payouts came from Jumper Advanced (from 2026-08-07), Jumper RWA (from 2026-08-24) and isolated bridge payouts (from 2026-09-03).
- From 2026-11-04 to 2026-11-13 DefiLlama missed most swap and bridge fees (LI.FI moved to FeeForwarder v2.1.0; the adapter reads it from 2026-11-14). The dashboard shows an estimate of the gap but does not add it to any total.
- Hyperliquid builder-code fees are close to zero in the data from 2026-11-18; no public explanation has been given.
- Ondo perps (2.5 bps) are not tracked by DefiLlama, and perps volume is not in the free API.
- Swap and bridge volume excludes Jumper Advanced and RWA, while their fees are counted under swaps, so the swap fee rate is slightly overstated.
- Market share is Jumper volume ÷ the DefiLlama category total. Jumper is excluded from that total as a double-counted listing, but its volume is already inside LI.FI.
- The current UTC day is partial and stays out of every total. DefiLlama revises its history, so past numbers can change.

## Project structure

```
index.html             the dashboard (static page, d3 from jsDelivr)
js/live-data.js        loads revenue and volume live from DefiLlama
js/dash-shim.js        refreshes every 15 minutes, falls back to data/, runs the drawings
js/jr-helpers.js       formatting and chart helpers
js/jr-calcs.js         derived numbers: key figures, weekly and monthly sums, fee rate, gap estimate
js/jr-draw.js          what goes on the page
data/*.json            dashboard data, as {rows, meta}; meta repeats the code that built each file
scripts/               download and build scripts
.github/workflows/     optional daily data update
```

Not financial advice.
