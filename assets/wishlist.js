// Wishlist to Buy
(function (root) {
  const COLORS = { pink: 'Pink', green: 'Hijau', blue: 'Biru', purple: 'Ungu', yellow: 'Kuning', peach: 'Peach' };

  // Doodle buatan sendiri (SVG)
  const line = 'stroke="#5a3d4a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
  const svg = body => `<svg viewBox="0 0 64 64" aria-hidden="true" ${line}>${body}</svg>`;
  const ART = {
    headphone: svg('<path d="M12 38v-6a20 20 0 0 1 40 0v6" fill="none"/><rect x="7" y="36" width="13" height="19" rx="6" fill="#f29bb4"/><rect x="44" y="36" width="13" height="19" rx="6" fill="#f29bb4"/>'),
    bottle: svg('<rect x="25" y="5" width="14" height="9" rx="2" fill="#e8718d"/><path d="M24 14h16l5 10v32a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4V24z" fill="#f8bccb"/><path d="M32 45c-14-9-3-19 0-11 3-8 14 2 0 11z" fill="#fff"/>'),
    house: svg('<path d="M8 30L32 9l24 21" fill="none"/><path d="M13 28v28h38V28L32 12z" fill="#bfe3c6"/><rect x="27" y="39" width="11" height="17" fill="#e8a56b"/><rect x="17" y="34" width="8" height="8" fill="#fff"/><rect x="40" y="34" width="8" height="8" fill="#fff"/>'),
    plant: svg('<path d="M32 40V18M32 30C20 30 15 20 17 12c10 0 15 8 15 18zM32 26c1-10 8-16 16-14 0 9-7 15-16 14z" fill="#7fc493"/><path d="M19 40h26l-4 18H23z" fill="#e8956b"/>'),
    flower: svg('<g fill="#c9b3f0"><circle cx="32" cy="15" r="10"/><circle cx="48" cy="27" r="10"/><circle cx="42" cy="46" r="10"/><circle cx="22" cy="46" r="10"/><circle cx="16" cy="27" r="10"/></g><circle cx="32" cy="32" r="9" fill="#ffd76a"/>'),
    bag: svg('<path d="M22 24v-5a10 10 0 0 1 20 0v5" fill="none"/><path d="M12 24h40l-3 33H15z" fill="#c9b3f0"/><path d="M32 47c-13-8-3-18 0-10 3-8 13 2 0 10z" fill="#fff"/>'),
    bear: svg('<g fill="#d9a877"><circle cx="17" cy="17" r="9"/><circle cx="47" cy="17" r="9"/><circle cx="32" cy="35" r="23"/></g><ellipse cx="32" cy="43" rx="11" ry="9" fill="#f7e2c9"/><g fill="#5a3d4a"><circle cx="23" cy="31" r="2"/><circle cx="41" cy="31" r="2"/><ellipse cx="32" cy="39" rx="3.5" ry="2.5"/></g>'),
    balloon: svg('<ellipse cx="32" cy="24" rx="18" ry="21" fill="#9fd0ee"/><path d="M29 45h6l-3 4zM32 49c-6 5 6 7 0 13" fill="none"/>'),
    gift: svg('<rect x="10" y="27" width="44" height="31" rx="3" fill="#ffd76a"/><rect x="7" y="19" width="50" height="11" rx="3" fill="#ffe59b"/><path d="M28 19v39h8V19M32 19c-18-2-12-19 0 0 12-19 18-2 0 0z" fill="#e8718d"/>'),
    star: svg('<path d="M32 6l8 17 18 2-13 13 3 19-16-9-16 9 3-19L6 25l18-2z" fill="#ffc9a8"/>')
  };
  const BY_NAME = { pribadi: ['headphone', 'bottle'], rumah: ['house', 'plant'], mama: ['flower', 'bag'], gia: ['bear', 'balloon'] };
  const art = name => (BY_NAME[name.trim().toLowerCase()] || ['gift', 'star']).map(k => ART[k]).join('');

  async function load(sb) {
    const get = table => sb.from(table).select('*').order('sort').order('created_at').range(0, 999);
    const [boxes, items] = await Promise.all([get('wish_boxes'), get('wish_items')]);
    const error = boxes.error || items.error;
    return error ? { error: error.message, boxes: [], items: [] } : { boxes: boxes.data, items: items.data };
  }

  // Isi kolom yang paling pendek lebih dulu, supaya tidak ada ruang kosong
  function arrange() {
    const wrap = document.querySelector('.wboxes');
    if (!wrap) return;
    const boxes = [...wrap.querySelectorAll('.wbox')].sort((a, b) => a.dataset.n - b.dataset.n);
    const n = Math.max(1, Math.min(3, Math.floor((wrap.clientWidth + 16) / 286)));
    const cols = Array.from({ length: n }, () => Object.assign(document.createElement('div'), { className: 'wcol' }));
    wrap.replaceChildren(...cols);
    boxes.forEach(box => cols.reduce((a, b) => b.offsetHeight < a.offsetHeight ? b : a).append(box));
  }
  let timer;
  root.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // jangan susun ulang saat sedang mengetik (keyboard HP memicu resize)
      if (!document.activeElement?.closest('.wboxes')) arrange();
    }, 150);
  });

  function page(el, ctx) {
    const { data, esc, sb, save } = ctx;
    const w = data.wish;
    if (w.error) {
      el.innerHTML = `<div class="card soon"><p><strong>Tabel wishlist belum siap.</strong></p>
        <p class="muted">Jalankan <code>supabase/003_wishlist.sql</code> di SQL Editor, lalu muat ulang.</p>
        <small class="muted">${esc(w.error)}</small></div>`;
      return;
    }
    const nextSort = list => Math.max(0, ...list.map(x => x.sort)) + 1;
    const left = w.items.filter(i => !i.done).length;

    el.innerHTML = `<div class="wish">
      <div class="wtitle"><span aria-hidden="true">✳ ♥ ✳</span><h2>Wishlist to Buy</h2>
        <p>DAFTAR IMPIAN KECILKU</p><small id="wcount">${left} barang menunggu dicentang ♡</small></div>
      <div class="wboxes">
        ${w.boxes.map(box => `<section class="wbox w-${esc(box.color)}" data-box="${box.id}">
          <div class="whead"><h3>${esc(box.name)} <i aria-hidden="true">♥</i></h3>
            <button class="wicon" data-rename-box title="Ubah nama box" aria-label="Ubah nama box">✎</button>
            <button class="wicon" data-delete-box title="Hapus box" aria-label="Hapus box">×</button></div>
          <div class="wart">${art(box.name)}</div>
          <ul>${w.items.filter(i => i.box_id === box.id).map(i => `<li data-item="${i.id}" class="${i.done ? 'done' : ''}">
            <label><input type="checkbox"${i.done ? ' checked' : ''}><span>${esc(i.name)}</span></label>
            <button class="wicon" data-rename title="Ubah" aria-label="Ubah ${esc(i.name)}">✎</button>
            <button class="wicon" data-delete title="Hapus" aria-label="Hapus ${esc(i.name)}">×</button></li>`).join('')}</ul>
          <form class="wadd"><input name="name" maxlength="120" required placeholder="Tambah barang…" aria-label="Barang baru di ${esc(box.name)}">
            <button aria-label="Tambah">+</button></form>
        </section>`).join('')}
        <form class="wbox wnew" id="newbox"><h3>Box baru <i aria-hidden="true">♥</i></h3>
          <input name="name" maxlength="40" required placeholder="Nama kategori" aria-label="Nama kategori">
          <select name="color" aria-label="Warna">${Object.entries(COLORS).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>
          <button>+ Tambah box</button></form>
      </div>
      <p class="wfoot">Satu-satu dicentang, pelan tapi pasti! ♡</p></div>`;

    el.querySelectorAll('.wbox').forEach((box, i) => box.dataset.n = i);
    arrange();
    el.querySelectorAll('.wbox[data-box]').forEach(section => {
      const box = w.boxes.find(b => b.id === section.dataset.box);
      const items = w.items.filter(i => i.box_id === box.id);
      section.querySelector('[data-rename-box]').onclick = () => {
        const name = (prompt('Nama box:', box.name) || '').trim();
        if (name) save(sb.from('wish_boxes').update({ name }).eq('id', box.id));
      };
      section.querySelector('[data-delete-box]').onclick = () => {
        if (confirm(`Hapus box "${box.name}" beserta ${items.length} barang di dalamnya?`))
          save(sb.from('wish_boxes').delete().eq('id', box.id), 'Box dihapus');
      };
      section.querySelectorAll('li').forEach(li => {
        const item = w.items.find(i => i.id === li.dataset.item);
        const check = li.querySelector('input');
        check.onchange = async () => {
          check.disabled = true;
          const { error } = await sb.from('wish_items').update({ done: check.checked }).eq('id', item.id);
          check.disabled = false;
          if (error) { check.checked = !check.checked; alert('Gagal menyimpan: ' + error.message); return; }
          item.done = check.checked;
          li.classList.toggle('done', item.done);
          el.querySelector('#wcount').textContent = `${w.items.filter(i => !i.done).length} barang menunggu dicentang ♡`;
        };
        li.querySelector('[data-rename]').onclick = () => {
          const name = (prompt('Nama barang:', item.name) || '').trim();
          if (name) save(sb.from('wish_items').update({ name }).eq('id', item.id));
        };
        li.querySelector('[data-delete]').onclick = () => {
          if (confirm(`Hapus "${item.name}"?`)) save(sb.from('wish_items').delete().eq('id', item.id), 'Dihapus');
        };
      });
      section.querySelector('.wadd').onsubmit = async e => {
        e.preventDefault();
        const form = e.target, name = form.elements.name.value.trim();
        if (!name) return;
        form.querySelector('button').disabled = true;
        try {
          await save(sb.from('wish_items').insert({ box_id: box.id, name, sort: nextSort(items) }), 'Ditambahkan');
          // kursor kembali ke box yang sama supaya bisa menambah berurutan
          document.querySelector(`[data-box="${box.id}"] .wadd input`)?.focus();
        } catch (_) { form.querySelector('button').disabled = false; }
      };
    });
    el.querySelector('#newbox').onsubmit = e => {
      e.preventDefault();
      const f = e.target.elements, name = f.name.value.trim();
      if (name) save(sb.from('wish_boxes').insert({ name, color: f.color.value, sort: nextSort(w.boxes) }), 'Box ditambahkan');
    };
  }

  root.Wishlist = { load, page };
})(window);
