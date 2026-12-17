/*
 * 統計の集計ロジック(画面に依存しない)
 * - 通貨ごとに別集計(換算しない)
 * - 支出は実付額(金額 − 割引額)。ポイント還元は引かない
 * - 海外手数料は分類に混ぜず、別に合計する
 * - ICチャージ補正: 期間内の「ICチャージ合計 − 交通系ICで支払った消費の合計」を交通費に反映する
 *   (月ごとの補正を足し合わせたものと、期間全体で計算したものは同じ値になる)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data'), require('./list'));
  } else {
    root.Kakeibo = root.Kakeibo || {};
    Object.assign(root.Kakeibo, factory(root.Kakeibo, root.Kakeibo));
  }
}(typeof self !== 'undefined' ? self : this, function (data, list) {
  'use strict';

  const TRANSPORT_ID = 'transport';

  function inRange(r, opts) {
    const m = list.monthKey(r.date);
    return r.currency === opts.currency && m >= opts.from && m <= opts.to;
  }

  function isIcCharge(r) {
    const cat = data.findById(data.EXPENSE_CATEGORIES, r.categoryId);
    const sub = cat && r.subCategoryId ? data.findById(cat.subs, r.subCategoryId) : null;
    return !!(sub && sub.isIcCharge);
  }

  /*
   * records: 記録の配列
   * opts: { currency: 'JPY'|'TWD', from: 'YYYY-MM', to: 'YYYY-MM' }
   */
  function computeStats(records, opts) {
    const recs = records.filter((r) => inRange(r, opts));

    let incomeTotal = 0, feeTotal = 0, fixedTotal = 0, icPaid = 0;
    const catMap = {};

    recs.forEach((r) => {
      if (r.type === 'income') { incomeTotal += r.amount; return; }
      const net = list.netAmount(r);
      if (r.fee) feeTotal += r.fee;
      if (r.isFixedCost) fixedTotal += net;
      if (r.paymentType === 'ic') icPaid += net;

      const cat = data.findById(data.EXPENSE_CATEGORIES, r.categoryId);
      if (!cat) return;
      const c = catMap[cat.id] || (catMap[cat.id] = { id: cat.id, name: cat.name, amount: 0, subMap: {} });
      c.amount += net;
      const sub = r.subCategoryId ? data.findById(cat.subs, r.subCategoryId) : null;
      const sid = sub ? sub.id : cat.id + '-none';
      const s = c.subMap[sid] || (c.subMap[sid] = { id: sid, name: sub ? sub.name : cat.name, amount: 0 });
      s.amount += net;
    });

    // ICチャージ補正(交通費から、交通系ICで支払った消費の合計を引く)
    let icCorrection = 0;
    if (icPaid !== 0) {
      icCorrection = -icPaid;
      const cat = data.findById(data.EXPENSE_CATEGORIES, TRANSPORT_ID);
      const c = catMap[TRANSPORT_ID] || (catMap[TRANSPORT_ID] = { id: TRANSPORT_ID, name: cat.name, amount: 0, subMap: {} });
      c.amount += icCorrection;
    }

    const categories = Object.keys(catMap).map((id) => {
      const c = catMap[id];
      const subs = Object.keys(c.subMap).map((k) => c.subMap[k]).sort((a, b) => b.amount - a.amount);
      return { id: c.id, name: c.name, amount: c.amount, subs, correction: id === TRANSPORT_ID ? icCorrection : 0 };
    }).sort((a, b) => b.amount - a.amount);

    const expenseTotal = categories.reduce((sum, c) => sum + c.amount, 0);
    categories.forEach((c) => { c.share = expenseTotal > 0 && c.amount > 0 ? c.amount / expenseTotal : null; });

    return {
      expenseTotal, incomeTotal, balance: incomeTotal - expenseTotal,
      feeTotal, fixedTotal, icCorrection, categories, count: recs.length,
    };
  }

  return { computeStats, isIcCharge };
}));
