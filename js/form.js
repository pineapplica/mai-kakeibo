/*
 * 入力フォームの画面ロジック
 * 表示の切り替え・自動計算・入力チェックの呼び出しを担当する。
 * (記録の保存はまだ行わず、プレビュー表示だけを行う)
 */
(function () {
  'use strict';

  const K = window.Kakeibo;
  const $ = (id) => document.getElementById(id);
  const form = $('entry-form');

  const ctx = { cards: K.SAMPLE_CARDS, icCards: K.SAMPLE_IC_CARDS };
  const tagSuggestions = K.SAMPLE_TAGS.slice();

  const state = {
    tags: [],
    // 自動計算の値を手入力で上書きしているか(空欄にすると自動計算に戻る)
    manual: { tax: false, points: false, discount: false, fee: false },
    lastSubId: null,
  };

  // ---------- 小さな道具 ----------
  function radioValue(name) {
    const el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }
  function setRadio(name, value) {
    form.querySelectorAll('input[name="' + name + '"]').forEach((el) => { el.checked = el.value === value; });
  }
  function show(el, visible) { el.hidden = !visible; }
  function todayLocal() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // 選択肢が変わったときだけ作り直す(選択中の値は、残っていれば維持する)
  function fillSelect(sel, items, placeholder) {
    const key = items.map((i) => i.value).join('|') + '#' + placeholder;
    if (sel.dataset.key === key) return;
    const prev = sel.value;
    sel.innerHTML = '';
    if (placeholder !== null) {
      const o = document.createElement('option');
      o.value = ''; o.textContent = placeholder;
      sel.appendChild(o);
    }
    items.forEach((i) => {
      const o = document.createElement('option');
      o.value = i.value; o.textContent = i.label;
      sel.appendChild(o);
    });
    sel.dataset.key = key;
    if (items.some((i) => i.value === prev)) sel.value = prev;
    else sel.value = placeholder !== null ? '' : (items[0] ? items[0].value : '');
  }

  function setAuto(input, key, value) {
    if (state.manual[key]) return;
    input.value = value === null || value === undefined || value === '' ? '' : String(value);
  }

  // ---------- フォーム → 入力値 ----------
  function readInput() {
    const pointsSome = radioValue('pointsPresence') === 'some';
    const discountSome = radioValue('discountPresence') === 'some';
    return {
      date: $('f-date').value,
      type: radioValue('type'),
      currency: radioValue('currency'),
      amount: $('f-amount').value,
      taxRate: $('f-tax-rate').value,
      taxAmount: $('f-tax-amount').value,
      categoryId: $('f-category').value,
      subCategoryId: $('f-sub').value,
      medium: radioValue('medium'),
      paymentType: $('f-pay-type').value,
      paymentDetail: $('f-pay-detail').value,
      chargedCard: $('f-charged-card').value,
      fee: $('f-fee').value,
      pointsMode: pointsSome ? radioValue('pointsMode') : 'none',
      pointsRate: $('f-points-rate').value,
      pointsAmount: $('f-points-amount').value,
      discountMode: discountSome ? radioValue('discountMode') : 'none',
      discountRate: $('f-discount-rate').value,
      discountAmount: $('f-discount-amount').value,
      store: $('f-store').value,
      tags: state.tags.slice(),
      isFixedCost: $('f-fixed').checked,
      memo: $('f-memo').value,
    };
  }

  // ---------- 表示の更新 ----------
  function refresh() {
    const type = radioValue('type');
    const currency = radioValue('currency');
    const isExpense = type === 'expense';
    const amount = K.toNum($('f-amount').value);
    const amountValid = amount !== null && !Number.isNaN(amount) && amount > 0;

    // 分類
    const cats = isExpense ? K.EXPENSE_CATEGORIES : K.INCOME_CATEGORIES;
    fillSelect($('f-category'), cats.map((c) => ({ value: c.id, label: c.name })), '選択してください');
    const category = K.findById(cats, $('f-category').value);
    show($('field-sub'), isExpense);
    fillSelect($('f-sub'),
      (category ? category.subs : []).map((s) => ({ value: s.id, label: s.name })),
      category ? '選択してください' : '先に大分類を選んでください');
    const sub = category ? K.findById(category.subs, $('f-sub').value) : null;
    show($('field-medium'), !!(sub && sub.needsFormat));
    const isIcCharge = !!(isExpense && sub && sub.isIcCharge);

    // 消費税(支出で、通貨が日本円のときだけ)
    const taxApplies = isExpense && currency === 'JPY';
    show($('sec-tax'), taxApplies);
    const subId = sub ? sub.id : null;
    if (subId !== state.lastSubId) {
      // ICチャージは不課税。小分類が変わったときだけ初期値を切り替える
      if (isIcCharge) { $('f-tax-rate').value = '0'; state.manual.tax = false; }
      else if (state.lastSubId === 'transport-ic-charge' && $('f-tax-rate').value === '0') {
        $('f-tax-rate').value = '10'; state.manual.tax = false;
      }
      state.lastSubId = subId;
    }
    const rate = K.toNum($('f-tax-rate').value);
    setAuto($('f-tax-amount'), 'tax',
      taxApplies && amountValid && rate !== null ? K.calcTaxIncluded(amount, rate) : '');

    // 支払(収入のときは「受取」)
    $('pay-heading').textContent = isExpense ? '支払' : '受取';
    $('pay-type-label').textContent = isExpense ? '支払方法' : '受取方法';
    const payTypes = K.PAYMENT_TYPES.filter((p) =>
      !(isIcCharge && K.IC_CHARGE_EXCLUDED_PAYMENT_TYPES.indexOf(p.id) !== -1));
    fillSelect($('f-pay-type'), payTypes.map((p) => ({ value: p.id, label: p.name })), '選択してください');
    const payType = K.findById(K.PAYMENT_TYPES, $('f-pay-type').value);

    let detailItems = [];
    let detailLabel = '明細';
    if (payType && payType.details === 'cards') {
      detailItems = ctx.cards.map((c) => ({ value: c.id, label: c.name })); detailLabel = 'カード';
    } else if (payType && payType.details === 'icCards') {
      detailItems = ctx.icCards.map((c) => ({ value: c.id, label: c.name })); detailLabel = 'ICカード';
    } else if (payType && payType.details === 'list') {
      detailItems = payType.items.map((n) => ({ value: n, label: n })); detailLabel = 'サービス';
    }
    show($('field-pay-detail'), detailItems.length > 0);
    $('pay-detail-label').textContent = detailLabel;
    fillSelect($('f-pay-detail'), detailItems, '選択してください');
    if (detailItems.length === 1 && !$('f-pay-detail').value) $('f-pay-detail').value = detailItems[0].value;

    // ICチャージ: チャージしたICカード
    show($('field-charged-card'), isIcCharge);
    fillSelect($('f-charged-card'),
      ctx.icCards.map((c) => ({ value: c.id, label: c.name })), '選択してください');

    // 海外手数料(カードの設定に応じて)
    const card = payType && payType.id === 'credit' ? K.findById(ctx.cards, $('f-pay-detail').value) : null;
    const feeApplies = isExpense && !!card && K.shouldApplyFee(card, currency);
    show($('field-fee'), feeApplies);
    if (feeApplies) {
      $('fee-hint').textContent = '(' + card.foreignFeeRate + '% で自動計算・修正できます)';
      setAuto($('f-fee'), 'fee', amountValid ? K.calcFee(amount, card.foreignFeeRate) : '');
    } else {
      $('f-fee').value = ''; state.manual.fee = false;
    }

    // ポイント・割引(支出のみ)
    show($('sec-benefit'), isExpense);
    const pointsSome = radioValue('pointsPresence') === 'some';
    const pMode = radioValue('pointsMode');
    show($('points-detail'), pointsSome);
    show($('field-points-rate'), pointsSome && pMode === 'rate');
    show($('field-points-amount'), pointsSome && pMode !== 'later');
    if (pointsSome && pMode === 'rate') {
      $('points-hint').textContent = '(還元率から自動計算・修正できます)';
      const pr = K.toNum($('f-points-rate').value);
      setAuto($('f-points-amount'), 'points',
        amountValid && pr !== null && !Number.isNaN(pr) ? K.calcPoints(amount, pr) : '');
    } else {
      $('points-hint').textContent = '';
    }

    const discountSome = radioValue('discountPresence') === 'some';
    const dMode = radioValue('discountMode');
    show($('discount-detail'), discountSome);
    show($('field-discount-rate'), discountSome && dMode === 'rate');
    if (discountSome && dMode === 'rate') {
      $('discount-hint').textContent = '(割引率から自動計算・修正できます)';
      const dr = K.toNum($('f-discount-rate').value);
      setAuto($('f-discount-amount'), 'discount',
        amountValid && dr !== null && !Number.isNaN(dr) ? K.calcDiscount(amount, dr) : '');
    } else {
      $('discount-hint').textContent = '';
    }

    // 固定費(支出のみ)
    show($('field-fixed'), isExpense);
  }

  // ---------- タグ ----------
  function renderTags() {
    const ul = $('tag-list');
    ul.innerHTML = '';
    state.tags.forEach((t) => {
      const li = document.createElement('li');
      const span = document.createElement('span');
      span.textContent = t;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', t + ' を外す');
      btn.textContent = '×';
      btn.addEventListener('click', () => {
        state.tags = state.tags.filter((x) => x !== t);
        renderTags();
      });
      li.appendChild(span); li.appendChild(btn);
      ul.appendChild(li);
    });
    const dl = $('tag-suggestions');
    dl.innerHTML = '';
    tagSuggestions.filter((t) => state.tags.indexOf(t) === -1).forEach((t) => {
      const o = document.createElement('option'); o.value = t; dl.appendChild(o);
    });
  }
  function addTagsFromText(text) {
    String(text).split(/[,，、]/).forEach((raw) => {
      const t = raw.trim();
      if (t && state.tags.indexOf(t) === -1) state.tags.push(t);
    });
    renderTags();
  }
  function commitTagInput() {
    const input = $('f-tag-input');
    if (input.value.trim()) addTagsFromText(input.value);
    input.value = '';
  }

  // ---------- エラー表示 ----------
  function clearErrors() {
    form.querySelectorAll('.error[data-error-for]').forEach((e) => { e.hidden = true; e.textContent = ''; });
    form.querySelectorAll('.field.invalid').forEach((f) => f.classList.remove('invalid'));
    $('form-error').hidden = true;
  }
  function showErrors(errors) {
    let first = null;
    Object.keys(errors).forEach((key) => {
      const el = form.querySelector('.error[data-error-for="' + key + '"]');
      if (!el || (el.parentElement && el.parentElement.closest('[hidden]'))) return;
      el.textContent = errors[key];
      el.hidden = false;
      const field = el.closest('.field');
      if (field) { field.classList.add('invalid'); if (!first) first = field; }
    });
    const msg = $('form-error');
    msg.textContent = '入力内容を確認してください(' + Object.keys(errors).length + ' 件)';
    msg.hidden = false;
    if (first) {
      first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const focusable = first.querySelector('input, select, textarea');
      if (focusable) focusable.focus({ preventScroll: true });
    }
  }

  // ---------- イベント ----------
  function onChange(e) {
    const t = e.target;
    // 手入力の判定は、ユーザーが実際に入力したとき(input)だけ行う。
    // 自動計算で入った値が、入力欄を離れたときの change で「手入力」と誤判定されるのを防ぐ。
    if (e.type === 'input') {
      if (t.id === 'f-tax-amount') state.manual.tax = t.value.trim() !== '';
      if (t.id === 'f-points-amount') state.manual.points = t.value.trim() !== '';
      if (t.id === 'f-discount-amount') state.manual.discount = t.value.trim() !== '';
      if (t.id === 'f-fee') state.manual.fee = t.value.trim() !== '';
    }
    if (t.name === 'pointsMode' || t.name === 'pointsPresence') state.manual.points = false;
    if (t.name === 'discountMode' || t.name === 'discountPresence') state.manual.discount = false;
    if (t.id === 'f-pay-detail' || t.id === 'f-pay-type') state.manual.fee = false;
    if (t.id === 'f-tax-rate') state.manual.tax = false;
    refresh();
  }
  form.addEventListener('input', onChange);
  form.addEventListener('change', onChange);

  $('f-tag-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commitTagInput(); }
  });
  $('f-tag-input').addEventListener('change', () => {
    // datalist から候補を選んだときはそのまま追加する
    if (tagSuggestions.indexOf($('f-tag-input').value) !== -1) commitTagInput();
  });
  $('btn-add-tag').addEventListener('click', commitTagInput);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    commitTagInput();
    clearErrors();
    const { record, errors } = K.buildRecord(readInput(), ctx);
    if (Object.keys(errors).length > 0) {
      showErrors(errors);
      return;
    }
    record.tags.forEach((t) => { if (tagSuggestions.indexOf(t) === -1) tagSuggestions.push(t); });
    renderTags();
    $('preview-json').textContent = JSON.stringify(record, null, 2);
    show($('preview'), true);
    $('preview').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function resetForm() {
    form.reset();
    state.tags = [];
    state.manual = { tax: false, points: false, discount: false, fee: false };
    state.lastSubId = null;
    $('f-date').value = todayLocal();
    $('f-tax-rate').value = '10';
    clearErrors();
    show($('preview'), false);
    renderTags();
    refresh();
  }
  $('btn-reset').addEventListener('click', resetForm);

  // ---------- 初期化 ----------
  fillSelect($('f-tax-rate'),
    K.TAX_RATES.map((t) => ({ value: String(t.value), label: t.label })), null);
  resetForm();
}());
