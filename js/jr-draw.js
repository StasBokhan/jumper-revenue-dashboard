(function () {
  const JR = window.JR;
  const ok = (s) => s.status === 'ok';
  // legend swatches take the series colors
  for (const sw of document.querySelectorAll('.jr [data-color]')) sw.style.background = JR.color(+sw.getAttribute('data-color'));

  const kpiText = (name, field, fmt, signColor) => dash.draw(name, (el) => {
    const k = dash.data('kpi');
    if (k.status !== 'loading') el.classList.remove('dash-skeleton');
    if (!ok(k) || !k.data[0]) { el.textContent = '—'; return; }
    const v = k.data[0][field];
    el.textContent = fmt(v);
    if (signColor) { el.classList.toggle('jr-good', v > 0); el.classList.toggle('jr-bad', v < 0); }
  });
  kpiText('rev30', 'rev_30d', JR.usd);
  kpiText('revPrev30', 'rev_prev_30d', JR.usd);
  kpiText('chg30', 'chg_30d', JR.signed, true);
  kpiText('rev7', 'rev_7d', JR.usd);
  kpiText('revPrev7', 'rev_prev_7d', JR.usd);
  kpiText('chg7', 'chg_7d', JR.signed, true);
  kpiText('revTotal', 'rev_total', JR.usd);
  kpiText('firstDate', 'first_date', JR.dayY);
  kpiText('lastDate', 'last_date', JR.dayY);
  kpiText('runRate', 'run_rate', JR.usd);
  kpiText('leader', 'leader_name', (v) => v || '—');
  kpiText('leaderShare', 'leader_share', (v) => JR.pct(v));
  kpiText('swapBps', 'swap_bps_30d', JR.bps);
  kpiText('bridgeBps', 'bridge_bps_30d', JR.bps);
  kpiText('fdvMultiple', 'fdv_multiple', (v) => (v == null || !isFinite(v) ? '—' : Math.round(v) + '×'));

  const factText = (name, key, fmt) => dash.draw(name, (el) => {
    const f = dash.data('facts');
    if (!ok(f)) { el.textContent = '—'; return; }
    const r = f.data.find((x) => x.key === key);
    el.textContent = r ? fmt(r.value) : '—';
  });
  factText('fdv', 'jump_sale_fdv', JR.usd);
  factText('effDate', 'main_fee_effective', JR.dayY);
  factText('supply', 'jump_total_supply', (v) => JR.int(+v));
  factText('sold', 'jump_sale_tokens', (v) => JR.int(+v));
  factText('price', 'jump_sale_price', (v) => '$' + (+v).toFixed(3));
  factText('retained', 'jump_issuer_retained', (v) => JR.int(+v));

  dash.draw('gapMissing', (el) => {
    const g = dash.data('gap');
    const r = ok(g) ? g.data.find((x) => x.product === 'Total') : null;
    el.textContent = r ? JR.usd(r.missing) : '—';
  });

  const impactText = (name, product, field, fmt, signColor) => dash.draw(name, (el) => {
    const s = dash.data('impact');
    const r = ok(s) ? s.data.find((x) => x.product === product) : null;
    el.textContent = r ? fmt(r[field]) : '—';
    if (signColor && r) { el.classList.toggle('jr-good', r[field] > 0); el.classList.toggle('jr-bad', r[field] < 0); }
  });
  impactText('brBefore', 'Bridges', 'before_avg', JR.usd);
  impactText('brAfter', 'Bridges', 'after_avg', JR.usd);
  impactText('brChg', 'Bridges', 'change', JR.signed, true);
  impactText('dxBefore', 'Swaps', 'before_avg', JR.usd);
  impactText('dxAfter', 'Swaps', 'after_avg', JR.usd);
  impactText('dxChg', 'Swaps', 'change', JR.signed, true);

  const placeholder = (el, s, what) => {
    el.replaceChildren();
    const p = document.createElement('p'); p.className = 'jr-note';
    p.textContent = s.status === 'error' ? 'Could not load ' + what + '.' : '—';
    el.appendChild(p);
  };

  dash.draw('weeklyChart', (el) => {
    const s = dash.data('weekly');
    if (!ok(s)) return placeholder(el, s, 'weekly revenue');
    const rows = s.data.filter((r) => r.total > 0 || r.week >= (s.data.find((x) => x.total > 0) || {}).week);
    JR.stacked(el, {
      rows, x: 'week', aria: 'Jumper revenue by week: swaps, bridges, perps on Hyperliquid and Lighter',
      series: [
        { key: 'swaps', color: JR.color(0) }, { key: 'bridges', color: JR.color(1) },
        { key: 'perps_hyperliquid', color: JR.color(2) }, { key: 'perps_lighter', color: JR.color(3) }
      ],
      yFmt: JR.usd, xFmt: JR.day, labelWidth: 50,
      faded: (r) => r.partial,
      bands: [{ test: (r) => r.in_gap }],
      tipTitle: (r) => 'Week of ' + JR.dayY(r.week) + (r.partial ? ' (partial, ' + r.days + ' days)' : '') + (r.in_gap ? ' · data gap' : ''),
      tipRows: (r) => [['Swaps', JR.usdFull(r.swaps)], ['Bridges', JR.usdFull(r.bridges)], ['Perps: Hyperliquid', JR.usdFull(r.perps_hyperliquid)], ['Perps: Lighter', JR.usdFull(r.perps_lighter)], ['Total', JR.usdFull(r.total)]]
    });
  });

  dash.draw('takeChart', (el) => {
    const s = dash.data('weekly'), fs = dash.data('fee_schedule');
    if (!ok(s)) return placeholder(el, s, 'fee rates');
    const first = s.data.findIndex((r) => r.swap_bps != null || r.bridge_bps != null);
    const rows = first < 0 ? [] : s.data.slice(first);
    const refs = ok(fs) ? [...new Set(fs.data.filter((r) => /^Main/.test(r.product) && +r.fee_bps > 0).map((r) => +r.fee_bps))].sort((a, b) => a - b).map((y) => ({ y, label: y + ' bps' })) : [];
    JR.lines(el, {
      rows, x: 'week', aria: 'Effective Jumper fee rate by week, in basis points',
      series: [{ key: 'swap_bps', color: JR.color(0) }, { key: 'bridge_bps', color: JR.color(1) }],
      refs, yFmt: (v) => v.toFixed(1), xFmt: JR.day, labelWidth: 50,
      tipTitle: (r) => 'Week of ' + JR.dayY(r.week) + (r.in_gap ? ' · data gap' : '') + (r.partial ? ' (partial)' : ''),
      tipRows: (r) => [['Swaps', JR.bps(r.swap_bps)], ['Bridges', JR.bps(r.bridge_bps)], ['Swap volume', JR.usd(r.dex_volume)], ['Bridge volume', JR.usd(r.bridge_volume)]]
    });
  });

  dash.draw('chainsChart', (el) => {
    const s = dash.data('chains_top');
    if (!ok(s)) return placeholder(el, s, 'revenue by chain');
    JR.hbars(el, {
      rows: s.data, y: 'chain', aria: 'Jumper revenue by chain over 30 days',
      series: [{ key: 'swaps_30d', color: JR.color(0) }, { key: 'bridges_30d', color: JR.color(1) }, { key: 'perps_30d', color: JR.color(2) }],
      xFmt: JR.usd,
      tipRows: (r) => [['Swaps', JR.usdFull(r.swaps_30d)], ['Bridges', JR.usdFull(r.bridges_30d)], ['Perps', JR.usdFull(r.perps_30d)], ['Total', JR.usdFull(r.total_30d)]]
    });
  });

  dash.draw('volChart', (el) => {
    const s = dash.data('vol_weekly'), f = dash.data('facts');
    if (!ok(s)) return placeholder(el, s, 'volume');
    const eff = ok(f) ? (f.data.find((x) => x.key === 'main_fee_effective') || {}).value : null;
    const effWeek = eff ? JR.monday(eff) : null;
    JR.stacked(el, {
      rows: s.data, x: 'week', aria: 'Weekly Jumper bridge and swap volume since June 2026',
      series: [{ key: 'bridge_volume', color: JR.color(1) }, { key: 'dex_volume', color: JR.color(0) }],
      yFmt: JR.usd, xFmt: JR.day, labelWidth: 50, faded: (r) => r.partial,
      markers: effWeek ? [{ test: (r) => r.week === effWeek, offset: ((JR.P(eff) - JR.P(effWeek)) / 864e5 + 0.5) / 7, label: 'fees' }] : [],
      tipTitle: (r) => 'Week of ' + JR.dayY(r.week) + (r.partial ? ' (partial)' : ''),
      tipRows: (r) => [['Bridges', JR.usd(r.bridge_volume)], ['Swaps', JR.usd(r.dex_volume)], ['Bridge market share', JR.pct(r.bridge_share, 1)]]
    });
  });

  dash.draw('shareChart', (el) => {
    const s = dash.data('vol_weekly'), f = dash.data('facts');
    if (!ok(s)) return placeholder(el, s, 'market share');
    const eff = ok(f) ? (f.data.find((x) => x.key === 'main_fee_effective') || {}).value : null;
    const effWeek = eff ? JR.monday(eff) : null;
    JR.lines(el, {
      rows: s.data, x: 'week', height: 180, aria: 'Jumper share of bridge-aggregator volume by week',
      series: [{ key: 'bridge_share', color: JR.color(1) }],
      yFmt: (v) => Math.round(v * 100) + '%', xFmt: JR.day, labelWidth: 50,
      markers: effWeek ? [{ test: (r) => r.week === effWeek }] : [],
      tipTitle: (r) => 'Week of ' + JR.dayY(r.week),
      tipRows: (r) => [['Jumper share', JR.pct(r.bridge_share, 1)], ['Jumper volume', JR.usd(r.bridge_volume)], ['Whole category', JR.usd(r.bridge_market_volume)]]
    });
  });

  dash.draw('monthVolChart', (el) => {
    const s = dash.data('volume_monthly');
    if (!ok(s)) return placeholder(el, s, 'monthly volume');
    const rows = s.data.map((r) => Object.assign({}, r, { dex_volume: +r.dex_volume || 0, bridge_volume: +r.bridge_volume || 0, partial: r.partial === true || r.partial === 'true' }));
    JR.stacked(el, {
      rows, x: 'month', aria: 'Monthly Jumper bridge and swap volume since 2023',
      series: [{ key: 'bridge_volume', color: JR.color(1) }, { key: 'dex_volume', color: JR.color(0) }],
      yFmt: JR.usd, xFmt: JR.monthShort, labelWidth: 54, faded: (r) => r.partial,
      tipTitle: (r) => JR.month(r.month) + (r.partial ? ' (partial)' : ''),
      tipRows: (r) => [['Bridges', JR.usd(r.bridge_volume)], ['Swaps', JR.usd(r.dex_volume)], ['Total', JR.usd(r.bridge_volume + r.dex_volume)]]
    });
  });

  const cell = (tr, text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; tr.appendChild(td); return td; };

  dash.draw('monthlyTable', (el) => {
    const s = dash.data('monthly');
    el.replaceChildren();
    if (!ok(s)) { const tr = document.createElement('tr'); cell(tr, s.status === 'error' ? 'Could not load the data.' : '—'); el.appendChild(tr); return; }
    for (const r of s.data) {
      const tr = document.createElement('tr');
      tr.setAttribute('data-key', r.month);
      if (r.month === 'Total') tr.className = 'jr-total'; else if (r.partial) tr.className = 'jr-partial';
      cell(tr, r.month === 'Total' ? 'Total' : JR.month(r.month) + (r.partial ? ' (partial)' : ''));
      for (const f of ['swaps', 'bridges', 'perps_hyperliquid', 'perps_lighter', 'total']) cell(tr, JR.usdFull(r[f]));
      el.appendChild(tr);
    }
  });

  dash.draw('chainsTable', (el) => {
    const s = dash.data('revenue_by_chain');
    el.replaceChildren();
    if (!ok(s)) { const tr = document.createElement('tr'); cell(tr, s.status === 'error' ? 'Could not load the data.' : '—'); el.appendChild(tr); return; }
    const rows = s.data.slice().sort((a, b) => (+b.total_30d || 0) - (+a.total_30d || 0)).slice(0, 15);
    for (const r of rows) {
      const tr = document.createElement('tr');
      cell(tr, r.chain);
      for (const f of ['swaps_30d', 'bridges_30d', 'perps_30d', 'total_30d', 'total_since_fees']) cell(tr, JR.usdFull(+r[f]));
      el.appendChild(tr);
    }
  });

  dash.draw('feeTable', (el) => {
    const s = dash.data('fee_schedule');
    el.replaceChildren();
    if (!ok(s)) { const tr = document.createElement('tr'); cell(tr, s.status === 'error' ? 'Could not load the data.' : '—'); el.appendChild(tr); return; }
    for (const r of s.data) {
      const tr = document.createElement('tr');
      tr.setAttribute('data-key', encodeURIComponent(r.product) + ',' + encodeURIComponent(r.category));
      cell(tr, r.product); cell(tr, r.category, 'jr-wrap');
      cell(tr, String(r.fee_bps));
      cell(tr, r.in_docs_since ? JR.dayY(r.in_docs_since) : '—');
      cell(tr, r.onchain_since ? JR.dayY(r.onchain_since) : '—');
      cell(tr, r.note || '', 'jr-wrap');
      el.appendChild(tr);
    }
  });

  dash.draw('eventsTable', (el) => {
    const s = dash.data('events');
    el.replaceChildren();
    if (!ok(s)) { const tr = document.createElement('tr'); cell(tr, s.status === 'error' ? 'Could not load the data.' : '—'); el.appendChild(tr); return; }
    for (const r of s.data.slice().sort((a, b) => (a.date < b.date ? -1 : 1))) {
      const tr = document.createElement('tr');
      tr.setAttribute('data-key', r.date);
      cell(tr, JR.dayY(r.date)); cell(tr, r.event, 'jr-wrap');
      const td = document.createElement('td');
      const src = String(r.source || '');
      if (src.startsWith('https://') || src.startsWith('http://')) {
        const a = document.createElement('a'); a.href = src; a.target = '_blank'; a.rel = 'noopener';
        let host = src; try { host = new URL(src).hostname; if (host.startsWith('www.')) host = host.slice(4); } catch (e) {}
        a.textContent = host; td.appendChild(a);
      } else td.textContent = src;
      tr.appendChild(td);
      el.appendChild(tr);
    }
  });
})();
