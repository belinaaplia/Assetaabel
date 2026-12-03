(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $('#app');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = n => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(Number(n)).toLocaleString('id-ID');
  const digits = s => Number(String(s).replace(/\D/g, '') || 0);
  const signed = s => (String(s).trim().startsWith('-') ? -1 : 1) * digits(s);
  const today = () => { const d = new Date();
    return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const byId = (list, id) => list.find(x => x.id === id);
  const options = (list, selected) => list.map(x =>
    `<option value="${esc(x.id)}"${x.id === selected ? ' selected' : ''}>${esc(x.name)}</option>`).join('');

  const PAGES = [
    ['dashboard', 'Dashboard', '🏠'], ['input', 'Input Transaksi', '📝'], ['target', 'Target', '🎯'],
    ['khusus', 'Transaksi Khusus', '🎉'],
    ['wishlist', 'Wishlist to Buy', '🛍️'], ['kantor', 'Tracing Pengeluaran Kantor', '💼'],
    ['saving', 'Monitoring Saving', '🐷'], ['validation', 'Validation', '✅'],
    ['config', 'Konfigurasi', '⚙️']
  ];
  const profile = () => {
    const c = window.APP_CONFIG || {};
    return { name: c.NAMA || '', avatar: c.AVATAR || '' };
  };
  const greeting = () => {
    const h = new Date().getHours();
    const part = h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam';
    return `Selamat ${part}${profile().name ? ', ' + profile().name : ''}!`;
  };

  const state = { month: today().slice(0, 7), tab: 'income', wallet: null, edit: null, data: null };
  let sb;

  function toast(msg, bad) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.className = '', bad ? 6000 : 2500);
  }
  function explain(error) {
    if (error.code === '23503') return 'Tidak bisa dihapus karena masih dipakai.';
    if (error.code === '23505') return 'Nama itu sudah ada.';
    return error.message || 'Terjadi kesalahan.';
  }
  async function run(query) {
    const { data, error } = await query;
    if (error) { toast(explain(error), true); throw error; }
    return data;
  }
  // Supabase membatasi jumlah baris per permintaan, jadi diambil bertahap
  async function fetchAll(table, order) {
    const out = [], size = 500;
    for (let from = 0; ; from += size) {
      let q = sb.from(table).select('*');
      for (const col of order) q = q.order(col);
      const rows = await run(q.range(from, from + size - 1));
      out.push(...rows);
      if (rows.length < size) return out;
    }
  }
  async function load() {
    const [wallets, sources, groups, categories, transactions, targets] = await Promise.all([
      fetchAll('wallets', ['sort', 'id']), fetchAll('income_sources', ['sort', 'id']),
      fetchAll('pos_groups', ['sort', 'id']), fetchAll('categories', ['sort', 'id']),
      fetchAll('transactions', ['date', 'created_at', 'id']),
      fetchAll('targets', ['month', 'category_id'])
    ]);
    state.data = { wallets, sources, groups, categories, transactions, targets };
    state.data.kantor = await Kantor.load(sb);
    state.data.wish = await Wishlist.load(sb);
    state.data.khusus = await Khusus.load(sb);
    state.data.validation = await Validation.load(sb);
  }
  // Simpan ke database, muat ulang, gambar ulang
  async function save(query, message) {
    await run(query);
    await load();
    render();
    toast(message || 'Tersimpan');
  }

  /* ---------- Login ---------- */
  function renderLogin() {
    app.innerHTML = `<form class="card login" id="login">
      <h1>Keuangan Pribadi</h1>
      <label>Email<input type="email" name="email" required autocomplete="username"></label>
      <label>Password<input type="password" name="password" required autocomplete="current-password"></label>
      <button>Masuk</button></form>`;
    $('#login').onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
      if (error) return toast('Gagal masuk: ' + error.message, true);
      start();
    };
  }

  /* ---------- Kerangka ---------- */
  const route = () => {
    const r = location.hash.slice(1);
    return PAGES.some(p => p[0] === r) ? r : 'dashboard';
  };
  function render() {
    if (!state.data) return;
    const page = route();
    const title = PAGES.find(p => p[0] === page)[1];
    const usesMonth = ['dashboard', 'input', 'target', 'kantor', 'config'].includes(page);
    const me = profile();
    const home = page === 'dashboard';
    app.innerHTML = `
      <aside>
        <div class="profile">
          <div class="avatar">${me.avatar ? `<img src="${esc(me.avatar)}" alt="">` : '👩🏻'}</div>
          <div><strong>${esc(me.name || 'Keuanganku')} 💜</strong><small>Pengatur Keuangan ✨</small></div>
        </div>
        <button class="ghost" id="logout">Keluar</button>
        <nav>${PAGES.map(([id, name, icon]) =>
          `<a href="#${id}"${id === page ? ' class="on" aria-current="page"' : ''}><span aria-hidden="true">${icon}</span>${name}</a>`).join('')}</nav>
        <div class="quote"><span aria-hidden="true">🪴</span><p>Sedikit demi sedikit, lama-lama jadi tabungan 🌱</p></div>
      </aside>
      <main><header><div><h1>${home ? esc(greeting()) + ' ☁️' : title}</h1>
        ${home ? '<p class="muted">Yuk, cek keuanganmu hari ini!</p>' : ''}</div>
        ${usesMonth ? `<label class="month">Periode<input type="month" id="month" value="${state.month}"></label>` : ''}
      </header><div id="view"></div></main>`;
    $('#logout').onclick = async () => { await sb.auth.signOut(); state.data = null; renderLogin(); };
    if (usesMonth) $('#month').onchange = e => {
      if (e.target.value) { state.month = e.target.value; state.edit = null; render(); }
    };
    const ctx = { data: state.data, month: state.month, sb, save, esc, rp, today };
    const view = { dashboard, input, target,
      wishlist: el => Wishlist.page(el, ctx),
      khusus: el => Khusus.page(el, ctx),
      validation: el => Validation.page(el, ctx),
      kantor: el => Kantor.page(el, ctx),
      config: el => { config(el); Kantor.config(el, ctx); } }[page];
    if (view) view($('#view'));
    else $('#view').innerHTML = `<div class="card soon"><span aria-hidden="true">🐣</span><p><strong>Segera dibuat.</strong></p>
      <p class="muted">Halaman ini menunggu penjelasan isi dan cara hitungnya.</p></div>`;
  }

  /* ---------- Dashboard ---------- */
  const TONES = ['violet', 'pink', 'green', 'yellow', 'blue'];
  const POS_ICONS = ['🏡', '🧾', '🧸', '🎈', '💼', '🐷', '📦'];
  const WALLET_ICONS = { Mandiri: '🏦', BRI: '🏦', Ovo: '📱', Cash: '💵', Superbank: '💳', Seabank: '💳' };
  const short = n => n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt'
    : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n);

  function meter(actual, target) {
    if (!target) return `<div class="status">Belum ada target</div>`;
    const pct = Math.round(actual / target * 100);
    const over = actual > target;
    return `<div class="meterline"><div class="meter${over ? ' over' : ''}"><i style="width:${Math.min(pct, 100)}%"></i></div><span>${pct}%</span></div>
      <div class="status">${over ? `<span class="neg">⚠ Lewat ${rp(actual - target)}</span>` : `Sisa ${rp(target - actual)}`}
      · target ${rp(target)}</div>`;
  }

  // Pengeluaran per minggu (tanggal 1-7 = minggu 1, dan seterusnya)
  function weeklyChart(txs) {
    const [y, m] = state.month.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, i) =>
      ({ label: 'Minggu ' + (i + 1), range: `${i * 7 + 1}–${Math.min(i * 7 + 7, days)}`, total: 0 }));
    for (const t of txs) if (t.type === 'expense' && t.date.startsWith(state.month))
      weeks[Math.floor((Number(t.date.slice(8)) - 1) / 7)].total += Number(t.amount);
    const max = Math.max(...weeks.map(w => w.total));
    if (!max) return '<p class="muted empty">Belum ada pengeluaran di periode ini 🌤️</p>';
    const step = 10 ** Math.floor(Math.log10(max));
    const top = Math.ceil(max / step * 2) / 2 * step;
    const W = 600, H = 240, L = 56, R = 24, T = 24, B = 30;
    const x = i => L + 20 + i * (W - L - R - 40) / (weeks.length - 1 || 1);
    const yy = v => T + (H - T - B) * (1 - v / top);
    const line = weeks.map((w, i) => `${i ? 'L' : 'M'}${x(i)},${yy(w.total)}`).join('');
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pengeluaran per minggu">
      <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8b6fd8" stop-opacity=".3"/><stop offset="1" stop-color="#8b6fd8" stop-opacity=".03"/></linearGradient></defs>
      ${[0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${yy(top * f)}" y2="${yy(top * f)}"/>
        <text x="${L - 8}" y="${yy(top * f) + 4}" text-anchor="end">${short(top * f)}</text>`).join('')}
      <path d="${line}L${x(weeks.length - 1)},${yy(0)}L${x(0)},${yy(0)}Z" fill="url(#fill)"/>
      <path class="trend" d="${line}"/>
      ${weeks.map((w, i) => `<g class="point" tabindex="0" data-tip="${w.label} (tgl ${w.range}): ${rp(w.total)}">
        <rect x="${x(i) - 30}" y="${T}" width="60" height="${H - T - B}"/>
        <circle cx="${x(i)}" cy="${yy(w.total)}" r="6"/>
        <text x="${x(i)}" y="${H - 8}" text-anchor="middle">${w.label}</text></g>`).join('')}
      </svg><div class="tip" hidden></div></div>
      <table class="sr"><caption>Pengeluaran per minggu</caption>${weeks.map(w =>
        `<tr><th>${w.label}</th><td>${rp(w.total)}</td></tr>`).join('')}</table>`;
  }

  function calendar(txs) {
    const [y, m] = state.month.split('-').map(Number);
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Senin = 0
    const days = new Date(y, m, 0).getDate();
    const spent = {}, marked = new Set();
    for (const t of txs) if (t.date.startsWith(state.month)) {
      const d = Number(t.date.slice(8));
      marked.add(d);
      if (t.type === 'expense') spent[d] = (spent[d] || 0) + Number(t.amount);
    }
    const cells = Array.from({ length: first }, () => '<span></span>');
    for (let d = 1; d <= days; d++) {
      const cls = [(first + d - 1) % 7 > 4 ? 'weekend' : '', marked.has(d) ? 'has' : '',
        `${state.month}-${String(d).padStart(2, '0')}` === today() ? 'now' : ''].join(' ');
      cells.push(`<span class="${cls}"${spent[d] ? ` title="Pengeluaran ${rp(spent[d])}"` : ''}>${d}</span>`);
    }
    const name = new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    return `<h3 class="center-text">${name}</h3><div class="cal">
      ${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<b>${d}</b>`).join('')}${cells.join('')}</div>
      <p class="legend"><i></i> ada transaksi</p>`;
  }

  function dashboard(el) {
    const d = state.data;
    const s = Logic.summary(d, state.month);
    const bal = Logic.walletBalances(d.wallets, d.transactions, state.month);
    const tile = (tone, icon, label, value, sub) =>
      `<div class="card tile ${tone}"><i aria-hidden="true">${icon}</i><div><span>${label}</span>
        <b class="${value < 0 ? 'neg' : ''}">${rp(value)}</b><small>${sub}</small></div></div>`;
    const recent = d.transactions.filter(t => t.date.startsWith(state.month)).slice(-4).reverse();
    const over = s.pos.filter(p => p.target && p.actual > p.target).length;
    const cheer = s.remaining < 0 ? ['Pelan-pelan ya!', 'Pengeluaran periode ini lebih besar dari pemasukan.']
      : over ? ['Cek lagi, yuk!', `Ada ${over} pos yang melewati target.`]
      : s.expense ? ['Kamu hebat!', s.targetTotal ? 'Belum ada pos yang melewati target.' : 'Isi target supaya pengeluaran lebih terpantau.']
      : ['Ayo mulai!', 'Catat transaksi pertamamu di periode ini.'];

    el.innerHTML = `
      <section class="grid tiles">
        ${tile('violet', '💰', 'Total Pemasukan', s.income, 'periode ini')}
        ${tile('pink', '🛒', 'Total Pengeluaran', s.expense, s.targetTotal ? 'target ' + rp(s.targetTotal) : 'periode ini')}
        ${tile('green', '👛', 'Sisa Anggaran', s.remaining, 'pemasukan − pengeluaran')}
        ${tile('yellow', '⭐', 'Total Saving', s.savingTotal, 'bulan ini ' + rp(s.savingMonth))}
      </section>
      <div class="board">
        <div class="col">
          <div class="card"><h3>Pengeluaran per Minggu</h3>${weeklyChart(d.transactions)}</div>
          <div class="duo">
            <div class="card"><h3>Pengeluaran per Pos</h3>
              ${s.pos.map((p, i) => `<div class="item ${TONES[i % TONES.length]}">
                <i aria-hidden="true">${POS_ICONS[i % POS_ICONS.length]}</i><div>
                <div class="line"><span>${esc(p.name)}</span><b>${rp(p.actual)}</b></div>
                ${meter(p.actual, p.target)}
                <details><summary>Rincian</summary><table>
                  <thead><tr><th>Tujuan</th><th class="num">Realisasi</th><th class="num">Target</th></tr></thead>
                  <tbody>${p.rows.map(r => `<tr><td title="${esc(r.members.join(', '))}">${esc(r.label)}${
                    r.target && r.actual > r.target ? ' <span class="neg">⚠ lewat</span>' : ''}</td>
                    <td class="num">${rp(r.actual)}</td><td class="num">${r.target ? rp(r.target) : '–'}</td></tr>`).join('')}
                  </tbody></table></details></div></div>`).join('')}
            </div>
            <div class="card wallets"><h3>Saldo Dompet</h3><p class="status">sampai akhir periode</p>
              ${d.wallets.map(w => `<div class="row wallet"><i aria-hidden="true">${WALLET_ICONS[w.name] || '👛'}</i>
                <span>${esc(w.name)}</span><b class="${bal[w.id] < 0 ? 'neg' : ''}">${rp(bal[w.id])}</b></div>`).join('')}
              <div class="row total"><span>Total semua dompet</span><b>${rp(d.wallets.reduce((a, w) => a + bal[w.id], 0))}</b></div>
            </div>
          </div>
        </div>
        <div class="col">
          <div class="card">${calendar(d.transactions)}</div>
          <div class="card rose"><div class="line"><h3>Transaksi Terbaru</h3><a class="plus" href="#input" aria-label="Tambah transaksi">+</a></div>
            ${recent.length ? recent.map(t => {
              const income = t.type === 'income';
              const name = income ? byId(d.sources, t.income_source_id)?.name : byId(d.categories, t.category_id)?.name;
              return `<div class="row"><i aria-hidden="true">${income ? '💰' : t.type === 'transfer' ? '🔁' : '🧾'}</i>
                <span>${esc(name)}<small>${t.date.split('-').reverse().join('/')} · ${esc(byId(d.wallets, t.wallet_id)?.name)}</small></span>
                <b>${income ? '+' : t.type === 'expense' ? '−' : ''}${rp(t.amount)}</b></div>`;
            }).join('') : '<p class="muted">Belum ada transaksi.</p>'}
          </div>
          <div class="card cheer"><div><h2>${cheer[0]}</h2><p>${cheer[1]}</p></div><span aria-hidden="true">🐰💗</span></div>
        </div>
      </div>`;

    const tip = $('.tip', el);
    $$('.point', el).forEach(g => {
      const show = () => {
        const box = $('.chart', el).getBoundingClientRect(), dot = $('circle', g).getBoundingClientRect();
        tip.textContent = g.dataset.tip; tip.hidden = false;
        const half = tip.offsetWidth / 2;
        tip.style.left = Math.max(half, Math.min(box.width - half, dot.x - box.x + dot.width / 2)) + 'px';
        tip.style.top = dot.y - box.y + 'px';
      };
      g.onpointerenter = g.onfocus = g.onclick = show;
      g.onpointerleave = g.onblur = () => tip.hidden = true;
    });
  }

  /* ---------- Input Transaksi ---------- */
  function input(el) {
    const d = state.data;
    if (!byId(d.wallets, state.wallet)) state.wallet = d.wallets[0]?.id;
    const isIncome = state.tab === 'income';
    const wallet = byId(d.wallets, state.wallet);
    const ed = state.edit && byId(d.transactions, state.edit);
    const date = ed ? ed.date
      : (today().startsWith(state.month) ? today() : state.month + '-01');
    // Tujuan nonaktif disembunyikan; transfer ke dompet sendiri tidak ditawarkan
    const cats = d.categories.filter(c => (c.active || c.id === ed?.category_id) && c.to_wallet_id !== state.wallet);
    const balance = Logic.walletBalances(d.wallets, d.transactions, '9998-12')[state.wallet];
    const rows = d.transactions.filter(t => t.date.startsWith(state.month) &&
      (isIncome ? t.type === 'income' : t.type !== 'income' && t.wallet_id === state.wallet)).reverse();

    el.innerHTML = `
      <div class="tabs">
        <button data-tab="income" class="${isIncome ? 'on' : ''}">Pemasukan</button>
        <button data-tab="out" class="${isIncome ? '' : 'on'}">Realisasi</button>
      </div>
      ${isIncome ? '' : `<div class="tabs sub">${d.wallets.map(w =>
        `<button data-wallet="${w.id}" class="${w.id === state.wallet ? 'on' : ''}">${esc(w.name)}</button>`).join('')}</div>
        <p>Saldo ${esc(wallet.name)} saat ini: <b class="${balance < 0 ? 'neg' : ''}">${rp(balance)}</b></p>`}
      <form class="card form" id="tx">
        <label>Tanggal<input type="date" name="date" required value="${date}"></label>
        <label>Nominal (Rp)<input name="amount" inputmode="numeric" class="money" required placeholder="0"
          value="${ed ? Number(ed.amount).toLocaleString('id-ID') : ''}"></label>
        <label>${isIncome ? 'Sumber pemasukan' : 'Tujuan transaksi'}
          <select name="ref" required><option value="">Pilih…</option>
          ${options(isIncome ? d.sources : cats, ed ? (isIncome ? ed.income_source_id : ed.category_id) : '')}</select></label>
        <label>Note<input name="note" maxlength="300" value="${esc(ed?.note)}"></label>
        <p class="hint muted" id="hint"></p>
        <div class="actions"><button>${ed ? 'Simpan perubahan' : 'Simpan'}</button>
          ${ed ? '<button type="button" class="ghost" id="cancel">Batal</button>' : ''}</div>
      </form>
      <h2>Riwayat periode ini</h2>
      <div class="card scroll">${rows.length ? `<table>
        <thead><tr><th>Tanggal</th><th>${isIncome ? 'Sumber' : 'Tujuan'}</th>${isIncome ? '<th>Dompet</th>' : ''}
          <th class="num">Nominal</th><th>Note</th><th></th></tr></thead>
        <tbody>${rows.map(t => `<tr><td>${t.date.split('-').reverse().join('/')}</td>
          <td>${esc(isIncome ? byId(d.sources, t.income_source_id)?.name : byId(d.categories, t.category_id)?.name)}</td>
          ${isIncome ? `<td>${esc(byId(d.wallets, t.wallet_id)?.name)}</td>` : ''}
          <td class="num">${rp(t.amount)}</td><td>${esc(t.note)}</td>
          <td class="rowbtn"><button class="link" data-edit="${t.id}">Ubah</button>
          <button class="link neg" data-del="${t.id}">Hapus</button></td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">Belum ada transaksi.</p>'}</div>`;

    $$('[data-tab]', el).forEach(b => b.onclick = () => { state.tab = b.dataset.tab; state.edit = null; render(); });
    $$('[data-wallet]', el).forEach(b => b.onclick = () => { state.wallet = b.dataset.wallet; state.edit = null; render(); });
    $$('[data-edit]', el).forEach(b => b.onclick = () => { state.edit = b.dataset.edit; render(); window.scrollTo(0, 0); });
    $$('[data-del]', el).forEach(b => b.onclick = () => {
      if (confirm('Hapus transaksi ini? Saldo dompet akan disesuaikan.')) {
        state.edit = null;
        save(sb.from('transactions').delete().eq('id', b.dataset.del), 'Dihapus');
      }
    });
    if (ed) $('#cancel').onclick = () => { state.edit = null; render(); };

    const form = $('#tx');
    const hint = () => {
      const id = form.ref.value;
      let text = '';
      if (isIncome && id) {
        const src = byId(d.sources, id);
        const wid = ed && ed.income_source_id === id ? ed.wallet_id : src.wallet_id;
        text = 'Masuk ke dompet ' + byId(d.wallets, wid).name;
      } else if (id) {
        const c = byId(d.categories, id);
        if (c.kind === 'transfer') text = `Pindah saldo: ${wallet.name} → ${byId(d.wallets, c.to_wallet_id).name} (tidak dihitung pengeluaran)`;
      }
      $('#hint').textContent = text;
    };
    form.ref.onchange = hint; hint();
    bindMoney(el);

    form.onsubmit = async e => {
      e.preventDefault();
      const amount = digits(form.amount.value);
      if (!amount) return toast('Nominal harus lebih dari 0', true);
      const row = { date: form.date.value, amount, note: form.note.value.trim() };
      if (isIncome) {
        const src = byId(d.sources, form.ref.value);
        Object.assign(row, { type: 'income', income_source_id: src.id,
          wallet_id: ed && ed.income_source_id === src.id ? ed.wallet_id : src.wallet_id,
          category_id: null, to_wallet_id: null });
      } else {
        const c = byId(d.categories, form.ref.value);
        Object.assign(row, { type: c.kind, category_id: c.id, wallet_id: state.wallet,
          to_wallet_id: c.to_wallet_id, income_source_id: null });
        const available = balance + (ed ? Number(ed.amount) : 0);
        if (amount > available && !confirm(`Saldo ${wallet.name} akan menjadi minus. Tetap simpan?`)) return;
      }
      const btn = $('button', form); btn.disabled = true;
      const q = ed ? sb.from('transactions').update(row).eq('id', ed.id) : sb.from('transactions').insert(row);
      try {
        await run(q);
        state.edit = null; state.month = row.date.slice(0, 7);
        await load(); render(); toast('Tersimpan');
      } catch (_) { btn.disabled = false; }
    };
  }

  function bindMoney(el) {
    $$('input.money', el).forEach(i => i.oninput = () => {
      const neg = 'signed' in i.dataset && i.value.trim().startsWith('-');
      const n = digits(i.value);
      i.value = (neg ? '-' : '') + (n ? n.toLocaleString('id-ID') : '');
    });
  }

  /* ---------- Target ---------- */
  function target(el) {
    const d = state.data;
    const month = state.month + '-01';
    const current = Object.fromEntries(d.targets.filter(t => t.month === month).map(t => [t.category_id, Number(t.amount)]));
    const prev = d.targets.filter(t => t.month === Logic.prevMonth(state.month) + '-01');
    const total = (map, row) => row.members.reduce((a, c) => a + (map[c.id] || 0), 0);
    const groups = d.groups.concat([{ id: null, name: 'Belum dipetakan' }]).map(g => ({ ...g,
      rows: Logic.targetRows(d.categories, g.id).filter(r => r.members.some(c => c.active) || total(current, r))
    })).filter(g => g.rows.length);
    const rows = groups.flatMap(g => g.rows);
    const money = n => n ? n.toLocaleString('id-ID') : '';

    el.innerHTML = `<form id="targets">
      <div class="bar"><p>Total target: <b id="grand"></b></p><div class="actions">
        <button type="button" class="ghost" id="copy"${prev.length ? '' : ' disabled'}>Salin dari bulan lalu</button>
        <button>Simpan target</button></div></div>
      <section class="grid pos">${groups.map(g => `<fieldset class="card">
        <legend class="line"><h3>${esc(g.name)}</h3><b data-sub></b></legend>
        ${g.rows.map(r => {
          const others = r.members.filter(c => c.name !== r.label).map(c => c.name);
          return `<label class="line"><span>${esc(r.label)}${others.length
              ? `<small>termasuk ${esc(others.join(', '))}</small>` : ''}</span>
            <input class="money" inputmode="numeric" data-cat="${r.main.id}" placeholder="0"
              value="${money(total(current, r))}"></label>`;
        }).join('')}
      </fieldset>`).join('')}</section></form>`;

    const totals = () => {
      let grand = 0;
      $$('fieldset', el).forEach(fs => {
        const sub = $$('input', fs).reduce((a, i) => a + digits(i.value), 0);
        $('[data-sub]', fs).textContent = rp(sub); grand += sub;
      });
      $('#grand').textContent = rp(grand);
    };
    bindMoney(el); totals();
    $('#targets').addEventListener('input', totals);
    $('#copy').onclick = () => {
      const map = Object.fromEntries(prev.map(t => [t.category_id, Number(t.amount)]));
      $$('input[data-cat]', el).forEach(i => i.value = money(total(map, rows.find(r => r.main.id === i.dataset.cat))));
      totals(); toast('Disalin. Klik "Simpan target" untuk menyimpan.');
    };
    $('#targets').onsubmit = e => {
      e.preventDefault();
      const values = $$('input[data-cat]', el).flatMap(i => rows.find(r => r.main.id === i.dataset.cat).members
        .map(c => ({ month, category_id: c.id, amount: c.id === i.dataset.cat ? digits(i.value) : 0 })));
      save(sb.from('targets').upsert(values, { onConflict: 'user_id,month,category_id' }), 'Target tersimpan');
    };
  }

  /* ---------- Konfigurasi ---------- */
  function config(el) {
    const d = state.data;
    const nextSort = list => Math.max(0, ...list.map(x => x.sort)) + 1;
    const used = new Set(d.transactions.map(t => t.category_id));
    const groupOpts = sel => `<option value="">(tanpa pos)</option>${options(d.groups, sel)}`;
    const kindOpts = sel => `<option value="">Pengeluaran</option>` + d.wallets.map(w =>
      `<option value="${w.id}"${w.id === sel ? ' selected' : ''}>Transfer ke ${esc(w.name)}</option>`).join('');
    const buttons = (table, id) => id
      ? `<button data-save="${table}">Simpan</button><button type="button" class="link neg" data-remove="${table}">Hapus</button>`
      : `<button data-save="${table}">Tambah</button>`;

    const catRow = c => `<div class="crow cat" data-id="${c?.id || ''}">
      <label>Tujuan transaksi<input data-f="name" value="${esc(c?.name)}"></label>
      <label>Pos<select data-f="group_id">${groupOpts(c?.group_id)}</select></label>
      <label>Gabung sebagai<input data-f="rollup" value="${esc(c?.rollup)}" placeholder="opsional"></label>
      <label>Jenis<select data-f="to_wallet_id"${c && used.has(c.id) ? ' disabled title="Sudah punya transaksi"' : ''}>${kindOpts(c?.to_wallet_id)}</select></label>
      <label class="check"><input type="checkbox" data-f="is_saving"${c?.is_saving ? ' checked' : ''}>Saving</label>
      <label class="check"><input type="checkbox" data-f="active"${!c || c.active ? ' checked' : ''}>Aktif</label>
      <div class="actions">${buttons('categories', c?.id)}</div></div>`;
    const groupRow = g => `<div class="crow" data-id="${g?.id || ''}">
      <label>Nama pos<input data-f="name" value="${esc(g?.name)}"></label>
      <div class="actions">${buttons('pos_groups', g?.id)}</div></div>`;
    const walletRow = w => `<div class="crow" data-id="${w?.id || ''}">
      <label>Nama dompet<input data-f="name" value="${esc(w?.name)}"></label>
      <label>Saldo awal<input data-f="initial_balance" class="money" data-signed inputmode="numeric"
        value="${w ? Number(w.initial_balance).toLocaleString('id-ID') : '0'}"></label>
      <div class="actions">${buttons('wallets', w?.id)}</div></div>`;
    const sourceRow = s => `<div class="crow" data-id="${s?.id || ''}">
      <label>Sumber pemasukan<input data-f="name" value="${esc(s?.name)}"></label>
      <label>Masuk ke dompet<select data-f="wallet_id">${options(d.wallets, s?.wallet_id)}</select></label>
      <div class="actions">${buttons('income_sources', s?.id)}</div></div>`;

    const block = (title, note, list, row) => `<h2>${title}</h2><div class="card">
      <p class="muted">${note}</p>${list.map(row).join('')}<div class="new">${row(null)}</div></div>`;
    el.innerHTML =
      block('Saldo Dompet', 'Saldo awal = isi dompet sebelum transaksi pertama dicatat di aplikasi ini.', d.wallets, walletRow) +
      block('Sumber Pemasukan', 'Mengubah dompet hanya berlaku untuk input baru.', d.sources, sourceRow) +
      block('Pos (Tabel Acuan)', 'Kelompok yang tampil di Dashboard dan Target.', d.groups, groupRow) +
      block('Tujuan Transaksi', '"Gabung sebagai" menjumlahkan beberapa tujuan jadi satu baris di Dashboard. Nonaktifkan tujuan yang tidak dipakai lagi.', d.categories, catRow);
    bindMoney(el);

    const lists = { wallets: d.wallets, income_sources: d.sources, pos_groups: d.groups, categories: d.categories };
    $$('[data-save]', el).forEach(b => b.onclick = () => {
      const box = b.closest('.crow'), table = b.dataset.save, id = box.dataset.id;
      const row = {};
      $$('[data-f]', box).forEach(i => {
        if (i.disabled) return;
        const f = i.dataset.f;
        if (i.type === 'checkbox') row[f] = i.checked;
        else if (f === 'initial_balance') row[f] = signed(i.value);
        else if (f === 'group_id' || f === 'to_wallet_id' || f === 'rollup') row[f] = i.value.trim() || null;
        else row[f] = i.value.trim();
      });
      if (!row.name) return toast('Nama wajib diisi', true);
      if (table === 'categories' && 'to_wallet_id' in row) {
        row.kind = row.to_wallet_id ? 'transfer' : 'expense';
        if (row.kind === 'transfer') row.is_saving = false;
      }
      if (!id) row.sort = nextSort(lists[table]);
      save(id ? sb.from(table).update(row).eq('id', id) : sb.from(table).insert(row));
    });
    $$('[data-remove]', el).forEach(b => b.onclick = () => {
      const id = b.closest('.crow').dataset.id;
      const extra = b.dataset.remove === 'categories' ? ' Target untuk tujuan ini ikut terhapus.' : '';
      if (confirm('Hapus data ini?' + extra)) save(sb.from(b.dataset.remove).delete().eq('id', id), 'Dihapus');
    });
  }

  /* ---------- Mulai ---------- */
  async function start() {
    app.innerHTML = '<p class="center muted">Memuat data…</p>';
    try {
      await run(sb.rpc('seed_default_data'));
      await load();
      render();
    } catch (e) {
      app.innerHTML = `<div class="card login"><h1>Gagal memuat data</h1><p>${esc(e.message)}</p>
        <p class="muted">Pastikan supabase/schema.sql sudah dijalankan.</p><button id="retry">Coba lagi</button></div>`;
      $('#retry').onclick = start;
    }
  }
  async function init() {
    const c = window.APP_CONFIG || {};
    if (!c.SUPABASE_URL || /ISI-/.test(c.SUPABASE_URL + c.SUPABASE_KEY)) {
      app.innerHTML = '<div class="card login"><h1>Belum terhubung</h1><p>Isi <code>config.js</code> dengan URL dan publishable key Supabase, lalu deploy ulang.</p></div>';
      return;
    }
    sb = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_KEY);
    window.addEventListener('hashchange', () => { state.edit = null; render(); });
    const { data } = await sb.auth.getSession();
    data.session ? start() : renderLogin();
  }
  init();
})();
