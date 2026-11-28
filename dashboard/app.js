// Token Radar's page. It reads window.RADAR, written beside the dashboard by main.ts, and renders three
// views from that one dataset: the radar (ranked board, sortable and filterable), a protocol's detail
// (the model's own inputs, the arithmetic, and a costed farm plan) and the methodology (the measured
// table the model's k curve comes from). No network: every byte shown is in data.js.

(function () {
  'use strict';

  var D = window.RADAR;
  if (!D) return;

  var state = { view: 'radar', q: '', category: 'all', band: 'all', watchlistOnly: false, sort: 'implied', dir: -1, slug: null };

  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + nf.format(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function age(d) {
    if (d === null || d === undefined) return 'unlisted';
    if (d >= 365) return (d / 365).toFixed(1) + ' yrs';
    return Math.round(d) + ' days';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }
  function h(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }

  // The model, in the page: the same arithmetic main.ts runs, so a reader can check any row by hand.
  function impliedOf(row) {
    var m = D.model;
    var g = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var growth = 1 + (g / 100) * m.growth_weight;
    var a = row.age_days === null ? m.unknown_age_days : row.age_days;
    var t = Math.min(Math.max(a, 0), m.maturity_days) / m.maturity_days;
    var maturity = m.maturity_floor + t * (m.maturity_top - m.maturity_floor);
    var decades = Math.log(Math.max(row.tvl_usd, 1) / m.k_ref_tvl) / Math.LN10;
    var k = m.k_ref * Math.pow(10, m.k_slope_per_decade * decades);
    return Math.max(1, Math.round(row.tvl_usd * k * growth * maturity * row.structure_multiplier));
  }

  function bandOf(tvl) {
    if (tvl < 20e6) return 'under $20M';
    if (tvl < 50e6) return '$20M to $50M';
    if (tvl < 200e6) return '$50M to $200M';
    if (tvl < 1e9) return '$200M to $1B';
    return '$1B and above';
  }

  var BANDS = ['under $20M', '$20M to $50M', '$50M to $200M', '$200M to $1B', '$1B and above'];

  // ---------- data views ----------

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (state.watchlistOnly && !r.on_watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.band !== 'all' && bandOf(r.tvl_usd) !== state.band) return false;
      if (!q) return true;
      return (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase().indexOf(q) >= 0;
    });
  }

  function sorted(list) {
    var k = state.sort;
    var dir = state.dir;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (k === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (k === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (k === 'growth') { av = a.change_7d === null ? -1e9 : a.change_7d; bv = b.change_7d === null ? -1e9 : b.change_7d; }
      else if (k === 'age') { av = a.age_days === null ? 1e9 : a.age_days; bv = b.age_days === null ? 1e9 : b.age_days; }
      else if (k === 'k') { av = a.k; bv = b.k; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -dir;
      if (av > bv) return dir;
      return a.slug < b.slug ? -1 : 1;
    });
  }

  // ---------- rail ----------

  function renderRail() {
    document.getElementById('asof').textContent = 'snapshot ' + D.as_of;
    var nav = document.getElementById('views');
    var views = [
      ['radar', 'Radar', D.board_size + ' rows'],
      ['methodology', 'Methodology', 'k curve'],
      ['live', 'Token live', D.live_size + ' trading']
    ];
    nav.innerHTML = '';
    views.forEach(function (v) {
      var b = h('<button type="button" data-view="' + v[0] + '"><b>' + v[1] + '</b><span>' + v[2] + '</span></button>');
      if (state.view === v[0]) b.className = 'on';
      b.addEventListener('click', function () { state.view = v[0]; state.slug = null; render(); });
      nav.appendChild(b);
    });
    document.getElementById('rail-note').textContent =
      D.watchlist_size + ' watchlist protocols · ' + D.early_size + ' early protocols below the $' +
      Math.round(D.floor_usd / 1e6) + 'M floor · model ' + D.model_version;
  }

  // ---------- views ----------

  function viewRadar() {
    var dest = document.getElementById('view');
    dest.innerHTML = '';

    var top = D.rows.slice(0, 5);
    var hero = '<section class="hero">' +
      '<div class="hero-copy">' +
        '<p class="eyebrow">Pre-token protocols, ranked</p>' +
        '<h1>What a token would be worth if today\'s record held.</h1>' +
        '<p class="lede">Every protocol DefiLlama tracks at or above $5M of TVL that records no token, scored by one ' +
          'function of its own TVL, seven-day growth and how long it has run without a token. The watchlist is the floor, ' +
          'not the ceiling: ' + D.early_size + ' rows sit below it, found early. Implied value is a claim the model makes, ' +
          'never a promise that a token arrives.</p>' +
      '</div>' +
      '<ol class="top5">' + top.map(function (r) {
        return '<li data-slug="' + esc(r.slug) + '">' +
          '<span class="pos">' + r.rank + '</span>' +
          '<span class="nm">' + esc(r.name) + '<em>' + esc(r.category || 'Other') + '</em></span>' +
          '<span class="val">' + usd(r.implied_value_usd) + '</span></li>';
      }).join('') + '</ol>' +
    '</section>';
    dest.appendChild(h(hero));

    var cats = {};
    D.rows.forEach(function (r) { cats[r.category || 'Other'] = (cats[r.category || 'Other'] || 0) + 1; });
    var catOpts = Object.keys(cats).sort().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + ' (' + cats[c] + ')</option>';
    }).join('');
    var bandOpts = BANDS.map(function (b) {
      return '<option value="' + esc(b) + '"' + (state.band === b ? ' selected' : '') + '>' + esc(b) + '</option>';
    }).join('');

    var bar = '<section class="toolbar">' +
      '<label class="field"><span>Search</span><input id="q" type="search" placeholder="name, category or chain" value="' + esc(state.q) + '"></label>' +
      '<label class="field"><span>Category</span><select id="cat"><option value="all">All categories</option>' + catOpts + '</select></label>' +
      '<label class="field"><span>TVL band</span><select id="band"><option value="all">Every size</option>' + bandOpts + '</select></label>' +
      '<label class="check"><input id="wl" type="checkbox"' + (state.watchlistOnly ? ' checked' : '') + '><span>Watchlist only</span></label>' +
      '<span class="count" id="count"></span>' +
    '</section>';
    dest.appendChild(h(bar));

    var list = sorted(filtered());
    document.getElementById('count').textContent = list.length + ' of ' + D.board_size + ' rows';
    // Bars scale to the board's own peak, so a filtered view never inflates a small row to full width.
    var max = D.rows.length ? D.rows[0].implied_value_usd : 1;

    var head = [['implied', 'Rank'], ['name', 'Protocol'], ['tvl', 'TVL'], ['growth', '7d'], ['age', 'No token for'], ['k', 'k'], ['implied', 'Implied value']];
    var thead = '<tr>' + head.map(function (c) {
      var mark = state.sort === c[0] ? (state.dir < 0 ? ' ↓' : ' ↑') : '';
      return '<th scope="col"><button type="button" data-sort="' + c[0] + '">' + c[1] + mark + '</button></th>';
    }).join('') + '<th scope="col">Token</th></tr>';

    var body = list.map(function (r) {
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down';
      return '<tr data-slug="' + esc(r.slug) + '" tabindex="0">' +
        '<td class="num rank">' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b><small>' + esc(r.category || 'Other') + ' · ' + esc((r.chains || []).slice(0, 2).join(', ') || 'unnamed chain') +
          (r.on_watchlist ? '<i class="pill">watchlist</i>' : '<i class="pill early">early</i>') + '</small></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num ' + gc + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num dim">' + r.k.toFixed(3) + '</td>' +
        '<td class="val"><span class="spark"><i style="width:' + Math.max(2, Math.round((r.implied_value_usd / max) * 100)) + '%"></i></span>' +
          '<b>' + usd(r.implied_value_usd) + '</b></td>' +
        '<td><i class="dot-state">no token</i></td>' +
      '</tr>';
    }).join('');

    var empty = '<section class="panel empty"><h2>Nothing matches those filters</h2><p>Clear the search or widen the category and size band.</p><button type="button" id="clear" class="primary">Clear filters</button></section>';
    dest.appendChild(h('<section class="panel"><div class="scroll"><table><thead>' + thead + '</thead><tbody>' + body + '</tbody></table></div></section>'));
    if (!list.length) {
      dest.querySelector('table').closest('.panel').replaceWith(h(empty));
      document.getElementById('clear').addEventListener('click', function () {
        state.q = ''; state.category = 'all'; state.band = 'all'; state.watchlistOnly = false; render();
      });
    }

    var qEl = document.getElementById('q');
    qEl.addEventListener('input', function (e) { state.q = e.target.value; document.getElementById('count').textContent = sorted(filtered()).length + ' of ' + D.board_size + ' rows'; refreshRows(); });
    document.getElementById('cat').addEventListener('change', function (e) { state.category = e.target.value; render(); });
    document.getElementById('band').addEventListener('change', function (e) { state.band = e.target.value; render(); });
    document.getElementById('wl').addEventListener('change', function (e) { state.watchlistOnly = e.target.checked; render(); });
    dest.querySelectorAll('[data-sort]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'name' || k === 'age' ? 1 : -1; }
        render();
      });
    });
    dest.querySelectorAll('tr[data-slug], .top5 li[data-slug]').forEach(function (n) {
      n.addEventListener('click', function () { openDetail(n.getAttribute('data-slug')); });
      n.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(n.getAttribute('data-slug')); } });
    });

    // Typing re-sorts the rows without redrawing the whole page.
    function refreshRows() {
      var rowList = sorted(filtered());
      var tb = dest.querySelector('tbody');
      if (!tb) return;
      var mx = D.rows.length ? D.rows[0].implied_value_usd : 1;
      tb.innerHTML = rowList.map(function (r) {
        var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down';
        return '<tr data-slug="' + esc(r.slug) + '" tabindex="0"><td class="num rank">' + r.rank + '</td>' +
          '<td><b>' + esc(r.name) + '</b><small>' + esc(r.category || 'Other') + ' · ' + esc((r.chains || []).slice(0, 2).join(', ') || 'unnamed chain') +
          (r.on_watchlist ? '<i class="pill">watchlist</i>' : '<i class="pill early">early</i>') + '</small></td>' +
          '<td class="num">' + usd(r.tvl_usd) + '</td><td class="num ' + gc + '">' + pct(r.change_7d) + '</td>' +
          '<td class="num">' + age(r.age_days) + '</td><td class="num dim">' + r.k.toFixed(3) + '</td>' +
          '<td class="val"><span class="spark"><i style="width:' + Math.max(2, Math.round((r.implied_value_usd / mx) * 100)) + '%"></i></span><b>' + usd(r.implied_value_usd) + '</b></td>' +
          '<td><i class="dot-state">no token</i></td></tr>';
      }).join('');
      tb.querySelectorAll('tr[data-slug]').forEach(function (n) {
        n.addEventListener('click', function () { openDetail(n.getAttribute('data-slug')); });
      });
    }
  }

  function viewMethodology() {
    var dest = document.getElementById('view');
    var m = D.model;
    var cal = D.calibration.map(function (c) {
      return '<tr><td>' + esc(c.band) + '</td><td class="num">' + c.n + '</td><td class="num">' + c.median_k.toFixed(3) + '</td></tr>';
    }).join('');
    var curve = BANDS.map(function (b, i) {
      var tvl = [10e6, 35e6, 100e6, 500e6, 2e9][i];
      var decades = Math.log(tvl / m.k_ref_tvl) / Math.LN10;
      var k = m.k_ref * Math.pow(10, -m.k_slope_per_decade * decades);
      return '<li><b>' + esc(b) + '</b><span>k = ' + k.toFixed(3) + '</span><span>' + usd(tvl * k) + ' per ' + usd(tvl) + '</span></li>';
    }).join('');

    dest.innerHTML =
      '<section class="hero short"><div class="hero-copy"><p class="eyebrow">Methodology</p>' +
      '<h1>One function, measured on the market\'s own multiples.</h1>' +
      '<p class="lede">The model is fitted to the ' + D.live_size + '+ protocols in this snapshot whose token already trades, ' +
      'then applied to the ones that record none. Nothing is hand-picked per protocol.</p></div></section>' +
      '<section class="grid2">' +
        '<article class="panel"><h2>The k curve: multiple falls with size</h2>' +
        '<p class="sub">Market cap over TVL on the protocols that already trade, median by TVL band. The multiple shrinks as a protocol grows, and the radar reads that slope instead of assuming one constant.</p>' +
        '<table class="tight"><thead><tr><th>TVL band</th><th class="num">Protocols</th><th class="num">Median mcap/TVL</th></tr></thead><tbody>' + cal + '</tbody></table>' +
        '<p class="formula">k(TVL) = ' + m.k_ref + ' × 10<sup>−' + m.k_slope_per_decade + ' × log10(TVL / ' + usd(m.k_ref_tvl) + ')</sup></p></article>' +
        '<article class="panel"><h2>What that k means per size</h2>' +
        '<p class="sub">Applied to a $10M, $35M, $100M, $500M and $2B protocol before growth, maturity and structure are applied.</p>' +
        '<ul class="curve">' + curve + '</ul></article>' +
      '</section>' +
      '<section class="panel"><h2>The full formula</h2>' +
      '<p class="formula big">implied = round( TVL × k(TVL) × growth × maturity × structure )</p>' +
      '<div class="grid3">' +
        '<div><h3>Growth</h3><p>1 + clamp(7-day change, ' + m.growth_floor + '%, ' + m.growth_cap + '%) / 100 × ' + m.growth_weight +
          '. A building protocol is likelier to be repriced, but a week is noisy, so the weight is small: +40% is worth +10% of implied value.</p></div>' +
        '<div><h3>Maturity</h3><p>' + m.maturity_floor + ' at listing rising to ' + m.maturity_top + ' at ' + (m.maturity_days / 365).toFixed(0) +
          ' years with no token. Young protocols hold the highest multiples in the data (median 0.32 under two years against 0.19 above). No listing date uses ' + m.unknown_age_days + ' days.</p></div>' +
        '<div><h3>Structure</h3><p>A category\'s own tendency to issue at all: risk curators and capital allocators run on a management fee, not a token, so they score 0.45; lending and DEXs, where a token pays for itself, score 0.85 to 1.</p></div>' +
      '</div>' +
      '<p class="sub foot">Implied value is the entry\'s claim: what a token would be worth if the protocol\'s record stayed as it is. It says nothing about whether or when a token is issued, and it is not investment advice. Source: ' + esc(D.source) + '.</p>' +
      '</section>';
  }

  function viewLive() {
    var dest = document.getElementById('view');
    var rows = D.live.map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b><small>' + esc(r.category || 'Other') + ' · ' + esc((r.chains || []).slice(0, 2).join(', ')) + '</small></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td><td class="num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'up' : 'down') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + usd(r.mcap_usd) + '</td><td class="num dim">' + r.ratio.toFixed(3) + '</td><td><i class="dot-state live">trades</i></td></tr>';
    }).join('');
    dest.innerHTML =
      '<section class="hero short"><div class="hero-copy"><p class="eyebrow">Token live</p>' +
      '<h1>Protocols past the launch, kept apart.</h1>' +
      '<p class="lede">These protocols already have a token on record, so their market cap is a fact rather than a model. ' +
      'They never enter the pre-token ranking; the radar keeps them here as the yardstick its k curve was measured on.</p></div></section>' +
      '<section class="panel"><div class="scroll"><table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th>' +
      '<th class="num">Market cap</th><th class="num">mcap/TVL</th><th>Token</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
  }

  // ---------- detail ----------

  function stepsOf(row) {
    var chain = (row.chains && row.chains[0]) || 'its main chain';
    var capital = row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : row.tvl_usd >= 2e7 ? 60 : 25;
    var hold = row.age_days === null ? 30 : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30;
    var c = (row.category || '').toLowerCase();
    var action;
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) action = 'Deposit $' + capital + ' of USDC into a ' + row.name + ' vault on ' + chain + ' and keep the shares, since curators monetise fees rather than a token.';
    else if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0) action = 'Supply $' + capital + ' of USDC to ' + row.name + ' on ' + chain + ', borrow a little against it and repay, and keep the position open.';
    else if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0) action = 'Provide $' + capital + ' of liquidity to ' + row.name + "'s main pool on " + chain + ', and swap once a week to keep the position active.';
    else if (c.indexOf('rwa') >= 0) action = "Mint $" + capital + " of the protocol's yield asset on " + chain + ', hold it and collect the yield in the same wallet.';
    else if (c.indexOf('basis') >= 0) action = 'Fund $' + capital + ' on ' + row.name + ', take one basis trade against the funding rate and keep the position for the season.';
    else action = 'Deposit $' + capital + ' of USDC into ' + row.name + ' on ' + chain + ' and keep the position open for the season.';
    var gas = capital >= 150 ? 8 : capital >= 60 ? 5 : 3;
    return [
      { t: 'Use a fresh wallet holding only the funds you plan to farm, with its seed phrase kept offline.', c: 'under $3 of gas', w: '5 min' },
      { t: action, c: '$' + capital + ' of capital and about $' + gas + ' of gas', w: '15 min' },
      { t: 'One qualifying action each week on ' + chain + ' (deposit, borrow, swap or vote), so activity shows in two snapshots.', c: 'about $2 of gas a week', w: '10 min a week' },
      { t: 'Hold at least ' + hold + ' days: what a farm earns is the record it leaves, not one week\'s yield.', c: 'the $' + capital + ' stays in', w: hold + ' days' },
      { t: 'Claim only from the protocol\'s own points page and its published link, never from a direct message.', c: 'never pay to claim', w: '10 min' },
      { t: 'Log the wallet, the dates and every transaction with its entry price, so the position can be repeated or unwound.', c: 'nothing but the log', w: '5 min' }
    ];
  }

  function openDetail(slug) {
    var row = null;
    for (var i = 0; i < D.rows.length; i++) if (D.rows[i].slug === slug) row = D.rows[i];
    if (!row) return;
    state.slug = slug;
    var recomputed = impliedOf(row);
    var m = D.model;
    var steps = stepsOf(row);
    var panel = document.getElementById('detail');
    if (panel) panel.remove();

    var node = h('<aside class="detail" id="detail" role="dialog" aria-modal="true" aria-labelledby="dt">' +
      '<div class="dhead">' +
        '<div><p class="eyebrow">Rank ' + row.rank + ' of ' + D.board_size + (row.on_watchlist ? ' · watchlist' : ' · early, below the floor') + '</p>' +
        '<h2 id="dt">' + esc(row.name) + '</h2>' +
        '<p class="sub">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).join(', ') || 'unnamed chain') + ' · listed ' + esc(row.listed_at || 'unknown') + '</p></div>' +
        '<button type="button" class="close" aria-label="Close detail">Close</button>' +
      '</div>' +
      '<div class="dval"><span>Implied value</span><b>' + usd(row.implied_value_usd) + '</b>' +
        '<em>' + (recomputed === row.implied_value_usd ? 'recomputed in this page: ' + usd(recomputed) + ' agrees with board.json' : 'this page recomputes ' + usd(recomputed)) + '</em></div>' +
      '<div class="dcalc">' +
        '<div><span>TVL</span><b>' + usd(row.tvl_usd) + '</b></div>' +
        '<div><span>Multiple k</span><b>' + row.k.toFixed(4) + '</b></div>' +
        '<div><span>7-day growth</span><b>' + pct(row.change_7d) + '</b><i>×' + row.growth_multiplier.toFixed(3) + '</i></div>' +
        '<div><span>No token for</span><b>' + age(row.age_days) + '</b><i>×' + row.maturity_multiplier.toFixed(3) + '</i></div>' +
        '<div><span>Structure weight</span><b>' + row.structure_multiplier.toFixed(2) + '</b></div>' +
      '</div>' +
      '<p class="formula small">' + usd(row.tvl_usd) + ' × ' + row.k.toFixed(4) + ' × ' + row.growth_multiplier.toFixed(3) + ' × ' + row.maturity_multiplier.toFixed(3) + ' × ' + row.structure_multiplier.toFixed(2) + ' = ' + usd(row.implied_value_usd) + '</p>' +
      '<h3 class="dh">Farm plan</h3>' +
      '<ol class="steps">' + steps.map(function (s) {
        return '<li><p>' + esc(s.t) + '</p><span class="chip">' + esc(s.c) + '</span><span class="chip time">' + esc(s.w) + '</span></li>';
      }).join('') + '</ol>' +
      '<p class="disclaim">Implied value is the radar\'s own claim, model ' + D.model_version + ', not a forecast that a token arrives and not investment advice. Verify every protocol on its own site before committing capital.</p>' +
    '</aside>');

    document.body.appendChild(node);
    node.querySelector('.close').addEventListener('click', closeDetail);
    document.addEventListener('keydown', escClose);
    function escClose(e) { if (e.key === 'Escape') closeDetail(); }
    function closeDetail() {
      state.slug = null;
      var n = document.getElementById('detail');
      if (n) n.remove();
      document.removeEventListener('keydown', escClose);
    }
  }

  // ---------- boot ----------

  function render() {
    renderRail();
    document.getElementById('view').innerHTML = '';
    if (state.view === 'radar') viewRadar();
    else if (state.view === 'methodology') viewMethodology();
    else viewLive();
    if (state.slug) openDetail(state.slug);
  }

  render();
})();
