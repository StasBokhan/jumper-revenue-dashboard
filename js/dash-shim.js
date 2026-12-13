// Minimal stand-in for the dashboard runtime, so the same page code runs as a static site.
// Revenue and volume come live from DefiLlama (js/live-data.js) when the page opens and every 15 minutes;
// if DefiLlama cannot be reached, the saved snapshot in data/ is shown instead.
// The fee schedule, timeline and token facts always come from data/.
(function () {
  const REFRESH_MS = 15 * 60 * 1000;
  const LIVE = ['revenue_daily', 'volume_daily', 'volume_monthly', 'revenue_by_chain'];
  const STATIC = ['fee_schedule', 'events', 'facts'];
  const store = {};
  const calcs = {};
  const draws = [];
  const listeners = [];
  let cache = {};
  for (const id of LIVE.concat(STATIC)) store[id] = { status: 'loading', data: [] };
  const status = { mode: 'loading', checkedAt: null, today: null, todayDate: null, warning: null, error: null };

  const dash = {
    colors: ['var(--series-0)', 'var(--series-1)', 'var(--series-2)', 'var(--series-3)'],
    calc(id, def) { calcs[id] = def; },
    data(id) {
      if (store[id]) return store[id];
      const def = calcs[id];
      if (!def) return { status: 'missing', data: [] };
      const inputs = def.inputs.map((i) => dash.data(i));
      if (inputs.some((s) => s.status === 'error')) return { status: 'error', data: null };
      if (inputs.some((s) => s.status !== 'ok')) return { status: 'loading', data: null };
      if (!(id in cache)) cache[id] = def.fn(...inputs.map((s) => s.data));
      return { status: 'ok', data: cache[id] };
    },
    draw(name, fn) { draws.push([name, fn]); },
    onData(fn) { listeners.push(fn); },
    setLink() {}, params() { return {}; }, setParams() {}, resetParams() {}, refresh() {}
  };
  window.dash = dash;
  window.liveStatus = status;

  // the line under the title that says where the numbers came from and when
  dash.draw('liveStatus', (el) => {
    const usd = (v) => (window.JR ? window.JR.usd(v) : '$' + Math.round(v));
    const at = status.checkedAt ? status.checkedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    let text;
    if (status.mode === 'loading') text = 'Loading data from DefiLlama…';
    else if (status.mode === 'live') {
      text = 'Live from DefiLlama, last checked at ' + at + ' (your time), checked again every 15 minutes.';
      if (status.today != null) text += ' Today so far (partial UTC day, not in the totals): ' + usd(status.today) + '.';
    } else text = 'DefiLlama could not be reached at ' + at + ', so this is the saved snapshot from data/. Trying again every 15 minutes.';
    if (status.warning) text += ' Warning: ' + status.warning;
    el.textContent = text;
  });

  function render() {
    for (const fn of listeners) fn();
    for (const [name, fn] of draws) {
      for (const el of document.querySelectorAll('[data-draw="' + name + '"]')) {
        try { fn(el); } catch (error) { console.error('drawing ' + name + ' failed', error); }
      }
    }
  }

  async function snapshot(id) {
    const res = await fetch('data/' + id + '.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('data/' + id + '.json: HTTP ' + res.status);
    return (await res.json()).rows;
  }

  let busy = false;
  async function load() {
    if (busy) return;
    busy = true;
    try {
      await Promise.all(STATIC.map(async (id) => {
        try { store[id] = { status: 'ok', data: await snapshot(id) }; }
        catch (error) { if (store[id].status !== 'ok') store[id] = { status: 'error', data: [], message: String(error) }; console.error(error); }
      }));
      try {
        const live = await window.JumperLive.load();
        for (const id of LIVE) store[id] = { status: 'ok', data: live.datasets[id] };
        Object.assign(status, { mode: 'live', today: live.today, todayDate: live.todayDate, warning: live.warning, error: null });
      } catch (error) {
        console.error('DefiLlama live load failed', error);
        status.error = String(error);
        if (status.mode !== 'live') { // keep the last live numbers if we already had some
          await Promise.all(LIVE.map(async (id) => {
            try { store[id] = { status: 'ok', data: await snapshot(id) }; }
            catch (e) { store[id] = { status: 'error', data: [], message: String(e) }; }
          }));
          status.mode = 'snapshot';
        }
      }
      status.checkedAt = new Date();
      cache = {};
      render();
    } finally {
      busy = false;
    }
  }

  function start() {
    render();
    load();
    setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && status.checkedAt && Date.now() - status.checkedAt.getTime() > REFRESH_MS) load();
    });
    let timer;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(render, 150); });
  }
  document.addEventListener('DOMContentLoaded', start);
})();
