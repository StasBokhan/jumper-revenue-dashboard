(function () {
  const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MSN = MS;
  const P = (s) => new Date(String(s).slice(0, 10) + 'T00:00:00Z');
  const num = (v) => (v == null || v === '' ? 0 : +v);
  const ok = (v) => v != null && isFinite(v);
  const JR = {
    P, num,
    shift(s, n) { const d = P(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); },
    monday(s) { const d = P(s); const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return d.toISOString().slice(0, 10); },
    day(s) { const d = P(s); return MS[d.getUTCMonth()] + ' ' + d.getUTCDate(); },
    dayY(s) { const d = P(s); return MS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); },
    month(m) { const [y, mo] = String(m).split('-').map(Number); return MN[mo - 1] + ' ' + y; },
    monthShort(m) { const [y, mo] = String(m).split('-').map(Number); return MSN[mo - 1] + ' ’' + String(y).slice(2); },
    usd(v) {
      if (!ok(v)) return '—';
      const a = Math.abs(v), s = v < 0 ? '−' : '';
      if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
      if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
      if (a >= 1e3) return s + '$' + (a / 1e3).toFixed(1) + 'K';
      return s + '$' + a.toFixed(0);
    },
    usdFull(v) { return ok(v) ? '$' + d3.format(',.0f')(v) : '—'; },
    pct(v, d) { return ok(v) ? (v * 100).toFixed(d == null ? 0 : d) + '%' : '—'; },
    signed(v) { return ok(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(0) + '%' : '—'; },
    bps(v) { return ok(v) ? v.toFixed(2) + ' bps' : '—'; },
    int(v) { return ok(v) ? d3.format(',.0f')(v) : '—'; },
    color(i) { return (dash.colors && dash.colors[i]) || 'var(--cds-chart-muted)'; },
    tip(el) {
      let t = el.querySelector(':scope > .jr-tip');
      if (!t) { t = document.createElement('div'); t.className = 'jr-tip'; t.hidden = true; el.appendChild(t); }
      return {
        show(x, y, title, rows) {
          t.replaceChildren();
          const h = document.createElement('div'); h.className = 'jr-tip-h'; h.textContent = title; t.appendChild(h);
          for (const [k, v] of rows) {
            const r = document.createElement('div'); r.className = 'jr-tip-r';
            const a = document.createElement('span'); a.textContent = k;
            const b = document.createElement('b'); b.textContent = v;
            r.append(a, b); t.appendChild(r);
          }
          t.hidden = false;
          const w = el.clientWidth, tw = t.offsetWidth, th = t.offsetHeight;
          let left = x + 14; if (left + tw > w) left = Math.max(0, x - tw - 14);
          let top = Math.max(0, y - th / 2);
          t.style.left = left + 'px'; t.style.top = top + 'px';
        },
        hide() { t.hidden = true; }
      };
    },
    measure(svg, texts) {
      const probe = svg.append('text').attr('class', 'jr-axis-label').attr('x', -9999).attr('y', -9999);
      let m = 0;
      for (const s of texts) { probe.text(s); const w = probe.node().getComputedTextLength(); m = Math.max(m, w || String(s).length * 7); }
      probe.remove();
      return m;
    },
    // vertical stacked bars on a categorical x axis
    stacked(el, o) {
      const rows = o.rows, W = Math.max(280, el.clientWidth || 600), H = o.height || 260;
      el.replaceChildren();
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
      const maxY = d3.max(rows, (r) => d3.sum(o.series, (s) => num(r[s.key]))) || 1;
      const y = d3.scaleLinear().domain([0, maxY]).nice().range([H - 26, 10]);
      const ticks = y.ticks(5);
      const ml = Math.ceil(JR.measure(svg, ticks.map(o.yFmt))) + 10;
      const x = d3.scaleBand().domain(rows.map((r) => r[o.x])).range([ml, W - 6]).paddingInner(0.18).paddingOuter(0.05);
      svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).tickValues(ticks).tickFormat(o.yFmt).tickSize(-(W - ml - 6))).call((g) => g.select('.domain').remove()).call((g) => g.selectAll('.tick line').attr('stroke-opacity', 0.7));
      const every = Math.max(1, Math.ceil((rows.length * (o.labelWidth || 46)) / (W - ml)));
      svg.append('g').attr('transform', `translate(0,${H - 26})`).call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((d, i) => (i % every === 0 ? o.xFmt(d) : '')));
      if (o.bands) for (const b of o.bands) {
        const xs = rows.filter(b.test).map((r) => x(r[o.x]));
        if (!xs.length) continue;
        const x0 = d3.min(xs) - x.step() * x.paddingInner() / 2, x1 = d3.max(xs) + x.bandwidth() + x.step() * x.paddingInner() / 2;
        const pid = 'jr-hatch-' + Math.random().toString(36).slice(2, 8);
        const pat = svg.append('defs').append('pattern').attr('id', pid).attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)');
        pat.append('rect').attr('width', 2).attr('height', 6).style('fill', 'var(--cds-chart-grid)');
        svg.insert('rect', ':first-child').attr('x', x0).attr('y', 10).attr('width', x1 - x0).attr('height', H - 36).attr('fill', `url(#${pid})`);
      }
      const stack = d3.stack().keys(o.series.map((s) => s.key)).value((r, k) => num(r[k]))(rows);
      const g = svg.append('g');
      stack.forEach((layer, i) => {
        g.selectAll(null).data(layer).join('rect')
          .attr('x', (d) => x(d.data[o.x])).attr('width', x.bandwidth())
          .attr('y', (d) => y(d[1])).attr('height', (d) => Math.max(0, y(d[0]) - y(d[1])))
          .style('fill', o.series[i].color).style('opacity', (d) => (o.faded && o.faded(d.data) ? 0.45 : 1));
      });
      if (o.markers) for (const m of o.markers) {
        const r = rows.find(m.test); if (!r) continue;
        const mx = x(r[o.x]) + (m.offset == null ? x.bandwidth() / 2 : m.offset * x.bandwidth());
        svg.append('line').attr('x1', mx).attr('x2', mx).attr('y1', 10).attr('y2', H - 26).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '3 3');
        svg.append('text').attr('class', 'jr-axis-label').attr('x', mx + 4).attr('y', 20).text(m.label);
      }
      const tip = JR.tip(el);
      svg.append('g').selectAll(null).data(rows).join('rect')
        .attr('x', (r) => x(r[o.x]) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', 0).attr('height', H - 26)
        .attr('fill', 'transparent')
        .on('pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, o.tipTitle(r), o.tipRows(r)); })
        .on('pointerleave', () => tip.hide());
    },
    // line chart on a categorical x axis; null values break the line
    lines(el, o) {
      const rows = o.rows, W = Math.max(280, el.clientWidth || 600), H = o.height || 240;
      el.replaceChildren();
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
      const vals = rows.flatMap((r) => o.series.map((s) => r[s.key])).filter(ok).concat((o.refs || []).map((r) => r.y));
      const y = d3.scaleLinear().domain([0, d3.max(vals) || 1]).nice().range([H - 26, 10]);
      const ticks = y.ticks(5);
      const ml = Math.ceil(JR.measure(svg, ticks.map(o.yFmt))) + 10;
      const x = d3.scalePoint().domain(rows.map((r) => r[o.x])).range([ml + 8, W - 30]);
      svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).tickValues(ticks).tickFormat(o.yFmt).tickSize(-(W - ml - 6))).call((g) => g.select('.domain').remove()).call((g) => g.selectAll('.tick line').attr('stroke-opacity', 0.7));
      const every = Math.max(1, Math.ceil((rows.length * (o.labelWidth || 46)) / (W - ml)));
      svg.append('g').attr('transform', `translate(0,${H - 26})`).call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((d, i) => (i % every === 0 ? o.xFmt(d) : '')));
      for (const r of o.refs || []) {
        svg.append('line').attr('x1', ml).attr('x2', W - 30).attr('y1', y(r.y)).attr('y2', y(r.y)).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '4 4');
        svg.append('text').attr('class', 'jr-axis-label').attr('x', W - 28).attr('y', y(r.y) + 4).text(r.label);
      }
      if (o.markers) for (const m of o.markers) {
        const r = rows.find(m.test); if (!r) continue;
        const mx = x(r[o.x]);
        svg.append('line').attr('x1', mx).attr('x2', mx).attr('y1', 10).attr('y2', H - 26).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '3 3');
      }
      for (const s of o.series) {
        const line = d3.line().defined((r) => ok(r[s.key])).x((r) => x(r[o.x])).y((r) => y(r[s.key]));
        svg.append('path').datum(rows).attr('d', line).attr('fill', 'none').style('stroke', s.color).attr('stroke-width', 2);
        svg.append('g').selectAll(null).data(rows.filter((r) => ok(r[s.key]))).join('circle').attr('cx', (r) => x(r[o.x])).attr('cy', (r) => y(r[s.key])).attr('r', 2.5).style('fill', s.color);
      }
      const tip = JR.tip(el);
      const step = rows.length > 1 ? x.step() : W;
      svg.append('g').selectAll(null).data(rows).join('rect')
        .attr('x', (r) => x(r[o.x]) - step / 2).attr('width', step).attr('y', 0).attr('height', H - 26).attr('fill', 'transparent')
        .on('pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, o.tipTitle(r), o.tipRows(r)); })
        .on('pointerleave', () => tip.hide());
    },
    // horizontal stacked bars
    hbars(el, o) {
      const rows = o.rows, W = Math.max(280, el.clientWidth || 600), bh = 22, H = rows.length * (bh + 6) + 30;
      el.replaceChildren();
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
      const ml = Math.ceil(JR.measure(svg, rows.map((r) => r[o.y]))) + 12;
      const maxX = d3.max(rows, (r) => d3.sum(o.series, (s) => num(r[s.key]))) || 1;
      const valW = Math.ceil(JR.measure(svg, [o.xFmt(maxX)])) + 10;
      const x = d3.scaleLinear().domain([0, maxX]).range([ml, W - valW]);
      const yb = d3.scaleBand().domain(rows.map((r) => r[o.y])).range([4, H - 26]).paddingInner(0.22);
      svg.append('g').attr('transform', `translate(0,${H - 26})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - ml) / 90))).tickFormat(o.xFmt).tickSizeOuter(0));
      svg.append('g').selectAll(null).data(rows).join('text').attr('class', 'jr-axis-label').attr('x', ml - 8).attr('y', (r) => yb(r[o.y]) + yb.bandwidth() / 2 + 4).attr('text-anchor', 'end').text((r) => r[o.y]);
      const stack = d3.stack().keys(o.series.map((s) => s.key)).value((r, k) => num(r[k]))(rows);
      stack.forEach((layer, i) => {
        svg.append('g').selectAll(null).data(layer).join('rect')
          .attr('y', (d) => yb(d.data[o.y])).attr('height', yb.bandwidth())
          .attr('x', (d) => x(d[0])).attr('width', (d) => Math.max(0, x(d[1]) - x(d[0])))
          .style('fill', o.series[i].color);
      });
      svg.append('g').selectAll(null).data(rows).join('text').attr('class', 'jr-axis-label').attr('x', (r) => x(d3.sum(o.series, (s) => num(r[s.key]))) + 5).attr('y', (r) => yb(r[o.y]) + yb.bandwidth() / 2 + 4).text((r) => o.xFmt(d3.sum(o.series, (s) => num(r[s.key]))));
      const tip = JR.tip(el);
      svg.append('g').selectAll(null).data(rows).join('rect').attr('x', 0).attr('width', W).attr('y', (r) => yb(r[o.y]) - 3).attr('height', yb.bandwidth() + 6).attr('fill', 'transparent')
        .on('pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, r[o.y], o.tipRows(r)); })
        .on('pointerleave', () => tip.hide());
    }
  };
  window.JR = JR;
})();
