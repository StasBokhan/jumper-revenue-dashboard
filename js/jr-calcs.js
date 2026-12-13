dash.calc('kpi', {
  title: 'Key figures',
  description: 'Revenue over 7 and 30 days with the change vs the previous period of the same length, total since fees started, annualized run rate, top product, effective fee rate and sale FDV / run rate.',
  inputs: ['revenue_daily', 'volume_daily', 'facts'],
  fn: (revenue, volume, facts) => {
    const fact = (k) => { const r = (facts || []).find((f) => f.key === k); return r ? r.value : null; };
    const rows = revenue.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    const n = rows.length;
    const sum = (a, b, f) => rows.slice(Math.max(0, a), b).reduce((s, r) => s + (+r[f] || 0), 0);
    const rev30 = sum(n - 30, n, 'total'), prev30 = sum(n - 60, n - 30, 'total');
    const rev7 = sum(n - 7, n, 'total'), prev7 = sum(n - 14, n - 7, 'total');
    const products = [['bridges', 'bridges'], ['swaps', 'swaps'], ['perps on Hyperliquid', 'perps_hyperliquid'], ['perps on Lighter', 'perps_lighter']];
    const shares = products.map(([name, f]) => [name, rev30 ? sum(n - 30, n, f) / rev30 : 0]).sort((a, b) => b[1] - a[1]);
    const from = n >= 30 ? rows[n - 30].date : null, to = n ? rows[n - 1].date : null;
    const vol = volume.filter((v) => v.date >= from && v.date <= to);
    const dexV = vol.reduce((s, v) => s + (+v.dex_volume || 0), 0), brV = vol.reduce((s, v) => s + (+v.bridge_volume || 0), 0);
    const brM = vol.reduce((s, v) => s + (+v.bridge_market_volume || 0), 0);
    const runRate = rev30 * 365 / 30;
    const fdv = +fact('jump_sale_fdv');
    const first = rows.find((r) => +r.total > 0);
    return [{
      rev_30d: rev30, rev_prev_30d: prev30, chg_30d: prev30 ? rev30 / prev30 - 1 : null,
      rev_7d: rev7, rev_prev_7d: prev7, chg_7d: prev7 ? rev7 / prev7 - 1 : null,
      rev_total: sum(0, n, 'total'), first_date: first ? first.date : null, last_date: to,
      run_rate: runRate, leader_name: shares[0][0], leader_share: shares[0][1],
      swap_bps_30d: dexV ? sum(n - 30, n, 'swaps') / dexV * 1e4 : null,
      bridge_bps_30d: brV ? sum(n - 30, n, 'bridges') / brV * 1e4 : null,
      bridge_share_30d: brM ? brV / brM : null,
      fdv_multiple: runRate ? fdv / runRate : null
    }];
  }
});

dash.calc('weekly', {
  title: 'Weekly revenue and volume',
  description: 'Daily series summed by week (Monday start); effective fee rate = fees ÷ volume for the week.',
  inputs: ['revenue_daily', 'volume_daily', 'facts'],
  fn: (revenue, volume, facts) => {
    const fact = (k) => { const r = (facts || []).find((f) => f.key === k); return r ? r.value : null; };
    const shift = (s, k) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
    const monday = (s) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
    const eff = fact('main_fee_effective'), g0 = fact('tracking_gap_start'), g1 = fact('tracking_gap_end');
    const vol = new Map(volume.map((v) => [v.date, v]));
    const weeks = new Map();
    for (const r of revenue) {
      const w = monday(r.date);
      if (!weeks.has(w)) weeks.set(w, { week: w, days: 0, swaps: 0, bridges: 0, perps_hyperliquid: 0, perps_lighter: 0, total: 0, dex_volume: 0, bridge_volume: 0 });
      const o = weeks.get(w), v = vol.get(r.date) || {};
      o.days += 1;
      for (const f of ['swaps', 'bridges', 'perps_hyperliquid', 'perps_lighter', 'total']) o[f] += +r[f] || 0;
      o.dex_volume += +v.dex_volume || 0; o.bridge_volume += +v.bridge_volume || 0;
    }
    const firstFull = eff ? monday(shift(eff, 6)) : null;
    return [...weeks.values()].sort((a, b) => (a.week < b.week ? -1 : 1)).map((o) => {
      const end = shift(o.week, 6);
      const inGap = g0 && g1 ? o.week <= g1 && end >= g0 : false;
      const rated = firstFull && o.week >= firstFull && !inGap;
      return Object.assign(o, {
        partial: o.days < 7, in_gap: inGap,
        swap_bps: rated && o.dex_volume ? o.swaps / o.dex_volume * 1e4 : null,
        bridge_bps: rated && o.bridge_volume ? o.bridges / o.bridge_volume * 1e4 : null
      });
    });
  }
});

dash.calc('monthly', {
  title: 'Monthly revenue',
  description: 'Daily revenue summed by calendar month (UTC).',
  inputs: ['revenue_daily'],
  fn: (revenue) => {
    const m = new Map();
    let last = '';
    for (const r of revenue) {
      const k = r.date.slice(0, 7); if (r.date > last) last = r.date;
      if (!m.has(k)) m.set(k, { month: k, swaps: 0, bridges: 0, perps_hyperliquid: 0, perps_lighter: 0, total: 0 });
      const o = m.get(k);
      for (const f of ['swaps', 'bridges', 'perps_hyperliquid', 'perps_lighter', 'total']) o[f] += +r[f] || 0;
    }
    const lastDay = new Date(last + 'T00:00:00Z'); lastDay.setUTCDate(lastDay.getUTCDate() + 1);
    const complete = lastDay.getUTCDate() === 1;
    const rows = [...m.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
    rows.forEach((o) => { o.partial = o.month === last.slice(0, 7) && !complete; });
    const t = { month: 'Total', swaps: 0, bridges: 0, perps_hyperliquid: 0, perps_lighter: 0, total: 0, partial: false };
    for (const o of rows) for (const f of ['swaps', 'bridges', 'perps_hyperliquid', 'perps_lighter', 'total']) t[f] += o[f];
    rows.push(t);
    return rows;
  }
});

dash.calc('gap', {
  title: 'Estimated undercount, Nov 4–13',
  description: 'Swap and bridge fees that DefiLlama most likely missed in the gap: volume in the gap × the effective fee rate of the 14 days before and the 14 days after it, minus what was recorded.',
  inputs: ['revenue_daily', 'volume_daily', 'facts'],
  fn: (revenue, volume, facts) => {
    const fact = (k) => { const r = (facts || []).find((f) => f.key === k); return r ? r.value : null; };
    const shift = (s, k) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
    const g0 = fact('tracking_gap_start'), g1 = fact('tracking_gap_end');
    if (!g0 || !g1) return [];
    const refs = [[shift(g0, -14), shift(g0, -1)], [shift(g1, 1), shift(g1, 14)]];
    const vol = new Map(volume.map((v) => [v.date, v]));
    const rows = [['Swaps', 'swaps', 'dex_volume'], ['Bridges', 'bridges', 'bridge_volume']].map(([product, f, vf]) => {
      let rf = 0, rv = 0, obs = 0, gv = 0;
      for (const r of revenue) {
        const v = vol.get(r.date); if (!v) continue;
        if (refs.some(([a, b]) => r.date >= a && r.date <= b)) { rf += +r[f] || 0; rv += +v[vf] || 0; }
        if (r.date >= g0 && r.date <= g1) { obs += +r[f] || 0; gv += +v[vf] || 0; }
      }
      const rate = rv ? rf / rv : 0, expected = gv * rate;
      return { product, ref_bps: rate * 1e4, gap_volume: gv, observed: obs, expected, missing: Math.max(0, expected - obs) };
    });
    rows.push({ product: 'Total', ref_bps: null, gap_volume: rows[0].gap_volume + rows[1].gap_volume, observed: rows[0].observed + rows[1].observed, expected: rows[0].expected + rows[1].expected, missing: rows[0].missing + rows[1].missing });
    return rows;
  }
});

dash.calc('vol_weekly', {
  title: 'Weekly volume and market share',
  description: 'Jumper swap and bridge volume by week, and the share of Jumper in the bridge-aggregator category of DefiLlama.',
  inputs: ['volume_daily'],
  fn: (volume) => {
    const monday = (s) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
    const w = new Map();
    for (const v of volume) {
      const k = monday(v.date);
      if (!w.has(k)) w.set(k, { week: k, days: 0, dex_volume: 0, bridge_volume: 0, bridge_market_volume: 0, dex_market_volume: 0 });
      const o = w.get(k); o.days += 1;
      for (const f of ['dex_volume', 'bridge_volume', 'bridge_market_volume', 'dex_market_volume']) o[f] += +v[f] || 0;
    }
    return [...w.values()].sort((a, b) => (a.week < b.week ? -1 : 1)).map((o) => Object.assign(o, {
      partial: o.days < 7, bridge_share: o.bridge_market_volume ? o.bridge_volume / o.bridge_market_volume : null
    }));
  }
});

dash.calc('impact', {
  title: 'Volume before and after fees',
  description: 'Average daily volume over the 60 days before main-app fees took full effect, and over all days since.',
  inputs: ['volume_daily', 'facts'],
  fn: (volume, facts) => {
    const fact = (k) => { const r = (facts || []).find((f) => f.key === k); return r ? r.value : null; };
    const eff = fact('main_fee_effective');
    if (!eff) return [];
    const d = new Date(eff + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 60);
    const from = d.toISOString().slice(0, 10);
    const before = volume.filter((v) => v.date >= from && v.date < eff), after = volume.filter((v) => v.date >= eff);
    const avg = (rows, f) => (rows.length ? rows.reduce((s, v) => s + (+v[f] || 0), 0) / rows.length : null);
    return [['Bridges', 'bridge_volume', 'bridge_market_volume'], ['Swaps', 'dex_volume', 'dex_market_volume']].map(([product, f, mf]) => {
      const b = avg(before, f), a = avg(after, f);
      return { product, before_avg: b, after_avg: a, change: b ? a / b - 1 : null, before_share: avg(before, mf) ? b / avg(before, mf) : null, after_share: avg(after, mf) ? a / avg(after, mf) : null };
    });
  }
});

dash.calc('chains_top', {
  title: 'Top 10 chains, last 30 days',
  description: 'The 10 chains with the most revenue over 30 days; the rest are summed as Other.',
  inputs: ['revenue_by_chain'],
  fn: (chains) => {
    const rows = chains.slice().sort((a, b) => (+b.total_30d || 0) - (+a.total_30d || 0));
    const top = rows.slice(0, 10).map((r) => ({ chain: r.chain, swaps_30d: +r.swaps_30d || 0, bridges_30d: +r.bridges_30d || 0, perps_30d: +r.perps_30d || 0, total_30d: +r.total_30d || 0 }));
    const rest = rows.slice(10);
    if (rest.length) top.push({ chain: 'Other', swaps_30d: rest.reduce((t, r) => t + (+r.swaps_30d || 0), 0), bridges_30d: rest.reduce((t, r) => t + (+r.bridges_30d || 0), 0), perps_30d: rest.reduce((t, r) => t + (+r.perps_30d || 0), 0), total_30d: rest.reduce((t, r) => t + (+r.total_30d || 0), 0) });
    return top;
  }
});
