/*
 * マスターデータ(分類・支払方法・通貨など)
 * ここに入っているカード名・タグ名はすべて動作確認用のサンプルです。
 * 実際のカード名や個人情報はこのファイル(公開されます)に書かないでください。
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

  const CURRENCIES = [
    { code: 'JPY', label: '日本円', symbol: '¥' },
    { code: 'TWD', label: '台湾ドル', symbol: 'NT$' },
  ];

  const TAX_RATES = [
    { value: 10, label: '10%' },
    { value: 8, label: '8%(軽減税率)' },
    { value: 0, label: '非課税・不課税' },
  ];

  const sub = (id, name, extra) => Object.assign({ id, name }, extra || {});

  // 支出の分類(大分類 > 小分類)。各大分類の最後に「その他」を自動で追加する。
  const EXPENSE_BASE = [
    { id: 'food', name: '食費', subs: [
      sub('food-grocery', '食料品'), sub('food-eatout', '外食'),
      sub('food-drink', '飲み物・カフェ'), sub('food-snack', 'お菓子'),
    ] },
    { id: 'daily', name: '日用品', subs: [
      sub('daily-consumable', '消耗品'), sub('daily-appliance', '家具・家電'),
    ] },
    { id: 'transport', name: '交通費', subs: [
      sub('transport-train', '電車・バス'), sub('transport-taxi', 'タクシー'),
      sub('transport-long', '長距離移動'),
      sub('transport-ic-charge', 'ICチャージ', { isIcCharge: true }),
    ] },
    { id: 'housing', name: '住居費', subs: [
      sub('housing-rent', '家賃'), sub('housing-mgmt', '管理費'),
    ] },
    { id: 'utilities', name: '水道光熱・通信費', subs: [
      sub('utilities-electric', '電気'), sub('utilities-gas', 'ガス'),
      sub('utilities-water', '水道'), sub('utilities-telecom', '通信'),
    ] },
    { id: 'health', name: '医療・健康', subs: [
      sub('health-clinic', '診察'), sub('health-medicine', '薬'),
      sub('health-care', 'ヘルスケア'),
    ] },
    { id: 'leisure', name: '娯楽・交際', subs: [
      sub('leisure-fun', '娯楽'), sub('leisure-party', '飲み会'),
      sub('leisure-trip', '旅行'), sub('leisure-gift', 'プレゼント'),
    ] },
    { id: 'hobby', name: '趣味・コレクション', subs: [
      sub('hobby-goods', 'キャラグッズ'),
      sub('hobby-manga', '漫画', { needsFormat: true }),
      sub('hobby-gacha', 'ガチャ'),
    ] },
    { id: 'fashion', name: '衣服・美容', subs: [
      sub('fashion-clothes', '衣服'), sub('fashion-salon', '美容院'),
      sub('fashion-cosme', '化粧品'),
    ] },
    { id: 'study', name: '学習', subs: [
      sub('study-books', '書籍', { needsFormat: true }),
      sub('study-course', '講座'),
    ] },
    { id: 'fees', name: '税金・保険・手数料', subs: [
      sub('fees-insurance', '保険'), sub('fees-tax', '税金'),
      sub('fees-charge', '手数料'),
    ] },
    { id: 'other', name: 'その他', subs: [] },
  ];

  const EXPENSE_CATEGORIES = EXPENSE_BASE.map((c) => ({
    id: c.id,
    name: c.name,
    subs: c.subs.concat([sub(c.id + '-other', 'その他')]),
  }));

  // 収入の分類(小分類なし)
  const INCOME_CATEGORIES = [
    { id: 'income-salary', name: '給与', subs: [] },
    { id: 'income-bonus', name: '賞与', subs: [] },
    { id: 'income-side', name: '副業', subs: [] },
    { id: 'income-invest', name: '利息・投資', subs: [] },
    { id: 'income-refund', name: '返金', subs: [] },
    { id: 'income-other', name: 'その他収入', subs: [] },
  ];

  // 支払方法(第1層)。details は第2層(明細)の取得方法。
  const PAYMENT_TYPES = [
    { id: 'cash', name: '現金', details: 'none' },
    { id: 'credit', name: 'クレジットカード', details: 'cards' },
    { id: 'epay', name: '電子マネー・QR決済', details: 'list',
      items: ['PayPay', '楽天ペイ', 'd払い', 'ANA Pay'] },
    { id: 'ic', name: '交通系IC', details: 'icCards' },
    { id: 'points', name: 'ポイント', details: 'list', items: ['mont-bell'] },
  ];

  // ICチャージの支払元として選べない支払方法(ICでICへチャージはしない)
  const IC_CHARGE_EXCLUDED_PAYMENT_TYPES = ['ic', 'points'];

  // --- 以下は動作確認用のサンプル(実際の設定は後のステップで画面から行う) ---
  const SAMPLE_CARDS = [
    { id: 'card-a', name: 'カードA(サンプル・手数料あり)', billingCurrency: 'TWD', foreignFeeRate: 1.5, closingDay: 15 },
    { id: 'card-b', name: 'カードB(サンプル・手数料なし)', billingCurrency: 'TWD', foreignFeeRate: 0, closingDay: 10 },
    { id: 'card-c', name: 'カードC(サンプル・円建て)', billingCurrency: 'JPY', foreignFeeRate: 0, closingDay: 31 },
  ];
  const SAMPLE_IC_CARDS = [
    { id: 'ic-a', name: 'ICカードA(サンプル)' },
    { id: 'ic-b', name: 'ICカードB(サンプル)' },
  ];
  const SAMPLE_TAGS = ['サンプルタグ1', 'サンプルタグ2'];

  function findById(list, id) {
    return list.find((x) => x.id === id) || null;
  }

  return {
    CURRENCIES, TAX_RATES, EXPENSE_CATEGORIES, INCOME_CATEGORIES,
    PAYMENT_TYPES, IC_CHARGE_EXCLUDED_PAYMENT_TYPES,
    SAMPLE_CARDS, SAMPLE_IC_CARDS, SAMPLE_TAGS, findById,
  };
}));
