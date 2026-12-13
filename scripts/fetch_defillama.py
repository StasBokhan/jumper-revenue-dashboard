"""Download the DefiLlama data the dashboard is built from (free API, no key needed).

Usage:
    python scripts/fetch_defillama.py data/raw

Writes one JSON file per endpoint into the given folder. build_jumper_data.py reads them.
"""
import json
import os
import sys
import time
import urllib.request

BASE = 'https://api.llama.fi'
ENDPOINTS = {
    # Jumper revenue: parent listing (used as a cross-check) and the three products it is made of
    'fees_parent.json': '/summary/fees/jumper-(li.fi-powered)?dataType=dailyFees',
    'fees_jumper-dex-aggregator.json': '/summary/fees/jumper-dex-aggregator?dataType=dailyFees',
    'fees_jumper-bridge-aggregator.json': '/summary/fees/jumper-bridge-aggregator?dataType=dailyFees',
    'fees_jumper-perps.json': '/summary/fees/jumper-perps?dataType=dailyFees',
    # Jumper volume
    'vol_dexagg.json': '/summary/aggregators/jumper-(li.fi-powered)?dataType=dailyVolume',
    'vol_bridgeagg.json': '/summary/bridge-aggregators/jumper-(li.fi-powered)?dataType=dailyBridgeVolume',
    # Category totals, for market share
    'ov_dexagg.json': '/overview/aggregators?excludeTotalDataChartBreakdown=true&excludeTotalDataChart=false',
    'ov_bridgeagg.json': '/overview/bridge-aggregators?excludeTotalDataChartBreakdown=true&excludeTotalDataChart=false',
}


def get(url, tries=4):
    for attempt in range(1, tries + 1):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'jumper-revenue-dashboard'})
            with urllib.request.urlopen(req, timeout=120) as resp:
                return json.load(resp)
        except Exception as error:  # network hiccups and rate limits: wait and retry
            if attempt == tries:
                raise RuntimeError(f'{url}: {error}') from error
            time.sleep(5 * attempt)


def main(out):
    os.makedirs(out, exist_ok=True)
    for name, path in ENDPOINTS.items():
        data = get(BASE + path)
        if not data.get('totalDataChart'):
            raise RuntimeError(f'{path}: no totalDataChart in the answer')
        with open(os.path.join(out, name), 'w') as f:
            json.dump(data, f)
        print(f'{name}: {len(data["totalDataChart"])} days')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'data/raw')
