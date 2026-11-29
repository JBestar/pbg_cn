/**
 * Mobile management page: profile + menu grid + history/point panels.
 */
(function () {
  'use strict';

  var hooks = {
    toast: null,
    api: null,
    logout: null,
    onBalance: null,
    onNavigate: null,
  };

  var state = {
    member: { uid: '', name: '', balance: 0, point: 0 },
    busy: false,
    panel: null,
    liveTimer: null,
    betsAllSeq: 0,
    betsAllRows: [],
    betsAllPick: 0,
    winsSeq: 0,
    inquirySeq: 0,
  };

  function I18N() { return window.PBGM_I18N; }
  function $(id) { return document.getElementById(id); }
  function $all(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function toast(msg) {
    if (typeof hooks.toast === 'function') hooks.toast(msg);
  }

  function fmtMoney(n) {
    var lang = I18N().getLang();
    var loc = lang === 'zh' ? 'zh-CN' : (lang === 'en' ? 'en-US' : 'ko-KR');
    return (Number(n) || 0).toLocaleString(loc, { maximumFractionDigits: 0 }) + 'u';
  }

  function fmtPoint(n) {
    var lang = I18N().getLang();
    var loc = lang === 'zh' ? 'zh-CN' : (lang === 'en' ? 'en-US' : 'ko-KR');
    return (Number(n) || 0).toLocaleString(loc, { maximumFractionDigits: 2 });
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function modeLabel(mode) {
    var m = parseInt(mode, 10) || 0;
    var t = function (k) { return I18N().t(k); };
    var P = t('markP') || 'P';
    var B = t('markB') || 'B';
    var map = {
      1: t('room1Title') + ' ' + P,
      2: t('room1Title') + ' ' + B,
      3: t('room2Title') + ' ' + P,
      4: t('room2Title') + ' ' + B,
      5: t('room1Title') + '+' + t('room2Title') + ' ' + P + '+' + P,
      6: t('room1Title') + '+' + t('room2Title') + ' ' + B + '+' + P,
      7: t('room1Title') + '+' + t('room2Title') + ' ' + P + '+' + B,
      8: t('room1Title') + '+' + t('room2Title') + ' ' + B + '+' + B,
      9: t('room3Title') + ' ' + P,
      10: t('room3Title') + ' ' + B,
      11: t('room4Title') + ' ' + P,
      12: t('room4Title') + ' ' + B,
      13: t('room3Title') + '+' + t('room4Title') + ' ' + P + '+' + P,
      14: t('room3Title') + '+' + t('room4Title') + ' ' + B + '+' + P,
      15: t('room3Title') + '+' + t('room4Title') + ' ' + P + '+' + B,
      16: t('room3Title') + '+' + t('room4Title') + ' ' + B + '+' + B,
    };
    if (map[m]) return map[m];
    if (m >= 30 && m <= 39) return t('betNumberGame') + ' ' + (m - 30);
    return '#' + m;
  }

  function stateMeta(st) {
    st = parseInt(st, 10) || 0;
    if (st === 1) return { cls: 'is-wait', key: 'mgmtStateWait' };
    if (st === 2) return { cls: 'is-lose', key: 'mgmtStateLose' };
    if (st === 3) return { cls: 'is-win', key: 'mgmtStateWin' };
    if (st === 4) return { cls: 'is-cancel', key: 'mgmtStateCancel' };
    return { cls: '', key: '' };
  }

  function renderProfile() {
    var m = state.member || {};
    var uid = $('mgmtUserId');
    var bal = $('mgmtBalance');
    var pt = $('mgmtPoint');
    if (uid) uid.textContent = m.uid || m.name || '-';
    if (bal) bal.textContent = fmtMoney(m.balance);
    if (pt) pt.textContent = fmtPoint(m.point) + 'u';
  }

  function showGrid(show) {
    var grid = $('mgmtGrid');
    if (grid) grid.hidden = !show;
  }

  function closePanel() {
    state.panel = null;
    var panel = $('mgmtPanel');
    if (panel) panel.hidden = true;
    showGrid(true);
  }

  function openPanel(title, html) {
    var panel = $('mgmtPanel');
    var titleEl = $('mgmtPanelTitle');
    var body = $('mgmtPanelBody');
    if (!panel || !body) return;
    if (titleEl) titleEl.textContent = title || '';
    body.innerHTML = html || '';
    panel.hidden = false;
    showGrid(false);
  }

  function soonHtml() {
    return '<p class="m-mgmt-soon">' + esc(I18N().t('mgmtSoon')) + '</p>';
  }

  function openSoon(titleKey) {
    state.panel = 'soon';
    openPanel(I18N().t(titleKey), soonHtml());
  }

  function chargeStateLabel(st) {
    st = parseInt(st, 10);
    if (st === 0) return I18N().t('mgmtChargeWait');
    if (st === 1) return I18N().t('mgmtChargeOk');
    if (st === 2) return I18N().t('mgmtChargeRefuse');
    return '-';
  }

  function chargeStateCls(st) {
    st = parseInt(st, 10);
    if (st === 0) return 'is-wait';
    if (st === 1) return 'is-win';
    if (st === 2) return 'is-cancel';
    return '';
  }

  function renderChargeForm(rows) {
var uid = (state.member && (state.member.uid || state.member.name)) || '-';
var html = ''
  + '<div class="m-charge">'
  + '<div class="m-charge-row m-capsule m-charge-capsule">'
  + '<label class="m-mgmt-label">' + esc(I18N().t('mgmtChargeAmount')) + '</label>'
  + '<input type="text" id="mChargeAmount" class="m-charge-input" value="0" inputmode="numeric" readonly />'
  + '</div>'
  + '<div class="m-charge-presets" id="mChargePresets">'
  + [10, 30, 50, 100, 500, 1000, 5000, 10000].map(function (n) {
    return '<button type="button" class="m-charge-preset" data-charge-amt="' + n + '">' + n + 'u</button>';
  }).join('')
  + '</div>'
  + '<div class="m-charge-row m-capsule m-charge-capsule">'
  + '<label class="m-mgmt-label">' + esc(I18N().t('mgmtChargeId')) + '</label>'
  + '<input type="text" class="m-charge-input" value="' + esc(uid) + '" readonly />'
  + '</div>'
  + '<div class="m-charge-actions">'
  + '<button type="button" class="m-mgmt-btn m-mgmt-btn--ok" id="mChargeSubmit">' + esc(I18N().t('mgmtCharge')) + '</button>'
  + '<button type="button" class="m-mgmt-btn m-mgmt-btn--danger" id="mChargeCancel">' + esc(I18N().t('mgmtCancel')) + '</button>'
  + '<button type="button" class="m-mgmt-btn m-charge-account" id="mChargeAccount">' + esc(I18N().t('mgmtChargeAccount')) + '</button>'
  + '</div>'
  // ▼ 여기부터 신청내역 카드 구조로 변경
  + '<div class="m-section-card m-charge-hist-card">'
  +   '<div class="m-section-card__header">'
  +     '<div class="m-section-card__badge">'
  +       '<span class="m-section-card__icon" aria-hidden="true">'
  +         '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">'
  +           '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 14H7v-2h10v2zm0-4H7v-2h10v2zm0-4H7V7h10v2z"/>'
  +         '</svg>'
  +       '</span>'
  +       '<span>' + esc(I18N().t('mgmtChargeHist')) + '</span>'
  +     '</div>'
  +   '</div>'
  +   '<div class="m-section-card__body">'
  +     '<div class="m-table-wrap m-charge-table-wrap"><table class="m-charge-table"><thead><tr>'
  +     '<th>' + esc(I18N().t('mgmtChargeColAmount')) + '</th>'
  +     '<th>' + esc(I18N().t('mgmtChargeColState')) + '</th>'
  +     '<th>' + esc(I18N().t('mgmtChargeColReq')) + '</th>'
  +     '<th>' + esc(I18N().t('mgmtChargeColProc')) + '</th>'
  +     '</tr></thead><tbody id="mChargeHistBody">';

    if (!rows || !rows.length) {
      html += '<tr><td colspan="4" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
    } else {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        html += '<tr>'
          + '<td>' + esc((Number(r.amount) || 0).toLocaleString()) + '</td>'
          + '<td><span class="m-charge-badge ' + chargeStateCls(r.state) + '">' + esc(chargeStateLabel(r.state)) + '</span></td>'
          + '<td>' + esc(r.requested_at || '-') + '</td>'
          + '<td>' + esc(r.processed_at || '-') + '</td>'
          + '</tr>';
      }
    }
    html += '</tbody></table></div></div>';
    return html;
  }

  function bindChargeUi() {
    var amount = 0;
    var input = $('mChargeAmount');
    function setAmount(n) {
      amount = Math.max(0, n | 0);
      if (input) input.value = amount > 0 ? String(amount) + 'u' : '0';
    }
    setAmount(0);
    $all('[data-charge-amt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setAmount(amount + (parseInt(btn.getAttribute('data-charge-amt'), 10) || 0));
      });
    });
    var cancel = $('mChargeCancel');
    if (cancel) {
      cancel.addEventListener('click', function () { setAmount(0); });
    }
    var submit = $('mChargeSubmit');
    if (submit) {
      submit.addEventListener('click', function () { doChargeRequest(amount); });
    }
    var acc = $('mChargeAccount');
    if (acc) {
      acc.addEventListener('click', doAccountRequest);
    }
  }

  function formatDateTwoLines(dtStr) {
    if (!dtStr || dtStr === '-') return '-';
    var parts = String(dtStr).trim().split(/\s+/);
    if (parts.length >= 2) {
      return '<span class="m-dt-date">' + esc(parts[0]) + '</span>'
          + '<span class="m-dt-time">' + esc(parts[1]) + '</span>';
    }
    return esc(dtStr);
  }

  function fillChargeHistory(rows) {
    var tbody = $('mChargeHistBody');
    if (!tbody) return;
    if (!rows || !rows.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
      return;
    }
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      html += '<tr>'
        + '<td>' + esc((Number(r.amount) || 0).toLocaleString()) + '</td>'
        + '<td><span class="m-charge-badge ' + chargeStateCls(r.state) + '">' + esc(chargeStateLabel(r.state)) + '</span></td>'
        + '<td class="m-td-dt">' + formatDateTwoLines(r.requested_at) + '</td>'
        + '<td class="m-td-dt">' + formatDateTwoLines(r.processed_at) + '</td>'
        + '</tr>';
    }
    tbody.innerHTML = html;
  }

  function openCharge() {
    // Hide mgmt overlay panel only — do NOT call closePanel()
    // (closePanel nulls state.panel and would abort the charge_list callback)
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    state.panel = 'charge';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('charge');

    var body = $('chargePageBody');
    if (!body) return;
    // Paint form immediately; history fills async
    body.innerHTML = renderChargeForm([]);
    bindChargeUi();
    var hist = $('mChargeHistBody');
    if (hist) {
      hist.innerHTML = '<tr><td colspan="4" class="m-charge-empty">' + esc(I18N().t('mgmtLoading')) + '</td></tr>';
    }

    if (typeof hooks.api !== 'function') {
      fillChargeHistory([]);
      return;
    }
    hooks.api('charge_list', { qs: '&limit=30' }).then(function (r) {
      if (state.panel !== 'charge') return;
      var json = (r && r.json) || {};
      var rows = (json.status === 'success' && Array.isArray(json.data)) ? json.data : [];
      fillChargeHistory(rows);
    }, function () {
      if (state.panel !== 'charge') return;
      fillChargeHistory([]);
    });
  }

  function closeChargePage() {
    if (state.panel === 'charge') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function renderExchangeForm(rows) {
    var uid = (state.member && (state.member.uid || state.member.name)) || '-';
    var html = ''
      + '<div class="m-charge">'
      // 1. 환전금액 캡슐
      + '<div class="m-charge-row m-capsule m-charge-capsule">'
      + '<label class="m-mgmt-label">' + esc(I18N().t('mgmtExchangeAmount')) + '</label>'
      + '<input type="text" id="mExchangeAmount" class="m-charge-input" value="0" inputmode="numeric" readonly />'
      + '</div>'
      // 2. 금액 프리셋 버튼
      + '<div class="m-charge-presets" id="mExchangePresets">'
      + [10, 30, 50, 100, 500, 1000, 5000, 10000].map(function (n) {
        return '<button type="button" class="m-charge-preset" data-exchange-amt="' + n + '">' + n + 'u</button>';
      }).join('')
      + '</div>'
      // 3. 환전 ID 캡슐 (누락되었던 m-mgmt-label 클래스 추가)
      + '<div class="m-charge-row m-capsule m-charge-capsule">'
      + '<label class="m-mgmt-label">' + esc(I18N().t('mgmtExchangeId')) + '</label>'
      + '<input type="text" class="m-charge-input" value="' + esc(uid) + '" readonly />'
      + '</div>'
      // 4. 액션 버튼 (2열 클래스 m-charge-actions--2col 추가)
      + '<div class="m-charge-actions">'
      + '<button type="button" class="m-mgmt-btn m-mgmt-btn--ok" id="mExchangeSubmit">' + esc(I18N().t('mgmtExchangeDo')) + '</button>'
      + '<button type="button" class="m-mgmt-btn m-mgmt-btn--danger" id="mExchangeCancel">' + esc(I18N().t('mgmtCancel')) + '</button>'
      + '</div>'
      // 5. 신청내역 섹션 카드 (충전 페이지와 동일한 구조)
      + '<div class="m-section-card m-charge-hist-card">'
      +   '<div class="m-section-card__header">'
      +     '<div class="m-section-card__badge">'
      +       '<span class="m-section-card__icon" aria-hidden="true">'
      +         '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">'
      +           '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 14H7v-2h10v2zm0-4H7v-2h10v2zm0-4H7V7h10v2z"/>'
      +         '</svg>'
      +       '</span>'
      +       '<span>' + esc(I18N().t('mgmtExchangeHist')) + '</span>'
      +     '</div>'
      +   '</div>'
      +   '<div class="m-section-card__body">'
      +     '<div class="m-table-wrap m-charge-table-wrap"><table class="m-charge-table"><thead><tr>'
      +     '<th>' + esc(I18N().t('mgmtExchangeColAmount')) + '</th>'
      +     '<th>' + esc(I18N().t('mgmtExchangeColState')) + '</th>'
      +     '<th>' + esc(I18N().t('mgmtExchangeColReq')) + '</th>'
      +     '<th>' + esc(I18N().t('mgmtExchangeColProc')) + '</th>'
      +     '</tr></thead><tbody id="mExchangeHistBody">';

    if (!rows || !rows.length) {
      html += '<tr><td colspan="4" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
    } else {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        html += '<tr>'
          + '<td>' + esc((Number(r.amount) || 0).toLocaleString()) + '</td>'
          + '<td><span class="m-charge-badge ' + chargeStateCls(r.state) + '">' + esc(chargeStateLabel(r.state)) + '</span></td>'
          + '<td class="m-td-dt">' + formatDateTwoLines(r.requested_at) + '</td>'
          + '<td class="m-td-dt">' + formatDateTwoLines(r.processed_at) + '</td>'
          + '</tr>';
      }
    }
    html += '</tbody></table></div></div></div></div>';
    return html;
  }


  function bindExchangeUi() {
    var amount = 0;
    var input = $('mExchangeAmount');
    function setAmount(n) {
      amount = Math.max(0, n | 0);
      if (input) input.value = amount > 0 ? String(amount) + 'u' : '0';
    }
    setAmount(0);
    $all('[data-exchange-amt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setAmount(amount + (parseInt(btn.getAttribute('data-exchange-amt'), 10) || 0));
      });
    });
    var cancel = $('mExchangeCancel');
    if (cancel) {
      cancel.addEventListener('click', function () { setAmount(0); });
    }
    var submit = $('mExchangeSubmit');
    if (submit) {
      submit.addEventListener('click', function () { doExchangeRequest(amount); });
    }
  }

  function fillExchangeHistory(rows) {
    var tbody = $('mExchangeHistBody');
    if (!tbody) return;
    if (!rows || !rows.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
      return;
    }
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      html += '<tr>'
        + '<td>' + esc((Number(r.amount) || 0).toLocaleString()) + '</td>'
        + '<td><span class="m-charge-badge ' + chargeStateCls(r.state) + '">' + esc(chargeStateLabel(r.state)) + '</span></td>'
        + '<td class="m-td-dt">' + formatDateTwoLines(r.requested_at) + '</td>'
        + '<td class="m-td-dt">' + formatDateTwoLines(r.processed_at) + '</td>'
        + '</tr>';
    }
    tbody.innerHTML = html;
  }


  function openExchange() {
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    state.panel = 'exchange';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('exchange');

    var body = $('exchangePageBody');
    if (!body) return;
    body.innerHTML = renderExchangeForm([]);
    bindExchangeUi();
    var hist = $('mExchangeHistBody');
    if (hist) {
      hist.innerHTML = '<tr><td colspan="4" class="m-charge-empty">' + esc(I18N().t('mgmtLoading')) + '</td></tr>';
    }

    if (typeof hooks.api !== 'function') {
      fillExchangeHistory([]);
      return;
    }
    hooks.api('exchange_list', { qs: '&limit=30' }).then(function (r) {
      if (state.panel !== 'exchange') return;
      var json = (r && r.json) || {};
      var rows = (json.status === 'success' && Array.isArray(json.data)) ? json.data : [];
      fillExchangeHistory(rows);
    }, function () {
      if (state.panel !== 'exchange') return;
      fillExchangeHistory([]);
    });
  }

  function closeExchangePage() {
    if (state.panel === 'exchange') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function doExchangeRequest(amount) {
    amount = parseInt(amount, 10) || 0;
    if (amount < 1) {
      toast(I18N().t('mgmtExchangeNeedAmount'));
      return;
    }
    var bal = Number(state.member && state.member.balance) || 0;
    if (bal < amount) {
      toast(I18N().msg('BALANCE') || I18N().t('mgmtExchangeFail'));
      return;
    }
    if (!window.confirm(I18N().t('mgmtExchangeConfirm'))) return;
    if (typeof hooks.api !== 'function' || state.busy) return;
    state.busy = true;
    var btn = $('mExchangeSubmit');
    if (btn) btn.disabled = true;
    hooks.api('exchange_request', {
      body: { amount: amount },
    }).then(function (r) {
      state.busy = false;
      if (btn) btn.disabled = false;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        var code = json.code || '';
        toast((code && I18N().msg(code)) || json.message || I18N().t('mgmtExchangeFail'));
        return;
      }
      toast(I18N().t('mgmtExchangeOkMsg'));
      openExchange();
    }, function () {
      state.busy = false;
      if (btn) btn.disabled = false;
      toast(I18N().t('mgmtExchangeFail'));
    });
  }

  function doChargeRequest(amount) {
    amount = parseInt(amount, 10) || 0;
    if (amount < 1) {
      toast(I18N().t('mgmtChargeNeedAmount'));
      return;
    }
    if (!window.confirm(I18N().t('mgmtChargeConfirm'))) return;
    if (typeof hooks.api !== 'function' || state.busy) return;
    state.busy = true;
    var btn = $('mChargeSubmit');
    if (btn) btn.disabled = true;
    hooks.api('charge_request', {
      body: { amount: amount, name: (state.member && state.member.uid) || '' },
    }).then(function (r) {
      state.busy = false;
      if (btn) btn.disabled = false;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        var code = json.code || '';
        toast((code && I18N().msg(code)) || json.message || I18N().t('mgmtChargeFail'));
        return;
      }
      toast(I18N().t('mgmtChargeOkMsg'));
      openCharge();
    }, function () {
      state.busy = false;
      if (btn) btn.disabled = false;
      toast(I18N().t('mgmtChargeFail'));
    });
  }

  function doAccountRequest() {
    if (!window.confirm(I18N().t('mgmtAccountConfirm'))) return;
    if (typeof hooks.api !== 'function' || state.busy) return;
    state.busy = true;
    hooks.api('account_request', { body: {} }).then(function (r) {
      state.busy = false;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        var code = json.code || '';
        toast((code && I18N().msg(code)) || json.message || I18N().t('mgmtAccountFail'));
        return;
      }
      toast(I18N().t('mgmtAccountOk'));
      if (state.panel === 'inquiry') loadInquiry();
    }, function () {
      state.busy = false;
      toast(I18N().t('mgmtAccountFail'));
    });
  }

  function openPointConvert() {
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    state.panel = 'point';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('point');

    var body = $('pointPageBody');
    if (!body) return;
    body.innerHTML = renderPointForm([]);
    bindPointUi();
    var hist = $('mPointHistBody');
    if (hist) {
      hist.innerHTML = '<tr><td colspan="2" class="m-charge-empty">' + esc(I18N().t('mgmtLoading')) + '</td></tr>';
    }

    if (typeof hooks.api !== 'function') {
      fillPointHistory([]);
      return;
    }
    hooks.api('point_convert_list', { qs: '&limit=30' }).then(function (r) {
      if (state.panel !== 'point') return;
      var json = (r && r.json) || {};
      var rows = (json.status === 'success' && Array.isArray(json.data)) ? json.data : [];
      fillPointHistory(rows);
    }, function () {
      if (state.panel !== 'point') return;
      fillPointHistory([]);
    });
  }

  function closePointPage() {
    if (state.panel === 'point') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function renderPointForm(rows) {
    var pt = Number(state.member && state.member.point) || 0;
    var html = ''
      + '<div class="m-charge m-point-page-inner">'
      // 1. 보유 적립포인트 표시
      + '<div class="m-point-have m-bets-roll">'
      +   '<img src="assets/icons/coin.svg" class="m-point-have-icon" width="20" height="20" alt="" aria-hidden="true" />'
      +   '<span class="m-bets-roll-k">' + esc(I18N().t('mgmtPointHave')) + '</span> '
      +   '<span class="m-bets-roll-v" id="mPointHave">' + esc(fmtPoint(pt)) + '</span>'
      + '</div>'
      // 2. 신청포인트 공용 캡슐 + 일반 파랑 '전액' 버튼
      + '<div class="m-point-input-row">'
      +   '<div class="m-charge-row m-capsule m-charge-capsule m-point-capsule">'
      +     '<label class="m-mgmt-label" for="mPointAmount">' + esc(I18N().t('mgmtPointAsk')) + '</label>'
      +     '<input type="text" id="mPointAmount" class="m-charge-input" value="" inputmode="decimal" autocomplete="off" />'
      +   '</div>'
      +   '<button type="button" class="m-charge-account m-point-full-btn" id="mPointFull">' + esc(I18N().t('mgmtPointFull')) + '</button>'
      + '</div>'
      // 3. 신청완료 / 취소 버튼
      + '<div class="m-charge-actions">'
      +   '<button type="button" class="m-mgmt-btn m-mgmt-btn--ok" id="mPointSubmit">' + esc(I18N().t('mgmtPointSubmit')) + '</button>'
      +   '<button type="button" class="m-mgmt-btn m-mgmt-btn--danger" id="mPointCancel">' + esc(I18N().t('mgmtCancel')) + '</button>'
      + '</div>'
      // 4. 전환내역 섹션 카드 + 공용 테이블
      + '<div class="m-section-card m-charge-hist-card m-point-hist-card">'
      +   '<div class="m-section-card__header">'
      +     '<div class="m-section-card__badge">'
      +       '<span class="m-section-card__icon" aria-hidden="true">'
      +         '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">'
      +           '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 14H7v-2h10v2zm0-4H7v-2h10v2zm0-4H7V7h10v2z"/>'
      +         '</svg>'
      +       '</span>'
      +       '<span>' + esc(I18N().t('mgmtChargeHist')) + '</span>'
      +     '</div>'
      +   '</div>'
      +   '<div class="m-section-card__body">'
      +     '<div class="m-table-wrap m-charge-table-wrap"><table class="m-table m-charge-table"><thead><tr>'
      +     '<th>' + esc(I18N().t('mgmtPointColAmt')) + '</th>'
      +     '<th>' + esc(I18N().t('mgmtPointColProc')) + '</th>'
      +     '</tr></thead><tbody id="mPointHistBody">';

    if (!rows || !rows.length) {
      html += '<tr><td colspan="2" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
    } else {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        html += '<tr>'
          + '<td>' + esc((Number(r.amount) || 0).toLocaleString()) + '</td>'
          + '<td class="m-td-dt">' + formatDateTwoLines(r.processed_at) + '</td>'
          + '</tr>';
      }
    }
    html += '</tbody></table></div></div></div></div>';
    return html;
  }


  // Points are DECIMAL(14,2) on the server; compare/convert in integer cents to avoid float drift.
  function toCents(n) {
    var v = Number(n);
    if (!isFinite(v) || v <= 0) return 0;
    return Math.round(v * 100);
  }

  function centsToInput(c) {
    if (!(c > 0)) return '';
    var whole = Math.floor(c / 100);
    var frac = c % 100;
    if (frac === 0) return String(whole);
    return whole + '.' + (frac < 10 ? '0' + frac : String(frac)).replace(/0$/, '');
  }

  function sanitizePointInput(raw) {
    var s = String(raw || '').replace(/[^\d.]/g, '');
    var dot = s.indexOf('.');
    if (dot >= 0) {
      s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, 2);
      if (dot === 0) s = '0' + s;
    }
    return s;
  }

  function bindPointUi() {
    var input = $('mPointAmount');
    var full = $('mPointFull');
    var cancel = $('mPointCancel');
    var submit = $('mPointSubmit');
    if (full) {
      full.addEventListener('click', function () {
        if (input) input.value = centsToInput(toCents(state.member && state.member.point));
      });
    }
    if (cancel) {
      cancel.addEventListener('click', function () { if (input) input.value = ''; });
    }
    if (submit) {
      submit.addEventListener('click', function () {
        doPointConvert(toCents((input && input.value) || '0'));
      });
    }
    if (input) {
      input.addEventListener('input', function () {
        var v = sanitizePointInput(input.value);
        if (v !== input.value) input.value = v;
      });
    }
  }

  function fillPointHistory(rows) {
    var tbody = $('mPointHistBody');
    if (!tbody) return;
    if (!rows || !rows.length) {
      tbody.innerHTML = '<tr><td colspan="2" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
      return;
    }
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      html += '<tr>'
        + '<td>' + esc((Number(r.amount) || 0).toLocaleString()) + '</td>'
        + '<td>' + esc(r.processed_at || '-') + '</td>'
        + '</tr>';
    }
    tbody.innerHTML = html;
  }

  function doPointConvert(amountCents) {
    amountCents = Math.floor(Number(amountCents) || 0);
    if (amountCents < 1) {
      toast(I18N().t('mgmtPointNeedAmount'));
      return;
    }
    var haveCents = toCents(state.member && state.member.point);
    if (haveCents <= 0) {
      toast(I18N().msg('NO_POINT') || I18N().t('mgmtNoPoint'));
      return;
    }
    if (amountCents > haveCents) {
      toast(I18N().msg('BALANCE') || I18N().t('mgmtConvertFail'));
      return;
    }
    if (!window.confirm(I18N().t('mgmtPointConvertConfirm'))) return;
    if (typeof hooks.api !== 'function' || state.busy) return;
    state.busy = true;
    var btn = $('mPointSubmit');
    if (btn) btn.disabled = true;
    hooks.api('point_convert', { body: { amount: amountCents / 100 } }).then(function (r) {
      state.busy = false;
      if (btn) btn.disabled = false;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        var code = json.code || '';
        toast((code && I18N().msg(code)) || json.message || I18N().t('mgmtConvertFail'));
        return;
      }
      var d = json.data || {};
      if (!state.member) state.member = {};
      if (d.balance != null) state.member.balance = d.balance;
      if (d.point != null) state.member.point = d.point;
      renderProfile();
      if (typeof hooks.onBalance === 'function') {
        hooks.onBalance({ balance: state.member.balance, point: state.member.point });
      }
      toast(I18N().t('mgmtConvertOk'));
      openPointConvert();
    }, function () {
      state.busy = false;
      if (btn) btn.disabled = false;
      toast(I18N().t('mgmtConvertFail'));
    });
  }

  function betResultMeta(st) {
    st = parseInt(st, 10) || 0;
    if (st === 1) return { cls: 'is-wait', key: 'mgmtStateWait' };
    if (st === 2) return { cls: 'is-lose', key: 'mgmtBetMiss' };
    if (st === 3) return { cls: 'is-win', key: 'mgmtBetHit' };
    if (st === 4) return { cls: 'is-cancel', key: 'mgmtStateCancel' };
    return { cls: '', key: '' };
  }

  /* Rooms 1-2 are powerball odd/even and small/big, rooms 3-4 the normal-ball ones; P = 单/小, B = 双/大 */
  var ZH_PICK = {
    1: [[1, 'P']], 2: [[1, 'B']], 3: [[2, 'P']], 4: [[2, 'B']],
    9: [[3, 'P']], 10: [[3, 'B']], 11: [[4, 'P']], 12: [[4, 'B']],
    5: [[1, 'P'], [2, 'P']], 6: [[1, 'B'], [2, 'P']], 7: [[1, 'P'], [2, 'B']], 8: [[1, 'B'], [2, 'B']],
    13: [[3, 'P'], [4, 'P']], 14: [[3, 'B'], [4, 'P']], 15: [[3, 'P'], [4, 'B']], 16: [[3, 'B'], [4, 'B']],
  };

  function betsLiveZhModeHtml(m) {
    var parts = ZH_PICK[m];
    if (!parts) return '';
    var lane = parts[0][0] <= 2 ? 'pb' : 'nb';
    var txt = parts.map(function (p) {
      var room = p[0];
      var isP = p[1] === 'P';
      var key = (room === 1 || room === 3)
        ? (isP ? 'betOdd' : 'betEven')
        : (isP ? 'betUnder' : 'betOver');
      return I18N().t(key);
    }).join('+');
    return '<span class="m-bets-lane m-bets-lane--' + lane + '">' + esc(txt) + '</span>';
  }

  function betsLiveModeHtml(mode) {
    var m = parseInt(mode, 10) || 0;
    var t = function (k) { return I18N().t(k); };
    /* Compact pick labels for one-line tables: 1P / 1B / 2P+2B (not 제1번방B). */
    var P = t('markP') || 'P';
    var B = t('markB') || 'B';
    var pSpan = '<span class="m-bets-mark m-bets-mark--p">' + esc(P) + '</span>';
    var bSpan = '<span class="m-bets-mark m-bets-mark--b">' + esc(B) + '</span>';
    var combo = {
      5: '1' + pSpan + '+2' + pSpan,
      6: '1' + bSpan + '+2' + pSpan,
      7: '1' + pSpan + '+2' + bSpan,
      8: '1' + bSpan + '+2' + bSpan,
      13: '3' + pSpan + '+4' + pSpan,
      14: '3' + bSpan + '+4' + pSpan,
      15: '3' + pSpan + '+4' + bSpan,
      16: '3' + bSpan + '+4' + bSpan,
    };
    if (combo[m]) return combo[m];
    var single = {
      1: '1' + pSpan,
      2: '1' + bSpan,
      3: '2' + pSpan,
      4: '2' + bSpan,
      9: '3' + pSpan,
      10: '3' + bSpan,
      11: '4' + pSpan,
      12: '4' + bSpan,
    };
    if (single[m]) return single[m];
    if (I18N().getLang() === 'zh') {
      var zh = betsLiveZhModeHtml(m);
      if (zh) return zh;
    }
    return esc(modeLabel(m));
  }

  /** HTML for 선택 column (number modes → yellow 3D ball). */
  function betsLivePickHtml(row, noRatio) {
    var m = parseInt(row.mode, 10) || 0;
    var ratio = Number(row.ratio);
    var rTxt = (!noRatio && ratio > 0) ? ' [' + (Math.round(ratio * 100) / 100).toString() + ']' : '';
    if (m >= 30 && m <= 39) {
      var n = m - 30;
      return '<span class="m-bets-pick-inner">'
        + '<span class="m-bets-pb-ball" aria-label="' + n + '">' + n + '</span>'
        + (rTxt ? '<span class="m-bets-pick-ratio">' + esc(rTxt) + '</span>' : '')
        + '</span>';
    }
    return '<span class="m-bets-pick-inner">'
      + betsLiveModeHtml(m)
      + (rTxt ? '<span class="m-bets-pick-ratio">' + esc(rTxt) + '</span>' : '')
      + '</span>';
  }

  function stopBetsLivePoll() {
    if (state.liveTimer) {
      clearInterval(state.liveTimer);
      state.liveTimer = null;
    }
  }

  /* Official open-source icons (Heroicons v2 solid / Lucide) — not hand-drawn paths. */
  var ICO_THUMB_UP = '<svg class="m-bets-res-svg" viewBox="0 0 24 24" aria-hidden="true">'
    + '<path fill="currentColor" d="M7.493 18.5c-.425 0-.82-.236-.975-.632A7.48 7.48 0 0 1 6 15.125c0-1.75.599-3.358 1.602-4.634.151-.192.373-.309.6-.397.473-.183.89-.514 1.212-.924a9.042 9.042 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75A.75.75 0 0 1 15 2a2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H14.23c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23h-.777ZM2.331 10.727a11.969 11.969 0 0 0-.831 4.398 12 12 0 0 0 .52 3.507C2.28 19.482 3.105 20 3.994 20H4.9c.445 0 .72-.498.523-.898a8.963 8.963 0 0 1-.924-3.977c0-1.708.476-3.305 1.302-4.666.245-.403-.028-.959-.5-.959H4.25c-.832 0-1.612.453-1.918 1.227Z"/>'
    + '</svg>';
  var ICO_THUMB_DOWN = '<svg class="m-bets-res-svg" viewBox="0 0 24 24" aria-hidden="true">'
    + '<path fill="currentColor" d="M15.73 5.5h1.035A7.465 7.465 0 0 1 18 9.625a7.465 7.465 0 0 1-1.235 4.125h-.148c-.806 0-1.534.446-2.031 1.08a9.04 9.04 0 0 1-2.861 2.4c-.723.384-1.35.956-1.653 1.715a4.499 4.499 0 0 0-.322 1.672v.633A.75.75 0 0 1 9 22a2.25 2.25 0 0 1-2.25-2.25c0-1.152.26-2.243.723-3.218.266-.558-.107-1.282-.725-1.282H3.622c-1.026 0-1.945-.694-2.054-1.715A12.137 12.137 0 0 1 1.5 12.25c0-2.848.992-5.464 2.649-7.521C4.537 4.247 5.136 4 5.754 4H9.77a4.5 4.5 0 0 1 1.423.23l3.114 1.04a4.5 4.5 0 0 0 1.423.23ZM21.669 14.023c.536-1.362.831-2.845.831-4.398 0-1.22-.182-2.398-.52-3.507-.26-.85-1.084-1.368-1.973-1.368H19.1c-.445 0-.72.498-.523.898.591 1.2.924 2.55.924 3.977a8.958 8.958 0 0 1-1.302 4.666c-.245.403.028.959.5.959h1.053c.832 0 1.612-.453 1.918-1.227Z"/>'
    + '</svg>';
  var ICO_X = '<svg class="m-bets-res-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
    + '</svg>';
  var ICO_WAIT = '<svg class="m-bets-res-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.2 1.8"/>'
    + '</svg>';

  function svgResultIco(kind) {
    if (kind === 'win') {
      return '<span class="m-bets-res m-bets-res--win" title="win">' + ICO_THUMB_UP + '</span>';
    }
    if (kind === 'lose') {
      return '<span class="m-bets-res m-bets-res--lose" title="lose">' + ICO_THUMB_DOWN + '</span>';
    }
    if (kind === 'cancel') {
      return '<span class="m-bets-res m-bets-res--cancel" aria-hidden="true">' + ICO_X + '</span>';
    }
    return '<span class="m-bets-res m-bets-res--wait" title="wait">' + ICO_WAIT + '</span>';
  }

  function cancelResultBtnHtml(betId, busy) {
    return '<button type="button" class="m-bets-res m-bets-res--cancel m-bets-cancel" data-bet-id="' + betId + '"'
      + ' aria-label="' + esc(I18N().t('histCancel')) + '"'
      + (busy ? ' disabled' : '') + '>'
      + ICO_X + '</button>';
  }

  function moneyMqHtml(txt) {
    return '<div class="m-bets-mq"><div class="m-bets-mq-track is-fit">' + esc(txt) + '</div></div>';
  }

  function startBetsCellMarquees(root) {
    if (!root) return;
    $all('.m-bets-mq', root).forEach(function (vp) {
      var track = vp.querySelector('.m-bets-mq-track');
      if (!track) return;
      if (track._run) {
        try { track._run.cancel(); } catch (e) { /* ignore */ }
        track._run = null;
      }
      track.classList.add('is-fit');
      track.style.transform = '';
      requestAnimationFrame(function () {
        var hostW = vp.clientWidth || 0;
        var textW = track.scrollWidth || 0;
        if (!hostW || textW <= hostW + 1) return;
        track.classList.remove('is-fit');
        var travel = Math.max(2200, (hostW + textW) * 18);
        var pause = 900;
        var total = travel + pause;
        var end = travel / total;
        track._run = track.animate([
          { transform: 'translateX(' + hostW + 'px)', offset: 0 },
          { transform: 'translateX(' + (-textW) + 'px)', offset: end },
          { transform: 'translateX(' + (-textW) + 'px)', offset: 1 }
        ], { duration: total, iterations: Infinity, easing: 'linear' });
      });
    });
  }

  function stopBetsCellMarquees(root) {
    if (!root) return;
    $all('.m-bets-mq-track', root).forEach(function (track) {
      if (track._run) {
        try { track._run.cancel(); } catch (e) { /* ignore */ }
        track._run = null;
      }
    });
  }

  /**
   * opts.cancelRound: waiting slips of this round get a red-X cancel control (0 = none).
   * opts.compact: cumulative round only + fixed cols + money marquee + result icons.
   */
  function renderBetsLiveTable(rows, opts) {
    opts = opts || {};
    var cancelRound = parseInt(opts.cancelRound, 10) || 0;
    var busyId = parseInt(opts.busyId, 10) || 0;
    var compact = !!opts.compact;
    var tableCls = 'm-bets-table' + (compact ? ' m-bets-table--compact' : '');
    var html = ''
      + '<div class="m-bets-table-wrap"><table class="' + tableCls + '">'
      + (compact
        ? '<colgroup>'
          + '<col class="m-col-round" />'
          + '<col class="m-col-pick" />'
          + '<col class="m-col-amt" />'
          + '<col class="m-col-win" />'
          + '<col class="m-col-result" />'
          + '</colgroup>'
        : '')
      + '<thead><tr>'
      + '<th>' + esc(I18N().t('mgmtBetColRound')) + '</th>'
      + '<th>' + esc(I18N().t('mgmtBetColPick')) + '</th>'
      + '<th>' + esc(I18N().t('mgmtBetColAmount')) + '</th>'
      + '<th>' + esc(I18N().t('mgmtBetColWin')) + '</th>'
      + '<th>' + esc(I18N().t('mgmtBetColResult')) + '</th>'
      + '</tr></thead><tbody>';
    if (!rows || !rows.length) {
      html += '<tr><td colspan="5" class="m-charge-empty">' + esc(I18N().t('mgmtHistEmpty')) + '</td></tr>';
    } else {
      var prevRound = null;
      var stripeDark = false;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        var round = parseInt(r.round, 10) || 0;
        var roundTxt = compact
          ? (round > 0 ? String(round) : '-')
          : (I18N().formatRoundWithDay
            ? I18N().formatRoundWithDay(round, false)
            : String(round));
        var st = betResultMeta(r.state);
        var stateN = parseInt(r.state, 10) || 0;
        var winAmt = stateN === 3 ? (Number(r.win_amount) || 0) : 0;
        if (prevRound != null && prevRound !== round) {
          stripeDark = !stripeDark;
        }
        var trCls = stripeDark ? 'm-bets-row--dark' : 'm-bets-row--light';
        if (prevRound != null && prevRound !== round) trCls += ' m-bets-sep';
        var betId = parseInt(r.id, 10) || 0;
        var resultHtml;
        if (cancelRound && round === cancelRound && stateN === 1 && betId) {
          resultHtml = cancelResultBtnHtml(betId, busyId === betId);
        } else if (compact || opts.resultIcons) {
          if (stateN === 3) resultHtml = svgResultIco('win');
          else if (stateN === 2) resultHtml = svgResultIco('lose');
          else if (stateN === 1) resultHtml = svgResultIco('wait');
          else if (stateN === 4) resultHtml = svgResultIco('cancel');
          else {
            resultHtml = '<span class="m-bets-badge ' + st.cls + '">' + esc(I18N().t(st.key) || '-') + '</span>';
          }
        } else {
          resultHtml = '<span class="m-bets-badge ' + st.cls + '">' + esc(I18N().t(st.key) || '-') + '</span>';
        }
        var amtTxt = fmtMoney(r.amount);
        var winTxt = fmtMoney(winAmt);
        html += '<tr class="' + trCls + '">'
          + '<td class="m-bets-round" data-round="' + round + '">' + esc(roundTxt) + '</td>'
          + '<td class="m-bets-pick">' + betsLivePickHtml(r, compact) + '</td>'
          + '<td class="m-bets-amt">' + (compact ? moneyMqHtml(amtTxt) : esc(amtTxt)) + '</td>'
          + '<td class="m-bets-win">' + (compact ? moneyMqHtml(winTxt) : esc(winTxt)) + '</td>'
          + '<td class="m-bets-result">' + resultHtml + '</td>'
          + '</tr>';
        prevRound = round;
      }
    }
    html += '</tbody></table></div>';
    return html;
  }

  function loadBetsLive(silent) {
    var body = $('betsLivePageBody');
    if (!body) return;
    if (!silent) {
      body.innerHTML = '<p class="m-mgmt-loading">' + esc(I18N().t('mgmtLoading')) + '</p>';
    }
    if (typeof hooks.api !== 'function') {
      body.innerHTML = renderBetsLiveTable([]);
      return;
    }
    hooks.api('history', { qs: '&limit=50' }).then(function (r) {
      if (state.panel !== 'betsLive') return;
      var json = (r && r.json) || {};
      var rows = (json.status === 'success' && Array.isArray(json.data)) ? json.data : [];
      body.innerHTML = renderBetsLiveTable(rows);
    }, function () {
      if (state.panel !== 'betsLive') return;
      if (!silent) body.innerHTML = renderBetsLiveTable([]);
    });
  }

  function fmtRate(v) {
    var n = Number(v);
    return isFinite(n) ? (Math.round(n * 100) / 100) + '%' : '-';
  }

  /* 하부관리: direct sub-stores; 적립포인트 = points that reached me through that sub-store (its own sub-stores included) */
  function renderDownline(d) {
    var t = function (k) { return esc(I18N().t(k)); };
    var rows = (d && Array.isArray(d.rows)) ? d.rows : [];
    var html = ''
      + '<div class="m-bets-table-wrap m-down-table-wrap"><table class="m-bets-table m-down-table"><thead><tr>'
      + '<th>' + t('downColUid') + '</th>'
      + '<th>' + t('downColName') + '</th>'
      + '<th class="m-down-earned">' + t('downColEarned') + '</th>'
      + '<th>' + t('downColBet') + '</th>'
      + '<th>' + t('downColWin') + '</th>'
      + '<th>' + t('downColProfit') + '</th>'
      + '<th>' + t('downColMoney') + '</th>'
      + '<th>' + t('downColRate') + '</th>'
      + '<th>' + t('downColPoint') + '</th>'
      + '</tr></thead><tbody>';
    if (!rows.length) {
      html += '<tr><td colspan="9" class="m-charge-empty">' + t('downEmpty') + '</td></tr>';
    } else {
      var sum = { bet: 0, win: 0, profit: 0, earned: 0 };
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        var profit = Number(r.profit) || 0;
        sum.bet += Number(r.bet) || 0;
        sum.win += Number(r.win) || 0;
        sum.profit += profit;
        sum.earned += Number(r.earned) || 0;
        html += '<tr class="' + (i % 2 ? 'm-bets-row--dark' : 'm-bets-row--light') + '">'
          + '<td class="m-down-uid">' + esc(r.uid || '-') + '</td>'
          + '<td>' + esc(r.name || '-') + '</td>'
          + '<td class="m-down-earned">' + esc(fmtPoint(r.earned)) + '</td>'
          + '<td class="m-bets-amt">' + esc(fmtMoney(r.bet)) + '</td>'
          + '<td class="m-bets-win">' + esc(fmtMoney(r.win)) + '</td>'
          + '<td class="' + (profit < 0 ? 'm-down-neg' : 'm-down-pos') + '">' + esc(fmtMoney(profit)) + '</td>'
          + '<td>' + esc(fmtMoney(r.money)) + '</td>'
          + '<td>' + esc(fmtRate(r.rate)) + '</td>'
          + '<td>' + esc(fmtPoint(r.point)) + '</td>'
          + '</tr>';
      }
      html += '<tr class="m-down-total">'
        + '<td colspan="2">' + t('downTotal') + '</td>'
        + '<td class="m-down-earned">' + esc(fmtPoint(sum.earned)) + '</td>'
        + '<td>' + esc(fmtMoney(sum.bet)) + '</td>'
        + '<td>' + esc(fmtMoney(sum.win)) + '</td>'
        + '<td>' + esc(fmtMoney(sum.profit)) + '</td>'
        + '<td></td><td></td><td></td>'
        + '</tr>';
    }
    html += '</tbody></table></div>';
    return html;
  }

  function setDownSummary(d) {
    var earned = $('downEarned');
    var myPoint = $('downMyPoint');
    var myRate = $('downMyRate');
    if (earned) earned.textContent = d ? fmtPoint(d.earned_total) : '0';
    if (myPoint) myPoint.textContent = d ? fmtPoint(d.my_point) : '0';
    if (myRate) myRate.textContent = d ? fmtRate(d.my_rate) : '-';
  }

  function loadDownline() {
    var body = $('betsLivePageBody');
    if (!body) return;
    body.innerHTML = '<p class="m-mgmt-loading">' + esc(I18N().t('mgmtLoading')) + '</p>';
    if (typeof hooks.api !== 'function') {
      setDownSummary(null);
      body.innerHTML = renderDownline(null);
      return;
    }
    var fromEl = $('downFrom');
    var toEl = $('downTo');
    var uidEl = $('downUid');
    var qs = '';
    var from = fromEl ? String(fromEl.value || '') : '';
    var to = toEl ? String(toEl.value || '') : '';
    var uid = uidEl ? String(uidEl.value || '').trim() : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) qs += '&from=' + from;
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) qs += '&to=' + to;
    if (uid) qs += '&uid=' + encodeURIComponent(uid);
    var seq = (state.downSeq || 0) + 1;
    state.downSeq = seq;
    hooks.api('downline', { qs: qs }).then(function (r) {
      if (state.panel !== 'betsLive' || state.downSeq !== seq) return;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
        return;
      }
      state.downData = json.data || null;
      setDownSummary(state.downData);
      body.innerHTML = renderDownline(state.downData);
    }, function () {
      if (state.panel !== 'betsLive' || state.downSeq !== seq) return;
      body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
    });
  }

  function openBetsLive(resetFilter) {
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    stopBetsLivePoll();
    if (resetFilter) {
      var today = todayYmd();
      var fromEl = $('downFrom');
      var toEl = $('downTo');
      var uidEl = $('downUid');
      if (fromEl) fromEl.value = today;
      if (toEl) toEl.value = today;
      if (uidEl) uidEl.value = '';
    }
    state.panel = 'betsLive';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('betsLive');
    loadDownline();
  }

  function closeBetsLivePage() {
    stopBetsLivePoll();
    state.downSeq = (state.downSeq || 0) + 1;
    if (state.panel === 'betsLive') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function fmtRatio(v) {
    var n = Number(v);
    if (!(n > 0)) return '-';
    return (Math.round(n * 100) / 100).toFixed(2);
  }

  function fmtBetTime(s) {
    var str = String(s || '');
    var sp = str.indexOf(' ');
    if (sp < 0) return esc(str || '-');
    return esc(str.slice(0, sp)) + '<br>' + esc(str.slice(sp + 1));
  }

  function fmtBetClock(s) {
    var str = String(s || '');
    var sp = str.indexOf(' ');
    var clock = sp < 0 ? str : str.slice(sp + 1);
    return esc(clock || '-');
  }

  /** Stake that paid: the bet amount on a hit, otherwise 0. */
  function stakeHitAmt(r) {
    return parseInt(r && r.state, 10) === 3 ? (Number(r.amount) || 0) : 0;
  }

  /** Settled result letters for the rooms this bet was on (result = r1+r2+r3+r4). */
  function resultCharsForMode(mode, result) {
    var s = String(result || '');
    var m = parseInt(mode, 10) || 0;
    if (s.length < 4) return '';
    if (m === 1 || m === 2) return s.charAt(0);
    if (m === 3 || m === 4) return s.charAt(1);
    if (m >= 5 && m <= 8) return s.charAt(0) + s.charAt(1);
    if (m === 9 || m === 10) return s.charAt(2);
    if (m === 11 || m === 12) return s.charAt(3);
    if (m >= 13 && m <= 16) return s.charAt(2) + s.charAt(3);
    return '';
  }

  function resultBallHtml(ch) {
    var c = String(ch || '').toUpperCase();
    if (c !== 'P' && c !== 'B' && c !== 'T') return '';
    var kind = c === 'P' ? 'p' : (c === 'B' ? 'b' : 't');
    return '<span class="m-bets-ball m-bets-ball--' + kind + '">' + c + '</span>';
  }

  function betsAllResultHtml(r) {
    var st = parseInt(r && r.state, 10) || 0;
    var chars = (st === 2 || st === 3) ? resultCharsForMode(r.mode, r.result) : '';
    if (chars) {
      var balls = '';
      for (var i = 0; i < chars.length; i++) balls += resultBallHtml(chars.charAt(i));
      if (balls) return '<span class="m-bets-balls">' + balls + '</span>';
    }
    if (st === 3) return svgResultIco('win');
    if (st === 2) return svgResultIco('lose');
    if (st === 1) return svgResultIco('wait');
    if (st === 4) return svgResultIco('cancel');
    var meta = betResultMeta(r && r.state);
    return '<span class="m-bets-badge ' + meta.cls + '">' + esc(I18N().t(meta.key) || '-') + '</span>';
  }

  function roundCellHtml(round) {
    var n = parseInt(round, 10) || 0;
    return esc(n > 0 ? String(n) : '-');
  }

  function renderBetsAllTable(rows) {
    var t = function (k) { return esc(I18N().t(k)); };
    var html = ''
      + '<div class="m-bets-table-wrap m-bets-table-wrap--all"><table class="m-bets-table m-bets-table--all"><thead><tr>'
      + '<th>' + t('mgmtBetColRound') + '</th>'
      + '<th>' + t('mgmtBetColUser') + '</th>'
      + '<th>' + t('mgmtBetColTime') + '</th>'
      + '<th>' + t('mgmtBetColPick') + '</th>'
      + '<th>' + t('mgmtBetColWinResult') + '</th>'
      + '<th>' + t('mgmtBetColBetAmt') + '</th>'
      + '<th>' + t('mgmtBetColStakeHit') + '</th>'
      + '<th>' + t('mgmtBetColRatio') + '</th>'
      + '<th>' + t('mgmtBetColPoint') + '</th>'
      + '<th>' + t('mgmtBetColHitAmt') + '</th>'
      + '</tr></thead><tbody>';
    if (!rows || !rows.length) {
      html += '<tr><td colspan="10" class="m-charge-empty">' + t('mgmtHistEmpty') + '</td></tr>';
    } else {
      var prevRound = null;
      var stripeDark = false;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        var round = parseInt(r.round, 10) || 0;
        var winAmt = parseInt(r.state, 10) === 3 ? (Number(r.win_amount) || 0) : 0;
        if (prevRound != null && prevRound !== round) {
          stripeDark = !stripeDark;
        }
        var betId = parseInt(r.id, 10) || 0;
        var trCls = stripeDark ? 'm-bets-row--dark' : 'm-bets-row--light';
        if (prevRound != null && prevRound !== round) trCls += ' m-bets-sep';
        if (betId && betId === state.betsAllPick) trCls += ' m-bets-row--pick';
        html += '<tr class="' + trCls + '"' + (betId ? ' data-bet-id="' + betId + '"' : '') + '>'
          + '<td class="m-bets-round">' + roundCellHtml(round) + '</td>'
          + '<td>' + esc(r.uid || state.member.uid || '-') + '</td>'
          + '<td class="m-bets-time">' + fmtBetClock(r.created_at) + '</td>'
          + '<td class="m-bets-pick">' + betsLivePickHtml(r, true) + '</td>'
          + '<td>' + betsAllResultHtml(r) + '</td>'
          + '<td class="m-bets-amt">' + esc(fmtMoney(r.amount)) + '</td>'
          + '<td>' + esc(fmtMoney(stakeHitAmt(r))) + '</td>'
          + '<td>' + esc(fmtRatio(r.ratio)) + '</td>'
          + '<td>' + esc(fmtPoint(r.point)) + '</td>'
          + '<td class="m-bets-win">' + esc(fmtMoney(winAmt)) + '</td>'
          + '</tr>';
        prevRound = round;
      }
    }
    html += '</tbody></table></div>';
    return html;
  }

  function setBetsAllRolling(v) {
    var el = $('betsAllRolling');
    if (!el) return;
    var n = Number(v);
    el.textContent = isFinite(n) && v != null && v !== '' ? n.toFixed(5) : '-';
  }

  function findBetsAllRow(id) {
    var rows = state.betsAllRows || [];
    for (var i = 0; i < rows.length; i++) {
      if ((parseInt(rows[i].id, 10) || 0) === id) return rows[i];
    }
    return null;
  }

  function clearBetsAllDetail() {
    state.betsAllPick = 0;
    var box = $('betsAllDetail');
    if (box) {
      stopBetsAllDetailMarquees(box);
      box.hidden = true;
      box.innerHTML = '';
    }
    var body = $('betsAllPageBody');
    if (body) {
      $all('tr[data-bet-id]', body).forEach(function (tr) {
        tr.classList.remove('m-bets-row--pick');
        tr.removeAttribute('aria-selected');
      });
    }
  }

  /** Notice-ticker pace: scroll right→left only when the value overflows its cell. */
  function startBetsAllDetailMarquees(root) {
    if (!root) return;
    $all('.m-bets-detail-mq', root).forEach(function (vp) {
      var track = vp.querySelector('.m-bets-detail-mq-track');
      if (!track) return;
      if (track._run) {
        try { track._run.cancel(); } catch (e) { /* ignore */ }
        track._run = null;
      }
      track.classList.add('is-fit');
      track.style.transform = '';
      requestAnimationFrame(function () {
        var hostW = vp.clientWidth || 0;
        var textW = track.scrollWidth || 0;
        if (!hostW || textW <= hostW + 1) return;
        track.classList.remove('is-fit');
        var text = track.textContent || '';
        var glyph = textW / Math.max(Array.from(text).length, 1);
        var pxPerMs = glyph / 280;
        var travel = Math.max(2400, (hostW + textW) / pxPerMs);
        var pause = 1000;
        var total = travel + pause;
        var end = travel / total;
        track._run = track.animate([
          { transform: 'translate(' + hostW + 'px, -50%)', offset: 0 },
          { transform: 'translate(' + (-textW) + 'px, -50%)', offset: end },
          { transform: 'translate(' + (-textW) + 'px, -50%)', offset: 1 }
        ], { duration: total, iterations: Infinity, easing: 'linear' });
      });
    });
  }

  function stopBetsAllDetailMarquees(root) {
    if (!root) return;
    $all('.m-bets-detail-mq-track', root).forEach(function (track) {
      if (track._run) {
        try { track._run.cancel(); } catch (e) { /* ignore */ }
        track._run = null;
      }
    });
  }

  function renderBetsAllDetail() {
    var box = $('betsAllDetail');
    if (!box) return;
    var row = findBetsAllRow(state.betsAllPick);
    if (!row) {
      stopBetsAllDetailMarquees(box);
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    var round = parseInt(row.round, 10) || 0;
    var roundTxt = I18N().formatRoundWithDay
      ? I18N().formatRoundWithDay(round, false)
      : String(round);
    var winAmt = parseInt(row.state, 10) === 3 ? (Number(row.win_amount) || 0) : 0;
    function pair(k, vHtml, vCls) {
      return '<div class="m-bets-detail-k">' + esc(I18N().t(k)) + '</div>'
        + '<div class="m-bets-detail-v' + (vCls ? ' ' + vCls : '') + '">'
        + '<div class="m-bets-detail-mq"><div class="m-bets-detail-mq-track">' + vHtml + '</div></div>'
        + '</div>';
    }
    stopBetsAllDetailMarquees(box);
    box.hidden = false;
    box.innerHTML = ''
      + '<h3 class="m-bets-detail-h">'
      + '<svg class="m-bets-detail-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-3.5-3.5"/><path d="M11 8v6M8 11h6"/></svg>'
      + '<span>' + esc(I18N().t('mgmtBetsAll')) + '</span>'
      + '<button type="button" class="m-bets-detail-close" id="betsAllDetailClose" aria-label="Close">'
      + '<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 4.6 15.4 15.4M15.4 4.6 4.6 15.4"/></svg>'
      + '</button>'
      + '</h3>'
      + '<div class="m-bets-detail-grid">'
      + pair('mgmtBetColRound', esc(roundTxt))
      + pair('mgmtBetColBetAmt', esc(fmtMoney(row.amount)))
      + pair('mgmtBetColUser', esc(row.uid || (state.member && state.member.uid) || '-'))
      + pair('mgmtBetColStakeHit', esc(fmtMoney(stakeHitAmt(row))))
      + pair('mgmtBetColTime', esc(String(row.created_at || '-')))
      + pair('mgmtBetColRatio', esc(fmtRatio(row.ratio)))
      + pair('mgmtBetColPick', betsLivePickHtml(row, true), 'm-bets-detail-v--pick')
      + pair('mgmtBetColPoint', esc(fmtPoint(row.point)))
      + pair('mgmtBetColWinResult', betsAllResultHtml(row))
      + pair('mgmtBetColHitAmt', esc(fmtMoney(winAmt)), 'm-bets-detail-v--hit')
      + '</div>';
    startBetsAllDetailMarquees(box);
  }

  function selectBetsAllRow(id) {
    id = parseInt(id, 10) || 0;
    if (!id || !findBetsAllRow(id)) return;
    state.betsAllPick = id;
    var body = $('betsAllPageBody');
    if (body) {
      $all('tr[data-bet-id]', body).forEach(function (tr) {
        var on = (parseInt(tr.getAttribute('data-bet-id'), 10) || 0) === id;
        tr.classList.toggle('m-bets-row--pick', on);
        if (on) tr.setAttribute('aria-selected', 'true');
        else tr.removeAttribute('aria-selected');
      });
    }
    renderBetsAllDetail();
  }

  function loadBetsAll() {
    var body = $('betsAllPageBody');
    if (!body) return;
    clearBetsAllDetail();
    state.betsAllRows = [];
    body.innerHTML = '<p class="m-mgmt-loading">' + esc(I18N().t('mgmtLoading')) + '</p>';
    if (typeof hooks.api !== 'function') {
      body.innerHTML = renderBetsAllTable([]);
      return;
    }
    var roundEl = $('betsAllRound');
    var dateEl = $('betsAllDate');
    var round = roundEl ? (parseInt(roundEl.value, 10) || 0) : 0;
    var date = dateEl ? String(dateEl.value || '').trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = '';
    var qs = '&limit=100';
    if (round > 0) qs += '&round=' + round;
    if (date) qs += '&date=' + encodeURIComponent(date);

    // Drop stale responses when the user searches again before the previous one returns
    var seq = (state.betsAllSeq || 0) + 1;
    state.betsAllSeq = seq;
    hooks.api('history', { qs: qs }).then(function (r) {
      if (state.panel !== 'betsAll' || state.betsAllSeq !== seq) return;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
        return;
      }
      if (json.meta && json.meta.rolling != null) setBetsAllRolling(json.meta.rolling);
      state.betsAllRows = Array.isArray(json.data) ? json.data : [];
      body.innerHTML = renderBetsAllTable(state.betsAllRows);
    }, function () {
      if (state.panel !== 'betsAll' || state.betsAllSeq !== seq) return;
      body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
    });
  }

  function todayYmd() {
    var d = new Date();
    var mm = d.getMonth() + 1;
    var dd = d.getDate();
    return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }

  function syncBetsAllDateTxt() {
    var dateEl = $('betsAllDate');
    var txt = $('betsAllDateTxt');
    if (!txt) return;
    txt.textContent = dateEl && dateEl.value ? dateEl.value : '';
  }

  function openBetsAll(resetFilter) {
    if (resetFilter) {
      var roundEl = $('betsAllRound');
      var dateEl = $('betsAllDate');
      if (roundEl) roundEl.value = '';
      if (dateEl) dateEl.value = todayYmd();
    }
    syncBetsAllDateTxt();
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    state.panel = 'betsAll';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('betsAll');
    loadBetsAll();
  }

  function closeBetsAllPage() {
    state.betsAllSeq = (state.betsAllSeq || 0) + 1;
    if (state.panel === 'betsAll') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function loadWins() {
    var body = $('winsPageBody');
    if (!body) return;
    stopBetsCellMarquees(body);
    body.innerHTML = '<p class="m-mgmt-loading">' + esc(I18N().t('mgmtLoading')) + '</p>';
    if (typeof hooks.api !== 'function') {
      body.innerHTML = renderBetsLiveTable([], { compact: true, resultIcons: true });
      startBetsCellMarquees(body);
      return;
    }
    var seq = (state.winsSeq || 0) + 1;
    state.winsSeq = seq;
    hooks.api('history', { qs: '&limit=100&state=3' }).then(function (r) {
      if (state.panel !== 'wins' || state.winsSeq !== seq) return;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
        return;
      }
      stopBetsCellMarquees(body);
      body.innerHTML = renderBetsLiveTable(Array.isArray(json.data) ? json.data : [], {
        compact: true,
        resultIcons: true,
      });
      startBetsCellMarquees(body);
    }, function () {
      if (state.panel !== 'wins' || state.winsSeq !== seq) return;
      body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
    });
  }

  function openWins() {
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    stopBetsLivePoll();
    state.panel = 'wins';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('wins');
    loadWins();
  }

  function closeWinsPage() {
    state.winsSeq = (state.winsSeq || 0) + 1;
    if (state.panel === 'wins') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function trashIconHtml() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  }

  function renderInquiryTable(rows) {
    var t = function (k) { return esc(I18N().t(k)); };
    var html = ''
      + '<div class="m-table-wrap m-charge-table-wrap m-inquiry-table-wrap">'
      + '<table class="m-table m-charge-table m-inquiry-table"><thead><tr>'
      + '<th>' + t('mgmtMemoColFrom') + '</th>'
      + '<th>' + t('mgmtMemoColDate') + '</th>'
      + '<th>' + t('mgmtMemoColTitle') + '</th>'
      + '<th>' + t('mgmtMemoColBody') + '</th>'
      + '<th></th>'
      + '</tr></thead><tbody>';
    if (!rows || !rows.length) {
      html += '<tr><td colspan="5" class="m-charge-empty">' + t('mgmtHistEmpty') + '</td></tr>';
    } else {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        var id = parseInt(r.id, 10) || 0;
        html += '<tr' + (r.read ? '' : ' class="m-inquiry-unread"') + '>'
          + '<td>' + esc(r.from || '-') + '</td>'
          + '<td class="m-td-dt m-inquiry-date">' + formatDateTwoLines(r.created_at) + '</td>'
          + '<td class="m-inquiry-title">' + esc(r.title || '-') + '</td>'
          + '<td class="m-inquiry-body">' + esc(r.content || '-') + '</td>'
          + '<td><button type="button" class="m-inquiry-del" data-memo-id="' + id + '" aria-label="' + t('mgmtCancel') + '">' + trashIconHtml() + '</button></td>'
          + '</tr>';
      }
    }
    html += '</tbody></table></div>';
    return html;
  }

  function bindInquiryDeletes() {
    $all('[data-memo-id]', $('inquiryPageBody')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = parseInt(btn.getAttribute('data-memo-id'), 10) || 0;
        if (id < 1) return;
        if (!window.confirm(I18N().t('mgmtMemoDeleteConfirm'))) return;
        if (typeof hooks.api !== 'function' || state.busy) return;
        state.busy = true;
        hooks.api('memo_delete', { body: { id: id } }).then(function (r) {
          state.busy = false;
          var json = (r && r.json) || {};
          if (json.status !== 'success') {
            toast(json.message || I18N().t('mgmtLoadFail'));
            return;
          }
          loadInquiry();
        }, function () {
          state.busy = false;
          toast(I18N().t('mgmtLoadFail'));
        });
      });
    });
  }

  function loadInquiry() {
    var body = $('inquiryPageBody');
    if (!body) return;
    body.innerHTML = '<p class="m-mgmt-loading">' + esc(I18N().t('mgmtLoading')) + '</p>';
    if (typeof hooks.api !== 'function') {
      body.innerHTML = renderInquiryTable([]);
      return;
    }
    var seq = (state.inquirySeq || 0) + 1;
    state.inquirySeq = seq;
    hooks.api('memo_list', { qs: '&limit=100' }).then(function (r) {
      if (state.panel !== 'inquiry' || state.inquirySeq !== seq) return;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
        return;
      }
      body.innerHTML = renderInquiryTable(Array.isArray(json.data) ? json.data : []);
      bindInquiryDeletes();
    }, function () {
      if (state.panel !== 'inquiry' || state.inquirySeq !== seq) return;
      body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
    });
  }

  function openInquiry() {
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    stopBetsLivePoll();
    state.panel = 'inquiry';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('inquiry');
    loadInquiry();
  }

  function closeInquiryPage() {
    state.inquirySeq = (state.inquirySeq || 0) + 1;
    if (state.panel === 'inquiry') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function noticeDateOnly(v) {
    var s = String(v == null ? '' : v);
    return s.length >= 10 ? s.slice(0, 10) : (s || '-');
  }

  function renderNoticeTable(rows) {
    var t = function (k) { return esc(I18N().t(k)); };
    var html = ''
      + '<div class="m-table-wrap m-charge-table-wrap m-notice-table-wrap">'
      + '<table class="m-table m-charge-table m-notice-table"><thead><tr>'
      + '<th class="m-notice-no">' + t('mgmtNoticeColNo') + '</th>'
      + '<th>' + t('mgmtNoticeColTitle') + '</th>'
      + '<th class="m-notice-date">' + t('mgmtNoticeColDate') + '</th>'
      + '</tr></thead><tbody>';
    if (!rows || !rows.length) {
      html += '<tr><td colspan="3" class="m-charge-empty">' + t('mgmtNoticeEmpty') + '</td></tr>';
    } else {
      var total = rows.length;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        var id = parseInt(r.id, 10) || 0;
        var open = id > 0 && state.noticeOpenId === id;
        html += '<tr class="m-notice-row' + (open ? ' is-open' : '') + '" data-notice-id="' + id + '"'
          + ' role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '">'
          + '<td class="m-notice-no">' + (total - i) + '</td>'
          + '<td class="m-notice-title">' + esc(r.title || '-') + '</td>'
          + '<td class="m-notice-date">' + esc(noticeDateOnly(r.created_at)) + '</td>'
          + '</tr>'
          + '<tr class="m-notice-detail" data-notice-detail="' + id + '"' + (open ? '' : ' hidden') + '>'
          + '<td colspan="3"><div class="m-notice-meta">' + esc(r.created_at || '') + '</div>'
          + '<div class="m-notice-content">' + esc(r.content || '') + '</div></td>'
          + '</tr>';
      }
    }
    html += '</tbody></table></div>';
    return html;
  }

  function toggleNoticeRow(row) {
    var body = $('noticePageBody');
    if (!body || !row) return;
    var id = parseInt(row.getAttribute('data-notice-id'), 10) || 0;
    if (id < 1) return;
    var willOpen = state.noticeOpenId !== id;
    $all('.m-notice-row', body).forEach(function (r) {
      var rid = parseInt(r.getAttribute('data-notice-id'), 10) || 0;
      var on = willOpen && rid === id;
      r.classList.toggle('is-open', on);
      r.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    $all('.m-notice-detail', body).forEach(function (d) {
      var did = parseInt(d.getAttribute('data-notice-detail'), 10) || 0;
      d.hidden = !(willOpen && did === id);
    });
    state.noticeOpenId = willOpen ? id : 0;
  }

  function bindNoticeRows() {
    $all('.m-notice-row', $('noticePageBody')).forEach(function (row) {
      row.addEventListener('click', function () { toggleNoticeRow(row); });
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleNoticeRow(row);
        }
      });
    });
  }

  function loadNotice() {
    var body = $('noticePageBody');
    if (!body) return;
    body.innerHTML = '<p class="m-mgmt-loading">' + esc(I18N().t('mgmtLoading')) + '</p>';
    if (typeof hooks.api !== 'function') {
      body.innerHTML = renderNoticeTable([]);
      return;
    }
    var seq = (state.noticeSeq || 0) + 1;
    state.noticeSeq = seq;
    hooks.api('notice_list', { qs: '&limit=100' }).then(function (r) {
      if (state.panel !== 'notice' || state.noticeSeq !== seq) return;
      var json = (r && r.json) || {};
      if (json.status !== 'success') {
        body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
        return;
      }
      body.innerHTML = renderNoticeTable(Array.isArray(json.data) ? json.data : []);
      bindNoticeRows();
    }, function () {
      if (state.panel !== 'notice' || state.noticeSeq !== seq) return;
      body.innerHTML = '<p class="m-mgmt-empty">' + esc(I18N().t('mgmtLoadFail')) + '</p>';
    });
  }

  function openNotice(keepOpenRow) {
    var mgmtPanel = $('mgmtPanel');
    if (mgmtPanel) mgmtPanel.hidden = true;
    showGrid(true);
    stopBetsLivePoll();
    if (!keepOpenRow) state.noticeOpenId = 0;
    state.panel = 'notice';
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('notice');
    loadNotice();
  }

  function closeNoticePage() {
    state.noticeSeq = (state.noticeSeq || 0) + 1;
    state.noticeOpenId = 0;
    if (state.panel === 'notice') state.panel = null;
    if (typeof hooks.onNavigate === 'function') hooks.onNavigate('mgmt');
  }

  function openLangSheet() {
    var sheet = $('langSheet');
    if (!sheet) return;
    var cur = I18N().getLang();
    $all('[data-lang]', sheet).forEach(function (btn) {
      btn.classList.toggle('is-current', btn.getAttribute('data-lang') === cur);
    });
    sheet.hidden = false;
  }

  function closeLangSheet() {
    var sheet = $('langSheet');
    if (sheet) sheet.hidden = true;
  }

  function bindLangSheet() {
    var sheet = $('langSheet');
    if (!sheet || sheet.dataset.bound === '1') return;
    sheet.dataset.bound = '1';
    sheet.addEventListener('click', function (ev) {
      if (ev.target === sheet) {
        closeLangSheet();
        return;
      }
      var opt = ev.target.closest('[data-lang]');
      if (!opt || !sheet.contains(opt)) return;
      var lang = opt.getAttribute('data-lang');
      closeLangSheet();
      if (lang && lang !== I18N().getLang()) {
        I18N().setLang(lang);
        toast(I18N().t('langSwitched'));
      }
    });
    var cancel = $('langSheetCancel');
    if (cancel) cancel.addEventListener('click', closeLangSheet);
  }

  function onMenu(action) {
    if (action === 'lang') return openLangSheet();
    if (action === 'charge') return openCharge();
    if (action === 'exchange') return openExchange();
    if (action === 'point') return openPointConvert();
    if (action === 'betsLive') return openBetsLive(true);
    if (action === 'betsAll') return openBetsAll(true);
    if (action === 'wins') return openWins();
    if (action === 'inquiry') return openInquiry();
    if (action === 'notice') return openNotice(false);
    if (action === 'logout') {
      if (typeof hooks.logout === 'function') hooks.logout();
      return;
    }
  }

  function bind() {
    $all('[data-mgmt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        onMenu(btn.getAttribute('data-mgmt'));
      });
    });
    bindLangSheet();
    var back = $('mgmtPanelBack');
    if (back) back.addEventListener('click', closePanel);
    var chargeBack = $('chargePageBack');
    var chargeClose = $('chargePageClose');
    if (chargeBack) chargeBack.addEventListener('click', closeChargePage);
    if (chargeClose) chargeClose.addEventListener('click', closeChargePage);
    var exchangeBack = $('exchangePageBack');
    var exchangeClose = $('exchangePageClose');
    if (exchangeBack) exchangeBack.addEventListener('click', closeExchangePage);
    if (exchangeClose) exchangeClose.addEventListener('click', closeExchangePage);
    var pointBack = $('pointPageBack');
    var pointClose = $('pointPageClose');
    if (pointBack) pointBack.addEventListener('click', closePointPage);
    if (pointClose) pointClose.addEventListener('click', closePointPage);
    var betsLiveBack = $('betsLivePageBack');
    var betsLiveClose = $('betsLivePageClose');
    if (betsLiveBack) betsLiveBack.addEventListener('click', closeBetsLivePage);
    if (betsLiveClose) betsLiveClose.addEventListener('click', closeBetsLivePage);
    var downFilter = $('downFilter');
    if (downFilter) {
      downFilter.addEventListener('submit', function (e) {
        e.preventDefault();
        if (state.panel === 'betsLive') loadDownline();
      });
    }
    var betsAllBack = $('betsAllPageBack');
    var betsAllClose = $('betsAllPageClose');
    if (betsAllBack) betsAllBack.addEventListener('click', closeBetsAllPage);
    if (betsAllClose) betsAllClose.addEventListener('click', closeBetsAllPage);
    var betsAllFilter = $('betsAllFilter');
    if (betsAllFilter) {
      betsAllFilter.addEventListener('submit', function (e) {
        e.preventDefault();
        if (state.panel === 'betsAll') loadBetsAll();
      });
    }
    var betsAllDate = $('betsAllDate');
    if (betsAllDate) {
      betsAllDate.addEventListener('input', syncBetsAllDateTxt);
      betsAllDate.addEventListener('change', syncBetsAllDateTxt);
    }
    var betsAllRoot = $('pageBetsAll');
    if (betsAllRoot) {
      betsAllRoot.addEventListener('click', function (ev) {
        var closeBtn = ev.target && ev.target.closest ? ev.target.closest('.m-bets-detail-close') : null;
        if (closeBtn && betsAllRoot.contains(closeBtn)) {
          clearBetsAllDetail();
          return;
        }
        var tr = ev.target && ev.target.closest ? ev.target.closest('tr[data-bet-id]') : null;
        if (!tr || !betsAllRoot.contains(tr)) return;
        selectBetsAllRow(tr.getAttribute('data-bet-id'));
      });
    }
    var winsBack = $('winsPageBack');
    var winsClose = $('winsPageClose');
    if (winsBack) winsBack.addEventListener('click', closeWinsPage);
    if (winsClose) winsClose.addEventListener('click', closeWinsPage);
    var inquiryBack = $('inquiryPageBack');
    var inquiryClose = $('inquiryPageClose');
    if (inquiryBack) inquiryBack.addEventListener('click', closeInquiryPage);
    if (inquiryClose) inquiryClose.addEventListener('click', closeInquiryPage);
    var inquiryAcc = $('inquiryAccount');
    if (inquiryAcc) inquiryAcc.addEventListener('click', doAccountRequest);
    var noticeBack = $('noticePageBack');
    var noticeClose = $('noticePageClose');
    if (noticeBack) noticeBack.addEventListener('click', closeNoticePage);
    if (noticeClose) noticeClose.addEventListener('click', closeNoticePage);
  }

  function sync(member) {
    if (member) {
      state.member = {
        uid: member.uid || member.name || (state.member && state.member.uid) || '',
        name: member.name || (state.member && state.member.name) || '',
        balance: member.balance != null ? member.balance : (state.member && state.member.balance) || 0,
        point: member.point != null ? member.point : (state.member && state.member.point) || 0,
      };
    }
    renderProfile();
  }

  function applyI18n() {
    var root = $('pageMgmt');
    if (root) I18N().applyStatic(root);
    var chargeRoot = $('pageCharge');
    if (chargeRoot) I18N().applyStatic(chargeRoot);
    var exchangeRoot = $('pageExchange');
    if (exchangeRoot) I18N().applyStatic(exchangeRoot);
    var pointRoot = $('pagePoint');
    if (pointRoot) I18N().applyStatic(pointRoot);
    var betsLiveRoot = $('pageBetsLive');
    if (betsLiveRoot) I18N().applyStatic(betsLiveRoot);
    var betsAllRoot = $('pageBetsAll');
    if (betsAllRoot) I18N().applyStatic(betsAllRoot);
    var winsRoot = $('pageWins');
    if (winsRoot) I18N().applyStatic(winsRoot);
    var inquiryRoot = $('pageInquiry');
    if (inquiryRoot) I18N().applyStatic(inquiryRoot);
    var noticeRoot = $('pageNotice');
    if (noticeRoot) I18N().applyStatic(noticeRoot);
    renderProfile();
    if (state.panel === 'point') openPointConvert();
    else if (state.panel === 'charge') openCharge();
    else if (state.panel === 'exchange') openExchange();
    else if (state.panel === 'betsLive') {
      setDownSummary(state.downData);
      var downBody = $('betsLivePageBody');
      if (downBody && state.downData) downBody.innerHTML = renderDownline(state.downData);
    }
    else if (state.panel === 'betsAll') openBetsAll();
    else if (state.panel === 'wins') openWins();
    else if (state.panel === 'inquiry') openInquiry();
    else if (state.panel === 'notice') openNotice(true);
    else if (state.panel === 'soon') {
      /* leave soon panel; title already set */
    } else {
      closePanel();
    }
  }

  function show() {
    // Returning to mgmt grid (nav / back) — leave charge/exchange/point/betsLive
    stopBetsLivePoll();
    if (
      state.panel === 'charge'
      || state.panel === 'exchange'
      || state.panel === 'point'
      || state.panel === 'betsLive'
      || state.panel === 'betsAll'
      || state.panel === 'wins'
      || state.panel === 'inquiry'
      || state.panel === 'notice'
    ) {
      if (state.panel === 'betsAll') state.betsAllSeq = (state.betsAllSeq || 0) + 1;
      if (state.panel === 'betsLive') state.downSeq = (state.downSeq || 0) + 1;
      if (state.panel === 'wins') state.winsSeq = (state.winsSeq || 0) + 1;
      if (state.panel === 'inquiry') state.inquirySeq = (state.inquirySeq || 0) + 1;
      if (state.panel === 'notice') {
        state.noticeSeq = (state.noticeSeq || 0) + 1;
        state.noticeOpenId = 0;
      }
      state.panel = null;
    }
    closePanel();
    renderProfile();
  }

  window.PBGM_Mgmt = {
    bind: bind,
    sync: sync,
    show: show,
    applyI18n: applyI18n,
    stopLive: stopBetsLivePoll,
    betsLiveTableHtml: renderBetsLiveTable,
    startBetsCellMarquees: startBetsCellMarquees,
    stopBetsCellMarquees: stopBetsCellMarquees,
    onToast: function (fn) { hooks.toast = fn; },
    onApi: function (fn) { hooks.api = fn; },
    onLogout: function (fn) { hooks.logout = fn; },
    onBalance: function (fn) { hooks.onBalance = fn; },
    onNavigate: function (fn) { hooks.onNavigate = fn; },
  };
})();
