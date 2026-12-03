// Validation: estimasi saldo akhir (tabungan), utang-piutang, uang DL
(function (root) {
  const POTONGAN = 100000; // dipotong dari saldo tiap rekening
  const LISTS = [
    { kind: 'piutang', title: 'Uang Aku di Orang', hint: 'Rencana pemasukan', icon: '🤲', tone: 'green', note: 'Keterangan', due: true, done: 'Sudah dibayar' },
    { kind: 'utang', title: 'Uang Orang di Aku', hint: 'Rencana pengeluaran', icon: '💸', tone: 'pink', note: 'Keterangan', due: true, done: 'Sudah kubayar' },
    { kind: 'dl', title: 'Uang DL Belum Masuk', hint: 'Akan masuk', icon: '🧳', tone: 'blue', note: 'Nama kegiatan', due: false, done: 'Sudah masuk' }
  ];
  const num = v => Number(String(v).replace(/\D/g, '') || 0);
  const fmt = n => n ? Number(n).toLocaleString('id-ID') : '';
  const tanggal = d => d ? d.split('-').reverse().join('/') : '–';
  let editing = null;

  async function load(sb) {
    const items = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb.from('val_items').select('*').order('created_at').order('id').range(from, from + 499);
      if (error) return { error: error.message, items: [], settings: {} };
      items.push(...data);
      if (data.length < 500) break;
    }
    const { data, error } = await sb.from('val_settings').select('*').order('user_id').range(0, 0);
    if (error) return { error: error.message, items, settings: {} };
    return { items, settings: { mandiri: 0, bri: 0, sisa_mode: 'kurang', ...data[0] } };
  }

  function compute(data, month) {
    const v = data.validation, s = v.settings;
    const sum = kind => v.items.filter(i => i.kind === kind).reduce((a, i) => a + Number(i.amount), 0);
    const potong = x => Math.max(0, Number(x) - POTONGAN);
    // Saldo dompet Mandiri & BRI menurut catatan aplikasi, sampai akhir bulan berjalan
    const balances = Logic.walletBalances(data.wallets, data.transactions, month);
    const wallets = ['mandiri', 'bri'].map(n => data.wallets.find(w => w.name.trim().toLowerCase() === n));
    const sisa = wallets.reduce((a, w) => a + (w ? balances[w.id] : 0), 0);
    const r = { mandiri: potong(s.mandiri), bri: potong(s.bri), piutang: sum('piutang'), utang: sum('utang'), dl: sum('dl'),
      sisa, missing: wallets.some(w => !w) };
    const sisaEffect = s.sisa_mode === 'tambah' ? sisa : s.sisa_mode === 'kurang' ? -sisa : 0;
    r.total = r.mandiri + r.bri + r.piutang - r.utang + r.dl + sisaEffect;
    return r;
  }

  function page(el, ctx) {
    const { data, esc, rp, sb, save, today } = ctx;
    const v = data.validation;
    if (v.error) {
      el.innerHTML = `<div class="card soon"><p><strong>Tabel validation belum siap.</strong></p>
        <p class="muted">Jalankan <code>supabase/005_validation.sql</code> di SQL Editor, lalu muat ulang.</p>
        <small class="muted">${esc(v.error)}</small></div>`;
      return;
    }
    const redraw = () => page(el, ctx);
    const s = v.settings, month = today().slice(0, 7);
    const r = compute(data, month);
    const mode = s.sisa_mode;
    const step = (sign, label, value) => `<div class="row"><i aria-hidden="true">${sign}</i><span>${label}</span><b>${rp(value)}</b></div>`;

    el.innerHTML = `<div class="valid">
      <div class="card vtotal"><span aria-hidden="true">🐷</span><div><small>Estimasi Saldo Akhir</small>
        <b class="${r.total < 0 ? 'neg' : ''}">${rp(r.total)}</b></div></div>
      <div class="vgrid">
        <form class="card" id="bank"><h3>🏦 Saldo Rekening Saat Ini</h3>
          <p class="status">Tiap rekening otomatis dikurangi ${rp(POTONGAN)}.</p>
          ${['mandiri', 'bri'].map(k => `<label>${k === 'bri' ? 'BRI' : 'Mandiri'} (Rp)
            <input name="${k}" class="rp" inputmode="numeric" value="${fmt(s[k])}" placeholder="0">
            <small>Dihitung: ${rp(r[k])}</small></label>`).join('')}
          <button>Simpan saldo</button></form>
        <div class="card"><h3>🧮 Rincian Hitungan</h3>
          ${step('+', 'Mandiri (setelah dipotong)', r.mandiri)}
          ${step('+', 'BRI (setelah dipotong)', r.bri)}
          ${step('+', 'Uang aku di orang', r.piutang)}
          ${step('−', 'Uang orang di aku', r.utang)}
          ${step('+', 'Uang DL belum masuk', r.dl)}
          ${step(mode === 'tambah' ? '+' : mode === 'kurang' ? '−' : '○', 'Sisa anggaran bulan berjalan<small>Saldo dompet Mandiri + BRI di aplikasi</small>', r.sisa)}
          ${r.missing ? '<p class="neg status">Dompet bernama Mandiri / BRI tidak ditemukan.</p>' : ''}
          <label>Sisa anggaran bulan berjalan
            <select id="mode">${[['kurang', 'Dikurangkan (masih akan dipakai)'], ['tambah', 'Ditambahkan'], ['abaikan', 'Tidak dihitung']]
              .map(([k, n]) => `<option value="${k}"${k === mode ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        </div>
      </div>
      <div class="vlists">${LISTS.map(l => {
        const items = v.items.filter(i => i.kind === l.kind);
        const ed = items.find(i => i.id === editing);
        return `<section class="card ${l.tone}" data-kind="${l.kind}">
          <div class="vhead"><i aria-hidden="true">${l.icon}</i><div><h3>${l.title}</h3><small>${l.hint}</small></div><b>${rp(r[l.kind])}</b></div>
          ${items.map(i => `<div class="vitem" data-id="${i.id}">
            <div class="line"><span>${esc(i.note)}</span><b>${rp(i.amount)}</b></div>
            ${l.due ? `<small>Rencana dibayar: ${tanggal(i.due)}</small>` : ''}
            <div class="actions"><button class="link" data-done>✓ ${l.done}</button><button class="link" data-edit>Ubah</button></div>
          </div>`).join('') || '<p class="status">Belum ada data.</p>'}
          <form class="vform"><strong>${ed ? 'Ubah' : 'Tambah'}</strong>
            <label>${l.note}<input name="note" required maxlength="200" value="${esc(ed?.note)}"></label>
            <label>Nominal (Rp)<input name="amount" class="rp" inputmode="numeric" required value="${fmt(ed?.amount)}"></label>
            ${l.due ? `<label>Rencana dibayar<input type="date" name="due" value="${ed?.due || ''}"></label>` : ''}
            <div class="actions"><button>${ed ? 'Simpan' : '+ Tambah'}</button>
              ${ed ? '<button type="button" class="ghost" data-cancel>Batal</button>' : ''}</div></form>
        </section>`;
      }).join('')}</div></div>`;

    el.querySelectorAll('input.rp').forEach(i => i.oninput = () => i.value = fmt(num(i.value)));
    const saveSettings = (change, message) => save(sb.from('val_settings').upsert(
      { mandiri: Number(s.mandiri), bri: Number(s.bri), sisa_mode: s.sisa_mode, ...change }, { onConflict: 'user_id' }), message);
    el.querySelector('#bank').onsubmit = e => {
      e.preventDefault();
      const f = e.target.elements;
      saveSettings({ mandiri: num(f.mandiri.value), bri: num(f.bri.value) }, 'Saldo tersimpan');
    };
    el.querySelector('#mode').onchange = e => saveSettings({ sisa_mode: e.target.value });

    el.querySelectorAll('section[data-kind]').forEach(section => {
      const l = LISTS.find(x => x.kind === section.dataset.kind);
      section.querySelectorAll('.vitem').forEach(row => {
        const item = v.items.find(i => i.id === row.dataset.id);
        row.querySelector('[data-edit]').onclick = () => { editing = item.id; redraw(); };
        row.querySelector('[data-done]').onclick = () => {
          if (!confirm(`${l.done}: "${item.note}" ${rp(item.amount)}?\nData ini akan dihapus dari daftar.`)) return;
          editing = null;
          save(sb.from('val_items').delete().eq('id', item.id), 'Dihapus dari daftar');
        };
      });
      const cancel = section.querySelector('[data-cancel]');
      if (cancel) cancel.onclick = () => { editing = null; redraw(); };
      section.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const f = e.target.elements;
        const ed = v.items.find(i => i.id === editing && i.kind === l.kind);
        const row = { note: f.note.value.trim(), amount: num(f.amount.value), due: l.due ? f.due.value || null : null };
        if (!row.note || !row.amount) return alert('Isi keterangan dan nominal (lebih dari 0).');
        const button = e.target.querySelector('button');
        button.disabled = true;
        if (ed) editing = null;
        try {
          await save(ed ? sb.from('val_items').update(row).eq('id', ed.id) : sb.from('val_items').insert({ ...row, kind: l.kind }));
        } catch (_) { button.disabled = false; }
      };
    });
  }

  root.Validation = { load, page, compute };
})(window);
