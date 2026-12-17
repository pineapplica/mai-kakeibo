/*
 * 一覧の動作確認用サンプル記録(すべて架空のデータです)。
 * 実際の記録は後のステップで iCloud(CloudKit)から読み込みます。
 * このファイル(公開されます)に本物の金額や店名を書かないでください。
 */
(function (root) {
  'use strict';
  const none = { mode: 'none', rate: null, amount: null };
  const base = {
    taxRate: null, taxAmount: null, subCategoryId: null, medium: null,
    chargedCard: null, points: none, discount: none, fee: null,
    store: '', tags: [], isFixedCost: false, memo: '',
  };
  const mk = (o) => Object.assign({}, base, o);

  root.Kakeibo = root.Kakeibo || {};
  root.Kakeibo.SAMPLE_RECORDS = [
    mk({ id: 's-1217-2', date: '2026-12-17', type: 'expense', currency: 'JPY', amount: 1100,
      taxRate: 10, taxAmount: 100, categoryId: 'food', subCategoryId: 'food-eatout',
      paymentType: 'epay', paymentDetail: 'PayPay', store: 'サンプル食堂',
      points: { mode: 'later', rate: null, amount: null } }),
    mk({ id: 's-1217-1', date: '2026-12-17', type: 'expense', currency: 'JPY', amount: 3000,
      taxRate: 0, taxAmount: 0, categoryId: 'transport', subCategoryId: 'transport-ic-charge',
      paymentType: 'cash', paymentDetail: null, chargedCard: 'ic-a', store: '' }),
    mk({ id: 's-1215-1', date: '2026-12-15', type: 'expense', currency: 'JPY', amount: 20000,
      taxRate: 10, taxAmount: 1818, categoryId: 'leisure', subCategoryId: 'leisure-trip',
      paymentType: 'credit', paymentDetail: 'card-c', store: 'サンプル旅館',
      discount: { mode: 'rate', rate: 10, amount: 2000 },
      points: { mode: 'rate', rate: 1, amount: 180 },
      tags: ['サンプルタグ1'], isFixedCost: false, memo: 'サンプルのメモ' }),
    mk({ id: 's-1210-1', date: '2026-12-10', type: 'expense', currency: 'JPY', amount: 990,
      taxRate: 10, taxAmount: 90, categoryId: 'hobby', subCategoryId: 'hobby-manga',
      medium: 'paper', paymentType: 'cash', store: 'サンプル書店',
      tags: ['サンプルタグ2'] }),
    mk({ id: 's-1205-1', date: '2026-12-05', type: 'income', currency: 'JPY', amount: 150000,
      categoryId: 'income-salary', paymentType: 'cash', store: 'サンプル会社' }),
    mk({ id: 's-1201-1', date: '2026-12-01', type: 'expense', currency: 'JPY', amount: 30000,
      taxRate: 0, taxAmount: 0, categoryId: 'housing', subCategoryId: 'housing-rent',
      paymentType: 'cash', isFixedCost: true }),
    mk({ id: 's-1130-1', date: '2026-11-30', type: 'expense', currency: 'JPY', amount: 540,
      taxRate: 8, taxAmount: 40, categoryId: 'food', subCategoryId: 'food-grocery',
      paymentType: 'ic', paymentDetail: 'ic-b', store: 'サンプルスーパー' }),
    mk({ id: 's-1217-3', date: '2026-12-17', type: 'expense', currency: 'TWD', amount: 120,
      categoryId: 'food', subCategoryId: 'food-drink', paymentType: 'credit',
      paymentDetail: 'card-a', store: 'サンプル茶店', fee: 2 }),
    mk({ id: 's-1203-1', date: '2026-12-03', type: 'income', currency: 'TWD', amount: 500,
      categoryId: 'income-refund', paymentType: 'cash' }),
    mk({ id: 's-1020-1', date: '2026-10-20', type: 'expense', currency: 'JPY', amount: 2200,
      taxRate: 10, taxAmount: 200, categoryId: 'daily', subCategoryId: 'daily-consumable',
      paymentType: 'epay', paymentDetail: '楽天ペイ', store: 'サンプルドラッグ',
      points: { mode: 'later', rate: null, amount: null } }),
    mk({ id: 's-1008-1', date: '2026-10-08', type: 'expense', currency: 'JPY', amount: 5400,
      taxRate: 8, taxAmount: 400, categoryId: 'food', subCategoryId: 'food-grocery',
      paymentType: 'credit', paymentDetail: 'card-c', store: 'サンプルスーパー',
      points: { mode: 'later', rate: null, amount: null } }),
    mk({ id: 's-1012-1', date: '2026-10-12', type: 'expense', currency: 'TWD', amount: 350,
      categoryId: 'food', subCategoryId: 'food-eatout', paymentType: 'credit',
      paymentDetail: 'card-b', store: 'サンプル食堂(台湾)',
      points: { mode: 'later', rate: null, amount: null } }),
  ];
}(typeof self !== 'undefined' ? self : this));
