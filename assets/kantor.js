// Tracing Pengeluaran Kantor + Jadwal Kantor
(function (root) {
  const STATUS = { WFO: 'WFO', WFH: 'WFH', CWS: 'CWS', WEEKEND: 'Weekend', LIBUR: 'Libur', CUTI: 'Cuti' };
  const DEFAULTS = { kopi: 35000, gojek: 36000, makan: 65000, cws_counts: false };
  const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  // Gambar buatan sendiri (SVG)
  const ART = {
    kopi: `<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M46 6l8 2-8 24-6-2z" fill="#e8718d"/>
      <path d="M20 24h40l-5 48a5 5 0 0 1-5 4H30a5 5 0 0 1-5-4z" fill="#f3e3d3" stroke="#b98d6b" stroke-width="2"/>
      <path d="M23 40h34l-3.5 31a4 4 0 0 1-4 3.5h-19a4 4 0 0 1-4-3.5z" fill="#b9825a"/>
      <g fill="#fff" opacity=".65"><rect x="28" y="36" width="11" height="11" rx="3" transform="rotate(-12 33 41)"/><rect x="43" y="40" width="10" height="10" rx="3" transform="rotate(14 48 45)"/></g>
      <rect x="17" y="19" width="46" height="7" rx="3.5" fill="#d9c3ad"/>
      <g fill="#4a2f22"><circle cx="33" cy="58" r="2.2"/><circle cx="47" cy="58" r="2.2"/></g><path d="M36 63q4 4 8 0" fill="none" stroke="#4a2f22" stroke-width="2" stroke-linecap="round"/></svg>`,
    gojek: `<svg viewBox="0 0 80 80" aria-hidden="true">
      <path d="M14 56q2-16 18-14l8 8h12l6-20h7l-4 26z" fill="#8b6fd8"/><rect x="10" y="38" width="18" height="14" rx="4" fill="#e5a823"/>
      <path d="M34 48l2-18q8-6 14 0l-3 14 10 4-2 6-18-2z" fill="#4cab73"/><path d="M47 32l14 6-2 4-14-4z" fill="#4cab73"/>
      <circle cx="43" cy="19" r="11" fill="#e8718d"/><path d="M45 17h9v7h-8z" fill="#fff" opacity=".85"/>
      <g fill="#fff" stroke="#2f2a35" stroke-width="5"><circle cx="20" cy="62" r="9"/><circle cx="62" cy="62" r="9"/></g>
      <path d="M2 44h6M0 52h8" stroke="#b9a7e6" stroke-width="3" stroke-linecap="round"/></svg>`,
    makan: `<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M30 10q-5 6 0 12M42 6q-5 7 0 14M54 10q-5 6 0 12" fill="none" stroke="#d8c3b4" stroke-width="3" stroke-linecap="round"/>
      <path d="M14 46q4-24 26-24t26 24z" fill="#fff" stroke="#eadfd3" stroke-width="2"/>
      <circle cx="53" cy="36" r="10" fill="#fff6d8"/><circle cx="53" cy="36" r="5" fill="#f2b632"/>
      <circle cx="25" cy="39" r="6" fill="#6fbf73"/><circle cx="33" cy="33" r="5" fill="#e8605f"/>
      <path d="M8 45h64q-3 26-22 29H30Q11 71 8 45z" fill="#e8718d"/>
      <g fill="#4a2f22"><circle cx="32" cy="56" r="2.2"/><circle cx="48" cy="56" r="2.2"/></g><path d="M36 61q4 4 8 0" fill="none" stroke="#4a2f22" stroke-width="2" stroke-linecap="round"/></svg>`
  };
  const TRACKERS = [
    { key: 'kopi', label: 'Kopi', title: 'Coffee Tracker', tone: 'coffee' },
    { key: 'gojek', label: 'Gojek', title: 'Gojek Tracker', tone: 'green' },
    { key: 'makan', label: 'Makan', title: 'Makan Tracker', tone: 'pink' }
  ];

  const monthDates = month => {
    const [y, m] = month.split('-').map(Number);
    return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  };
  const weekday = date => new Date(date + 'T00:00:00').getDay();
  // Jadwal bawaan: Senin-Kamis WFO, Jumat WFH, Sabtu-Minggu weekend
  const defaultStatus = date => ({ 0: 'WEEKEND', 5: 'WFH', 6: 'WEEKEND' })[weekday(date)] || 'WFO';

  function compute({ data, month, key, label, today }) {
    const settings = data.kantor.settings;
    const saved = Object.fromEntries(data.kantor.days.map(d => [d.date, d.status]));
    // Hanya tujuan di label ini (mis. Kopi; atau Makan + Makan Week 1-5).
    // Tujuan yang namanya diawali "Sisa" tidak ikut, supaya penghematan terlihat.
    const ids = new Set(data.categories.filter(c => c.kind === 'expense' &&
      ((c.rollup || '').trim() || c.name) === label && !/^sisa\b/i.test(c.name.trim())).map(c => c.id));
    let spent = 0, workdays = 0;
    const rows = monthDates(month).map(date => {
      const txs = data.transactions.filter(t => t.date === date && t.type === 'expense' && ids.has(t.category_id));
      const amount = txs.reduce((a, t) => a + Number(t.amount), 0);
      const status = saved[date] || defaultStatus(date);
      const works = status === 'WFO' || (status === 'CWS' && settings.cws_counts);
      // Hari yang belum lewat tidak dihitung hemat (hari ini baru dihitung kalau sudah ada transaksi)
      const counted = works && (date < today || (date === today && txs.length > 0));
      spent += amount;
      if (counted) workdays++;
      return { date, status, amount, counted, hasTx: txs.length > 0,
        note: txs.map(t => t.note).filter(Boolean).join(', ') };
    });
    const daily = Number(settings[key]);
    const budget = workdays * daily;
    return { rows, spent, workdays, daily, budget, saving: budget - spent };
  }

  async function load(sb) {
    const days = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb.from('work_days').select('*').order('date').range(from, from + 499);
      if (error) return { error: error.message, days: [], settings: { ...DEFAULTS } };
      days.push(...data);
      if (data.length < 500) break;
    }
    const { data, error } = await sb.from('tracker_settings').select('*').order('user_id').range(0, 0);
    if (error) return { error: error.message, days, settings: { ...DEFAULTS } };
    return { days, settings: { ...DEFAULTS, ...data[0] } };
  }

  const missing = (esc, error) => `<div class="card soon"><p><strong>Tabel jadwal belum siap.</strong></p>
    <p class="muted">Jalankan <code>supabase/002_jadwal_kantor.sql</code> di SQL Editor, lalu muat ulang.</p>
    <small class="muted">${esc(error)}</small></div>`;

  function page(el, ctx) {
    const { data, month, esc, rp } = ctx;
    if (data.kantor.error) { el.innerHTML = missing(esc, data.kantor.error); return; }
    el.innerHTML = `<p class="muted">Jadwal diatur di <a href="#config">Konfigurasi</a>.
      Penghematan = (hari kerja yang sudah lewat × target harian) − pengeluaran.</p>
      <section class="trackers">${TRACKERS.map(tr => {
        const r = compute({ data, month, key: tr.key, label: tr.label, today: ctx.today() });
        return `<div class="card tracker ${tr.tone}">
          <div class="thead">${ART[tr.key]}<div><h3>${tr.title}</h3><small>Target ${rp(r.daily)} / hari</small></div></div>
          <div class="stats">
            <div><span>Pengeluaran</span><b>${rp(r.spent)}</b></div>
            <div><span>${r.saving < 0 ? 'Lebih boros' : 'Penghematan'}</span><b class="${r.saving < 0 ? 'neg' : 'good'}">${rp(Math.abs(r.saving))}</b></div>
          </div>
          <p class="status">${r.workdays} hari kerja × ${rp(r.daily)} = ${rp(r.budget)}</p>
          <table><thead><tr><th>Tanggal</th><th class="num">Nominal</th><th>Ket</th></tr></thead>
          <tbody>${r.rows.map(x => `<tr class="s-${x.status}">
            <td>${Number(x.date.slice(8))} <small>${DAYS[weekday(x.date)]}</small></td>
            <td class="num">${x.hasTx ? `${x.amount > r.daily ? '<span class="neg" title="Di atas target harian">⚠</span> ' : ''}${x.amount.toLocaleString('id-ID')}` : '–'}</td>
            <td>${x.status !== 'WFO' ? `<em>${STATUS[x.status]}</em> ` : ''}${esc(x.note)}</td></tr>`).join('')}
          </tbody></table></div>`;
      }).join('')}</section>`;
  }

  // Bagian "Jadwal Kantor" di halaman Konfigurasi
  function config(el, ctx) {
    const { data, month, esc, sb, save } = ctx;
    if (data.kantor.error) { el.insertAdjacentHTML('afterbegin', missing(esc, data.kantor.error)); return; }
    const saved = Object.fromEntries(data.kantor.days.map(d => [d.date, d.status]));
    const s = data.kantor.settings;
    const dates = monthDates(month);
    const blanks = (weekday(dates[0]) + 6) % 7;
    const done = dates.some(d => saved[d]);
    const title = new Date(dates[0] + 'T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

    el.insertAdjacentHTML('afterbegin', `
      <h2>Jadwal Kantor: ${title}</h2>
      <form class="card" id="schedule">
        <p class="muted">${done ? 'Jadwal bulan ini sudah disimpan.' : 'Belum disimpan, memakai jadwal bawaan (Senin–Kamis WFO, Jumat WFH).'}
          Ganti bulan lewat Periode di atas.</p>
        <div class="sched">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<b>${d}</b>`).join('')}
          ${'<span></span>'.repeat(blanks)}
          ${dates.map(date => { const cur = saved[date] || defaultStatus(date);
            return `<label class="s-${cur}">${Number(date.slice(8))}<select data-date="${date}" aria-label="Status tanggal ${date}">
              ${Object.entries(STATUS).map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}
            </select></label>`; }).join('')}
        </div>
        <div class="actions"><button>Simpan jadwal</button></div>
      </form>
      <h2>Target Harian Kantor</h2>
      <form class="card form" id="daily">
        ${TRACKERS.map(t => `<label>${t.label} per hari (Rp)<input name="${t.key}" inputmode="numeric" value="${Number(s[t.key]).toLocaleString('id-ID')}"></label>`).join('')}
        <label class="check"><input type="checkbox" name="cws"${s.cws_counts ? ' checked' : ''}> Hari CWS ikut dihitung target</label>
        <div class="actions"><button>Simpan target harian</button></div>
      </form>`);

    const num = v => Number(String(v).replace(/\D/g, '') || 0);
    el.querySelectorAll('#schedule select').forEach(sel => sel.onchange = () => sel.parentElement.className = 's-' + sel.value);
    el.querySelectorAll('#daily input[inputmode]').forEach(i => i.oninput = () => i.value = num(i.value).toLocaleString('id-ID'));
    el.querySelector('#schedule').onsubmit = e => {
      e.preventDefault();
      const rows = [...e.target.querySelectorAll('select')].map(x => ({ date: x.dataset.date, status: x.value }));
      save(sb.from('work_days').upsert(rows, { onConflict: 'user_id,date' }), 'Jadwal tersimpan');
    };
    el.querySelector('#daily').onsubmit = async e => {
      e.preventDefault();
      const f = e.target.elements;
      const row = { kopi: num(f.kopi.value), gojek: num(f.gojek.value), makan: num(f.makan.value), cws_counts: f.cws.checked };
      const { data: session } = await sb.auth.getSession();
      if (session.session.user) row.user_id = session.session.user.id;
      save(sb.from('tracker_settings').upsert(row, { onConflict: 'user_id' }), 'Target harian tersimpan');
    };
  }

  root.Kantor = { load, page, config, compute, defaultStatus };
})(window);
