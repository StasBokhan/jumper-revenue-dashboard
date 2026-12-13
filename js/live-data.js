// Loads Jumper data straight from the DefiLlama free API (it allows browser requests) and reshapes it
// into the same tables that scripts/build_jumper_data.py writes to data/. Same rules as that script:
// fees = revenue, products are swaps / bridges / perps, and the last, partial UTC day is kept out of totals.
window.JumperLive = (function () {
  const API = 'https://api.llama.fi';
  const ENDPOINTS = {
    parent: '/summary/fees/jumper-(li.fi-powered)?dataType=dailyFees&excludeTotalDataChartBreakdown=true',
    swaps: '/summary/fees/jumper-dex-aggregator?dataType=dailyFees',
    bridges: '/summary/fees/jumper-bridge-aggregator?dataType=dailyFees',
    perps: '/summary/fees/jumper-perps?dataType=dailyFees',
    dexVolume: '/summary/aggregators/jumper-(li.fi-powered)?dataType=dailyVolume&excludeTotalDataChartBreakdown=true',
    bridgeVolume: '/summary/bridge-aggregators/jumper-(li.fi-powered)?dataType=dailyBridgeVolume&excludeTotalDataChartBreakdown=true',
    dexMarket: '/overview/aggregators?excludeTotalDataChartBreakdown=true&excludeTotalDataChart=false',
    bridgeMarket: '/overview/bridge-aggregators?excludeTotalDataChartBreakdown=true&excludeTotalDataChart=false'
  };
  const FEE_START = '2026-08-07'; // first on-chain Jumper fee payout (DefiLlama JumperFeeStart)
  const VOL_START = '2026-06-01';
  const LIGHTER_CHAINS = new Set(['zkLighter', 'Robinhood Chain']); // Lighter partner accounts

  const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  const r2 = (v) => Math.round(v * 100) / 100;
  const shiftDay = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => { const out = []; for (let d = a; d <= b; d = shiftDay(d, 1)) out.push(d); return out; };
  const sumValues = (o) => Object.values(o).reduce((s, v) => s + (+v || 0), 0);

  async function getJSON(path) {
    const res = await fetch(API + path);
    if (!res.ok) throw new Error(path + ': HTTP ' + res.status);
    return res.json();
  }
  function series(json) {
    const m = new Map();
    for (const [t, v] of json.totalDataChart || []) m.set(day(t), +v || 0);
    return m;
  }
  function byChain(json) { // date -> chain -> value
    const out = new Map();
    for (const [t, chains] of json.totalDataChartBreakdown || []) {
      const d = day(t), row = out.get(d) || {};
      for (const [chain, inner] of Object.entries(chains)) row[chain] = (row[chain] || 0) + (inner && typeof inner === 'object' ? sumValues(inner) : (+inner || 0));
      out.set(d, row);
    }
    return out;
  }

  async function load() {
    const keys = Object.keys(ENDPOINTS);
    const answers = await Promise.all(keys.map((k) => getJSON(ENDPOINTS[k])));
    const J = Object.fromEntries(keys.map((k, i) => [k, answers[i]]));

    // DefiLlama's own totals stop at the last full day; the chart may already hold today's partial day
    const parentChart = J.parent.totalDataChart || [];
    if (!parentChart.length) throw new Error('DefiLlama returned no Jumper revenue');
    const dates = parentChart.map(([t]) => day(t)).sort();
    const chartSum = parentChart.reduce((s, [, v]) => s + (+v || 0), 0);
    const partialToday = chartSum - J.parent.totalAllTime > 0.01 && dates.length > 1;
    const end = partialToday ? dates[dates.length - 2] : dates[dates.length - 1];
    const lastDate = dates[dates.length - 1];
    const today = partialToday ? +(parentChart.find(([t]) => day(t) === lastDate) || [])[1] || 0 : null;

    const swaps = series(J.swaps), bridges = series(J.bridges), perps = byChain(J.perps);
    const revenue_daily = daysBetween(FEE_START, end).map((d) => {
      const s = r2(swaps.get(d) || 0), b = r2(bridges.get(d) || 0), p = perps.get(d) || {};
      const hl = r2(p['Hyperliquid L1'] || 0);
      const li = r2(Object.entries(p).filter(([c]) => LIGHTER_CHAINS.has(c)).reduce((x, [, v]) => x + v, 0));
      return { date: d, swaps: s, bridges: b, perps_hyperliquid: hl, perps_lighter: li, total: r2(s + b + hl + li) };
    });
    const total = revenue_daily.reduce((x, r) => x + r.total, 0);
    const warning = Math.abs(total - J.parent.totalAllTime) > Math.max(5, 0.001 * J.parent.totalAllTime)
      ? 'The products shown add up to $' + Math.round(total).toLocaleString('en-US') + ' but DefiLlama reports $' + Math.round(J.parent.totalAllTime).toLocaleString('en-US') + ' for Jumper: DefiLlama may have added a product this page does not split out yet.'
      : null;

    const dexV = series(J.dexVolume), brV = series(J.bridgeVolume), dexM = series(J.dexMarket), brM = series(J.bridgeMarket);
    const volume_daily = daysBetween(VOL_START, end).map((d) => ({
      date: d, dex_volume: Math.round(dexV.get(d) || 0), bridge_volume: Math.round(brV.get(d) || 0),
      dex_market_volume: Math.round(dexM.get(d) || 0), bridge_market_volume: Math.round(brM.get(d) || 0)
    }));

    const months = new Map();
    const addMonth = (m, f, v) => { const x = months.get(m) || { dex_volume: 0, bridge_volume: 0 }; x[f] += v; months.set(m, x); };
    for (const [d, v] of dexV) if (d <= end) addMonth(d.slice(0, 7), 'dex_volume', v);
    for (const [d, v] of brV) if (d <= end) addMonth(d.slice(0, 7), 'bridge_volume', v);
    const volume_monthly = [...months.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([month, x]) => ({
      month, dex_volume: Math.round(x.dex_volume), bridge_volume: Math.round(x.bridge_volume), partial: month === end.slice(0, 7)
    }));

    const from30 = shiftDay(end, -29);
    const chains = new Map();
    for (const [json, key] of [[J.swaps, 'swaps_30d'], [J.bridges, 'bridges_30d'], [J.perps, 'perps_30d']]) {
      for (const [d, row] of byChain(json)) {
        if (d > end) continue;
        for (const [c, v] of Object.entries(row)) {
          const x = chains.get(c) || { swaps_30d: 0, bridges_30d: 0, perps_30d: 0, total_all: 0 };
          x.total_all += v; if (d >= from30) x[key] += v;
          chains.set(c, x);
        }
      }
    }
    const revenue_by_chain = [...chains.entries()].map(([chain, x]) => ({
      chain, swaps_30d: r2(x.swaps_30d), bridges_30d: r2(x.bridges_30d), perps_30d: r2(x.perps_30d),
      total_30d: r2(x.swaps_30d + x.bridges_30d + x.perps_30d), total_since_fees: r2(x.total_all)
    })).sort((a, b) => b.total_30d - a.total_30d).filter((r) => r.total_30d > 0 || r.total_since_fees > 0);

    return { datasets: { revenue_daily, volume_daily, volume_monthly, revenue_by_chain }, end, today, todayDate: partialToday ? lastDate : null, warning };
  }

  return { load };
})();
