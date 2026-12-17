/* 一覧画面の表示(サンプルデータを読み込んで表示するだけ。保存・編集・削除は未実装) */
(function () {
  'use strict';
  const K = window.Kakeibo;
  const ctx = { cards: K.SAMPLE_CARDS, icCards: K.SAMPLE_IC_CARDS };
  const records = K.SAMPLE_RECORDS;
  const $ = (id) => document.getElementById(id);

  const state = { currency: 'JPY', month: null, open: {} };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function months() {
    const ms = K.monthsOf(records.filter((r) => r.currency === state.currency));
    return ms;
  }

  function detailRows(r) {
    const rows = [];
    const money = (v) => K.formatMoney(v, r.currency);
    rows.push(['支払方法', K.paymentLabel(r, ctx)]);
    if (r.type === 'expense') {
      if (r.discount && r.discount.mode !== 'none') {
        rows.push(['原価', money(r.amount)]);
        rows.push(['割引', '-' + money(r.discount.amount) +
          (r.discount.mode === 'rate' ? '(' + r.discount.rate + '%)' : '')]);
      }
      if (r.taxAmount != null) rows.push(['消費税', money(r.taxAmount) + '(' + r.taxRate + '%)']);
      if (r.points && r.points.mode !== 'none') {
        rows.push(['ポイント還元', K.hasPendingPoints(r) ? 'あとで計算(未入力)' : '+' + r.points.amount + ' pt']);
      }
      if (r.fee) rows.push(['海外手数料', money(r.fee)]);
    }
    if (r.chargedCard) {
      const c = K.SAMPLE_IC_CARDS.find((x) => x.id === r.chargedCard);
      rows.push(['チャージしたIC', c ? c.name : '']);
    }
    if (r.medium) rows.push(['形式', r.medium === 'paper' ? '紙' : '電子']);
    if (r.memo) rows.push(['メモ', r.memo]);
    return rows;
  }

  function renderItem(r) {
    const li = el('li', 'rec');
    const btn = el('button', 'rec-main');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', state.open[r.id] ? 'true' : 'false');

    const left = el('div', 'rec-left');
    left.appendChild(el('div', 'rec-cat', K.categoryLabel(r)));
    const sub = [r.store, K.paymentLabel(r, ctx)].filter(Boolean).join(' / ');
    if (sub) left.appendChild(el('div', 'rec-sub', sub));

    const badges = el('div', 'rec-badges');
    if (r.isFixedCost) badges.appendChild(el('span', 'badge', '固定費'));
    if (K.hasPendingPoints(r)) badges.appendChild(el('span', 'badge badge-warn', 'ポイント未入力'));
    (r.tags || []).forEach((t) => badges.appendChild(el('span', 'badge', '#' + t)));
    if (badges.childNodes.length) left.appendChild(badges);

    const net = K.netAmount(r);
    const amt = el('div', 'rec-amount ' + (r.type === 'income' ? 'is-income' : ''),
      (r.type === 'income' ? '+' : '') + K.formatMoney(net, r.currency));

    btn.appendChild(left);
    btn.appendChild(amt);
    btn.addEventListener('click', () => {
      state.open[r.id] = !state.open[r.id];
      render();
    });
    li.appendChild(btn);

    if (state.open[r.id]) {
      const dl = el('dl', 'rec-detail');
      detailRows(r).forEach((row) => {
        dl.appendChild(el('dt', null, row[0]));
        dl.appendChild(el('dd', null, row[1]));
      });
      li.appendChild(dl);
    }
    return li;
  }

  function render() {
    const ms = months();
    if (!state.month || ms.indexOf(state.month) === -1) state.month = ms[0] || null;

    $('month-label').textContent = state.month ? K.formatMonthLabel(state.month) : '記録なし';
    const idx = ms.indexOf(state.month);
    $('month-prev').disabled = idx === -1 || idx >= ms.length - 1; // より古い月
    $('month-next').disabled = idx <= 0;                           // より新しい月

    const list = $('rec-groups');
    list.textContent = '';
    if (!state.month) {
      $('summary').hidden = true;
      list.appendChild(el('p', 'hint-block', 'この通貨の記録はまだありません。'));
      return;
    }

    const recs = K.filterRecords(records, { currency: state.currency, month: state.month });
    const sum = K.summarize(recs);
    $('summary').hidden = false;
    $('sum-expense').textContent = K.formatMoney(sum.expense, state.currency);
    $('sum-income').textContent = K.formatMoney(sum.income, state.currency);

    K.groupByDate(recs).forEach((g) => {
      const sec = el('section', 'day');
      sec.appendChild(el('h2', 'day-title', K.formatDateLabel(g.date)));
      const ul = el('ul', 'rec-list');
      g.records.forEach((r) => ul.appendChild(renderItem(r)));
      sec.appendChild(ul);
      list.appendChild(sec);
    });
  }

  document.querySelectorAll('input[name="currency"]').forEach((i) => {
    i.addEventListener('change', () => { state.currency = i.value; state.month = null; render(); });
  });
  $('month-prev').addEventListener('click', () => {
    const ms = months(); const i = ms.indexOf(state.month);
    if (i < ms.length - 1) { state.month = ms[i + 1]; render(); }
  });
  $('month-next').addEventListener('click', () => {
    const ms = months(); const i = ms.indexOf(state.month);
    if (i > 0) { state.month = ms[i - 1]; render(); }
  });

  render();
}());
