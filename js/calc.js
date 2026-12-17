/*
 * 計算用の関数(画面に依存しない)
 * 自動計算の結果はあくまで目安で、画面上では手入力で上書きできます。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Kakeibo = root.Kakeibo || {};
    Object.assign(root.Kakeibo, factory());
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 全角数字・全角カンマ・全角ピリオドを半角にして数値に変換する。空欄は null、不正は NaN。
  function toNum(value) {
    if (value === null || value === undefined) return null;
    const s = String(value)
      .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/[,，、\s]/g, '')
      .replace(/[．。]/g, '.')
      .trim();
    if (s === '') return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  // 税込金額に含まれる消費税額(切り捨て)。例: 1,100円・10% → 100円
  function calcTaxIncluded(amount, ratePercent) {
    if (!Number.isFinite(amount) || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
    return Math.floor((amount * ratePercent) / (100 + ratePercent));
  }

  // ポイント還元数(切り捨て)
  function calcPoints(amount, ratePercent) {
    if (!Number.isFinite(amount) || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
    return Math.floor((amount * ratePercent) / 100);
  }

  // 割引額(四捨五入)。金額欄に入力した金額に対する割合として計算する。
  function calcDiscount(amount, ratePercent) {
    if (!Number.isFinite(amount) || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
    return Math.round((amount * ratePercent) / 100);
  }

  // 海外手数料の目安(四捨五入)。記録の通貨で計算する。
  function calcFee(amount, ratePercent) {
    if (!Number.isFinite(amount) || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
    return Math.round((amount * ratePercent) / 100);
  }

  // 手数料がかかるのは、カードの請求通貨と記録の通貨が違い、かつ手数料率が 0 より大きいとき
  function shouldApplyFee(card, currency) {
    if (!card) return false;
    return card.billingCurrency !== currency && card.foreignFeeRate > 0;
  }

  return { toNum, calcTaxIncluded, calcPoints, calcDiscount, calcFee, shouldApplyFee };
}));
