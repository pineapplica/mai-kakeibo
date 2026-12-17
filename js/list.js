/*
 * 記録一覧のロジック(画面に依存しない)
 * 支出の「実付額」= 金額(割引前の原価) − 割引額。ポイント還元は引かない。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data'));
  } else {
    root.Kakeibo = root.Kakeibo || {};
    Object.assign(root.Kakeibo, factory(root.Kakeibo));
  }
}(typeof self !== 'undefined' ? self : this, function (data) {
  'use strict';

  const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

  function discountAmount(r) {
    return r && r.type === 'expense' && r.discount && r.discount.mode !== 'none' && r.discount.amount
      ? r.discount.amount : 0;
  }

  // 実付額(収入はそのままの金額)
  function netAmount(r) {
    return r.amount - discountAmount(r);
  }

  function monthKey(date) { return date.slice(0, 7); }

  // 記録がある月の一覧(新しい順)
  function monthsOf(records) {
    const set = {};
    records.forEach((r) => { set[monthKey(r.date)] = true; });
    return Object.keys(set).sort().reverse();
  }

  // 通貨と月で絞り込み、日付の新しい順(同じ日は id の新しい順)に並べる
  function filterRecords(records, opts) {
    return records
      .filter((r) => r.currency === opts.currency && monthKey(r.date) === opts.month)
      .sort((a, b) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : (a.date < b.date ? 1 : -1)));
  }

  function groupByDate(records) {
    const groups = [];
    records.forEach((r) => {
      const last = groups[groups.length - 1];
      if (last && last.date === r.date) last.records.push(r);
      else groups.push({ date: r.date, records: [r] });
    });
    return groups;
  }

  // 月の合計。ICチャージの補正は統計ページで行うため、ここでは行わない。
  function summarize(records) {
    let expense = 0, income = 0;
    records.forEach((r) => {
      if (r.type === 'income') income += r.amount;
      else expense += netAmount(r);
    });
    return { expense, income };
  }

  // ポイントが「あとで計算」のまま未入力か
  function hasPendingPoints(r) {
    return !!(r.points && r.points.mode === 'later' && (r.points.amount == null));
  }

  function formatDateLabel(date) {
    const [y, m, d] = date.split('-').map(Number);
    const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return m + '月' + d + '日(' + WEEKDAYS[w] + ')';
  }

  function formatMonthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    return y + '年' + m + '月';
  }

  function formatMoney(value, code) {
    const cur = data.CURRENCIES.find((c) => c.code === code);
    const sign = value < 0 ? '-' : '';
    return sign + (cur ? cur.symbol : '') + Math.abs(value).toLocaleString('ja-JP');
  }

  // 分類名「大分類 > 小分類」
  function categoryLabel(r) {
    const list = r.type === 'income' ? data.INCOME_CATEGORIES : data.EXPENSE_CATEGORIES;
    const cat = data.findById(list, r.categoryId);
    if (!cat) return '(不明な分類)';
    const sub = r.subCategoryId ? data.findById(cat.subs, r.subCategoryId) : null;
    return sub ? cat.name + ' > ' + sub.name : cat.name;
  }

  // 支払方法の表示名
  function paymentLabel(r, ctx) {
    const pt = data.findById(data.PAYMENT_TYPES, r.paymentType);
    if (!pt) return '';
    let detail = r.paymentDetail || '';
    if (pt.details === 'cards') {
      const c = data.findById((ctx && ctx.cards) || [], detail);
      detail = c ? c.name : '';
    } else if (pt.details === 'icCards') {
      const c = data.findById((ctx && ctx.icCards) || [], detail);
      detail = c ? c.name : '';
    }
    return detail ? pt.name + '(' + detail + ')' : pt.name;
  }

  return {
    discountAmount, netAmount, monthKey, monthsOf, filterRecords, groupByDate,
    summarize, hasPendingPoints, formatDateLabel, formatMonthLabel, formatMoney,
    categoryLabel, paymentLabel,
  };
}));
