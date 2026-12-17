/*
 * 「あとで計算」のポイント還元を後から補う処理(画面に依存しない)
 * - 対象: 支出で、ポイント還元が「あとで計算」のまま未入力の記録
 * - 補填する値の計算基準は入力フォームと同じ(金額 × 還元率、切り捨て)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calc'), require('./list'));
  } else {
    root.Kakeibo = root.Kakeibo || {};
    Object.assign(root.Kakeibo, factory(root.Kakeibo, root.Kakeibo));
  }
}(typeof self !== 'undefined' ? self : this, function (calc, list) {
  'use strict';

  // 未入力の記録を、日付の古い順(同じ日は id の古い順)に返す
  function pendingRecords(records) {
    return records
      .filter((r) => r.type === 'expense' && list.hasPendingPoints(r))
      .sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : (a.date < b.date ? -1 : 1)));
  }

  /*
   * 補填した記録を新しいオブジェクトで返す(元の記録は変更しない)。
   * input: { mode: 'amount' | 'rate' | 'none', amount, rate }(文字列でも数値でも可)
   * 戻り値: { record, errors }  errors が空なら record を使える
   */
  function resolvePoints(record, input) {
    const errors = {};
    const mode = input && input.mode;
    let points = null;

    if (mode === 'none') {
      points = { mode: 'none', rate: null, amount: null };
    } else if (mode === 'amount' || mode === 'rate') {
      const pa = calc.toNum(input.amount);
      const pr = calc.toNum(input.rate);
      if (pa === null || Number.isNaN(pa) || pa < 0) errors.amount = 'ポイント数を入力してください';
      if (mode === 'rate' && (pr === null || Number.isNaN(pr) || pr <= 0 || pr > 100)) {
        errors.rate = '還元率(%)を入力してください';
      }
      points = { mode: mode, rate: mode === 'rate' ? pr : null, amount: pa };
    } else {
      errors.mode = '入力方法を選んでください';
    }

    if (Object.keys(errors).length) return { record: null, errors };
    return { record: Object.assign({}, record, { points }), errors };
  }

  // 還元率から、補填するポイント数の目安を計算する(入力フォームと同じ基準)
  function suggestPoints(record, ratePercent) {
    const pr = calc.toNum(ratePercent);
    if (pr === null || Number.isNaN(pr)) return null;
    return calc.calcPoints(record.amount, pr);
  }

  return { pendingRecords, resolvePoints, suggestPoints };
}));
