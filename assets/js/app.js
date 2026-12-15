/* 정산한장 — 앱 UI v1.0 */
(function () {
  'use strict';

  var S = window.Settle;
  var LS = {
    item: 'settleone.v1.item',
    compare: 'settleone.v1.compare',
    monthly: 'settleone.v1.monthly',
    theme: 'settleone.v1.theme'
  };

  /* ── 유틸 ───────────────────────────────────────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === 'class') n.className = attrs[k]; else n.setAttribute(k, attrs[k]); }
    if (html !== undefined) n.innerHTML = html;
    return n;
  }
  function digits(v) { return String(v === undefined || v === null ? '' : v).replace(/[^0-9.\-]/g, ''); }
  function comma(v) {
    var raw = digits(v);
    if (raw === '' || raw === '-' || raw === '.') return raw;
    var neg = raw.charAt(0) === '-';
    if (neg) raw = raw.slice(1);
    var parts = raw.split('.');
    var int = parts[0].replace(/^0+(?=\d)/, '');
    int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + int + (parts.length > 1 ? '.' + parts[1].slice(0, 2) : '');
  }
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function debounce(fn, ms) {
    var h;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(h);
      h = setTimeout(function () { fn.apply(ctx, args); }, ms || 120);
    };
  }
  function won(v) { return S.fmtKRW(v); }
  function pct(v, d) { return S.fmtPct(v, d === undefined ? 1 : d); }

  /* 원화 입력: 입력 중 천단위 콤마 */
  function bindMoneyInputs(root) {
    $$('input[inputmode="numeric"], input[inputmode="decimal"]', root || document).forEach(function (inp) {
      if (inp.dataset.moneyBound) return;
      inp.dataset.moneyBound = '1';
      inp.addEventListener('input', function () {
        var before = inp.value;
        var caretEnd = inp.selectionStart === before.length;
        var next = inp.getAttribute('inputmode') === 'decimal' ? comma(before) : comma(before);
        if (next !== before) {
          inp.value = next;
          if (caretEnd) { try { inp.setSelectionRange(next.length, next.length); } catch (e) {} }
        }
      });
    });
  }

  /* ── 테마 ───────────────────────────────────────────── */
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(LS.theme); } catch (e) {}
    if (saved) document.documentElement.setAttribute('data-theme', saved);
    on($('#themeToggle'), 'click', function () {
      var cur = document.documentElement.getAttribute('data-theme');
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      var next = cur ? (cur === 'dark' ? 'light' : 'dark') : (prefersDark ? 'light' : 'dark');
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem(LS.theme, next); } catch (e) {}
    });
  }

  /* ── 탭 ─────────────────────────────────────────────── */
  var TABS = ['item', 'compare', 'monthly', 'reconcile'];
  function showTab(name) {
    if (TABS.indexOf(name) < 0) name = 'item';
    $$('.tabs [role="tab"]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.tab === name));
    });
    TABS.forEach(function (t) {
      var p = document.getElementById('panel-' + t);
      if (p) p.hidden = t !== name;
    });
    if (history.replaceState) history.replaceState(null, '', '#' + name);
  }
  function initTabs() {
    $$('.tabs [role="tab"]').forEach(function (b) {
      on(b, 'click', function () { showTab(b.dataset.tab); });
    });
    var hash = (location.hash || '').replace('#', '');
    showTab(TABS.indexOf(hash) >= 0 ? hash : 'item');
  }

  /* ── 차트 ───────────────────────────────────────────── */
  function renderWaterfall(node, steps) {
    if (!node) return;
    var W = 340, H = 190, padL = 6, padR = 6, padT = 18, padB = 34;
    var innerW = W - padL - padR, innerH = H - padT - padB;
    var cum = 0, lo = 0, hi = 0;
    var bars = steps.map(function (s) {
      var start, end;
      if (s.total) { start = 0; end = s.value; cum = s.value; }
      else { start = cum; end = cum + s.value; cum = end; }
      lo = Math.min(lo, start, end);
      hi = Math.max(hi, start, end);
      return { label: s.label, value: s.value, start: start, end: end, total: !!s.total };
    });
    if (hi === lo) hi = lo + 1;
    var span = hi - lo;
    var y = function (v) { return padT + innerH - ((v - lo) / span) * innerH; };
    var n = bars.length;
    var slot = innerW / n;
    var bw = Math.max(6, Math.min(34, slot - 8));
    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="매출에서 순이익까지 흐름">');
    svg.push('<line class="axis" x1="' + padL + '" y1="' + y(0).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y(0).toFixed(1) + '"/>');
    bars.forEach(function (b, i) {
      var cx = padL + slot * i + slot / 2;
      var top = y(Math.max(b.start, b.end));
      var bottom = y(Math.min(b.start, b.end));
      var h = Math.max(2, bottom - top);
      var color = b.total ? 'var(--brand)' : (b.value < 0 ? 'var(--danger)' : 'var(--brand-2)');
      svg.push('<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + color + '" opacity="' + (b.total ? '.95' : '.82') + '"/>');
      if (i > 0) {
        var prev = bars[i - 1];
        var px = padL + slot * (i - 1) + slot / 2;
        var lineY = y(b.start);
        svg.push('<line x1="' + (px + bw / 2).toFixed(1) + '" y1="' + lineY.toFixed(1) + '" x2="' + (cx - bw / 2).toFixed(1) + '" y2="' + lineY.toFixed(1) + '" stroke="var(--line-strong)" stroke-dasharray="2 2"/>');
      }
      svg.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 18) + '" text-anchor="middle">' + b.label + '</text>');
      var valLabel = (b.total ? '' : (b.value > 0 ? '+' : '')) + S.fmtKRW(b.value, { compact: true, unit: false });
      svg.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" style="font-size:9px">' + valLabel + '</text>');
    });
    svg.push('</svg>');
    node.innerHTML = svg.join('');
  }

  function renderStack(node, parts, opts) {
    if (!node) return;
    var total = parts.reduce(function (a, p) { return a + Math.max(0, p.value); }, 0) || 1;
    var W = 340, barH = 20, H = 30, x = 0;
    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="비용 구성">'];
    parts.forEach(function (p) {
      var w = Math.max(0, p.value) / total * W;
      if (w <= 0) return;
      svg.push('<rect x="' + x.toFixed(1) + '" y="5" width="' + Math.max(0, w - 1).toFixed(1) + '" height="' + barH + '" rx="2" fill="' + p.color + '"/>');
      x += w;
    });
    svg.push('</svg>');
    var legend = parts.filter(function (p) { return p.value > 0; }).map(function (p) {
      return '<span class="chip" style="background:transparent;border:1px solid var(--line)"><span class="dot" style="width:7px;height:7px;border-radius:50%;background:' + p.color + ';display:inline-block"></span>' + p.label + ' ' + Math.round(p.value / total * 100) + '%</span>';
    }).join(' ');
    node.innerHTML = svg.join('') + '<div class="flex wrap-gap mt1">' + legend + '</div>';
  }

  /* ── ① 한 건 정산 ────────────────────────────────────── */
  var itemState = {
    channelId: 'smartstore', saleType: 'shop', grade: 'zero', category: 'digital',
    customFees: [{ key: '수수료', rate: 0, base: 'total', vatExcl: false }],
    price: 29900, shipping: 3000, cost: 12000, sellerShipping: 3000,
    packaging: 500, adCost: 0, returnRate: 3, vatRegime: 'general', valueRate: 15,
    targetMargin: 20
  };

  function itemFees() {
    if (itemState.channelId === 'custom') {
      return itemState.customFees.map(function (f) {
        return { key: f.key, rate: S.num(f.rate), base: f.base, vatExcl: !!f.vatExcl };
      });
    }
    return S.channelDefaultFees(itemState.channelId, itemState);
  }

  function itemInput() {
    return {
      channelId: itemState.channelId,
      fees: itemFees(),
      price: S.num(itemState.price),
      shipping: S.num(itemState.shipping),
      cost: S.num(itemState.cost),
      sellerShipping: S.num(itemState.sellerShipping),
      packaging: S.num(itemState.packaging),
      adCost: S.num(itemState.adCost),
      returnRate: S.num(itemState.returnRate),
      vatRegime: itemState.vatRegime,
      valueRate: itemState.valueRate
    };
  }

  function fillSelect(sel, items, valueKey, labelKey, current) {
    if (!sel) return;
    sel.innerHTML = items.map(function (it) {
      var v = typeof items[0] === 'string' ? it : it[valueKey];
      var l = typeof items[0] === 'string' ? it : it[labelKey];
      return '<option value="' + v + '"' + (String(v) === String(current) ? ' selected' : '') + '>' + l + '</option>';
    }).join('');
  }

  function renderCustomFees() {
    var box = $('#customFeeRows');
    if (!box) return;
    box.innerHTML = '';
    itemState.customFees.forEach(function (f, idx) {
      var row = el('div', { class: 'row-3 mt1' });
      row.appendChild(el('div', {}, '<input type="text" aria-label="수수료 이름" value="' + (f.key || '') + '" data-fee-key="' + idx + '">'));
      row.appendChild(el('div', {}, '<input inputmode="decimal" aria-label="수수료율" value="' + f.rate + '" data-fee-rate="' + idx + '">'));
      var sel = el('select', { 'aria-label': '수수료 기준', 'data-fee-base': idx });
      sel.innerHTML = '<option value="item"' + (f.base === 'item' ? ' selected' : '') + '>상품가 기준</option>' +
        '<option value="total"' + (f.base === 'total' ? ' selected' : '') + '>상품+배송 기준</option>' +
        '<option value="shipping"' + (f.base === 'shipping' ? ' selected' : '') + '>배송비 기준</option>';
      row.appendChild(sel);
      var wrap = el('div', { class: 'flex', style: 'gap:6px' });
      wrap.appendChild(row);
      var del = el('button', { type: 'button', class: 'btn ghost small', 'aria-label': '삭제', 'data-fee-del': idx }, '×');
      wrap.appendChild(del);
      box.appendChild(wrap);
    });
    bindMoneyInputs(box);
    $$('[data-fee-key]', box).forEach(function (inp) {
      on(inp, 'input', function () { itemState.customFees[+inp.dataset.feeKey].key = inp.value; renderItem(); });
    });
    $$('[data-fee-rate]', box).forEach(function (inp) {
      on(inp, 'input', function () { itemState.customFees[+inp.dataset.feeRate].rate = S.num(inp.value); renderItem(); });
    });
    $$('[data-fee-base]', box).forEach(function (inp) {
      on(inp, 'change', function () { itemState.customFees[+inp.dataset.feeBase].base = inp.value; renderItem(); });
    });
    $$('[data-fee-del]', box).forEach(function (b) {
      on(b, 'click', function () {
        itemState.customFees.splice(+b.dataset.feeDel, 1);
        if (!itemState.customFees.length) itemState.customFees.push({ key: '수수료', rate: 0, base: 'total', vatExcl: false });
        renderCustomFees(); renderItem();
      });
    });
  }

  function renderItem() {
    var ch = S.getChannel(itemState.channelId);
    $('#itemChannelHint').textContent = ch.hint || '';
    $('#smartstoreOpts').classList.toggle('hidden', itemState.channelId !== 'smartstore');
    $('#coupangOpts').classList.toggle('hidden', itemState.channelId !== 'coupang');
    $('#customFees').classList.toggle('hidden', itemState.channelId !== 'custom');
    $('#simpleRateField').hidden = itemState.vatRegime !== 'simple';

    var r = S.perItem(itemInput());
    var profit = Math.round(r.profit);
    var hero = $('#itemHero');
    hero.classList.toggle('negative', profit < 0);
    $('#itemProfit').textContent = won(profit);
    $('#itemProfitSub').textContent = profit < 0
      ? '이 조건에서는 한 건 팔 때마다 ' + won(Math.abs(profit)) + '씩 손해입니다'
      : '매출의 ' + pct(r.marginRate) + ' · 원가 대비 ' + pct(r.markupRate) + ' (부가세 예수금 ' + won(r.vatReserve) + ' 차감 후)';

    $('#itemPayout').textContent = won(r.netPayout);
    $('#itemFee').textContent = won(r.feeTotal);
    $('#itemFeeRate').textContent = '(' + pct(r.feeEffectiveRate, 2) + ')';

    var steps = [{ label: '매출', value: Math.round(r.gross), total: true }];
    steps.push({ label: '수수료', value: -Math.round(r.feeTotal) });
    if (r.cost) steps.push({ label: '원가', value: -Math.round(r.cost) });
    if (r.sellerShipping) steps.push({ label: '배송', value: -Math.round(r.sellerShipping) });
    if (r.packaging) steps.push({ label: '포장', value: -Math.round(r.packaging) });
    if (r.adCost) steps.push({ label: '광고', value: -Math.round(r.adCost) });
    if (r.returnLoss > 0.5) steps.push({ label: '반품', value: -Math.round(r.returnLoss) });
    if (r.vatReserve) steps.push({ label: '부가세', value: -Math.round(r.vatReserve) });
    steps.push({ label: '순이익', value: profit, total: true });
    renderWaterfall($('#itemChart'), steps);

    var rows = [];
    rows.push(['매출 (상품 ' + won(r.price) + ' + 배송 ' + won(r.shipping) + ')', won(r.gross), '']);
    r.feeItems.forEach(function (f) {
      var baseTxt = f.base === 'item' ? '상품가' : (f.base === 'total' ? '상품+배송' : '배송비');
      rows.push([f.key + ' <span class="muted tiny">' + S.fmtPct(f.rate, 3) + (f.vatExcl ? ' +VAT' : '') + ' · ' + baseTxt + '</span>', '-' + won(f.amount), 'neg']);
    });
    rows.push(['마켓 정산 예정액', won(r.netPayout), '']);
    rows.push(['상품 원가', '-' + won(r.cost), 'neg']);
    if (r.sellerShipping) rows.push(['실제 배송비', '-' + won(r.sellerShipping), 'neg']);
    if (r.packaging) rows.push(['포장·부자재', '-' + won(r.packaging), 'neg']);
    if (r.adCost) rows.push(['주문당 광고비', '-' + won(r.adCost), 'neg']);
    if (r.returnLoss > 0.5) rows.push(['반품 손실 <span class="muted tiny">' + pct(r.returnRatePct) + ' × ' + won(r.returnLoss / Math.max(0.0001, r.returnRatePct / 100)) + '</span>', '-' + won(r.returnLoss), 'neg']);
    rows.push(['부가세 예수금 <span class="muted tiny">' + (r.vat.regime === 'general' ? '매출세액−매입세액' : r.vat.regime === 'simple' ? '간이과세' : '면세') + '</span>', '-' + won(r.vatReserve), r.vatReserve ? 'neg' : '']);
    rows.push(['<b>남는 돈</b>', '<b class="' + (profit < 0 ? 'neg' : 'pos') + '">' + won(profit) + '</b>', '']);

    $('#itemList').innerHTML = rows.map(function (x) {
      return '<li><span class="k">' + x[0] + '</span><span class="v ' + x[2] + '">' + x[1] + '</span></li>';
    }).join('');

    $('#itemNote').innerHTML = '<span class="ico">i</span><div>' + r.vat.note +
      ' 수수료에 붙은 부가세는 일반과세자라면 매입세액으로 돌려받습니다(위 예수금에 반영).</div>';

    /* 역산 */
    var target = S.num(itemState.targetMargin);
    var needPrice = S.priceForMargin(itemInput(), target);
    $('#itemTargetPrice').textContent = won(needPrice);
    var bep = S.breakEvenPrice(itemInput());
    $('#itemBep').innerHTML = '손익분기 판매가 <b>' + won(bep) + '</b> · 목표 마진 ' + pct(target) + '%를 내려면 판매가 <b>' + won(needPrice) + '</b> (현재 ' + won(r.price) + ')';

    /* 출처 */
    var srcs = [];
    if (itemState.channelId === 'smartstore') srcs.push(S.META.sources.smartstore, S.META.sources.smartstoreOrderMgmt);
    if (itemState.channelId === 'coupang') srcs.push(S.META.sources.coupang);
    srcs.push(itemState.vatRegime === 'simple' ? S.META.sources.ntsSimple : S.META.sources.ntsVat);
    $('#itemSources').innerHTML = srcs.map(function (s) {
      return '<p><a href="' + s.url + '" target="_blank" rel="noopener nofollow">' + s.label + '</a><br><span class="tiny">' + s.note + '</span></p>';
    }).join('') + '<p class="tiny">요율 확인일 ' + S.META.ratesChecked + ' · 실제 적용 요율은 판매자센터가 우선합니다.</p>';

    /* 모바일 바 */
    var bar = $('#mobileBarItem');
    if (bar) { bar.querySelector('.value').textContent = won(profit); }
    persist(LS.item, itemState);
  }

  function initItem() {
    fillSelect($('#itemChannel'), S.CHANNELS, 'id', 'label', itemState.channelId);
    fillSelect($('#ssSaleType'), S.SS_SALE_FEE, 'id', 'label', itemState.saleType);
    fillSelect($('#ssGrade'), S.SS_GRADES, 'id', 'label', itemState.grade);
    fillSelect($('#cpCategory'), S.COUPANG_CATS, 'id', 'label', itemState.category);
    fillSelect($('#vatRegime'), S.VAT_REGIMES, 'id', 'label', itemState.vatRegime);
    fillSelect($('#valueRate'), S.SIMPLE_RATES, 'valueRate', 'label', itemState.valueRate);

    $$('#itemForm [data-bind]').forEach(function (inp) {
      var key = inp.dataset.bind;
      var isSelect = inp.tagName === 'SELECT';
      var ev = isSelect ? 'change' : 'input';
      on(inp, ev, function () {
        if (!isSelect && inp.getAttribute('inputmode')) inp.value = comma(inp.value);
        itemState[key] = isSelect ? inp.value : inp.value;
        if (key === 'valueRate') itemState.valueRate = S.num(inp.value);
        if (key === 'channelId') { renderCustomFees(); }
        renderItem();
      });
    });
    on($('#addFeeBtn'), 'click', function () {
      itemState.customFees.push({ key: '수수료', rate: 0, base: 'total', vatExcl: false });
      renderCustomFeesActivate();
    });
    function renderCustomFeesActivate() { renderCustomFees(); renderItem(); }
    on($('#resetScenario'), 'click', function () {
      try { localStorage.removeItem(LS.item); } catch (e) {}
      location.href = location.pathname + '#item';
      location.reload();
    });
    on($('#saveScenario'), 'click', function () { persist(LS.item, itemState); toast('이 브라우저에 저장했습니다'); });
    on($('#shareScenario'), 'click', function () {
      var url = location.origin + location.pathname + '#item?s=' + S.encodeState({ item: itemState });
      copyText(url).then(function () { toast('공유 링크를 복사했습니다'); });
    });
    on($('#targetMargin'), 'input', function (e) { itemState.targetMargin = S.num(e.target.value); renderItem(); });

    /* 예시 프리셋 */
    var PRESETS = {
      'smartstore-new': { channelId: 'smartstore', saleType: 'shop', grade: 'zero', price: '29,900', shipping: '3,000',
        cost: '12,000', sellerShipping: '3,000', packaging: '500', adCost: '1,500', returnRate: '3', vatRegime: 'general' },
      'coupang-free': { channelId: 'coupang', category: 'digital', price: '24,900', shipping: '0',
        cost: '11,000', sellerShipping: '2,800', packaging: '400', adCost: '2,500', returnRate: '5', vatRegime: 'general' },
      'offline': { channelId: 'offline', price: '50,000', shipping: '0', cost: '30,000',
        sellerShipping: '0', packaging: '0', adCost: '0', returnRate: '0', vatRegime: 'general' }
    };
    $$('[data-preset]').forEach(function (b) {
      on(b, 'click', function () {
        var p = PRESETS[b.dataset.preset];
        if (!p) return;
        Object.keys(p).forEach(function (k) { itemState[k] = p[k]; });
        $$('#itemForm [data-bind]').forEach(function (inp) {
          var k = inp.dataset.bind;
          if (p[k] !== undefined) inp.value = p[k];
        });
        renderItem();
        toast('예시 값을 채웠습니다. 숫자를 바꿔 보세요');
      });
    });
    on(window, 'beforeprint', function () {
      var pd = $('#printDate');
      if (pd) pd.textContent = new Date().toLocaleDateString('ko-KR');
    });
    bindMoneyInputs($('#panel-item'));
    renderCustomFees();
    renderItem();
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve) {
      var ta = el('textarea', { style: 'position:fixed;opacity:0' });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      resolve();
    });
  }

  /* ── ② 채널 비교 ─────────────────────────────────────── */
  var compareState = {
    price: 29900, shipping: 3000, cost: 12000, sellerShipping: 3000,
    packaging: 500, adCost: 0, returnRate: 3, vatRegime: 'general',
    channels: ['smartstore', 'coupang', 'ownmall', 'offline']
  };

  function renderCompare() {
    var inp = {
      price: S.num(compareState.price), shipping: S.num(compareState.shipping),
      cost: S.num(compareState.cost), sellerShipping: S.num(compareState.sellerShipping),
      packaging: S.num(compareState.packaging), adCost: S.num(compareState.adCost),
      returnRate: S.num(compareState.returnRate), vatRegime: compareState.vatRegime
    };
    var results = S.compareChannels(inp, compareState.channels);
    var best = results[0];
    $('#compareBest').textContent = best.channelLabel;
    $('#compareBestSub').textContent = '한 건 순이익 ' + won(Math.round(best.profit)) + ' · 마진 ' + pct(best.marginRate);

    var tb = $('#compareTable tbody');
    tb.innerHTML = results.map(function (r, i) {
      return '<tr class="' + (i === 0 ? 'best' : '') + '">' +
        '<td>' + r.channelLabel + (i === 0 ? ' <span class="chip ok">최고</span>' : '') + '</td>' +
        '<td class="num">' + won(Math.round(r.netPayout)) + '</td>' +
        '<td class="num">' + pct(r.feeEffectiveRate, 2) + '</td>' +
        '<td class="num ' + (r.profit < 0 ? 'neg' : '') + '">' + won(Math.round(r.profit)) + '</td>' +
        '<td class="num">' + pct(r.marginRate) + '</td></tr>';
    }).join('');
    persist(LS.compare, compareState);
  }

  function initCompare() {
    fillSelect($('#cVat'), S.VAT_REGIMES, 'id', 'label', compareState.vatRegime);
    $$('#compareForm [data-cbind]').forEach(function (inp) {
      var key = inp.dataset.cbind;
      on(inp, inp.tagName === 'SELECT' ? 'change' : 'input', function () {
        if (inp.tagName !== 'SELECT' && inp.getAttribute('inputmode')) inp.value = comma(inp.value);
        compareState[key] = inp.value;
        renderCompare();
      });
    });
    bindMoneyInputs($('#panel-compare'));
    renderCompare();
  }

  /* ── ③ 월 손익 ──────────────────────────────────────── */
  var monthlyState = {
    rows: [{ channelId: 'smartstore', sales: 12000000 }, { channelId: 'coupang', sales: 6000000 }],
    costRate: 40, aov: 30000, returnRate: 3, returnUnitLoss: 6000, adSpend: 0,
    fixedCosts: [{ name: '임대료', amount: 1500000 }, { name: '인건비', amount: 2000000 }],
    vatRegime: 'general', valueRate: 15, targetProfit: 3000000
  };

  function renderMonthlyRows() {
    var tb = $('#monthlyRows');
    if (!tb) return;
    tb.innerHTML = '';
    monthlyState.rows.forEach(function (row, idx) {
      var tr = el('tr');
      var td1 = el('td');
      var sel = el('select', { 'aria-label': '채널', 'data-mrow-ch': idx });
      sel.innerHTML = S.CHANNELS.filter(function (c) { return c.id !== 'custom'; }).map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === row.channelId ? ' selected' : '') + '>' + c.label + '</option>';
      }).join('');
      td1.appendChild(sel);
      var td2 = el('td');
      var inp = el('input', { inputmode: 'numeric', 'aria-label': '월 매출', 'data-mrow-sales': idx, style: 'text-align:right' });
      inp.value = comma(row.sales);
      td2.appendChild(inp);
      var td3 = el('td');
      var del = el('button', { type: 'button', class: 'btn ghost small', 'data-mrow-del': idx, 'aria-label': '행 삭제' }, '×');
      td3.appendChild(del);
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
      tb.appendChild(tr);
    });
    bindMoneyInputs(tb);
    $$('[data-mrow-ch]', tb).forEach(function (s) {
      on(s, 'change', function () { monthlyState.rows[+s.dataset.mrowCh].channelId = s.value; renderMonthly(); });
    });
    $$('[data-mrow-sales]', tb).forEach(function (s) {
      on(s, 'input', function () { monthlyState.rows[+s.dataset.mrowSales].sales = S.num(s.value); renderMonthly(); });
    });
    $$('[data-mrow-del]', tb).forEach(function (b) {
      on(b, 'click', function () {
        monthlyState.rows.splice(+b.dataset.mrowDel, 1);
        if (!monthlyState.rows.length) monthlyState.rows.push({ channelId: 'smartstore', sales: 0 });
        renderMonthlyRows(); renderMonthly();
      });
    });
  }

  function renderFixedRows() {
    var box = $('#fixedRows');
    if (!box) return;
    box.innerHTML = '';
    monthlyState.fixedCosts.forEach(function (f, idx) {
      var row = el('div', { class: 'row mt1', style: 'grid-template-columns:1.4fr 1fr auto;gap:8px' });
      row.appendChild(el('div', {}, '<input type="text" aria-label="고정비 이름" value="' + (f.name || '') + '" data-fixed-name="' + idx + '" placeholder="예: 임대료">'));
      row.appendChild(el('div', {}, '<input inputmode="numeric" aria-label="고정비 금액" value="' + comma(f.amount) + '" data-fixed-amount="' + idx + '">'));
      row.appendChild(el('div', {}, '<button type="button" class="btn ghost small" data-fixed-del="' + idx + '" aria-label="삭제">×</button>'));
      box.appendChild(row);
    });
    bindMoneyInputs(box);
    $$('[data-fixed-name]', box).forEach(function (i) {
      on(i, 'input', function () { monthlyState.fixedCosts[+i.dataset.fixedName].name = i.value; renderMonthly(); });
    });
    $$('[data-fixed-amount]', box).forEach(function (i) {
      on(i, 'input', function () { monthlyState.fixedCosts[+i.dataset.fixedAmount].amount = S.num(i.value); renderMonthly(); });
    });
    $$('[data-fixed-del]', box).forEach(function (b) {
      on(b, 'click', function () { monthlyState.fixedCosts.splice(+b.dataset.fixedDel, 1); renderFixedRows(); renderMonthly(); });
    });
  }

  function renderMonthly() {
    var res = S.monthly({
      rows: monthlyState.rows.map(function (r) { return { channelId: r.channelId, sales: S.num(r.sales) }; }),
      costRate: S.num(monthlyState.costRate),
      aov: S.num(monthlyState.aov),
      returnRate: S.num(monthlyState.returnRate),
      returnUnitLoss: S.num(monthlyState.returnUnitLoss),
      adSpend: S.num(monthlyState.adSpend),
      fixedCosts: monthlyState.fixedCosts,
      vatRegime: monthlyState.vatRegime,
      valueRate: monthlyState.valueRate,
      targetProfit: S.num(monthlyState.targetProfit)
    });

    var op = Math.round(res.operating);
    $('#monthlyHero').classList.toggle('negative', op < 0);
    $('#monthlyOperating').textContent = won(op);
    $('#monthlyOperatingSub').textContent = '매출의 ' + pct(res.operatingRate) + ' · 부가세 예수금까지 빼면 ' + won(Math.round(res.cashAfterVat));
    $('#monthlySales').textContent = won(Math.round(res.salesTotal), { compact: true });
    $('#monthlyVat').textContent = won(Math.round(res.vatReserve), { compact: true });
    $('#monthlyBep').textContent = res.bepSales ? won(Math.round(res.bepSales), { compact: true }) : '—';
    $('#monthlyBepDay').textContent = res.bepSales ? won(Math.round(res.bepSales / 30), { compact: true }) : '—';

    renderStack($('#monthlyChart'), [
      { label: '수수료', value: Math.round(res.feeTotal), color: '#ef4444' },
      { label: '원가', value: Math.round(res.costTotal), color: '#f59e0b' },
      { label: '반품', value: Math.round(res.returnLoss), color: '#a855f7' },
      { label: '광고', value: Math.round(res.adSpend), color: '#3b82f6' },
      { label: '고정비', value: Math.round(res.fixedTotal), color: '#64748b' },
      { label: '이익', value: Math.max(0, op), color: '#0e7c66' }
    ]);

    var rows = [
      ['월 매출 (부가세 포함)', won(Math.round(res.salesTotal)), ''],
      ['수수료 합계 <span class="muted tiny">실효 ' + pct(res.feeEffectiveRate, 2) + '</span>', '-' + won(Math.round(res.feeTotal)), 'neg'],
      ['원가 (매출의 ' + pct(res.costRate, 0) + ')', '-' + won(Math.round(res.costTotal)), 'neg'],
      ['반품 손실 <span class="muted tiny">' + pct(res.returnRatePct) + ' · ' + Math.round(res.orders) + '건 기준</span>', '-' + won(Math.round(res.returnLoss)), 'neg'],
      ['광고비', '-' + won(Math.round(res.adSpend)), 'neg'],
      ['공헌이익 <span class="muted tiny">' + pct(res.contributionRate) + '</span>', won(Math.round(res.contribution)), ''],
      ['고정비' + (res.serviceFee ? ' (서비스 이용료 포함)' : ''), '-' + won(Math.round(res.fixedTotal)), 'neg'],
      ['<b>영업이익</b>', '<b class="' + (op < 0 ? 'neg' : 'pos') + '">' + won(op) + '</b>', ''],
      ['부가세 예수금', '-' + won(Math.round(res.vatReserve)), 'neg'],
      ['부가세까지 뗀 현금', won(Math.round(res.cashAfterVat)), res.cashAfterVat < 0 ? 'neg' : 'pos']
    ];
    $('#monthlyList').innerHTML = rows.map(function (x) {
      return '<li><span class="k">' + x[0] + '</span><span class="v ' + x[2] + '">' + x[1] + '</span></li>';
    }).join('');

    $('#monthlyNote').innerHTML = '<span class="ico">i</span><div>' +
      (res.bepSales > 0
        ? '고정비를 회수하는 손익분기 매출은 <b>' + won(Math.round(res.bepSales)) + '</b>(하루 ' + won(Math.round(res.bepSales / 30)) + ')입니다. 목표 이익 ' + won(res.targetProfit) + '을 내려면 매출 <b>' + won(Math.round(res.targetSales)) + '</b>이 필요합니다.'
        : '공헌이익이 0 이하입니다. 이 구조에서는 많이 팔수록 손해이므로 판매가·원가·수수료를 먼저 손봐야 합니다.') +
      ' ' + res.vat.note + '</div>';

    var tb = $('#monthlyTable tbody');
    tb.innerHTML = res.rows.map(function (r) {
      return '<tr><td>' + r.channelLabel + '</td><td class="num">' + won(Math.round(r.sales)) + '</td><td class="num">' + won(Math.round(r.fees)) + '</td><td class="num">' + pct(r.effectiveRate, 2) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="muted">채널을 추가해 주세요</td></tr>';

    persist(LS.monthly, monthlyState);
  }

  function initMonthly() {
    fillSelect($('#mVat'), S.VAT_REGIMES, 'id', 'label', monthlyState.vatRegime);
    $$('#monthlyForm [data-mbind]').forEach(function (inp) {
      var key = inp.dataset.mbind;
      on(inp, inp.tagName === 'SELECT' ? 'change' : 'input', function () {
        if (inp.tagName !== 'SELECT' && inp.getAttribute('inputmode')) inp.value = comma(inp.value);
        monthlyState[key] = inp.value;
        renderMonthly();
      });
    });
    on($('#addMonthRow'), 'click', function () {
      monthlyState.rows.push({ channelId: 'ownmall', sales: 0 });
      renderMonthlyRows(); renderMonthly();
    });
    on($('#addFixedBtn'), 'click', function () {
      monthlyState.fixedCosts.push({ name: '', amount: 0 });
      renderFixedRows(); renderMonthly();
    });
    on($('#monthlyPrint'), 'click', function () {
      showTab('monthly');
      setTimeout(function () { window.print(); }, 60);
    });
    bindMoneyInputs($('#panel-monthly'));
    renderMonthlyRows();
    renderFixedRows();
    renderMonthly();
  }

  /* 한국 엑셀은 CSV를 EUC-KR(CP949)로 저장하는 경우가 많습니다.
     UTF-8로 엄격 디코딩을 시도하고, 실패하면 EUC-KR로 읽습니다. */
  function decodeBytes(buffer) {
    var bytes = new Uint8Array(buffer);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      try { return new TextDecoder('euc-kr').decode(bytes); }
      catch (e2) { return new TextDecoder('utf-8').decode(bytes); }
    }
  }
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () { done(decodeBytes(reader.result)); };
    reader.onerror = function () { toast('파일을 읽지 못했습니다'); };
    reader.readAsArrayBuffer(file);
  }

  /* ── ④ 정산 대조 ─────────────────────────────────────── */
  var reconState = { csv: null, map: {}, channelId: 'smartstore', tolerance: 100, result: null };

  function fillMapping() {
    var header = reconState.csv ? reconState.csv.header : [];
    var opts = ['<option value="">(없음)</option>'].concat(header.map(function (h) {
      return '<option value="' + h + '">' + h + '</option>';
    })).join('');
    ['#mapId', '#mapDate', '#mapPrice', '#mapShipping', '#mapActual'].forEach(function (sel) {
      var node = $(sel);
      if (node) node.innerHTML = opts;
    });
    /* 자동 추정 */
    function guess(keys) {
      for (var i = 0; i < header.length; i++) {
        var h = header[i].replace(/\s/g, '').toLowerCase();
        for (var j = 0; j < keys.length; j++) if (h.indexOf(keys[j]) >= 0) return header[i];
      }
      return '';
    }
    var map = {
      id: guess(['주문번호', '주문', 'order', 'id']),
      date: guess(['주문일', '날짜', '일자', 'date']),
      price: guess(['판매가', '상품가', '결제', 'price', 'amount']),
      shipping: guess(['배송비', 'shipping']),
      actual: guess(['정산액', '입금', '지급', 'payout', 'settle', 'net'])
    };
    Object.keys(map).forEach(function (k) {
      if (map[k]) reconState.map[k] = map[k];
      var sel = $('[data-map="' + k + '"]');
      if (sel && map[k]) sel.value = map[k];
    });
  }

  function runReconcile() {
    if (!reconState.csv || !reconState.csv.rows.length) { toast('먼저 CSV를 넣어 주세요'); return; }
    if (!reconState.map.price || !reconState.map.actual) { toast('판매가 열과 정산액 열을 골라 주세요'); return; }
    var res = S.reconcile(reconState.csv.rows, reconState.map, {
      channelId: reconState.channelId,
      tolerance: S.num(reconState.tolerance)
    });
    reconState.result = res;
    renderRecon(res);
  }

  function renderRecon(res) {
    var s = res.summary;
    var hero = $('#reconHero');
    hero.style.background = s.clean
      ? 'linear-gradient(160deg,#0e7c66,#12a184)'
      : 'linear-gradient(160deg,#b45309,#f59e0b)';
    $('#reconHeadline').textContent = s.clean ? '차이 없음' : s.flagged + '건 확인 필요';
    $('#reconSub').textContent = s.clean
      ? '모든 주문이 기대 정산액과 허용 오차 안에서 맞습니다'
      : '기대 정산액과 실제 입금액이 ' + won(Math.round(s.diff)) + ' 차이납니다';
    $('#reconCount').textContent = s.count + '건';
    $('#reconDiff').textContent = won(Math.round(s.diff));
    $('#reconRate').textContent = pct(s.effectiveRate, 2);
    $('#reconFlagged').textContent = s.flagged + '건';

    var tb = $('#reconTable tbody');
    var items = res.items.slice(0, 300);
    tb.innerHTML = items.map(function (it) {
      return '<tr class="' + (it.flagged ? 'flagged' : '') + '">' +
        '<td>' + it.no + '</td>' +
        '<td>' + (it.id || it.date || '—') + '</td>' +
        '<td class="num">' + won(it.price + it.shipping) + '</td>' +
        '<td class="num">' + won(Math.round(it.expected)) + '</td>' +
        '<td class="num">' + won(Math.round(it.actual)) + '</td>' +
        '<td class="num" style="color:' + (it.flagged ? 'var(--danger)' : 'inherit') + '">' + (it.diff > 0 ? '+' : '') + won(Math.round(it.diff)) + '</td></tr>';
    }).join('');
    $('#exportCsv').disabled = false;
    $('#reconHint').textContent = res.items.length > 300 ? '표에는 300건까지만 표시합니다(CSV에는 전체 포함)' : '';
  }

  function loadCsvText(text) {
    var parsed = S.parseCsv(text);
    if (!parsed.rows.length) { toast('읽을 수 있는 행이 없습니다'); return; }
    reconState.csv = parsed;
    $('#mapBox').classList.remove('hidden');
    $('#clearCsv').classList.remove('hidden');
    fillMapping();
    toast(parsed.rows.length + '행을 읽었습니다. 열을 확인해 주세요');
  }

  /* 예시 데이터: 실제 수수료 계산으로 만든 뒤 2건에만 차이를 심습니다. */
  function buildSampleCsv() {
    var orders = [
      ['20261201-0001', '2026-12-01', 29900, 3000],
      ['20261201-0002', '2026-12-01', 19900, 3000],
      ['20261202-0003', '2026-12-02', 45900, 0],
      ['20261202-0004', '2026-12-02', 29900, 3000],
      ['20261203-0005', '2026-12-03', 12000, 3000],
      ['20261203-0006', '2026-12-03', 88000, 0],
      ['20261204-0007', '2026-12-04', 15900, 3000],
      ['20261204-0008', '2026-12-04', 35900, 3000],
      ['20261205-0009', '2026-12-05', 50000, 0],
      ['20261205-0010', '2026-12-05', 29900, 3000],
      ['20261206-0011', '2026-12-06', 24000, 2500],
      ['20261206-0012', '2026-12-06', 19900, 0]
    ];
    var fees = S.channelDefaultFees('smartstore', { grade: 'zero', saleType: 'shop' });
    var lines = ['주문번호,주문일,판매가,배송비,정산액'];
    orders.forEach(function (o, i) {
      var expected = o[2] + o[3] - S.feeBreakdown(o[2], o[3], fees).total;
      var actual = expected;
      if (i === 3) actual = expected - 2000;   // 판매자 부담 쿠폰
      if (i === 8) actual = expected - 1000;   // 정산 보류
      lines.push([o[0], o[1], o[2], o[3], actual].join(','));
    });
    return lines.join('\n');
  }

  function exportCsv() {
    if (!reconState.result) return;
    var head = '번호,주문번호,날짜,판매가,배송비,기대정산액,실제정산액,차액,확인필요\n';
    var body = reconState.result.items.map(function (it) {
      return [it.no, it.id, it.date, it.price, it.shipping, Math.round(it.expected), Math.round(it.actual), Math.round(it.diff), it.flagged ? 'Y' : ''].join(',');
    }).join('\n');
    var blob = new Blob(['\uFEFF' + head + body], { type: 'text/csv;charset=utf-8' });
    var a = el('a', { href: URL.createObjectURL(blob), download: '정산대조결과.csv' });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function initReconcile() {
    fillSelect($('#rChannel'), S.CHANNELS.filter(function (c) { return c.id !== 'custom'; }), 'id', 'label', reconState.channelId);
    var dz = $('#dropzone');
    var fileInput = $('#fileInput');
    on(dz, 'click', function () { fileInput.click(); });
    on(dz, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
    on(fileInput, 'change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      readFileText(f, loadCsvText);
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      on(dz, ev, function (e) { e.preventDefault(); dz.classList.add('drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      on(dz, ev, function (e) { e.preventDefault(); dz.classList.remove('drag'); });
    });
    on(dz, 'drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      readFileText(f, loadCsvText);
    });
    on($('#loadSample'), 'click', function () { loadCsvText(buildSampleCsv()); });
    on($('#pasteCsvBtn'), 'click', function () {
      var ta = $('#csvPaste');
      ta.classList.toggle('hidden');
      if (!ta.classList.contains('hidden')) ta.focus();
    });
    on($('#csvPaste'), 'input', debounce(function (e) {
      if (e.target.value.trim().length > 20) loadCsvText(e.target.value);
    }, 500));
    on($('#clearCsv'), 'click', function () {
      reconState.csv = null; reconState.result = null;
      $('#mapBox').classList.add('hidden');
      $('#clearCsv').classList.add('hidden');
      $('#reconTable tbody').innerHTML = '';
      $('#exportCsv').disabled = true;
      $('#reconHeadline').textContent = '파일을 넣어 주세요';
      $('#reconSub').textContent = '—';
    });
    $$('[data-map]').forEach(function (sel) {
      on(sel, 'change', function () { reconState.map[sel.dataset.map] = sel.value; });
    });
    on($('#rChannel'), 'change', function () { reconState.channelId = $('#rChannel').value; });
    on($('#rTolerance'), 'input', function () { reconState.tolerance = S.num($('#rTolerance').value); });
    on($('#runReconcile'), 'click', runReconcile);
    on($('#exportCsv'), 'click', exportCsv);
  }

  /* ── 저장 / 복원 ─────────────────────────────────────── */
  function persist(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) {}
  }
  function restore(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function applySaved() {
    var it = restore(LS.item); if (it) Object.assign(itemState, it);
    var cp = restore(LS.compare); if (cp) Object.assign(compareState, cp);
    var mo = restore(LS.monthly); if (mo) Object.assign(monthlyState, mo);
    function put(inp, val) {
      if (val === undefined || val === null) return;
      inp.value = (inp.getAttribute && inp.getAttribute('inputmode')) ? comma(val) : val;
    }
    if (it) {
      $$('#itemForm [data-bind]').forEach(function (inp) {
        var k = inp.dataset.bind;
        put(inp, itemState[k]);
      });
      $('#targetMargin').value = itemState.targetMargin;
    }
    if (cp) $$('#compareForm [data-cbind]').forEach(function (inp) {
      put(inp, compareState[inp.dataset.cbind]);
    });
    if (mo) $$('#monthlyForm [data-mbind]').forEach(function (inp) {
      put(inp, monthlyState[inp.dataset.mbind]);
    });
  }
  function applyShared() {
    var q = (location.hash || '');
    var idx = q.indexOf('?s=');
    if (idx < 0) {
      var search = new URLSearchParams(location.search);
      if (!search.get('s')) return;
      var st = S.decodeState(search.get('s'));
      if (st && st.item) Object.assign(itemState, st.item);
      return;
    }
    var st2 = S.decodeState(q.slice(idx + 3));
    if (st2 && st2.item) Object.assign(itemState, st2.item);
  }

  /* ── 부트 ───────────────────────────────────────────── */
  function boot() {
    initTheme();
    applySaved();
    applyShared();
    initItem();
    initCompare();
    initMonthly();
    initReconcile();
    initTabs();
    bindMoneyInputs(document);
    /* 값이 비어 있는 입력은 저장값으로 채움 */
    $$('#itemForm [data-bind]').forEach(function (inp) {
      var k = inp.dataset.bind;
      if ((inp.value === '' || inp.value === undefined) && itemState[k] !== undefined) inp.value = itemState[k];
    });
    renderItem(); renderCompare(); renderMonthly();
    window.SettleApp = { showTab: showTab, reload: function () { renderItem(); renderCompare(); renderMonthly(); } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
