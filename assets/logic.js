// Perhitungan murni (tanpa tampilan), supaya mudah diuji.
(function (root) {
  const sum = (list, f) => list.reduce((a, x) => a + Number(f(x)), 0);

  function monthRange(month) { // 'YYYY-MM' -> [awal, awal bulan berikutnya)
    const [y, m] = month.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    return [`${month}-01`, `${next}-01`];
  }
  function prevMonth(month) {
    const [y, m] = month.split('-').map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  }
  const inMonth = (t, month) => t.date.slice(0, 7) === month;

  // Tujuan dengan label gabungan yang sama (dalam satu pos) cukup punya satu target
  function targetRows(categories, groupId) {
    const rows = new Map();
    categories.filter(c => c.kind === 'expense' && (c.group_id || null) === groupId)
      .sort((a, b) => a.sort - b.sort)
      .forEach(c => {
        const label = (c.rollup || '').trim() || c.name;
        if (!rows.has(label)) rows.set(label, { label, members: [] });
        rows.get(label).members.push(c);
      });
    return [...rows.values()].map(r => ({ ...r,
      main: r.members.find(c => c.name === r.label && c.active) || r.members.find(c => c.active) || r.members[0] }));
  }

  // Saldo setiap dompet sampai akhir bulan terpilih
  function walletBalances(wallets, txs, month) {
    const end = monthRange(month)[1];
    const bal = Object.fromEntries(wallets.map(w => [w.id, Number(w.initial_balance)]));
    for (const t of txs) {
      if (t.date >= end) continue;
      const a = Number(t.amount);
      if (t.type === 'income') bal[t.wallet_id] += a;
      else bal[t.wallet_id] -= a;
      if (t.type === 'transfer') bal[t.to_wallet_id] += a;
    }
    return bal;
  }

  function summary(data, month) {
    const { categories, groups, transactions, targets } = data;
    const txs = transactions.filter(t => inMonth(t, month));
    const income = sum(txs.filter(t => t.type === 'income'), t => t.amount);
    const expenses = txs.filter(t => t.type === 'expense');
    const expense = sum(expenses, t => t.amount);
    const savingIds = new Set(categories.filter(c => c.is_saving).map(c => c.id));
    const savingMonth = sum(expenses.filter(t => savingIds.has(t.category_id)), t => t.amount);
    const end = monthRange(month)[1];
    const savingTotal = sum(transactions.filter(t =>
      t.type === 'expense' && t.date < end && savingIds.has(t.category_id)), t => t.amount);

    const actual = {};
    for (const t of expenses) actual[t.category_id] = (actual[t.category_id] || 0) + Number(t.amount);
    const target = {};
    for (const g of targets) if (g.month.slice(0, 7) === month) target[g.category_id] = Number(g.amount);

    const buckets = [...groups].sort((a, b) => a.sort - b.sort)
      .concat([{ id: null, name: 'Belum dipetakan' }]);
    const pos = buckets.map(g => {
      const rows = new Map();
      categories.filter(c => c.kind === 'expense' && (c.group_id || null) === g.id)
        .sort((a, b) => a.sort - b.sort)
        .forEach(c => {
          const label = (c.rollup || '').trim() || c.name;
          const r = rows.get(label) || { label, actual: 0, target: 0, members: [] };
          r.actual += actual[c.id] || 0;
          r.target += target[c.id] || 0;
          r.members.push(c.name);
          rows.set(label, r);
        });
      const list = [...rows.values()];
      return { id: g.id, name: g.name, rows: list,
        actual: sum(list, r => r.actual), target: sum(list, r => r.target) };
    }).filter(p => p.id !== null || p.actual || p.target);

    return { income, expense, remaining: income - expense, savingMonth, savingTotal, pos,
      targetTotal: sum(pos, p => p.target) };
  }

  root.Logic = { targetRows, monthRange, prevMonth, walletBalances, summary };
})(typeof window !== 'undefined' ? window : globalThis);
