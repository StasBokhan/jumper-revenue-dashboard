"""Builds the Jumper revenue dashboard datasets from DefiLlama API dumps.

Usage: python scripts/build_jumper_data.py data/raw data

Inputs (downloaded by fetch_defillama.py from https://api.llama.fi, free API):
  raw/fees_jumper-dex-aggregator.json   /summary/fees/jumper-dex-aggregator?dataType=dailyFees
  raw/fees_jumper-bridge-aggregator.json /summary/fees/jumper-bridge-aggregator?dataType=dailyFees
  raw/fees_jumper-perps.json            /summary/fees/jumper-perps?dataType=dailyFees
  raw/fees_parent.json                  /summary/fees/jumper-(li.fi-powered)?dataType=dailyFees
  raw/vol_dexagg.json                   /summary/aggregators/jumper-(li.fi-powered)?dataType=dailyVolume
  raw/vol_bridgeagg.json                /summary/bridge-aggregators/jumper-(li.fi-powered)?dataType=dailyBridgeVolume
  raw/ov_dexagg.json, raw/ov_bridgeagg.json  /overview/aggregators, /overview/bridge-aggregators (category totals,
                                        DefiLlama excludes double-counted listings such as Jumper from these totals)
Fees = revenue for every Jumper listing (DefiLlama: "All platform fees are kept by Jumper").
The last day in the API (today, UTC) is partial and is dropped.
"""
import json, sys, os, datetime as dt
from collections import defaultdict

RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SCRIPT = open(__file__).read()
D = lambda t: dt.datetime.fromtimestamp(t, dt.UTC).strftime('%Y-%m-%d')
load = lambda f: json.load(open(os.path.join(RAW, f)))

parent = load('fees_parent.json')
# DefiLlama's own totals stop at the last full day; take that day as the end of the data.
last_full = max(D(t) for t, _ in parent['totalDataChart'])
if parent['totalDataChart'] and sum(v for _, v in parent['totalDataChart']) - parent['totalAllTime'] > 0.01:
    last_full = sorted(D(t) for t, _ in parent['totalDataChart'])[-2]
END = dt.date.fromisoformat(last_full)
FEE_START = dt.date(2026, 8, 7)  # first on-chain Jumper fee payout (DefiLlama JumperFeeStart)

def days(a, b):
    d = a
    while d <= b:
        yield d.isoformat(); d += dt.timedelta(days=1)

def series(f):
    return {D(t): v for t, v in load(f)['totalDataChart']}

def by_chain(f):
    out = defaultdict(lambda: defaultdict(float))  # date -> chain -> value
    for t, m in load(f)['totalDataChartBreakdown']:
        for chain, inner in m.items():
            out[D(t)][chain] += sum(inner.values()) if isinstance(inner, dict) else inner
    return out

swaps, bridges = series('fees_jumper-dex-aggregator.json'), series('fees_jumper-bridge-aggregator.json')
perps_chain = by_chain('fees_jumper-perps.json')
LIGHTER_CHAINS = {'zkLighter', 'Robinhood Chain'}  # Lighter partner accounts (zkLighter and Lighter on Robinhood Chain)

rev_rows = []
for d in days(FEE_START, END):
    s, b = round(swaps.get(d, 0), 2), round(bridges.get(d, 0), 2)
    hl = round(perps_chain[d].get('Hyperliquid L1', 0), 2)
    li = round(sum(v for c, v in perps_chain[d].items() if c in LIGHTER_CHAINS), 2)
    rev_rows.append({'date': d, 'swaps': s, 'bridges': b, 'perps_hyperliquid': hl, 'perps_lighter': li,
                     'total': round(s + b + hl + li, 2)})

# check against DefiLlama's own all-time total for the parent listing: a gap means DefiLlama
# added a Jumper product (or a perps chain) that this script does not split out yet
tot = sum(r['total'] for r in rev_rows)
if abs(tot - parent['totalAllTime']) > max(5, 0.001 * parent['totalAllTime']):
    sys.exit(f'Sum of products {tot:,.2f} differs from the DefiLlama total {parent["totalAllTime"]:,.2f}: '
             'check fees_parent.json childProtocols and update build_jumper_data.py')

dexv, brv = series('vol_dexagg.json'), series('vol_bridgeagg.json')
dexm, brm = series('ov_dexagg.json'), series('ov_bridgeagg.json')
VOL_START = dt.date(2026, 6, 1)
vol_rows = [{'date': d, 'dex_volume': round(dexv.get(d, 0)), 'bridge_volume': round(brv.get(d, 0)),
             'dex_market_volume': round(dexm.get(d, 0)), 'bridge_market_volume': round(brm.get(d, 0))}
            for d in days(VOL_START, END)]

monthly = defaultdict(lambda: {'dex_volume': 0, 'bridge_volume': 0})
for d, v in dexv.items():
    if d <= END.isoformat(): monthly[d[:7]]['dex_volume'] += v
for d, v in brv.items():
    if d <= END.isoformat(): monthly[d[:7]]['bridge_volume'] += v
vol_month_rows = [{'month': m, 'dex_volume': round(x['dex_volume']), 'bridge_volume': round(x['bridge_volume']),
                   'partial': m == END.isoformat()[:7]} for m, x in sorted(monthly.items())]

# revenue by chain: last 30 full days and since fees started
w30 = (END - dt.timedelta(days=29)).isoformat()
chain = defaultdict(lambda: {'swaps_30d': 0, 'bridges_30d': 0, 'perps_30d': 0, 'total_all': 0})
for f, key in [('fees_jumper-dex-aggregator.json', 'swaps_30d'), ('fees_jumper-bridge-aggregator.json', 'bridges_30d'),
               ('fees_jumper-perps.json', 'perps_30d')]:
    for d, m in by_chain(f).items():
        if d > END.isoformat(): continue
        for c, v in m.items():
            chain[c]['total_all'] += v
            if d >= w30: chain[c][key] += v
chain_rows = []
for c, x in chain.items():
    t30 = x['swaps_30d'] + x['bridges_30d'] + x['perps_30d']
    chain_rows.append({'chain': c, 'swaps_30d': round(x['swaps_30d'], 2), 'bridges_30d': round(x['bridges_30d'], 2),
                       'perps_30d': round(x['perps_30d'], 2), 'total_30d': round(t30, 2), 'total_since_fees': round(x['total_all'], 2)})
chain_rows = [r for r in sorted(chain_rows, key=lambda r: -r['total_30d']) if r['total_30d'] > 0 or r['total_since_fees'] > 0]

fetched_at = dt.datetime.fromtimestamp(os.path.getmtime(os.path.join(RAW, 'fees_parent.json')), dt.UTC)
src = 'DefiLlama free API (api.llama.fi), downloaded ' + fetched_at.strftime('%Y-%m-%d %H:%M UTC')
def dump(name, rows, inputs):
    meta = [{'label': 'Source', 'value': src}, {'label': 'Input', 'value': inputs},
            {'label': 'Data through', 'value': END.isoformat() + ' (last full UTC day)'},
            {'label': 'build_jumper_data.py', 'value': SCRIPT, 'type': 'code', 'lang': 'python'}]
    json.dump({'rows': rows, 'meta': meta}, open(os.path.join(OUT, name), 'w'), separators=(',', ':'))
    print(name, len(rows), 'rows')

dump('revenue_daily.json', rev_rows, '/summary/fees/jumper-dex-aggregator, jumper-bridge-aggregator, jumper-perps (dailyFees)')
dump('volume_daily.json', vol_rows, '/summary/aggregators and /summary/bridge-aggregators/jumper-(li.fi-powered); /overview/aggregators and /overview/bridge-aggregators')
dump('volume_monthly.json', vol_month_rows, '/summary/aggregators and /summary/bridge-aggregators/jumper-(li.fi-powered)')
dump('revenue_by_chain.json', chain_rows, '/summary/fees/jumper-dex-aggregator, jumper-bridge-aggregator, jumper-perps (totalDataChartBreakdown)')
print('END', END, 'total since fees', round(tot, 2), 'DefiLlama totalAllTime', parent['totalAllTime'], '30d', parent['total30d'])
