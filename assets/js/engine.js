/*!
 * 정산한장 (SettleOne) — 계산 엔진 v1.0
 * 순수 함수만 담았습니다. DOM 접근 없음.
 * 요율 기본값은 공개 출처를 바탕으로 하되, 모두 사용자가 수정할 수 있습니다.
 * 라이선스: 사이트 코드 MIT / 요율 데이터는 각 출처 약관을 따릅니다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Settle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ──────────────────────────── 상수 / 출처 ──────────────────────────── */

  var META = {
    product: '정산한장',
    version: '1.0.0',
    ratesChecked: '2026-12-16',
    sources: {
      smartstore: {
        label: '네이버 스마트스토어 고객센터 — 판매수수료·매출연동수수료',
        url: 'https://help.sell.smartstore.naver.com/faq/content.help?faqId=15759',
        note: '표기 요율은 부가세 별도(소수점 셋째자리 올림), 정산 시 부가세 포함 요율(3%·1%)로 계산'
      },
      smartstoreOrderMgmt: {
        label: '네이버페이 주문관리수수료 — 매출 등급별(부가세 포함)',
        url: 'https://help.sell.smartstore.naver.com/',
        note: '2025-10-01 영세·중소 등급 인하 반영값(1.947~3.63%). 이전 표기 1.98%를 그대로 쓰는 계산기도 있습니다.'
      },
      coupang: {
        label: '쿠팡 마켓플레이스 — 카테고리별 판매수수료(부가세 별도)',
        url: 'https://cloud.mkt.coupang.com/Fee-Table',
        note: '표기 요율에 부가세 10%가 별도로 붙습니다. 결제수수료는 별도 부과 없음.'
      },
      ntsVat: {
        label: '국세청 — 부가가치세 세율(일반과세자 10%)',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7696&mi=2227',
        note: '일반과세자는 매출세액 − 매입세액. 매입세액은 세금계산서·카드전표 등 적격 증빙분만 공제.'
      },
      ntsSimple: {
        label: '국세청 — 간이과세자 업종별 부가가치율(15~40%)과 공제(매입 0.5%)',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7696&mi=2227',
        note: '납부세액 = 공급대가 × 부가가치율 × 10% − 매입액(공급대가) × 0.5%. 연 공급대가 4,800만원 미만은 납부 면제(신고는 필요).'
      }
    }
  };

  /* 스마트스토어 주문관리수수료(네이버페이, 부가세 포함) — 2025-10-01 인하 반영 */
  var SS_GRADES = [
    { id: 'zero', label: '영세 · 연매출 3억 이하', rate: 1.947 },
    { id: 'small1', label: '중소1 · 3억~5억', rate: 2.563 },
    { id: 'small2', label: '중소2 · 5억~10억', rate: 2.728 },
    { id: 'small3', label: '중소3 · 10억~30억', rate: 3.003 },
    { id: 'general', label: '일반 · 30억 초과', rate: 3.63 }
  ];

  /* 스마트스토어 판매수수료(부가세 별도 표기) */
  var SS_SALE_FEE = [
    { id: 'shop', label: '스마트스토어 · 네이버 유입', rate: 2.73 },
    { id: 'shop_mkt', label: '스마트스토어 · 내 마케팅 링크', rate: 0.91 },
    { id: 'brand', label: '브랜드스토어 · 네이버 유입', rate: 3.64 },
    { id: 'brand_mkt', label: '브랜드스토어 · 내 마케팅 링크', rate: 1.82 }
  ];

  /* 쿠팡 마켓플레이스 카테고리 기본 요율(부가세 별도). 자주 쓰는 항목만 추림. */
  var COUPANG_CATS = [
    { id: 'digital', label: '가전·디지털 (기본)', rate: 7.8 },
    { id: 'computer', label: '컴퓨터·노트북', rate: 5 },
    { id: 'tablet', label: '태블릿 PC', rate: 5 },
    { id: 'monitor', label: '모니터', rate: 4.5 },
    { id: 'appliance', label: 'TV·냉장고·세탁기 등 생활가전', rate: 5.8 },
    { id: 'game', label: '게임/게임기', rate: 6.8 },
    { id: 'fashion', label: '패션의류·잡화', rate: 10.5 },
    { id: 'beauty', label: '뷰티', rate: 9.6 },
    { id: 'food', label: '식품 (기본)', rate: 10.6 },
    { id: 'grain', label: '쌀·잡곡', rate: 5.8 },
    { id: 'noodle', label: '면·라면', rate: 10.9 },
    { id: 'living', label: '생활용품 (기본)', rate: 7.8 },
    { id: 'diy', label: '공구·철물·수납·청소용품', rate: 10.8 },
    { id: 'baby', label: '출산·유아 (기본)', rate: 10 },
    { id: 'formula', label: '분유·기저귀', rate: 6.4 },
    { id: 'sports', label: '스포츠·레저 (기본)', rate: 10.8 },
    { id: 'golf', label: '골프·자전거', rate: 7.6 },
    { id: 'sportswear', label: '스포츠의류·신발', rate: 10.5 },
    { id: 'car', label: '자동차용품 (기본)', rate: 10 },
    { id: 'carElectronics', label: '내비·블랙박스·하이패스', rate: 6.8 },
    { id: 'kitchen', label: '주방용품', rate: 10.8 },
    { id: 'stationery', label: '문구·사무용품', rate: 10.8 },
    { id: 'furniture', label: '가구·홈인테리어', rate: 10.8 },
    { id: 'book', label: '도서·음반', rate: 10.8 },
    { id: 'pet', label: '반려·애완용품', rate: 10.8 },
    { id: 'toy', label: '완구·취미', rate: 10.8 },
    { id: 'gold', label: '순금·골드바', rate: 4 }
  ];

  var VAT_REGIMES = [
    { id: 'general', label: '일반과세자 (10%, 매입세액 공제)' },
    { id: 'simple', label: '간이과세자 (업종별 부가가치율)' },
    { id: 'exempt', label: '면세·과세 제외 (부가세 없음)' }
  ];

  var SIMPLE_RATES = [
    { id: 'retail', label: '소매업 · 음식점업 · 재생용 재료 판매', valueRate: 15 },
    { id: 'manufacture', label: '제조업 · 농림어업 · 소화물 운송', valueRate: 20 },
    { id: 'lodging', label: '숙박업', valueRate: 25 },
    { id: 'construction', label: '건설업 · 운수창고업 · 정보통신업 · 기타 서비스업', valueRate: 30 },
    { id: 'finance', label: '금융·보험 · 전문과학기술 · 부동산 관련', valueRate: 40 }
  ];

  /* 채널 정의 — fee.base: item(상품 금액) | total(상품+배송비) | shipping(배송비만)
     fee.vatExcl: true면 표기 요율이 부가세 별도 → 실제 부과 = 요율 × 1.1 */
  var CHANNELS = [
    {
      id: 'smartstore',
      label: '네이버 스마트스토어',
      hint: '판매수수료는 상품 금액, 주문관리수수료는 결제 금액 기준',
      fees: [
        { key: '판매수수료', rate: 2.73, base: 'item', vatExcl: true },
        { key: '주문관리수수료', rate: 1.947, base: 'total', vatExcl: false }
      ],
      monthlyServiceFee: 0,
      source: 'smartstore'
    },
    {
      id: 'coupang',
      label: '쿠팡 마켓플레이스',
      hint: '카테고리 요율 × 1.1(부가세), 결제수수료 별도 없음',
      fees: [
        { key: '판매수수료', rate: 10, base: 'item', vatExcl: true }
      ],
      monthlyServiceFee: 55000,
      monthlyServiceFeeNote: '배송비 제외 월 매출 100만원 이상이면 월 1회 55,000원(부가세 포함)',
      source: 'coupang'
    },
    {
      id: 'ownmall',
      label: '자사몰 (PG 결제)',
      hint: 'PG 카드 수수료가 대표적입니다. 계약 요율을 직접 넣으세요.',
      fees: [
        { key: 'PG 수수료', rate: 2.5, base: 'total', vatExcl: false }
      ],
      monthlyServiceFee: 0,
      source: null
    },
    {
      id: 'offline',
      label: '오프라인 매장 카드',
      hint: '카드 가맹점 수수료. 우대수수료율은 카드사·매출 규모에 따라 다릅니다.',
      fees: [
        { key: '카드 수수료', rate: 1.5, base: 'total', vatExcl: false }
      ],
      monthlyServiceFee: 0,
      source: null
    },
    {
      id: 'custom',
      label: '직접 입력',
      hint: '수수료 항목과 요율을 직접 추가하세요.',
      fees: [
        { key: '수수료', rate: 0, base: 'total', vatExcl: false }
      ],
      monthlyServiceFee: 0,
      source: null
    }
  ];

  /* ──────────────────────────── 숫자 유틸 ──────────────────────────── */

  function num(v, fallback) {
    if (v === null || v === undefined || v === '') return fallback === undefined ? 0 : fallback;
    if (typeof v === 'number') return isFinite(v) ? v : (fallback || 0);
    var cleaned = String(v).replace(/[^0-9.\-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return fallback === undefined ? 0 : fallback;
    var n = parseFloat(cleaned);
    return isFinite(n) ? n : (fallback || 0);
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function round0(v) { return Math.round(v); }

  function fmtKRW(v, opts) {
    var n = num(v);
    var sign = n < 0 ? '-' : '';
    var abs = Math.abs(n);
    var body;
    if (opts && opts.compact) {
      if (abs >= 100000000) body = (abs / 100000000).toFixed(abs >= 1000000000 ? 1 : 2) + '억';
      else if (abs >= 10000) body = (abs / 10000).toFixed(abs >= 1000000 ? 0 : 1) + '만';
      else body = String(round0(abs));
      return sign + body + (opts.unit === false ? '' : '원');
    }
    body = round0(abs).toLocaleString('ko-KR');
    return sign + body + (opts && opts.unit === false ? '' : '원');
  }

  function fmtPct(v, digits) {
    var d = digits === undefined ? 2 : digits;
    return (num(v)).toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1') + '%';
  }

  /* ──────────────────────────── 수수료 계산 ──────────────────────────── */

  /**
   * 채널의 수수료를 상품가·배송비에 적용해 항목별 금액을 돌려줍니다.
   * @param {number} price 상품 판매가(부가세 포함)
   * @param {number} shipping 구매자 부담 배송비
   * @param {Array} fees 수수료 정의 배열
   */
  function feeBreakdown(price, shipping, fees) {
    var p = Math.max(0, num(price));
    var s = Math.max(0, num(shipping));
    var out = [];
    var total = 0;
    (fees || []).forEach(function (f) {
      var base;
      if (f.base === 'shipping') base = s;
      else if (f.base === 'total') base = p + s;
      else base = p;
      var raw = base * num(f.rate) / 100;
      var amount = f.vatExcl ? raw * 1.1 : raw;
      amount = round0(amount);
      var me = {
        key: f.key || '수수료',
        rate: num(f.rate),
        base: f.base || 'item',
        vatExcl: !!f.vatExcl,
        baseAmount: round0(base),
        amount: amount,
        effectiveRate: (p + s) > 0 ? (amount / (p + s)) * 100 : 0
      };
      out.push(me);
      total += amount;
    });
    return { items: out, total: total };
  }

  function channelDefaultFees(channelId, options) {
    var ch = getChannel(channelId);
    var opts = options || {};
    var fees = ch.fees.map(function (f) { return Object.assign({}, f); });
    if (channelId === 'smartstore') {
      var grade = null;
      for (var i = 0; i < SS_GRADES.length; i++) if (SS_GRADES[i].id === opts.grade) grade = SS_GRADES[i];
      if (!grade) grade = SS_GRADES[0];
      var saleRate = null;
      for (var j = 0; j < SS_SALE_FEE.length; j++) if (SS_SALE_FEE[j].id === opts.saleType) saleRate = SS_SALE_FEE[j];
      if (!saleRate) saleRate = SS_SALE_FEE[0];
      fees[0].rate = saleRate.rate;
      fees[1].rate = grade.rate;
    } else if (channelId === 'coupang') {
      var cat = null;
      for (var k = 0; k < COUPANG_CATS.length; k++) if (COUPANG_CATS[k].id === opts.category) cat = COUPANG_CATS[k];
      if (!cat) cat = COUPANG_CATS[0];
      fees[0].rate = cat.rate;
    }
    return fees;
  }

  function getChannel(id) {
    for (var i = 0; i < CHANNELS.length; i++) if (CHANNELS[i].id === id) return CHANNELS[i];
    return CHANNELS[CHANNELS.length - 1];
  }

  /* ──────────────────────────── 부가세 ──────────────────────────── */

  /**
   * 한 건(또는 한 기간)의 부가세 예수금.
   * general: 매출세액 − 매입세액(원가 + 수수료). 매입 증빙이 없다는 가정은 inputFlags로 조정.
   * simple : 공급대가 × 부가가치율 × 10% − 매입 공급대가 × 0.5%
   * exempt : 0
   */
  function vatReserve(opts) {
    var revenue = Math.max(0, num(opts.revenue));        // 공급대가(부가세 포함)
    var purchases = Math.max(0, num(opts.purchases));    // 공급대가(부가세 포함)
    var regime = opts.regime || 'general';
    var result = { regime: regime, output: 0, input: 0, payable: 0, note: '' };

    if (regime === 'general') {
      result.output = round0(revenue / 1.1 * 0.1);
      result.input = round0(purchases / 1.1 * 0.1);
      result.payable = Math.max(0, result.output - result.input);
      result.note = '매입세액은 적격 증빙(세금계산서·카드전표 등)을 받은 금액만 공제됩니다.';
      if (result.input > result.output) {
        result.note = '매입세액이 더 큽니다(환급 대상). 일반과세자만 환급됩니다.';
        result.payable = result.output - result.input;
      }
    } else if (regime === 'simple') {
      var valueRate = num(opts.valueRate, 15);
      var salesTax = revenue * valueRate / 100 * 0.1;
      var deduction = purchases * 0.005;
      result.output = round0(salesTax);
      result.input = round0(deduction);
      result.payable = Math.max(0, round0(salesTax - deduction));
      result.note = '업종별 부가가치율 ' + valueRate + '% 기준. 환급은 없습니다.';
      if (opts.annualRevenue && num(opts.annualRevenue) < 48000000) {
        result.payable = 0;
        result.note = '연 공급대가 4,800만원 미만이라 납부는 면제됩니다. 다만 신고는 해야 합니다.';
      }
    } else {
      result.payable = 0;
      result.note = '면세·과세 제외 사업자는 부가세 예수금이 없습니다.';
    }
    return result;
  }

  /* ──────────────────────────── 한 건 정산 ──────────────────────────── */

  /**
   * @param {Object} input
   *  price, shipping, fees[], monthlyServiceFee(기간 귀속), cost, sellerShipping,
   *  packaging, adCost, returnRate, returnCost, vatRegime, valueRate, annualRevenue
   */
  function perItem(input) {
    var i = input || {};
    var price = Math.max(0, num(i.price));
    var shipping = Math.max(0, num(i.shipping));
    var fees = i.fees || channelDefaultFees(i.channelId || 'smartstore', i);
    var fb = feeBreakdown(price, shipping, fees);
    var gross = price + shipping;
    var netPayout = gross - fb.total;

    var cost = Math.max(0, num(i.cost));
    var sellerShipping = Math.max(0, num(i.sellerShipping));
    var packaging = Math.max(0, num(i.packaging));
    var adCost = Math.max(0, num(i.adCost));

    var returnRate = clamp(num(i.returnRate), 0, 100) / 100;
    /* 반품 1건 손실: 왕복 배송비 + 다시 팔 수 없게 된 포장 + (선택) 상품 손상 */
    var returnCost = num(i.returnCost);
    if (!returnCost) returnCost = sellerShipping * 2 + packaging;
    var returnLoss = returnRate * returnCost;

    var cashCost = cost + sellerShipping + packaging;
    var profitCash = netPayout - cashCost - adCost - returnLoss;

    var vat = vatReserve({
      regime: i.vatRegime || 'general',
      revenue: gross,
      purchases: cost + fb.total,
      valueRate: i.valueRate,
      annualRevenue: i.annualRevenue
    });

    var profit = profitCash - vat.payable;
    var revenueExVat = gross / 1.1;

    return {
      price: price,
      shipping: shipping,
      gross: gross,
      feeItems: fb.items,
      feeTotal: fb.total,
      feeEffectiveRate: gross > 0 ? (fb.total / gross) * 100 : 0,
      netPayout: netPayout,
      cost: cost,
      sellerShipping: sellerShipping,
      packaging: packaging,
      adCost: adCost,
      returnRatePct: returnRate * 100,
      returnLoss: returnLoss,
      cashCost: cashCost,
      profitCash: profitCash,
      vat: vat,
      vatReserve: vat.payable,
      profit: profit,
      revenueExVat: revenueExVat,
      marginRate: revenueExVat > 0 ? (profit / revenueExVat) * 100 : 0,
      markupRate: cashCost > 0 ? (profit / cashCost) * 100 : 0
    };
  }

  /* ──────────────────────────── 목표가 역산 ──────────────────────────── */

  /* f(price)가 0이 되는 지점을 이분법으로 찾습니다. 수수료가 비례식이라 단조 증가합니다. */
  function solvePrice(input, goal) {
    var lo = 0, hi = 200000000, mid, v, iter = 0;
    while (iter++ < 80) {
      mid = (lo + hi) / 2;
      v = goal(mid);
      if (v > 0) hi = mid; else lo = mid;
      if (hi - lo < 0.5) break;
    }
    return Math.round((lo + hi) / 2);
  }

  function breakEvenPrice(input) {
    var base = Object.assign({}, input);
    return solvePrice(base, function (p) {
      base.price = p;
      return perItem(base).profit;
    });
  }

  function priceForMargin(input, targetPct) {
    var target = num(targetPct) / 100;
    var base = Object.assign({}, input);
    return solvePrice(base, function (p) {
      base.price = p;
      var r = perItem(base);
      return r.marginRate - target * 100;
    });
  }

  /* ──────────────────────────── 채널 비교 ──────────────────────────── */

  function compareChannels(input, channelIds) {
    var ids = channelIds && channelIds.length ? channelIds : ['smartstore', 'coupang', 'ownmall'];
    return ids.map(function (id) {
      var ch = getChannel(id);
      var inp = Object.assign({}, input, { channelId: id });
      inp.fees = input.useCustomFees && input.fees ? input.fees : channelDefaultFees(id, input);
      var r = perItem(inp);
      r.channelId = id;
      r.channelLabel = ch.label;
      return r;
    }).sort(function (a, b) { return b.profit - a.profit; });
  }

  /* ──────────────────────────── 월 손익 ──────────────────────────── */

  /**
   * rows: [{channelId, sales(월 매출, 부가세 포함), fees?(직접 요율), grade, saleType, category}]
   */
  function monthly(input) {
    var i = input || {};
    var rows = (i.rows || []).map(function (row) {
      var chId = row.channelId || 'smartstore';
      var sales = Math.max(0, num(row.sales));
      var fees = row.fees && row.fees.length ? row.fees : channelDefaultFees(chId, row);
      var unit = feeBreakdown(sales, 0, fees);
      var effRate = sales > 0 ? unit.total / sales * 100 : 0;
      return {
        channelId: chId,
        channelLabel: getChannel(chId).label,
        sales: sales,
        fees: unit.total,
        effectiveRate: effRate,
        feeItems: unit.items
      };
    });

    var salesTotal = rows.reduce(function (a, r) { return a + r.sales; }, 0);
    var feeTotal = rows.reduce(function (a, r) { return a + r.fees; }, 0);
    var costRate = num(i.costRate);
    var costTotal = salesTotal / 1.1 * costRate / 100;
    var aov = Math.max(1, num(i.aov, 30000));
    var orders = salesTotal / aov;
    var returnRate = clamp(num(i.returnRate), 0, 100) / 100;
    var returnUnitLoss = num(i.returnUnitLoss);
    if (!returnUnitLoss) returnUnitLoss = num(i.sellerShipping, 3000) * 2;
    var returnLoss = orders * returnRate * returnUnitLoss;
    var adSpend = Math.max(0, num(i.adSpend));
    var serviceFee = rows.reduce(function (a, r) {
      var ch = getChannel(r.channelId);
      if (!ch.monthlyServiceFee) return a;
      var limit = num(i.serviceFeeThreshold, 1000000);
      return a + (r.sales >= limit ? ch.monthlyServiceFee : 0);
    }, 0);
    var fixedList = (i.fixedCosts || []).map(function (f) {
      return { name: f.name || '고정비', amount: Math.max(0, num(f.amount)) };
    });
    var fixedTotal = fixedList.reduce(function (a, f) { return a + f.amount; }, 0) + serviceFee;

    var contribution = salesTotal - feeTotal - costTotal - returnLoss - adSpend;
    var operating = contribution - fixedTotal;

    var purchases = costTotal + feeTotal + adSpend;
    var vat = vatReserve({
      regime: i.vatRegime || 'general',
      revenue: salesTotal,
      purchases: purchases,
      valueRate: i.valueRate,
      annualRevenue: i.annualRevenue
    });

    var cmRate = salesTotal > 0 ? contribution / salesTotal : 0;
    var bepSales = cmRate > 0 ? fixedTotal / cmRate : 0;
    var targetProfit = Math.max(0, num(i.targetProfit));
    var targetSales = cmRate > 0 ? (fixedTotal + targetProfit) / cmRate : 0;

    return {
      rows: rows,
      salesTotal: salesTotal,
      feeTotal: feeTotal,
      feeEffectiveRate: salesTotal > 0 ? feeTotal / salesTotal * 100 : 0,
      costTotal: costTotal,
      costRate: costRate,
      orders: orders,
      returnLoss: returnLoss,
      adSpend: adSpend,
      serviceFee: serviceFee,
      fixedTotal: fixedTotal,
      fixedList: fixedList,
      contribution: contribution,
      contributionRate: cmRate * 100,
      operating: operating,
      operatingRate: salesTotal > 0 ? operating / salesTotal * 100 : 0,
      vat: vat,
      vatReserve: vat.payable,
      cashAfterVat: operating - vat.payable,
      bepSales: bepSales,
      bepOrdersPerDay: bepSales / aov / 30,
      targetSales: targetSales,
      targetProfit: targetProfit,
      aov: aov,
      returnRatePct: returnRate * 100
    };
  }

  /* ──────────────────────────── CSV 대조 ──────────────────────────── */

  /**
   * 아주 단순한 CSV 파서(따옴표·줄바꿈·CRLF 지원). 외부 라이브러리 없이 동작해야 합니다.
   */
  function parseCsv(text) {
    var src = String(text || '').replace(/^\uFEFF/, '');
    var rows = [], field = '', row = [], inQuotes = false, i = 0, ch;
    while (i < src.length) {
      ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    var cleaned = rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ''; });
    });
    if (!cleaned.length) return { header: [], rows: [] };
    var header = cleaned[0].map(function (h) { return String(h).trim(); });
    var body = cleaned.slice(1).map(function (r) {
      var o = {};
      header.forEach(function (h, idx) { o[h] = r[idx] === undefined ? '' : String(r[idx]).trim(); });
      return o;
    });
    return { header: header, rows: body };
  }

  /**
   * 정산 대조: 각 주문의 기대 정산액(수수료 차감)과 실제 입금액을 비교합니다.
   * map: {id, date, price, shipping, actual}
   */
  function reconcile(csvRows, map, config) {
    var cfg = config || {};
    var tolerance = num(cfg.tolerance, 100);          // 절대 허용 차액(원)
    var tolerancePct = num(cfg.tolerancePct, 0.5);     // 상대 허용 차이(%)
    var fees = cfg.fees || channelDefaultFees(cfg.channelId || 'smartstore', cfg);
    var items = [];
    (csvRows || []).forEach(function (row, idx) {
      var price = num(row[map.price]);
      var shipping = map.shipping ? num(row[map.shipping]) : 0;
      var actual = num(row[map.actual]);
      if (!price && !actual) return;
      var expected = price + shipping - feeBreakdown(price, shipping, fees).total;
      var diff = actual - expected;
      var allow = Math.max(tolerance, Math.abs(expected) * tolerancePct / 100);
      items.push({
        no: idx + 1,
        id: map.id ? String(row[map.id] || '') : '',
        date: map.date ? String(row[map.date] || '') : '',
        price: price,
        shipping: shipping,
        expected: expected,
        actual: actual,
        diff: diff,
        diffPct: expected ? diff / expected * 100 : 0,
        flagged: Math.abs(diff) > allow
      });
    });
    var sum = function (key) { return items.reduce(function (a, it) { return a + it[key]; }, 0); };
    var salesSum = items.reduce(function (a, it) { return a + it.price + it.shipping; }, 0);
    var flagged = items.filter(function (it) { return it.flagged; }).length;
    return {
      items: items,
      summary: {
        count: items.length,
        sales: salesSum,
        expected: sum('expected'),
        actual: sum('actual'),
        diff: sum('diff'),
        flagged: flagged,
        effectiveRate: salesSum > 0 ? (salesSum - sum('actual')) / salesSum * 100 : 0,
        clean: flagged === 0
      }
    };
  }

  /* ──────────────────────────── 상태 직렬화 ──────────────────────────── */

  function encodeState(obj) {
    try {
      var json = JSON.stringify(obj);
      var b64 = (typeof btoa === 'function')
        ? btoa(unescape(encodeURIComponent(json)))
        : Buffer.from(json, 'utf8').toString('base64');
      return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
  }

  function decodeState(str) {
    try {
      var s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
      var json = (typeof atob === 'function')
        ? decodeURIComponent(escape(atob(s)))
        : Buffer.from(s, 'base64').toString('utf8');
      return JSON.parse(json);
    } catch (e) { return null; }
  }

  return {
    META: META,
    SS_GRADES: SS_GRADES,
    SS_SALE_FEE: SS_SALE_FEE,
    COUPANG_CATS: COUPANG_CATS,
    VAT_REGIMES: VAT_REGIMES,
    SIMPLE_RATES: SIMPLE_RATES,
    CHANNELS: CHANNELS,
    getChannel: getChannel,
    channelDefaultFees: channelDefaultFees,
    feeBreakdown: feeBreakdown,
    vatReserve: vatReserve,
    perItem: perItem,
    breakEvenPrice: breakEvenPrice,
    priceForMargin: priceForMargin,
    compareChannels: compareChannels,
    monthly: monthly,
    parseCsv: parseCsv,
    reconcile: reconcile,
    encodeState: encodeState,
    decodeState: decodeState,
    num: num,
    fmtKRW: fmtKRW,
    fmtPct: fmtPct
  };
});
