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

console.log('\n' + passed + ' 件のテストが成功しました');
