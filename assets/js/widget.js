/* 정산한장 — 가이드 페이지용 미니 계산기 (engine.js 필요) */
(function () {
  'use strict';
  var S = window.Settle;
  if (!S) return;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function num(v) { return S.num(v); }
  function won(v) { return S.fmtKRW(v); }

  function bind(root, selector, handler) {
    $$(selector, root).forEach(function (inp) {
      var ev = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(ev, handler);
      inp.addEventListener(ev, function () {
        inp.value = inp.getAttribute('inputmode') ? comma(inp.value) : inp.value;
      });
    });
  }
  function comma(v) {
    var raw = String(v).replace(/[^0-9.]/g, '');
    var parts = raw.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  function read(root, key) {
    var inp = $('[data-w="' + key + '"]', root);
    return inp ? num(inp.value) : 0;
  }
  function readStr(root, key) {
    var inp = $('[data-w="' + key + '"]', root);
    return inp ? inp.value : '';
  }

  var WIDGETS = {
    smartstore: function (root, out) {
      var fees = S.channelDefaultFees('smartstore', { grade: readStr(root, 'grade'), saleType: readStr(root, 'saleType') });
      var r = S.perItem({ fees: fees, price: read(root, 'price'), shipping: read(root, 'shipping'), vatRegime: 'exempt' });
      out.innerHTML =
        '<div class="kpi-hero" style="border-radius:12px 12px 0 0"><div class="label">정산 예정액</div><div class="value">' + won(r.netPayout) + '</div>' +
        '<div class="sub">수수료 ' + won(r.feeTotal) + ' · 실효 ' + S.fmtPct(r.feeEffectiveRate, 2) + '</div></div>' +
        '<ul class="kpi-list" style="padding-top:0">' + r.feeItems.map(function (f) {
          return '<li><span class="k">' + f.key + ' <span class="muted tiny">' + S.fmtPct(f.rate, 3) + (f.vatExcl ? ' +VAT' : '') + '</span></span><span class="v">-' + won(f.amount) + '</span></li>';
        }).join('') + '<li><span class="k">결제 금액</span><span class="v">' + won(r.gross) + '</span></li></ul>';
    },
    coupang: function (root, out) {
      var fees = S.channelDefaultFees('coupang', { category: readStr(root, 'category') });
      var r = S.perItem({ fees: fees, price: read(root, 'price'), shipping: 0, vatRegime: 'exempt' });
      out.innerHTML =
        '<div class="kpi-hero" style="border-radius:12px 12px 0 0"><div class="label">정산 예정액</div><div class="value">' + won(r.netPayout) + '</div>' +
        '<div class="sub">판매수수료 ' + won(r.feeTotal) + ' · 표기 요율에 부가세 10% 포함</div></div>' +
        '<ul class="kpi-list" style="padding-top:0"><li><span class="k">표기 요율</span><span class="v">' + S.fmtPct(fees[0].rate, 2) + '</span></li>' +
        '<li><span class="k">실제 차감 요율</span><span class="v">' + S.fmtPct(r.feeEffectiveRate, 2) + '</span></li>' +
        '<li><span class="k">판매가</span><span class="v">' + won(r.price) + '</span></li></ul>';
    },
    vat: function (root, out) {
      var regime = readStr(root, 'regime') || 'general';
      var valueRate = num(readStr(root, 'valueRate')) || 15;
      var revenue = read(root, 'revenue');
      var purchases = read(root, 'purchases');
      var r = S.vatReserve({ regime: regime, revenue: revenue, purchases: purchases, valueRate: valueRate });
      var monthly = r.payable / 6;
      out.innerHTML =
        '<div class="kpi-hero" style="border-radius:12px 12px 0 0"><div class="label">이번 기간 부가세 예수금</div><div class="value">' + won(r.payable) + '</div>' +
        '<div class="sub">월평균으로 나누면 ' + won(monthly) + '</div></div>' +
        '<ul class="kpi-list" style="padding-top:0"><li><span class="k">매출세액</span><span class="v">' + won(r.output) + '</span></li>' +
        '<li><span class="k">공제·매입세액</span><span class="v">-' + won(r.input) + '</span></li>' +
        '<li><span class="k">납부세액</span><span class="v">' + won(r.payable) + '</span></li></ul>' +
        '<p class="hint" style="padding:0 22px 16px">' + r.note + '</p>';
    },
    pl: function (root, out) {
      var sales = read(root, 'sales');
      var costRate = read(root, 'costRate');
      var feeRate = read(root, 'feeRate');
      var ad = read(root, 'ad');
      var fixed = read(root, 'fixed');
      var fees = sales * feeRate / 100;
      var cost = sales / 1.1 * costRate / 100;
      var contribution = sales - fees - cost - ad;
      var cm = sales > 0 ? contribution / sales : 0;
      var bep = cm > 0 ? fixed / cm : 0;
      var op = contribution - fixed;
      out.innerHTML =
        '<div class="kpi-hero ' + (op < 0 ? 'negative' : '') + '" style="border-radius:12px 12px 0 0"><div class="label">월 영업이익</div><div class="value">' + won(op) + '</div>' +
        '<div class="sub">공헌이익률 ' + S.fmtPct(cm * 100, 1) + '</div></div>' +
        '<ul class="kpi-list" style="padding-top:0"><li><span class="k">수수료</span><span class="v">-' + won(fees) + '</span></li>' +
        '<li><span class="k">원가</span><span class="v">-' + won(cost) + '</span></li>' +
        '<li><span class="k">광고·고정비</span><span class="v">-' + won(ad + fixed) + '</span></li>' +
        '<li><span class="k">손익분기 매출</span><span class="v">' + (bep ? won(bep) : '계산 불가') + '</span></li></ul>' +
        '<p class="hint" style="padding:0 22px 16px">' + (bep ? '하루 ' + won(bep / 30) + '씩 팔아야 본전입니다.' : '공헌이익이 0 이하입니다.') + '</p>';
    }
  };

  $$('[data-widget]').forEach(function (root) {
    var kind = root.getAttribute('data-widget');
    var out = $('[data-w-out]', root);
    if (!WIDGETS[kind] || !out) return;
    var fn = function () { WIDGETS[kind](root, out); };
    $$('input,select', root).forEach(function (inp) {
      inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', fn);
    });
    fn();
  });
})();
