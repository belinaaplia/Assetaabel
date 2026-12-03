// Transaksi Khusus: anggaran dan realisasi per event
(function (root) {
  const line = 'stroke="#5a3d4a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
  const svg = body => `<svg viewBox="0 0 64 64" aria-hidden="true" ${line}>${body}</svg>`;
  // Doodle buatan sendiri, dipilih dari nama event
  const ART = [
    [/lebaran|idul|ramadan|ramadhan/i, svg('<path d="M32 12l21 21-21 21-21-21z" fill="#9ed39c"/><path d="M21.5 22.5l21 21M42.5 22.5l-21 21M27 17l21 21M16 28l21 21" fill="none"/><path d="M32 12V4M28 54l-5 8M36 54l5 8" fill="none"/>')],
    [/birthday|ultah|ulang tahun/i, svg('<path d="M10 34h44v24H10z" fill="#f8bccb"/><path d="M10 34c4 12 10-6 15 3s9 5 14-1 10 8 15-2v-5H10z" fill="#fff"/><path d="M22 29V17M32 29V17M42 29V17" fill="none"/><g fill="#ffd76a"><path d="M22 6q5 7 0 10-5-3 0-10zM32 6q5 7 0 10-5-3 0-10zM42 6q5 7 0 10-5-3 0-10z"/></g>')],
    [/\btk\b|sekolah|\bsd\b|smp|sma|kuliah|bimba/i, svg('<path d="M18 22h28a6 6 0 0 1 6 6v28a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V28a6 6 0 0 1 6-6z" fill="#9fd0ee"/><path d="M23 22v-6a9 9 0 0 1 18 0v6" fill="none"/><rect x="20" y="38" width="24" height="14" rx="3" fill="#ffd76a"/><path d="M28 38v6h8v-6" fill="none"/>')],
    [/liburan|trip|jalan|mudik/i, svg('<rect x="10" y="20" width="44" height="36" rx="6" fill="#ffc9a8"/><path d="M23 20v-8h18v8M21 20v36M43 20v36" fill="none"/><circle cx="18" cy="59" r="3" fill="#fff"/><circle cx="46" cy="59" r="3" fill="#fff"/>')]
  ];
  const GIFT = svg('<rect x="10" y="27" width="44" height="31" rx="3" fill="#c9b3f0"/><rect x="7" y="19" width="50" height="11" rx="3" fill="#e9defa"/><path d="M28 19v39h8V19M32 19c-18-2-12-19 0 0 12-19 18-2 0 0z" fill="#e8718d"/>');
  const art = name => (ART.find(a => a[0].test(name)) || [null, GIFT])[1];

  let selected = null, editing = null;
  const num = v => Number(String(v).replace(/\D/g, '') || 0);
  const fmt = n => n ? Number(n).toLocaleString('id-ID') : '';

  async function load(sb) {
    const all = async (table, order) => {
      const out = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await sb.from(table).select('*').order(order).order('created_at').order('id').range(from, from + 499);
        if (error) throw error;
        out.push(...data);
        if (data.length < 500) return out;
      }
    };
    try {
      const [events, txs] = await Promise.all([all('events', 'created_at'), all('event_txs', 'date')]);
      return { events, txs };
    } catch (e) { return { error: e.message, events: [], txs: [] }; }
  }

  function page(el, ctx) {
    const { data, esc, rp, sb, save, today } = ctx;
    const k = data.khusus;
    if (k.error) {
      el.innerHTML = `<div class="card soon"><p><strong>Tabel event belum siap.</strong></p>
        <p class="muted">Jalankan <code>supabase/004_transaksi_khusus.sql</code> di SQL Editor, lalu muat ulang.</p>
        <small class="muted">${esc(k.error)}</small></div>`;
      return;
    }
    const redraw = () => page(el, ctx);
    const ev = k.events.find(e => e.id === selected) || k.events[k.events.length - 1];
    selected = ev?.id || null;
    const txs = ev ? k.txs.filter(t => t.event_id === ev.id) : [];
    const used = txs.reduce((a, t) => a + Number(t.amount), 0);
    const budget = Number(ev?.budget || 0), rest = budget - used;
    const pct = budget ? Math.round(used / budget * 100) : 0;
    const ed = txs.find(t => t.id === editing);

    el.innerHTML = `<div class="khusus">
      <div class="ktitle"><span aria-hidden="true">✳ ♥ ✳</span><h2>Transaksi Khusus</h2><p>CATATAN EVENT SPESIAL</p></div>
      <div class="kchips">${k.events.map((e, i) => `<button class="kchip c${i % 5}${e.id === selected ? ' on' : ''}"
        data-event="${e.id}" aria-pressed="${e.id === selected}">${art(e.name)}<span>${esc(e.name)}</span></button>`).join('')}</div>
      <form class="kbox knew" id="newevent"><h3>Event baru ♥</h3>
        <input name="name" required maxlength="60" placeholder="Nama event, mis. Lebaran" aria-label="Nama event">
        <input name="budget" class="rp" inputmode="numeric" placeholder="Anggaran (Rp)" aria-label="Anggaran">
        <button>+ Buat event</button></form>
      ${!ev ? '<p class="kempty">Belum ada event. Buat yang pertama, yuk! ♡</p>' : `
        <div class="khead">${art(ev.name)}<h3>${esc(ev.name)}</h3>
          <button class="kicon" id="rename">✎ Ubah nama</button><button class="kicon" id="remove">× Hapus event</button></div>
        <section class="kstats">
          <div class="kbox k-purple"><span>Total Anggaran</span><b>${rp(budget)}</b>
            <button class="kicon" id="editbudget">✎ Ubah anggaran</button></div>
          <div class="kbox k-pink"><span>Realisasi</span><b>${rp(used)}</b><small>${txs.length} transaksi</small></div>
          <div class="kbox ${rest < 0 ? 'k-red' : 'k-green'}"><span>${rest < 0 ? '⚠ Lewat Anggaran' : 'Sisa Anggaran'}</span>
            <b>${rp(Math.abs(rest))}</b><small>${budget ? pct + '% terpakai' : 'Anggaran belum diisi'}</small></div>
        </section>
        <div class="kmeter${rest < 0 ? ' over' : ''}"><i style="width:${Math.min(pct, 100)}%"></i></div>
        <form class="kbox k-yellow kform" id="ktx"><h3>${ed ? 'Ubah realisasi' : 'Catat realisasi'} ♥</h3>
          <label>Tanggal<input type="date" name="date" required value="${ed ? ed.date : today()}"></label>
          <label>Keterangan<input name="note" required maxlength="200" value="${esc(ed?.note)}"></label>
          <label>Nominal (Rp)<input name="amount" class="rp" inputmode="numeric" required value="${fmt(ed?.amount)}"></label>
          <div class="kactions"><button>${ed ? 'Simpan perubahan' : '+ Tambah'}</button>
            ${ed ? '<button type="button" class="kicon" id="cancel">Batal</button>' : ''}</div></form>
        <div class="kbox klist">${txs.length ? `<table>
          <thead><tr><th>Tanggal</th><th>Keterangan</th><th class="num">Nominal</th><th></th></tr></thead>
          <tbody>${txs.map(t => `<tr data-tx="${t.id}"><td>${t.date.split('-').reverse().join('/')}</td>
            <td>${esc(t.note)}</td><td class="num">${rp(t.amount)}</td>
            <td class="num"><button class="kicon" data-edit aria-label="Ubah ${esc(t.note)}">✎</button><button
              class="kicon" data-delete aria-label="Hapus ${esc(t.note)}">×</button></td></tr>`).join('')}</tbody></table>`
          : '<p class="kempty">Belum ada realisasi ♡</p>'}</div>`}
    </div>`;

    el.querySelectorAll('input.rp').forEach(i => i.oninput = () => i.value = fmt(num(i.value)));
    el.querySelectorAll('[data-event]').forEach(b => b.onclick = () => { selected = b.dataset.event; editing = null; redraw(); });
    const submit = async (form, query, message) => {
      const button = form.querySelector('button');
      button.disabled = true;
      try { await save(query, message); } catch (_) { button.disabled = false; }
    };
    el.querySelector('#newevent').onsubmit = e => {
      e.preventDefault();
      const f = e.target.elements, name = f.name.value.trim();
      if (!name) return;
      // dikosongkan supaya yang terpilih adalah event terbaru (paling akhir)
      selected = null; editing = null;
      submit(e.target, sb.from('events').insert({ name, budget: num(f.budget.value) }), 'Event dibuat');
    };
    if (!ev) return;

    el.querySelector('#rename').onclick = () => {
      const name = (prompt('Nama event:', ev.name) || '').trim();
      if (name) save(sb.from('events').update({ name }).eq('id', ev.id));
    };
    el.querySelector('#editbudget').onclick = () => {
      const value = prompt('Total anggaran (Rp):', fmt(budget));
      if (value !== null) save(sb.from('events').update({ budget: num(value) }).eq('id', ev.id));
    };
    el.querySelector('#remove').onclick = () => {
      if (confirm(`Hapus event "${ev.name}" beserta ${txs.length} transaksinya?`)) {
        selected = null; editing = null;
        save(sb.from('events').delete().eq('id', ev.id), 'Event dihapus');
      }
    };
    el.querySelectorAll('[data-tx]').forEach(tr => {
      const tx = txs.find(t => t.id === tr.dataset.tx);
      tr.querySelector('[data-edit]').onclick = () => {
        editing = tx.id; redraw();
        el.querySelector('#ktx').scrollIntoView({ block: 'center' });
      };
      tr.querySelector('[data-delete]').onclick = () => {
        if (confirm(`Hapus "${tx.note}"?`)) { editing = null; save(sb.from('event_txs').delete().eq('id', tx.id), 'Dihapus'); }
      };
    });
    if (ed) el.querySelector('#cancel').onclick = () => { editing = null; redraw(); };
    el.querySelector('#ktx').onsubmit = e => {
      e.preventDefault();
      const f = e.target.elements;
      const row = { date: f.date.value, note: f.note.value.trim(), amount: num(f.amount.value) };
      if (!row.note || !row.amount) return alert('Isi keterangan dan nominal (lebih dari 0).');
      const query = ed ? sb.from('event_txs').update(row).eq('id', ed.id)
        : sb.from('event_txs').insert({ ...row, event_id: ev.id });
      editing = null;
      submit(e.target, query);
    };
  }

  root.Khusus = { load, page };
})(window);
