/* 統計画面の表示(サンプルデータを集計して表示するだけ) */
(function () {
  'use strict';
  const K = window.Kakeibo;
  const records = K.SAMPLE_RECORDS;
  const $ = (id) => document.getElementById(id);
  const state = { currency: 'JPY', from: null, to: null, open: {} };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // この通貨の記録がある月(古い順)
  function months() {
    return K.monthsOf(records.filter((r) => r.currency === state.currency)).slice().reverse();
  }

  function fillSelect(sel, ms, value) {
    sel.textContent = '';
    ms.forEach((m) => {
      const o = el('option', null, K.formatMonthLabel(m));
      o.value = m;
      sel.appendChild(o);
    });
    sel.value = value;
  }

  function syncRange() {
    const ms = months();
    if (!ms.length) { state.from = state.to = null; return; }
    // 通貨を切り替えたとき・初回は、最新の月を選ぶ
    if (!state.from || ms.indexOf(state.from) === -1) state.from = ms[ms.length - 1];
    if (!state.to || ms.indexOf(state.to) === -1) state.to = ms[ms.length - 1];
    if (state.from > state.to) state.to = state.from;
    fillSelect($('range-from'), ms, state.from);
    fillSelect($('range-to'), ms, state.to);
  }

  function renderBars(st) {
    const ul = $('bars');
    ul.textContent = '';
    const max = Math.max.apply(null, st.categories.map((c) => c.amount).concat([0]));
    const money = (v) => K.formatMoney(v, state.currency);

    st.categories.forEach((c) => {
      const li = el('li', 'bar-item');
      const btn = el('button', 'bar-main');
      btn.type = 'button';
      btn.setAttribute('aria-expanded', state.open[c.id] ? 'true' : 'false');

      const head = el('div', 'bar-head');
      head.appendChild(el('span', 'bar-name', c.name));
      const val = el('span', 'bar-val' + (c.amount < 0 ? ' is-neg' : ''),
        money(c.amount) + (c.share != null ? '  ' + (c.share * 100).toFixed(1) + '%' : ''));
      head.appendChild(val);
      btn.appendChild(head);

      const track = el('div', 'bar-track');
      const fill = el('div', 'bar-fill');
      fill.style.width = (max > 0 && c.amount > 0 ? (c.amount / max) * 100 : 0) + '%';
      track.appendChild(fill);
      btn.appendChild(track);

      btn.addEventListener('click', () => { state.open[c.id] = !state.open[c.id]; render(); });
      li.appendChild(btn);

      if (state.open[c.id]) {
        const sub = el('ul', 'sub-list');
        c.subs.forEach((s) => {
          const row = el('li', 'sub-row');
          row.appendChild(el('span', null, s.name));
          row.appendChild(el('span', null, money(s.amount)));
          sub.appendChild(row);
        });
        if (c.correction) {
          const row = el('li', 'sub-row sub-correction');
          row.appendChild(el('span', null, '交通系ICで支払った消費の分(補正)'));
          row.appendChild(el('span', null, money(c.correction)));
          sub.appendChild(row);
        }
        li.appendChild(sub);
      }
      ul.appendChild(li);
    });

    const note = $('ic-note');
    if (st.icCorrection) {
      note.hidden = false;
      note.textContent = '交通費は、ICチャージの合計から交通系ICで支払った消費の合計(' +
        money(-st.icCorrection) + ')を引いた金額です。マイナスになるときは、期間を広げて見てください。';
    } else {
      note.hidden = true;
    }
  }

  function render() {
    syncRange();
    const has = !!state.from;
    $('empty').hidden = has;
    $('stats-body').hidden = !has;
    if (!has) return;

    const st = K.computeStats(records, { currency: state.currency, from: state.from, to: state.to });
    const money = (v) => K.formatMoney(v, state.currency);
    $('st-expense').textContent = money(st.expenseTotal);
    $('st-income').textContent = money(st.incomeTotal);
    $('st-balance').textContent = money(st.balance);
    $('st-fixed').textContent = money(st.fixedTotal);
    $('st-fee').textContent = money(st.feeTotal);
    renderBars(st);
  }

  document.querySelectorAll('input[name="currency"]').forEach((i) => {
    i.addEventListener('change', () => { state.currency = i.value; state.from = state.to = null; render(); });
  });
  $('range-from').addEventListener('change', (e) => {
    state.from = e.target.value;
    if (state.to < state.from) state.to = state.from;
    render();
  });
  $('range-to').addEventListener('change', (e) => {
    state.to = e.target.value;
    if (state.from > state.to) state.from = state.to;
    render();
  });

  render();
}());
