/* 依存パッケージなしのテスト: node tests/run.js */
const assert = require('node:assert/strict');
const calc = require('../js/calc');
const data = require('../js/data');
const { buildRecord } = require('../js/record');

let passed = 0;
function test(name, fn) {
  try { fn(); passed += 1; console.log('ok   - ' + name); }
  catch (e) { console.log('FAIL - ' + name + '\n       ' + e.message); process.exitCode = 1; }
}

// --- 計算 ---
test('toNum: 全角数字・カンマ・空欄', () => {
  assert.equal(calc.toNum('１,２３４'), 1234);
  assert.equal(calc.toNum(' 12.5 '), 12.5);
  assert.equal(calc.toNum(''), null);
  assert.ok(Number.isNaN(calc.toNum('abc')));
});
test('消費税(税込から切り捨て)', () => {
  assert.equal(calc.calcTaxIncluded(1100, 10), 100);
  assert.equal(calc.calcTaxIncluded(1000, 10), 90);
  assert.equal(calc.calcTaxIncluded(108, 8), 8);
  assert.equal(calc.calcTaxIncluded(1000, 0), 0);
});
test('ポイントは切り捨て、割引・手数料は四捨五入', () => {
  assert.equal(calc.calcPoints(999, 1), 9);
  assert.equal(calc.calcDiscount(1999, 10), 200);
  assert.equal(calc.calcFee(1000, 1.5), 15);
  assert.equal(calc.calcFee(1010, 1.5), 15);
});
test('手数料がかかる条件', () => {
  const [a, b, c] = data.SAMPLE_CARDS;
  assert.equal(calc.shouldApplyFee(a, 'JPY'), true);
  assert.equal(calc.shouldApplyFee(a, 'TWD'), false); // 請求通貨と同じ
  assert.equal(calc.shouldApplyFee(b, 'JPY'), false); // 手数料率 0
  assert.equal(calc.shouldApplyFee(c, 'JPY'), false); // 円建て
  assert.equal(calc.shouldApplyFee(null, 'JPY'), false);
});

// --- マスターデータ ---
test('全ての支出の大分類に「その他」がある', () => {
  data.EXPENSE_CATEGORIES.forEach((c) => {
    assert.ok(c.subs.some((s) => s.name === 'その他'), c.name);
  });
  assert.equal(data.EXPENSE_CATEGORIES.length, 12);
  assert.equal(data.INCOME_CATEGORIES.length, 6);
});
test('形式が必須の小分類は 漫画 と 書籍 だけ', () => {
  const names = [];
  data.EXPENSE_CATEGORIES.forEach((c) => c.subs.forEach((s) => { if (s.needsFormat) names.push(s.name); }));
  assert.deepEqual(names.sort(), ['書籍', '漫画'].sort());
});

// --- 記録の組み立て ---
const ctx = { cards: data.SAMPLE_CARDS, icCards: data.SAMPLE_IC_CARDS };
const base = () => ({
  date: '2026-12-01', type: 'expense', currency: 'JPY', amount: '1100',
  taxRate: '10', taxAmount: '100',
  categoryId: 'food', subCategoryId: 'food-grocery',
  paymentType: 'cash', paymentDetail: '',
  pointsMode: 'none', discountMode: 'none',
  store: '', tags: [], isFixedCost: false, memo: '',
});

test('正常な支出(現金・日本円)', () => {
  const { record, errors } = buildRecord(base(), ctx);
  assert.deepEqual(errors, {});
  assert.equal(record.amount, 1100);
  assert.equal(record.taxAmount, 100);
});
test('台湾ドルでは税が記録されない', () => {
  const i = base(); i.currency = 'TWD'; i.taxRate = ''; i.taxAmount = '';
  const { record, errors } = buildRecord(i, ctx);
  assert.deepEqual(errors, {});
  assert.equal(record.taxRate, null);
  assert.equal(record.taxAmount, null);
});
test('必須項目が空だとエラー', () => {
  const i = base(); i.amount = ''; i.categoryId = ''; i.paymentType = '';
  const { errors } = buildRecord(i, ctx);
  ['amount', 'categoryId', 'paymentType'].forEach((k) => assert.ok(errors[k], k));
});
test('漫画・書籍は形式が必須', () => {
  const i = base(); i.categoryId = 'hobby'; i.subCategoryId = 'hobby-manga';
  assert.ok(buildRecord(i, ctx).errors.medium);
  i.medium = 'digital';
  const r = buildRecord(i, ctx);
  assert.equal(r.errors.medium, undefined);
  assert.equal(r.record.medium, 'digital');
  const j = base(); j.categoryId = 'study'; j.subCategoryId = 'study-books';
  assert.ok(buildRecord(j, ctx).errors.medium);
});
test('クレジットカードはカード選択が必須', () => {
  const i = base(); i.paymentType = 'credit';
  assert.ok(buildRecord(i, ctx).errors.paymentDetail);
  i.paymentDetail = 'card-c';
  assert.equal(buildRecord(i, ctx).errors.paymentDetail, undefined);
});
test('手数料: 手数料ありカードを日本円で使うと記録される', () => {
  const i = base(); i.paymentType = 'credit'; i.paymentDetail = 'card-a'; i.fee = '17';
  const { record, errors } = buildRecord(i, ctx);
  assert.deepEqual(errors, {});
  assert.equal(record.fee, 17);
  const j = base(); j.paymentType = 'credit'; j.paymentDetail = 'card-c'; j.fee = '17';
  assert.equal(buildRecord(j, ctx).record.fee, null); // 円建てカードでは手数料なし
});
test('ICチャージ: 支払元とチャージ先カードが必要', () => {
  const i = base(); i.categoryId = 'transport'; i.subCategoryId = 'transport-ic-charge';
  i.taxRate = '0'; i.taxAmount = '0';
  assert.ok(buildRecord(i, ctx).errors.chargedCard);
  i.chargedCard = 'ic-a';
  assert.deepEqual(buildRecord(i, ctx).errors, {});
  i.paymentType = 'ic'; i.paymentDetail = 'ic-b';
  assert.ok(buildRecord(i, ctx).errors.paymentType); // ICでICへはチャージできない
});
test('ポイント: 率で計算/あとで計算/数で入力', () => {
  const i = base(); i.pointsMode = 'rate'; i.pointsRate = '1'; i.pointsAmount = '11';
  const r = buildRecord(i, ctx);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.record.points, { mode: 'rate', rate: 1, amount: 11 });
  i.pointsMode = 'later';
  assert.deepEqual(buildRecord(i, ctx).record.points, { mode: 'later', rate: null, amount: null });
  i.pointsMode = 'amount'; i.pointsAmount = '';
  assert.ok(buildRecord(i, ctx).errors.pointsAmount);
});
test('割引に「あとで計算」はない', () => {
  const i = base(); i.discountMode = 'later';
  assert.ok(buildRecord(i, ctx).errors.discountMode);
});
test('収入: 税・ポイント・割引・固定費は記録されない', () => {
  const i = { date: '2026-12-01', type: 'income', currency: 'JPY', amount: '100000',
    categoryId: 'income-salary', subCategoryId: '', paymentType: 'cash', tags: [],
    isFixedCost: true, pointsMode: 'amount', pointsAmount: '5' };
  const { record, errors } = buildRecord(i, ctx);
  assert.deepEqual(errors, {});
  assert.equal(record.taxRate, null);
  assert.equal(record.points, null);
  assert.equal(record.isFixedCost, false);
});
test('タグは空白除去・重複除去', () => {
  const i = base(); i.tags = [' a ', 'a', '', 'b'];
  assert.deepEqual(buildRecord(i, ctx).record.tags, ['a', 'b']);
});
test('存在しない日付はエラー', () => {
  const i = base(); i.date = '2026-02-30';
  assert.ok(buildRecord(i, ctx).errors.date);
});


// --- 記録一覧 ---
const list = require('../js/list');
global.self = global;
const sampleSrc = require('node:fs').readFileSync(__dirname + '/../js/sample-records.js', 'utf8');
new Function('self', sampleSrc)(global);
const SAMPLES = global.Kakeibo.SAMPLE_RECORDS;

test('実付額: 割引を引き、ポイントは引かない・収入はそのまま', () => {
  assert.equal(list.netAmount({ type: 'expense', amount: 20000, discount: { mode: 'rate', rate: 10, amount: 2000 }, points: { mode: 'amount', amount: 180 } }), 18000);
  assert.equal(list.netAmount({ type: 'expense', amount: 1000, discount: { mode: 'none', amount: null } }), 1000);
  assert.equal(list.netAmount({ type: 'income', amount: 500, discount: null }), 500);
});
test('月・通貨での絞り込みと日付の新しい順', () => {
  const r = list.filterRecords(SAMPLES, { currency: 'JPY', month: '2026-12' });
  assert.ok(r.length > 0);
  assert.ok(r.every((x) => x.currency === 'JPY' && x.date.startsWith('2026-12')));
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].date >= r[i].date);
});
test('月の一覧は新しい順で、通貨の違う記録は混ざらない', () => {
  assert.deepEqual(list.monthsOf(SAMPLES.filter((x) => x.currency === 'JPY')), ['2026-12', '2026-11', '2026-10']);
  assert.deepEqual(list.monthsOf(SAMPLES.filter((x) => x.currency === 'TWD')), ['2026-12', '2026-10']);
});
test('日付ごとのグループ化', () => {
  const g = list.groupByDate(list.filterRecords(SAMPLES, { currency: 'JPY', month: '2026-12' }));
  assert.equal(g[0].date, '2026-12-17');
  assert.equal(g[0].records.length, 2);
});
test('月の合計(支出は実付額、収入は別)', () => {
  const s = list.summarize(list.filterRecords(SAMPLES, { currency: 'JPY', month: '2026-12' }));
  assert.equal(s.expense, 1100 + 3000 + 18000 + 990 + 30000);
  assert.equal(s.income, 150000);
});
test('ポイント未入力の判定', () => {
  assert.equal(list.hasPendingPoints({ points: { mode: 'later', amount: null } }), true);
  assert.equal(list.hasPendingPoints({ points: { mode: 'later', amount: 10 } }), false);
  assert.equal(list.hasPendingPoints({ points: null }), false);
});
test('表示用の文字列', () => {
  assert.equal(list.formatDateLabel('2026-12-17'), '12月17日(木)');
  assert.equal(list.formatMonthLabel('2026-12'), '2026年12月');
  assert.equal(list.formatMoney(18000, 'JPY'), '¥18,000');
  assert.equal(list.formatMoney(120, 'TWD'), 'NT$120');
  assert.equal(list.categoryLabel(SAMPLES.find((x) => x.id === 's-1217-2')), '食費 > 外食');
  assert.equal(list.categoryLabel(SAMPLES.find((x) => x.id === 's-1205-1')), '給与');
});
test('サンプル記録の分類IDがすべてマスターに存在する', () => {
  SAMPLES.forEach((r) => assert.ok(!list.categoryLabel(r).includes('不明'), r.id));
});


// --- 統計 ---
const { computeStats } = require('../js/stats');
const cat = (st, id) => st.categories.find((c) => c.id === id);

test('統計: 12月(円)の支出・収入・収支・固定費', () => {
  const st = computeStats(SAMPLES, { currency: 'JPY', from: '2026-12', to: '2026-12' });
  assert.equal(st.expenseTotal, 53090);
  assert.equal(st.incomeTotal, 150000);
  assert.equal(st.balance, 150000 - 53090);
  assert.equal(st.fixedTotal, 30000);
  assert.equal(cat(st, 'leisure').amount, 18000); // 割引後の実付額
  assert.equal(st.categories[0].id, 'housing');   // 金額の大きい順
});
test('統計: ICチャージ補正で、その月の交通費が負になることがある', () => {
  const st = computeStats(SAMPLES, { currency: 'JPY', from: '2026-11', to: '2026-11' });
  assert.equal(cat(st, 'transport').amount, -540);
  assert.equal(cat(st, 'food').amount, 540);
  assert.equal(st.expenseTotal, 0);
  assert.equal(cat(st, 'transport').share, null);
});
test('統計: 複数月ではIC補正が相殺され、合計は補正の有無で変わらない', () => {
  const st = computeStats(SAMPLES, { currency: 'JPY', from: '2026-11', to: '2026-12' });
  assert.equal(cat(st, 'transport').amount, 3000 - 540);
  assert.equal(cat(st, 'food').amount, 1100 + 540);
  assert.equal(st.expenseTotal, 53090);
  assert.equal(st.icCorrection, -540);
});
test('統計: 通貨は混ざらず、手数料は分類に入れず別集計', () => {
  const st = computeStats(SAMPLES, { currency: 'TWD', from: '2026-12', to: '2026-12' });
  assert.equal(st.expenseTotal, 120);
  assert.equal(st.feeTotal, 2);
  assert.equal(st.incomeTotal, 500);
  assert.equal(st.categories.length, 1);
  assert.equal(computeStats(SAMPLES, { currency: 'JPY', from: '2026-12', to: '2026-12' }).feeTotal, 0);
});
test('統計: 小分類は金額の大きい順、占有率の合計は100%', () => {
  const st = computeStats(SAMPLES, { currency: 'JPY', from: '2026-12', to: '2026-12' });
  const total = st.categories.reduce((a, c) => a + (c.share || 0), 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
  assert.equal(cat(st, 'housing').subs[0].name, '家賃');
});
test('統計: 記録がない期間は0', () => {
  const st = computeStats(SAMPLES, { currency: 'JPY', from: '2025-01', to: '2025-01' });
  assert.equal(st.expenseTotal, 0);
  assert.equal(st.categories.length, 0);
  assert.equal(st.count, 0);
});


// --- 待補ポイント ---
const pend = require('../js/pending');

test('待補ポイント: 未入力だけを日付の古い順に抽出', () => {
  const p = pend.pendingRecords(SAMPLES);
  assert.deepEqual(p.map((r) => r.id), ['s-1008-1', 's-1012-1', 's-1020-1', 's-1217-2']);
  assert.ok(p.every((r) => r.type === 'expense' && r.points.mode === 'later' && r.points.amount == null));
});
test('待補ポイント: 入力済みや「なし」は対象外', () => {
  assert.ok(!pend.pendingRecords(SAMPLES).some((r) => r.id === 's-1215-1'));
  assert.equal(pend.pendingRecords([{ id: 'x', date: '2026-01-01', type: 'expense', points: { mode: 'none' } }]).length, 0);
});
test('待補ポイント: ポイント数で補填(元の記録は変更しない)', () => {
  const r = SAMPLES.find((x) => x.id === 's-1217-2');
  const out = pend.resolvePoints(r, { mode: 'amount', amount: '11' });
  assert.deepEqual(out.errors, {});
  assert.deepEqual(out.record.points, { mode: 'amount', rate: null, amount: 11 });
  assert.equal(r.points.mode, 'later');
  assert.equal(out.record.amount, r.amount);
});
test('待補ポイント: 還元率で補填(率も記録する)', () => {
  const r = SAMPLES.find((x) => x.id === 's-1008-1');
  assert.equal(pend.suggestPoints(r, '１'), 54);
  const out = pend.resolvePoints(r, { mode: 'rate', rate: '1', amount: pend.suggestPoints(r, '1') });
  assert.deepEqual(out.record.points, { mode: 'rate', rate: 1, amount: 54 });
});
test('待補ポイント: 「ポイントなし」で確定', () => {
  const r = SAMPLES.find((x) => x.id === 's-1020-1');
  const out = pend.resolvePoints(r, { mode: 'none' });
  assert.deepEqual(out.record.points, { mode: 'none', rate: null, amount: null });
  assert.equal(pend.pendingRecords([out.record]).length, 0);
});
test('待補ポイント: 入力チェック', () => {
  const r = SAMPLES.find((x) => x.id === 's-1217-2');
  assert.ok(pend.resolvePoints(r, { mode: 'amount', amount: '' }).errors.amount);
  assert.ok(pend.resolvePoints(r, { mode: 'amount', amount: '-3' }).errors.amount);
  assert.ok(pend.resolvePoints(r, { mode: 'rate', rate: '0', amount: '5' }).errors.rate);
  assert.ok(pend.resolvePoints(r, { mode: 'rate', rate: '101', amount: '5' }).errors.rate);
  assert.ok(pend.resolvePoints(r, { mode: 'x' }).errors.mode);
  assert.equal(pend.resolvePoints(r, { mode: 'amount', amount: '0' }).record.points.amount, 0);
});

console.log('\n' + passed + ' 件のテストが成功しました');
