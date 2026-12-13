"""Reference tables for the Jumper revenue dashboard, transcribed from primary sources.

Usage: python scripts/build_reference_data.py data

Fee schedule: github.com/lifinance/jumper-docs, jumper-fees.mdx (published at docs.jumper.xyz/jumper-fees),
  revisions 4614d18 (2026-09-23) ... 4156bf6 (2026-11-10). "in_docs_since" = first revision that shows the row.
On-chain start dates: DefiLlama dimension-adapters, fees/lifi/feeSources.ts (JumperFeeStart and its comment, PR #9833)
  and dexs/jumper-perps/index.ts (chainConfig start dates).
Token facts: JUMP crypto-asset white paper (jumper-docs, jump-crypto-asset-white-paper.mdx, rev 081e85c, 2026-12-09).
  Sale price and tokens sold follow from the white paper's FDV, raise and supply ($75M / 1B = $0.075; $3M / $0.075 = 40M).
"""
import json, os, sys

OUT = sys.argv[1]
SCRIPT = open(__file__).read()
DOCS = 'https://github.com/lifinance/jumper-docs/blob/main/jumper-fees.mdx'
PR9833 = 'https://github.com/DefiLlama/dimension-adapters/pull/9833'
PR10989 = 'https://github.com/DefiLlama/dimension-adapters/pull/10989'
FEESRC = 'https://github.com/DefiLlama/dimension-adapters/blob/master/fees/lifi/feeSources.ts'
PERPS = 'https://github.com/DefiLlama/dimension-adapters/blob/master/dexs/jumper-perps/index.ts'
WP = 'https://github.com/lifinance/jumper-docs/blob/main/jump-crypto-asset-white-paper.mdx'

fees = [
    # product, category, bps, in_docs_since, onchain_since, defillama_series, note
    ('Main swap', 'Stable to stable', 0, '2026-09-23', None, 'Swaps', ''),
    ('Main swap', 'Major (major-major, stable-major)', 2, '2026-09-23', '2026-09-24', 'Swaps', ''),
    ('Main swap', 'Other (pair with a non-major token)', 5, '2026-09-23', '2026-09-24', 'Swaps', ''),
    ('Main bridge', 'Stable', 0, '2026-09-29', None, 'Bridges', 'Row added on Sep 29; the Sep 23 table listed only major and other bridges'),
    ('Main bridge', 'Major', 2, '2026-09-23', '2026-09-03', 'Bridges', 'Isolated payouts from Sep 3, in full force from Sep 24'),
    ('Main bridge', 'Other', 5, '2026-09-23', '2026-09-03', 'Bridges', 'Isolated payouts from Sep 3, in full force from Sep 24'),
    ('Jumper RWA', 'All trades', 5, '2026-09-23', '2026-08-24', 'Swaps', 'Own fee wallet'),
    ('Advanced: Multiswap', 'Stable', 3, '2026-09-28', '2026-08-07', 'Swaps', 'The first docs revision (Sep 23) listed Advanced at 0 bps; removed the same day'),
    ('Advanced: Multiswap', 'Major / Other', 15, '2026-09-28', '2026-08-07', 'Swaps', ''),
    ('Advanced: TWAP', 'Stable / Major', 3, '2026-09-28', '2026-08-07', 'Swaps', ''),
    ('Advanced: TWAP', 'Other', 10, '2026-09-28', '2026-08-07', 'Swaps', ''),
    ('Perps: Hyperliquid', 'Perps and spot (builder code)', 5, '2026-10-27', '2026-09-09', 'Perps (Hyperliquid)', ''),
    ('Perps: Lighter', 'Perps (partner fee)', 5, '2026-10-27', '2026-09-06', 'Perps (Lighter)', ''),
    ('Perps: Lighter on Robinhood Chain', 'Perps (partner fee)', 5, '2026-10-27', '2026-09-30', 'Perps (Lighter)', ''),
    ('Perps: Ondo', 'Perps', 2.5, '2026-10-27', None, 'Not tracked', '5 bps when added on Oct 27, cut to 2.5 bps on Nov 10'),
]
fee_rows = [dict(zip(['product', 'category', 'fee_bps', 'in_docs_since', 'onchain_since', 'defillama_series', 'note'], f)) for f in fees]

events = [
    ('2026-08-07', 'fees', 'First on-chain Jumper fee payout: Jumper Advanced', PR9833),
    ('2026-08-24', 'fees', 'Jumper RWA starts paying its 5 bps fee', PR9833),
    ('2026-09-03', 'fees', 'First isolated fee payouts from bridges on the main app', PR9833),
    ('2026-09-06', 'perps', 'First Lighter partner fees from trades placed through Jumper', PERPS),
    ('2026-09-09', 'perps', 'First Hyperliquid builder-code fees from Jumper', PERPS),
    ('2026-09-23', 'docs', 'Fee schedule published in the Jumper docs (0 / 2 / 5 bps)', DOCS),
    ('2026-09-24', 'fees', 'Main-app fees in full force: swaps and bridges', PR9833),
    ('2026-09-29', 'token', 'JUMP sale on Legion opens (until Oct 2): 4% of supply, $75M FDV', WP),
    ('2026-10-26', 'perps', 'Public launch of Jumper Perps and xPerps points', 'https://blog.mexc.com/crypto-knowledge/jumper-airdrop-xperps-points-xp-linking-guide/'),
    ('2026-11-04', 'data', 'LI.FI rolls out FeeForwarder v2.1.0; DefiLlama reads it only from Nov 14', PR10989),
    ('2026-11-10', 'docs', 'Ondo perps fee cut from 5 to 2.5 bps', DOCS),
    ('2026-11-18', 'data', 'Hyperliquid builder-code fees tracked by DefiLlama fall close to zero', PERPS),
    ('2026-12-11', 'token', 'TGE allocation: 50M JUMP (5%) to 7,748 top users, claim Dec 11-18', 'https://x.com/jumperapp/status/2131376799443820893'),
]
event_rows = [dict(zip(['date', 'kind', 'event', 'source'], e)) for e in events]

facts = [
    ('jump_total_supply', 'JUMP total supply', 1_000_000_000, 'tokens', WP),
    ('jump_sale_price', 'JUMP price at the Legion sale', 0.075, 'USD', WP),
    ('jump_sale_fdv', 'FDV at the Legion sale', 75_000_000, 'USD', WP),
    ('jump_sale_tokens', 'Tokens sold on Legion', 40_000_000, 'tokens', WP),
    ('jump_issuer_retained', 'Issuer-retained tokens (white paper G.5)', 285_000_000, 'tokens', WP),
    ('main_fee_effective', 'Main-app fees in full force (DefiLlama data)', '2026-09-24', 'date', PR9833),
    ('tracking_gap_start', 'Gap start: LI.FI FeeForwarder v2.1.0 rollout', '2026-11-04', 'date', FEESRC),
    ('tracking_gap_end', 'Last gap day: DefiLlama reads v2.1.0 from Nov 14', '2026-11-13', 'date', PR10989),
]
fact_rows = [dict(zip(['key', 'label', 'value', 'unit', 'source'], f)) for f in facts]

def dump(name, rows, sources):
    meta = [{'label': 'Sources', 'value': sources},
            {'label': 'build_reference_data.py', 'value': SCRIPT, 'type': 'code', 'lang': 'python'}]
    json.dump({'rows': rows, 'meta': meta}, open(os.path.join(OUT, name), 'w'), separators=(',', ':'))
    print(name, len(rows))

dump('fee_schedule.json', fee_rows, f'{DOCS} ; {PR9833} ; {PERPS}')
dump('events.json', event_rows, 'Jumper docs, DefiLlama adapters and Jumper announcements (see each row)')
dump('facts.json', fact_rows, f'{WP} ; {PR9833} ; {PR10989}')
