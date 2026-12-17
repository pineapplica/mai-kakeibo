/*
 * フォームの入力値 → 記録データへの変換と入力チェック(画面に依存しない)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data'), require('./calc'));
  } else {
    root.Kakeibo = root.Kakeibo || {};
    Object.assign(root.Kakeibo, factory(root.Kakeibo, root.Kakeibo));
  }
}(typeof self !== 'undefined' ? self : this, function (data, calc) {
  'use strict';

  const { toNum, shouldApplyFee } = calc;

  function isValidDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function uniqueTags(tags) {
    const out = [];
    (tags || []).forEach((t) => {
      const s = String(t).trim();
      if (s && out.indexOf(s) === -1) out.push(s);
    });
    return out;
  }

  /*
   * input: フォームから集めた文字列・真偽値(下の項目)
   * ctx:   { cards, icCards }  カード設定の一覧
   * 戻り値: { record, errors }  errors が空なら record をそのまま使える
   */
  function buildRecord(input, ctx) {
    const errors = {};
    const cards = (ctx && ctx.cards) || [];
    const icCards = (ctx && ctx.icCards) || [];
    const isExpense = input.type === 'expense';
    const isIncome = input.type === 'income';
    if (!isExpense && !isIncome) errors.type = '収支区分を選んでください';

    // 日付
    if (!isValidDate(input.date)) errors.date = '日付を入力してください';

    // 通貨・金額
    const currency = input.currency;
    if (!data.CURRENCIES.some((c) => c.code === currency)) errors.currency = '通貨を選んでください';
    const amount = toNum(input.amount);
    if (amount === null || Number.isNaN(amount) || amount <= 0) {
      errors.amount = '金額を入力してください(0より大きい数)';
    }
    const amountOk = !errors.amount;

    // 分類
    const categories = isIncome ? data.INCOME_CATEGORIES : data.EXPENSE_CATEGORIES;
    const category = data.findById(categories, input.categoryId);
    if (!category) errors.categoryId = '分類を選んでください';
    let subCategory = null;
    if (category && category.subs.length > 0) {
      subCategory = data.findById(category.subs, input.subCategoryId);
      if (!subCategory) errors.subCategoryId = '小分類を選んでください';
    }
    const isIcCharge = !!(subCategory && subCategory.isIcCharge);

    // 形式(漫画・書籍は紙/電子が必須)
    let medium = null;
    if (subCategory && subCategory.needsFormat) {
      if (input.medium === 'paper' || input.medium === 'digital') medium = input.medium;
      else errors.medium = '紙か電子かを選んでください';
    }

    // 支払方法
    const payType = data.findById(data.PAYMENT_TYPES, input.paymentType);
    let paymentDetail = null;
    let selectedCard = null;
    if (!payType) {
      errors.paymentType = (isIncome ? '受取方法' : '支払方法') + 'を選んでください';
    } else {
      if (payType.details === 'cards') {
        selectedCard = data.findById(cards, input.paymentDetail);
        if (!selectedCard) errors.paymentDetail = 'カードを選んでください';
        else paymentDetail = selectedCard.id;
      } else if (payType.details === 'icCards') {
        const ic = data.findById(icCards, input.paymentDetail);
        if (!ic) errors.paymentDetail = 'ICカードを選んでください';
        else paymentDetail = ic.id;
      } else if (payType.details === 'list') {
        if (payType.items.indexOf(input.paymentDetail) === -1) errors.paymentDetail = '明細を選んでください';
        else paymentDetail = input.paymentDetail;
      }
    }

    // ICチャージ: 支払元と、チャージしたカードの両方が必要
    let chargedCard = null;
    if (isExpense && isIcCharge) {
      if (payType && data.IC_CHARGE_EXCLUDED_PAYMENT_TYPES.indexOf(payType.id) !== -1) {
        errors.paymentType = 'ICチャージの支払元には、この支払方法は選べません';
      }
      const ic = data.findById(icCards, input.chargedCard);
      if (!ic) errors.chargedCard = 'チャージしたICカードを選んでください';
      else chargedCard = ic.id;
    }

    // 消費税(支出で、通貨が日本円のときだけ)
    let taxRate = null;
    let taxAmount = null;
    if (isExpense && currency === 'JPY') {
      const r = toNum(input.taxRate);
      if (r === null || !data.TAX_RATES.some((t) => t.value === r)) {
        errors.taxRate = '税率を選んでください';
      } else {
        taxRate = r;
      }
      const t = toNum(input.taxAmount);
      if (t === null || Number.isNaN(t) || t < 0 || (amountOk && t > amount)) {
        errors.taxAmount = '消費税額を入力してください(金額以下の数)';
      } else {
        taxAmount = t;
      }
    }

    // ポイント還元・割引・手数料(支出のみ)
    let points = null;
    let discount = null;
    let fee = null;
    if (isExpense) {
      const pMode = input.pointsMode || 'none';
      if (['none', 'amount', 'rate', 'later'].indexOf(pMode) === -1) {
        errors.pointsMode = 'ポイント還元の入力方法を選んでください';
      } else if (pMode === 'none' || pMode === 'later') {
        points = { mode: pMode, rate: null, amount: null };
      } else {
        const pa = toNum(input.pointsAmount);
        const pr = toNum(input.pointsRate);
        if (pa === null || Number.isNaN(pa) || pa < 0) errors.pointsAmount = 'ポイント数を入力してください';
        if (pMode === 'rate' && (pr === null || Number.isNaN(pr) || pr <= 0 || pr > 100)) {
          errors.pointsRate = '還元率(%)を入力してください';
        }
        points = { mode: pMode, rate: pMode === 'rate' ? pr : null, amount: pa };
      }

      const dMode = input.discountMode || 'none';
      if (['none', 'amount', 'rate'].indexOf(dMode) === -1) {
        errors.discountMode = '割引の入力方法を選んでください';
      } else if (dMode === 'none') {
        discount = { mode: 'none', rate: null, amount: null };
      } else {
        const da = toNum(input.discountAmount);
        const dr = toNum(input.discountRate);
        if (da === null || Number.isNaN(da) || da < 0) errors.discountAmount = '割引額を入力してください';
        if (dMode === 'rate' && (dr === null || Number.isNaN(dr) || dr <= 0 || dr > 100)) {
          errors.discountRate = '割引率(%)を入力してください';
        }
        discount = { mode: dMode, rate: dMode === 'rate' ? dr : null, amount: da };
      }

      if (selectedCard && shouldApplyFee(selectedCard, currency)) {
        const f = toNum(input.fee);
        if (f !== null && (Number.isNaN(f) || f < 0)) errors.fee = '手数料は0以上の数で入力してください';
        else fee = f;
      }
    }

    const record = {
      date: input.date,
      type: input.type,
      currency,
      amount,
      taxRate,
      taxAmount,
      categoryId: category ? category.id : null,
      subCategoryId: subCategory ? subCategory.id : null,
      medium,
      paymentType: payType ? payType.id : null,
      paymentDetail,
      chargedCard,
      points,
      discount,
      fee,
      store: String(input.store || '').trim(),
      tags: uniqueTags(input.tags),
      isFixedCost: isExpense ? !!input.isFixedCost : false,
      memo: String(input.memo || '').trim(),
    };
    return { record, errors };
  }

  return { buildRecord, isValidDate };
}));
