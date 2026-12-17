/* 待補ポイント画面(サンプルデータの写しを画面上で更新するだけ。保存はしない) */
(function () {
  'use strict';
  const K = window.Kakeibo;
  const ctx = { cards: K.SAMPLE_CARDS, icCards: K.SAMPLE_IC_CARDS };
  const $ = (id) => document.getElementById(id);

  // 元データを壊さないよう写しを使う(再読み込みで元に戻る)
  const working = K.SAMPLE_RECORDS.map((r) => Object.assign({}, r));
  const state = { openId: null };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function dateLabel(date) {
    return date.slice(0, 4) + '年' + K.formatDateLabel(date);
  }

  function buildForm(r) {
    const form = el('form', 'pending-form');
    form.noValidate = true;
    const uid = 'p-' + r.id;
    const manual = { points: false };

    // 入力方法
    const modeBox = el('div', 'field');
    modeBox.appendChild(el('span', 'label', '入力方法'));
    const seg = el('div', 'segmented');
    [['amount', 'ポイント数で入力'], ['rate', '還元率で計算']].forEach((m, i) => {
      const lab = document.createElement('label');
      const inp = document.createElement('input');
      inp.type = 'radio'; inp.name = uid + '-mode'; inp.value = m[0];
      if (i === 0) inp.checked = true;
      lab.appendChild(inp);
      lab.appendChild(el('span', null, m[1]));
      seg.appendChild(lab);
    });
    modeBox.appendChild(seg);
    form.appendChild(modeBox);

    // 還元率
    const rateField = el('div', 'field');
    rateField.hidden = true;
    const rateLabel = el('label', null, '還元率');
    rateLabel.appendChild(el('span', 'hint', '(%)'));
    rateLabel.htmlFor = uid + '-rate';
    const rate = document.createElement('input');
    rate.type = 'text'; rate.id = uid + '-rate'; rate.inputMode = 'decimal';
    rateField.appendChild(rateLabel); rateField.appendChild(rate);
    const rateErr = el('p', 'error'); rateErr.hidden = true;
    rateField.appendChild(rateErr);
    form.appendChild(rateField);

    // ポイント数
    const ptField = el('div', 'field');
    const ptLabel = el('label', null, 'ポイント数');
    const ptHint = el('span', 'hint', '');
    ptLabel.appendChild(ptHint);
    ptLabel.htmlFor = uid + '-points';
    const pts = document.createElement('input');
    pts.type = 'text'; pts.id = uid + '-points'; pts.inputMode = 'numeric';
    ptField.appendChild(ptLabel); ptField.appendChild(pts);
    const ptErr = el('p', 'error'); ptErr.hidden = true;
    ptField.appendChild(ptErr);
    form.appendChild(ptField);

    const modeOf = () => form.querySelector('input[type=radio]:checked').value;

    function syncMode() {
      const isRate = modeOf() === 'rate';
      rateField.hidden = !isRate;
      ptHint.textContent = isRate ? '(還元率から自動計算・修正できます。空にすると自動計算に戻ります)' : '';
      if (isRate) autoCalc();
    }
    function autoCalc() {
      if (manual.points || modeOf() !== 'rate') return;
      const v = K.suggestPoints(r, rate.value);
      pts.value = v == null ? '' : String(v);
    }

    form.addEventListener('change', (e) => { if (e.target.type === 'radio') syncMode(); });
    rate.addEventListener('input', autoCalc);
    pts.addEventListener('input', () => { manual.points = pts.value.trim() !== ''; });

    // ボタン
    const actions = el('div', 'actions');
    const ok = el('button', 'btn-main', '補填する');
    ok.type = 'submit';
    const none = el('button', 'btn-sub', 'ポイントなし');
    none.type = 'button';
    actions.appendChild(ok); actions.appendChild(none);
    form.appendChild(actions);

    function commit(result, message) {
      const i = working.findIndex((x) => x.id === r.id);
      working[i] = result.record;
      state.openId = null;
      const msg = $('done-msg');
      msg.hidden = false;
      msg.textContent = message;
      render();
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      rateErr.hidden = ptErr.hidden = true;
      const mode = modeOf();
      const out = K.resolvePoints(r, { mode, amount: pts.value, rate: rate.value });
      if (out.errors.rate) { rateErr.textContent = out.errors.rate; rateErr.hidden = false; }
      if (out.errors.amount) { ptErr.textContent = out.errors.amount; ptErr.hidden = false; }
      if (out.record) {
        commit(out, dateLabel(r.date) + ' の記録に ' + out.record.points.amount + ' pt を補填しました。');
      }
    });
    none.addEventListener('click', () => {
      commit(K.resolvePoints(r, { mode: 'none' }),
        dateLabel(r.date) + ' の記録を「ポイントなし」にしました。');
    });

    return form;
  }

  function renderItem(r) {
    const li = el('li', 'pending-item');
    const btn = el('button', 'rec-main');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', state.openId === r.id ? 'true' : 'false');

    const left = el('div', 'rec-left');
    left.appendChild(el('div', 'rec-cat', dateLabel(r.date)));
    left.appendChild(el('div', null, K.categoryLabel(r)));
    const sub = [r.store, K.paymentLabel(r, ctx)].filter(Boolean).join(' / ');
    if (sub) left.appendChild(el('div', 'rec-sub', sub));

    btn.appendChild(left);
    btn.appendChild(el('div', 'rec-amount', K.formatMoney(r.amount, r.currency)));
    btn.addEventListener('click', () => {
      state.openId = state.openId === r.id ? null : r.id;
      $('done-msg').hidden = true;
      render();
    });
    li.appendChild(btn);

    if (state.openId === r.id) li.appendChild(buildForm(r));
    return li;
  }

  function render() {
    const list = K.pendingRecords(working);
    $('count').textContent = 'ポイント未入力 ' + list.length + ' 件';
    $('empty').hidden = list.length !== 0;
    const ul = $('pending-list');
    ul.textContent = '';
    list.forEach((r) => ul.appendChild(renderItem(r)));
  }

  render();
}());
