/**
 * Mobile betting board. Uses existing api/bet modes 1-16 and 30-39.
 */
(function () {
  'use strict';

  var AMOUNTS = [5, 10, 50, 100, 500, 1000];

  /* Same mapping as api pbg_mode_meta: combo target = [left room][right room] */
  var MODE_INFO = {
    1: { rooms: [1], marks: 'P' },
    2: { rooms: [1], marks: 'B' },
    3: { rooms: [2], marks: 'P' },
    4: { rooms: [2], marks: 'B' },
    9: { rooms: [3], marks: 'P' },
    10: { rooms: [3], marks: 'B' },
    11: { rooms: [4], marks: 'P' },
    12: { rooms: [4], marks: 'B' },
    5: { rooms: [1, 2], marks: 'PP' },
    6: { rooms: [1, 2], marks: 'BP' },
    7: { rooms: [1, 2], marks: 'PB' },
    8: { rooms: [1, 2], marks: 'BB' },
    13: { rooms: [3, 4], marks: 'PP' },
    14: { rooms: [3, 4], marks: 'BP' },
    15: { rooms: [3, 4], marks: 'PB' },
    16: { rooms: [3, 4], marks: 'BB' },
  };

  /* After a successful bet, ignore an older (smaller) status total for this long */
  var TOTAL_HOLD_MS = 2500;

  /* Leave transition only — post-rail 1.5s hold lives in LotteryAnim */
  var VEIL_LEAVE_MS = 700;

  var state = {
    mode: null,
    amount: 0,
    round: 0,
    remain: 0,
    canBet: true,
    odds: {},
    member: { uid: '', name: '', balance: 0, point: 0 },
    lastDraw: null,
    prevDraw: null,
    busy: false,
    roundTotal: 0,
    totalHoldUntil: 0,
    veilOn: false,
    veilTimer: 0,
  };

  var hooks = {
    placeBet: null,
    cancelBets: null,
    toast: null,
    onBalance: null,
    onDraw: null,
  };

  function I18N() { return window.PBGM_I18N; }
  function $(id) { return document.getElementById(id); }
  function $all(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function fmtMoney(n) {
    var lang = I18N().getLang();
    var loc = lang === 'zh' ? 'zh-CN' : (lang === 'en' ? 'en-US' : 'ko-KR');
    return (Number(n) || 0).toLocaleString(loc, { maximumFractionDigits: 0 }) + 'u';
  }

  function fmtOdds(v) {
    if (v == null || v === '') return '—';
    var n = Number(v);
    if (!isFinite(n)) return '—';
    /* Keep hundredths (1.97) and drop trailing zeros (3.80 → 3.8). */
    var text = (Math.round(n * 100) / 100).toFixed(2);
    return text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function markPair(a, b) {
    return I18N().t(a) + '+' + I18N().t(b);
  }

  function toast(msg) {
    if (typeof hooks.toast === 'function') hooks.toast(msg);
  }

  function renderOdds() {
    $all('[data-bet-mode]').forEach(function (btn) {
      var mode = parseInt(btn.getAttribute('data-bet-mode'), 10);
      var el = btn.querySelector('[data-role="odds"]');
      if (el) el.textContent = fmtOdds(state.odds[mode]);
    });
    fitOptionFont();
  }

  var PICK_KEY = {
    1: ['betPbLabel', 'betOdd'],
    2: ['betPbLabel', 'betEven'],
    3: ['betPbLabel', 'betUnder'],
    4: ['betPbLabel', 'betOver'],
    5: ['betPbLabel', 'betOdd', 'betUnder'],
    6: ['betPbLabel', 'betEven', 'betUnder'],
    7: ['betPbLabel', 'betOdd', 'betOver'],
    8: ['betPbLabel', 'betEven', 'betOver'],
    9: ['betSumLabel', 'betOdd'],
    10: ['betSumLabel', 'betEven'],
    11: ['betSumLabel', 'betUnder'],
    12: ['betSumLabel', 'betOver'],
    13: ['betSumLabel', 'betOdd', 'betUnder'],
    14: ['betSumLabel', 'betEven', 'betUnder'],
    15: ['betSumLabel', 'betOdd', 'betOver'],
    16: ['betSumLabel', 'betEven', 'betOver'],
  };

  function modeLabel(mode) {
    var t = function (k) { return I18N().t(k); };
    if (mode >= 30 && mode <= 39) {
      return t('betPbLabel') + ' ' + (mode - 30);
    }
    var pair = PICK_KEY[mode];
    if (pair && pair.length === 3) {
      var zhCombo = I18N().zhComboText ? I18N().zhComboText(mode) : null;
      if (zhCombo) return t(pair[0]) + ' ' + zhCombo;
      return t(pair[0]) + ' ' + t(pair[1]) + '+' + t(pair[2]);
    }
    if (pair) return t(pair[0]) + ' ' + t(pair[1]);
    var info = MODE_INFO[mode];
    if (!info) return '';
    var parts = [];
    for (var i = 0; i < info.rooms.length; i++) {
      var mk = info.marks.charAt(i) === 'P' ? t('markP') : t('markB');
      parts.push(mk);
    }
    return parts.join('+');
  }

  function renderSelection() {
    $all('[data-bet-mode]').forEach(function (btn) {
      var mode = parseInt(btn.getAttribute('data-bet-mode'), 10);
      var active = state.mode === mode;
      btn.classList.toggle('is-active', active);
      var amt = btn.querySelector('[data-role="amt"]');
      if (amt) {
        if (active && state.amount > 0) {
          amt.textContent = fmtMoney(state.amount);
          var oddsEl = btn.querySelector('[data-role="odds"]');
          /* Keep amount locked to the same computed odds font size */
          if (oddsEl) {
            var oddsFs = oddsEl.style.fontSize
              || window.getComputedStyle(oddsEl).fontSize;
            if (oddsFs) amt.style.fontSize = oddsFs;
          }
          amt.style.color = '#111';
        } else {
          amt.textContent = '';
          amt.style.fontSize = '';
          amt.style.color = '';
        }
      }
    });
    var label = $('betDraftLabel');
    if (label) {
      var money = fmtMoney(state.amount);
      label.textContent = state.amount > 0 ? (money + ' ' + I18N().t('betGoWord')) : money;
    }
    var place = $('betPlaceBtn');
    if (place) place.disabled = state.busy || !state.canBet;
    var cancel = $('betCancelBtn');
    if (cancel) cancel.disabled = state.busy || !state.canBet;
    scheduleFit();
  }

  function renderTotal() {
    var el = $('betRoundTotal');
    if (el) el.textContent = fmtMoney(state.roundTotal);
    scheduleFit();
  }

  function renderWallet() {
    var m = state.member || {};
    var name = $('betUserName');
    var bal = $('betUserBalance');
    var pt = $('betUserPoint');
    if (name) name.textContent = (m.name || m.uid || '-') + (I18N().t('betHonorific') || '');
    if (bal) bal.textContent = fmtMoney(m.balance);
    if (pt) pt.textContent = (Number(m.point) || 0).toLocaleString();
    scheduleFit();
  }

  function renderLive() {
    var roundEl = $('betLiveRound');
    var countEl = $('betLiveCount');
    var countWrap = $('betLiveCountWrap');
    if (roundEl) {
      if (!state.round) {
        roundEl.textContent = '-';
      } else if (typeof I18N().formatRoundWithDayHtml === 'function') {
        roundEl.innerHTML = I18N().formatRoundWithDayHtml(state.round, false);
      } else {
        roundEl.textContent = I18N().formatRoundWithDay(state.round, false);
      }
    }
    if (!countEl) return;
    if (!state.canBet) {
      countEl.textContent = I18N().t('betClosed');
      if (countWrap) countWrap.classList.add('is-closed');
      else countEl.classList.add('is-closed');
      renderVeil();
      scheduleFit();
      return;
    }
    if (countWrap) countWrap.classList.remove('is-closed');
    else countEl.classList.remove('is-closed');
    var sec = Math.max(0, state.remain | 0);
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    countEl.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    renderVeil();
    scheduleFit();
  }

  function syncLotteryAnim() {
    var Anim = window.PBGM_LotteryAnim;
    if (!Anim || typeof Anim.sync !== 'function') return;
    /* Use logical veilOn only — visible-during-leave must not re-enter a cycle */
    Anim.sync({
      remain: state.remain,
      canBet: state.canBet,
      round: state.round,
      lastDraw: state.lastDraw,
      prevDraw: state.prevDraw,
      veilOn: state.veilOn,
    });
  }

  function scheduleVeilHide(veil) {
    var Anim = window.PBGM_LotteryAnim;
    clearTimeout(state.veilTimer);
    state.veilTimer = setTimeout(function waitCycle() {
      if (state.veilOn) return;
      if (Anim && typeof Anim.isCycleActive === 'function' && Anim.isCycleActive()) {
        state.veilTimer = setTimeout(waitCycle, 200);
        return;
      }
      if (Anim && typeof Anim.isRailRunning === 'function' && Anim.isRailRunning()) {
        state.veilTimer = setTimeout(waitCycle, 200);
        return;
      }
      veil.classList.add('is-leave');
      state.veilTimer = setTimeout(function () {
        if (!state.veilOn) {
          veil.hidden = true;
          syncLotteryAnim();
        }
      }, VEIL_LEAVE_MS);
    }, 0);
  }

  function releaseVeil() {
    var veil = $('betVeil');
    var Anim = window.PBGM_LotteryAnim;
    if (Anim && typeof Anim.isDebug === 'function' && Anim.isDebug()) return;
    if (!state.veilOn && veil && veil.hidden) {
      syncLotteryAnim();
      return;
    }
    state.veilOn = false;
    syncLotteryAnim();
    if (veil) scheduleVeilHide(veil);
  }

  function isBetPageVisible() {
    var page = $('pageBet');
    return !!(page && !page.hidden);
  }

  function renderVeil() {
    var veil = $('betVeil');
    if (!veil) return;
    var Anim = window.PBGM_LotteryAnim;
    if (Anim && typeof Anim.isDebug === 'function' && Anim.isDebug()) return;

    var closed = !state.canBet && state.round > 0;
    var cycleActive = Anim && typeof Anim.isCycleActive === 'function' && Anim.isCycleActive();
    var wantVeil = !!(closed || cycleActive);

    /* 설명서/기록/설정 등: keep the cycle running, but never cover those pages. */
    if (!isBetPageVisible()) {
      clearTimeout(state.veilTimer);
      veil.hidden = true;
      veil.classList.remove('is-leave');
      state.veilOn = wantVeil;
      syncLotteryAnim();
      return;
    }

    /* Keep veil for whole cycle: default → play await → rail → 1.5s hold */
    if (wantVeil) {
      clearTimeout(state.veilTimer);
      veil.hidden = false;
      veil.classList.remove('is-leave');
      state.veilOn = true;
      syncLotteryAnim();
      if (closed && typeof hooks.onDraw === 'function') hooks.onDraw();
      return;
    }
    if (!state.veilOn) {
      syncLotteryAnim();
      return;
    }
    releaseVeil();
  }

  /** Called from app showPage — veil only belongs on the betting screen. */
  function onPage(visible) {
    if (!visible) {
      var veil = $('betVeil');
      if (veil) {
        clearTimeout(state.veilTimer);
        veil.hidden = true;
        veil.classList.remove('is-leave');
      }
    }
    renderVeil();
  }

  function markSpan(isP) {
    var cls = isP ? 'm-bet-mark-p' : 'm-bet-mark-b';
    var txt = isP ? I18N().t('markP') : I18N().t('markB');
    return '<span class="' + cls + '">' + txt + '</span>';
  }

  function pad2(n) {
    n = parseInt(n, 10);
    if (!isFinite(n) || n < 0) return '00';
    return (n < 10 ? '0' : '') + n;
  }

  /* Exact port of powerballMiniView.js ballColorSel */
  function ballColorSel(num) {
    var ballColor = 'blue';
    switch (num) {
      case '01': case '1': case '05': case '5': case '09': case '9':
      case '13': case '17': case '21': case '25':
        ballColor = 'red';
        break;
      case '02': case '2': case '06': case '6': case '10': case '14':
      case '18': case '22': case '26':
        ballColor = 'yellow';
        break;
      case '03': case '3': case '07': case '7': case '11': case '15':
      case '19': case '23': case '27':
        ballColor = 'green';
        break;
      case '0': case '00': case '04': case '4': case '08': case '8':
      case '12': case '16': case '20': case '24': case '28':
        ballColor = 'blue';
        break;
    }
    return ballColor;
  }

  /* kind: 'sum' | 'nb' | 'pb' — same miniview sprite; sum/pb use lg size; sum always yellow */
  function ballHtml(n, kind) {
    var num = parseInt(n, 10);
    if (!isFinite(num) || num < 0) return '';
    var label = kind === 'nb' ? pad2(num) : String(num);
    var color = kind === 'sum'
      ? 'yellow'
      : ballColorSel(kind === 'nb' ? pad2(num) : String(num));
    var sizeCls = (kind === 'sum' || kind === 'pb') ? ' is-lg' : '';
    var kindCls = kind === 'sum' ? ' is-sum' : (kind === 'pb' ? ' is-pb' : '');
    return '<span class="ball_' + color + sizeCls + kindCls + '" aria-label="' + kind + ' ' + label + '">'
      + '<span class="ballNumber">' + escHtml(label) + '</span>'
      + '</span>';
  }

  function renderPrev() {
    var title = $('betPrevTitle');
    var chips = $('betPrevChips');
    if (!title || !chips) return;
    var d = state.lastDraw;
    if (!d || !d.round) {
      title.textContent = I18N().t('betNoResult');
      chips.innerHTML = '<span class="m-bet-chip-empty">' + I18N().t('betNoResult') + '</span>';
      return;
    }
    if (typeof I18N().formatRoundWithDayHtml === 'function') {
      title.innerHTML = I18N().formatRoundWithDayHtml(d.round, true);
    } else {
      title.textContent = I18N().formatRoundWithDay(d.round, true);
    }
    var balls = Array.isArray(d.balls) ? d.balls : [];
    var sum = d.ball_sum != null ? parseInt(d.ball_sum, 10) : NaN;
    if (!isFinite(sum)) {
      sum = 0;
      for (var i = 0; i < balls.length && i < 5; i++) sum += parseInt(balls[i], 10) || 0;
    }
    var html = '<div class="m-bet-result"><div class="m-bet-balls">';
    html += ballHtml(sum, 'sum');
    for (var j = 0; j < 5; j++) {
      html += ballHtml(balls[j], 'nb');
    }
    html += ballHtml(d.powerball, 'pb');
    html += '</div></div>';
    chips.innerHTML = html;
  }

  function plusSpan() {
    return '<span class="m-bet-mark-plus">+</span>';
  }

  function comboMarkHtml(leftP, rightP) {
    return markSpan(leftP) + plusSpan() + markSpan(rightP);
  }

  /* Color odd/under as P-blue, even/over as B-red inside combo labels */
  function sideSpan(isP, text) {
    var cls = isP ? 'm-bet-mark-p' : 'm-bet-mark-b';
    return '<span class="' + cls + '">' + escHtml(text) + '</span>';
  }

  function refreshMarks() {
    $all('[data-bet-mode]').forEach(function (btn) {
      var kind = btn.getAttribute('data-kind');
      var mark = btn.querySelector('[data-role="mark"]');
      if (!mark) return;
      var mode = parseInt(btn.getAttribute('data-bet-mode'), 10);
      if (kind !== 'num' && mode >= 1 && mode <= 16 && I18N().pickMarkHtml) {
        var shared = I18N().pickMarkHtml(mode);
        if (shared) {
          mark.innerHTML = shared;
          return;
        }
      }
      var t = function (k) { return I18N().t(k); };
      if (kind === 'odd') mark.textContent = t('betOdd');
      else if (kind === 'even') mark.textContent = t('betEven');
      else if (kind === 'under') mark.textContent = t('betUnder');
      else if (kind === 'over') mark.textContent = t('betOver');
      else if (kind === 'ou' || kind === 'eu' || kind === 'ob' || kind === 'eb') {
        var zhParts = I18N().zhComboParts ? I18N().zhComboParts(kind) : null;
        if (zhParts) {
          mark.innerHTML = sideSpan(zhParts[0] === '蓝', zhParts[0])
            + plusSpan()
            + sideSpan(zhParts[1] === '蓝', zhParts[1]);
        } else if (kind === 'ou') {
          mark.innerHTML = sideSpan(true, t('betOdd')) + plusSpan() + sideSpan(true, t('betUnder'));
        } else if (kind === 'eu') {
          mark.innerHTML = sideSpan(false, t('betEven')) + plusSpan() + sideSpan(true, t('betUnder'));
        } else if (kind === 'ob') {
          mark.innerHTML = sideSpan(true, t('betOdd')) + plusSpan() + sideSpan(false, t('betOver'));
        } else {
          mark.innerHTML = sideSpan(false, t('betEven')) + plusSpan() + sideSpan(false, t('betOver'));
        }
      }
      else if (kind === 'p') mark.textContent = t('markP');
      else if (kind === 'b') mark.textContent = t('markB');
      else if (kind === 'pp') mark.innerHTML = comboMarkHtml(true, true);
      else if (kind === 'pb') mark.innerHTML = comboMarkHtml(true, false);
      else if (kind === 'bp') mark.innerHTML = comboMarkHtml(false, true);
      else if (kind === 'bb') mark.innerHTML = comboMarkHtml(false, false);
    });
  }

  function applyI18nStatic() {
    var root = $('pageBet');
    if (!root) return;
    I18N().applyStatic(root);
    refreshMarks();
    renderPrev();
    renderLive();
    renderWallet();
    renderOdds();
    renderTotal();
    renderSelection();
  }

  function selectMode(mode) {
    mode = parseInt(mode, 10);
    if (!mode || state.busy) return;
    if (state.mode === mode) {
      /* tapping the selected option again cancels the draft */
      resetDraft(true);
      return;
    }
    /* a new pick starts from zero so stakes do not carry across markets */
    state.mode = mode;
    state.amount = 0;
    renderSelection();
  }

  function addAmount(n) {
    n = parseInt(n, 10) || 0;
    if (n <= 0 || state.busy) return;
    if (!state.mode) {
      toast(I18N().msg('selectMode') || I18N().t('selectMode'));
      return;
    }
    state.amount += n;
    renderSelection();
  }

  function resetDraft(silent) {
    state.mode = null;
    state.amount = 0;
    renderSelection();
    if (!silent) toast(I18N().msg('amountReset'));
  }

  function placeBet() {
    if (state.busy) return;
    if (!state.mode) {
      toast(I18N().msg('selectMode'));
      return;
    }
    if (!state.amount || state.amount <= 0) {
      toast(I18N().msg('selectAmount') || I18N().msg('NO_AMOUNT'));
      return;
    }
    if (!state.canBet) {
      toast(I18N().msg('CLOSED'));
      return;
    }
    if (typeof hooks.placeBet !== 'function') return;

    var sentRound = state.round;
    state.busy = true;
    renderSelection();
    Promise.resolve(hooks.placeBet({
      mode: state.mode,
      amount: state.amount,
      round: sentRound,
    })).then(function (r) {
      state.busy = false;
      if (!r || !r.ok) {
        /* a draft for a finished round can never be placed */
        if (state.round !== sentRound) resetDraft(true);
        else renderSelection();
        toast((r && r.message) || I18N().msg('betFail'));
        return;
      }
      if (r.balance != null || r.point != null) {
        state.member.balance = r.balance != null ? r.balance : state.member.balance;
        state.member.point = r.point != null ? r.point : state.member.point;
        renderWallet();
        if (typeof hooks.onBalance === 'function') {
          hooks.onBalance({ balance: state.member.balance, point: state.member.point });
        }
      }
      if (r.roundTotal != null && (r.round == null || r.round === state.round)) {
        state.roundTotal = Number(r.roundTotal) || 0;
        state.totalHoldUntil = Date.now() + TOTAL_HOLD_MS;
        renderTotal();
      }
      resetDraft(true);
      toast(I18N().msg('betOk'));
    }, function () {
      state.busy = false;
      if (state.round !== sentRound) resetDraft(true);
      else renderSelection();
      toast(I18N().msg('betFail'));
    });
  }

  /* Cancel all waiting (undrawn) bets via API — only while can_bet. */
  function cancelWaitingBets() {
    if (state.busy) return;
    if (!state.canBet) {
      toast(I18N().msg('CLOSED'));
      return;
    }
    if (typeof hooks.cancelBets !== 'function') return;

    state.busy = true;
    renderSelection();
    Promise.resolve(hooks.cancelBets()).then(function (r) {
      state.busy = false;
      if (!r || !r.ok) {
        renderSelection();
        var code = (r && r.code) || '';
        toast((r && r.message)
          || (code && I18N().msg(code))
          || I18N().t('histCancelFail'));
        return;
      }
      if (r.balance != null || r.point != null) {
        state.member.balance = r.balance != null ? r.balance : state.member.balance;
        state.member.point = r.point != null ? r.point : state.member.point;
        renderWallet();
        if (typeof hooks.onBalance === 'function') {
          hooks.onBalance({ balance: state.member.balance, point: state.member.point });
        }
      }
      if (r.roundTotal != null) {
        state.roundTotal = Number(r.roundTotal) || 0;
        state.totalHoldUntil = 0;
        renderTotal();
      } else if (r.refunded != null) {
        state.roundTotal = Math.max(0, (Number(state.roundTotal) || 0) - (Number(r.refunded) || 0));
        state.totalHoldUntil = 0;
        renderTotal();
      }
      resetDraft(true);
      toast(I18N().t('histCancelOk') || I18N().msg('cancelOk'));
    }, function () {
      state.busy = false;
      renderSelection();
      toast(I18N().t('histCancelFail'));
    });
  }

  function sync(payload) {
    payload = payload || {};
    if (payload.round != null) {
      var nextRound = parseInt(payload.round, 10) || 0;
      if (state.round && nextRound && nextRound !== state.round) {
        state.totalHoldUntil = 0;
        if (!state.busy) {
          state.mode = null;
          state.amount = 0;
        }
      }
      state.round = nextRound;
    }
    if (payload.roundTotal != null) {
      var total = Number(payload.roundTotal) || 0;
      var holding = Date.now() < state.totalHoldUntil && total < state.roundTotal;
      if (!holding) state.roundTotal = total;
    }
    if (payload.remain != null) state.remain = payload.remain;
    if (payload.canBet != null) state.canBet = !!payload.canBet;
    if (payload.odds) state.odds = payload.odds;
    if (payload.member) {
      state.member = {
        uid: payload.member.uid || state.member.uid,
        name: payload.member.name || state.member.name,
        balance: payload.member.balance != null ? payload.member.balance : state.member.balance,
        point: payload.member.point != null ? payload.member.point : state.member.point,
      };
    }
    if (payload.lastDraw !== undefined) state.lastDraw = payload.lastDraw;
    if (payload.prevDraw !== undefined) state.prevDraw = payload.prevDraw;
    renderLive();
    renderWallet();
    renderOdds();
    renderPrev();
    renderTotal();
    renderSelection();
    scheduleFit();
    syncLotteryAnim();
  }

  function bind() {
    var root = $('pageBet');
    if (!root || root.dataset.bound === '1') return;
    root.dataset.bound = '1';

    root.addEventListener('click', function (ev) {
      var opt = ev.target.closest('[data-bet-mode]');
      if (opt && root.contains(opt)) {
        selectMode(opt.getAttribute('data-bet-mode'));
        return;
      }
      var amt = ev.target.closest('[data-bet-amount]');
      if (amt && root.contains(amt)) {
        addAmount(amt.getAttribute('data-bet-amount'));
        return;
      }
    });

    var placeBtn = $('betPlaceBtn');
    if (placeBtn) placeBtn.addEventListener('click', placeBet);
    var cancelBtn = $('betCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', cancelWaitingBets);

    applyI18nStatic();
    fitAmountFont();
    window.addEventListener('resize', fitAmountFont);
    window.addEventListener('orientationchange', function () {
      setTimeout(fitAmountFont, 120);
    });
  }

  function fitTextSize(probe, text, maxSize, maxW, maxH) {
    var size = Math.max(8, Math.min(maxSize, maxH));
    probe.textContent = text || '0';
    while (size > 8) {
      probe.style.fontSize = size + 'px';
      if (probe.offsetWidth <= maxW && probe.offsetHeight <= maxH) break;
      size -= 1;
    }
    return size;
  }

  function fitOptionFont() {
    var laneBtns = document.querySelectorAll('#pageBet .m-bet-block.is-pb .m-bet-opt, #pageBet .m-bet-block.is-nb .m-bet-opt');
    var numBtns = document.querySelectorAll('#pageBet .m-bet-grid-nums .m-bet-opt');
    var probe = document.createElement('span');
    probe.style.position = 'absolute';
    probe.style.left = '-9999px';
    probe.style.whiteSpace = 'nowrap';
    probe.style.lineHeight = '1';
    document.body.appendChild(probe);

    function applyGroup(buttons, markRatio, oddsRatio) {
      if (!buttons.length) return;
      var h = Infinity;
      var w = Infinity;
      var i;
      for (i = 0; i < buttons.length; i++) {
        if (buttons[i].clientHeight > 0 && buttons[i].clientHeight < h) h = buttons[i].clientHeight;
        if (buttons[i].clientWidth > 0 && buttons[i].clientWidth < w) w = buttons[i].clientWidth;
      }
      if (!(h < Infinity) || !(w > 8)) return;
      var cs = window.getComputedStyle(buttons[0]);
      probe.style.fontFamily = cs.fontFamily;
      var innerW = w - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 2;
      if (innerW < 8) return;
      var markH = Math.max(8, Math.floor(h * markRatio));
      var oddsH = Math.max(8, Math.floor(h * oddsRatio));
      var widestOdds = '9.0';
      var widestMark = '홀';
      var widestPx = 0;
      probe.style.fontSize = '16px';
      probe.style.fontWeight = '900';
      for (i = 0; i < buttons.length; i++) {
        var markEl = buttons[i].querySelector('[data-role="mark"]');
        var oddsEl = buttons[i].querySelector('[data-role="odds"]');
        if (markEl) {
          var mt = (markEl.textContent || '').trim() || '0';
          probe.textContent = mt;
          if (probe.offsetWidth > widestPx) {
            widestPx = probe.offsetWidth;
            widestMark = mt;
          }
        }
        if (oddsEl) {
          var ot = (oddsEl.textContent || '').trim();
          if (ot && ot.length > widestOdds.length) widestOdds = ot;
        }
      }
      var markSize = fitTextSize(probe, widestMark, markH, innerW, markH);
      probe.style.fontWeight = '700';
      probe.style.fontFamily = "'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      var oddsSize = fitTextSize(probe, widestOdds, oddsH, innerW, oddsH);
      probe.style.fontFamily = cs.fontFamily;
      for (i = 0; i < buttons.length; i++) {
        var m = buttons[i].querySelector('[data-role="mark"]');
        var o = buttons[i].querySelector('[data-role="odds"]');
        var a = buttons[i].querySelector('[data-role="amt"]');
        if (m) m.style.fontSize = markSize + 'px';
        /* (금액) uses the same px as odds */
        if (o) o.style.fontSize = oddsSize + 'px';
        if (a) a.style.fontSize = oddsSize + 'px';
      }
    }

    /* PB/NB: mark 64%, odds 30% of button height */
    applyGroup(laneBtns, 0.58, 0.32);
    /* number grid: mark 60%, odds 34% of button height */
    applyGroup(numBtns, 0.58, 0.32);
    document.body.removeChild(probe);
  }

  var fitQueued = false;

  function scheduleFit() {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(function () {
      fitQueued = false;
      fitAmountFont();
    });
  }

  function shrinkFont(el, size, maxW) {
    if (!el) return size;
    el.style.fontSize = size + 'px';
    var guard = 0;
    while (size > 8 && el.scrollWidth > maxW + 1 && guard < 48) {
      size -= 1;
      el.style.fontSize = size + 'px';
      guard += 1;
    }
    return size;
  }

  function fitChromeFont() {
    var live = document.querySelector('#pageBet .m-bet-live');
    var countWrap = $('betLiveCountWrap') || $('betLiveCount');
    var meta = live ? live.querySelector('.m-bet-live-meta') : null;
    if (live && countWrap && live.clientHeight > 12) {
      var lcs = window.getComputedStyle(live);
      var liveH = live.clientHeight - (parseFloat(lcs.paddingTop) || 0) - (parseFloat(lcs.paddingBottom) || 0);
      var countSize = Math.max(8, Math.floor(liveH * 0.78));
      var countRoom = Math.max(24, live.clientWidth * 0.42);
      countSize = shrinkFont(countWrap, countSize, countRoom);
      var roundEl = $('betLiveRound');
      var label = meta ? (meta.querySelector('[data-i18n="betLiveRound"]') || meta.firstElementChild) : null;
      if (meta && roundEl && label && label !== roundEl) {
        var availW = Math.max(24, live.clientWidth - countWrap.offsetWidth - 36);
        meta.style.whiteSpace = 'nowrap';
        meta.style.flexWrap = 'nowrap';
        label.style.whiteSpace = 'nowrap';
        roundEl.style.whiteSpace = 'nowrap';

        var rSize = countSize;
        while (rSize > 8) {
          roundEl.style.fontSize = rSize + 'px';
          label.style.fontSize = Math.max(8, Math.floor(rSize * 0.77)) + 'px';
          if (meta.scrollWidth <= availW) break;
          rSize -= 1;
        }
      } else if (roundEl) {
        var roundRoom = Math.max(24, live.clientWidth - countWrap.offsetWidth - 48);
        shrinkFont(roundEl, countSize, roundRoom);
      }
    }

    var title = $('betPrevTitle');
    var chips = $('betPrevChips');
    var prev = document.querySelector('#pageBet .m-bet-prev');
    if (prev && title && chips && prev.clientHeight > 16) {
      /* Title (round + 회차): was 0.22 of height, now 1.4× that. */
      var titleSize = Math.max(8, Math.floor(prev.clientHeight * 0.22 * 1.4));
      shrinkFont(title, titleSize, title.clientWidth);
      var result = chips.querySelector('.m-bet-result');
      if (result && prev.clientHeight > 8) {
        var prevH = prev.clientHeight;
        var hostW = chips.clientWidth;
        /* sum/pb = 80% of .m-bet-prev height, normal = 60%; bottoms aligned via CSS */
        var baseLg = Math.max(18, Math.floor(prevH * 0.8));
        var baseSm = Math.max(14, Math.floor(prevH * 0.6));
        var scale = 1;
        var guard = 0;
        while (scale > 0.45 && guard < 40) {
          var lg = Math.max(16, Math.floor(baseLg * scale));
          var sm = Math.max(12, Math.floor(baseSm * scale));
          result.style.setProperty('--bet-ball', sm + 'px');
          result.style.setProperty('--bet-ball-lg', lg + 'px');
          if (result.scrollWidth <= hostW + 1) break;
          scale -= 0.05;
          guard += 1;
        }
      } else {
        var empty = chips.querySelector('.m-bet-chip-empty');
        if (empty) {
          shrinkFont(empty, Math.max(10, Math.floor(chips.clientHeight * 0.55)), chips.clientWidth);
        }
      }
    }

    var go = $('betPlaceBtn');
    var goAmt = $('betDraftLabel');
    var size0u = 0;
    if (go && go.clientHeight > 10) {
      var baseGo = Math.max(8, Math.floor(go.clientHeight * 0.62));
      var goRoom = Math.max(8, go.clientWidth - 12);
      /* Probe the px size "0u" would get on the place button */
      var probe = document.createElement('span');
      probe.textContent = '0u';
      probe.style.position = 'absolute';
      probe.style.left = '-9999px';
      probe.style.whiteSpace = 'nowrap';
      if (goAmt) {
        var gcs = window.getComputedStyle(goAmt);
        probe.style.fontFamily = gcs.fontFamily;
        probe.style.fontWeight = gcs.fontWeight;
        probe.style.letterSpacing = gcs.letterSpacing;
      } else {
        probe.style.fontWeight = '900';
      }
      document.body.appendChild(probe);
      size0u = baseGo;
      while (size0u > 8) {
        probe.style.fontSize = size0u + 'px';
        if (probe.offsetWidth <= goRoom) break;
        size0u -= 1;
      }
      document.body.removeChild(probe);
      if (goAmt) shrinkFont(goAmt, baseGo, goRoom);
    }
    var cancelBtn = $('betCancelBtn');
    if (cancelBtn && cancelBtn.clientHeight > 10 && size0u > 0) {
      /* Cancel label ≈ 80% of place-button "0u" size */
      cancelBtn.style.fontSize = Math.max(8, Math.round(size0u * 0.8)) + 'px';
    }

    var wallet = $('betWallet');
    if (wallet && wallet.clientHeight > 10) {
      var wcs = window.getComputedStyle(wallet);
      var walletH = wallet.clientHeight - (parseFloat(wcs.paddingTop) || 0) - (parseFloat(wcs.paddingBottom) || 0) - 2;
      var walletSize = Math.max(8, Math.floor(walletH * 0.9));
      var walletGuard = 0;
      wallet.style.fontSize = walletSize + 'px';
      while (walletSize > 6 && wallet.scrollWidth > wallet.clientWidth + 1 && walletGuard < 60) {
        walletSize -= 1;
        wallet.style.fontSize = walletSize + 'px';
        walletGuard += 1;
      }
    }
  }

  function fitAmountFont() {
    var btn = document.querySelector('#pageBet .m-bet-amt');
    var amtSize = 0;
    if (btn && btn.clientWidth > 8) {
      var cs = window.getComputedStyle(btn);
      var inner = btn.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 2;
      if (inner > 8) {
        var probe = document.createElement('span');
        probe.textContent = '1000u';
        probe.style.position = 'absolute';
        probe.style.left = '-9999px';
        probe.style.whiteSpace = 'nowrap';
        probe.style.fontFamily = cs.fontFamily;
        probe.style.fontWeight = '800';
        probe.style.letterSpacing = cs.letterSpacing;
        document.body.appendChild(probe);
        var size = 8;
        var s;
        for (s = 48; s >= 8; s--) {
          probe.style.fontSize = s + 'px';
          if (probe.offsetWidth <= inner) {
            size = s;
            break;
          }
        }
        document.body.removeChild(probe);
        var line = btn.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) - 2;
        if (line > 8 && size > line) size = Math.floor(line);
        amtSize = size;
        var nodes = document.querySelectorAll('#pageBet .m-bet-amt');
        for (var i = 0; i < nodes.length; i++) nodes[i].style.fontSize = size + 'px';
      }
    }
    /* Prefer same px as 1000u amount button; shrink only when text actually overflows */
    var total = document.querySelector('#pageBet .m-bet-total');
    if (total && amtSize > 0) {
      var tk = total.querySelector('.m-bet-total-k');
      var tv = total.querySelector('.m-bet-total-v');
      if (tk) tk.style.fontSize = '';
      if (tv) tv.style.fontSize = '';
      var tcs = window.getComputedStyle(total);
      var avail = total.clientWidth
        - (parseFloat(tcs.paddingLeft) || 0)
        - (parseFloat(tcs.paddingRight) || 0);
      var totalSize = amtSize;
      total.style.fontSize = totalSize + 'px';
      /* Skip shrink if not laid out yet — avoid collapsing to min size */
      if (avail > 16) {
        var tGuard = 0;
        while (totalSize > 6 && tGuard < 40) {
          total.style.fontSize = totalSize + 'px';
          var need = 0;
          if (tk) need += tk.scrollWidth;
          if (tv) need += tv.scrollWidth;
          need += totalSize * 0.08; /* CSS gap: 0.08em */
          if (need <= avail + 1) break;
          totalSize -= 1;
          tGuard += 1;
        }
        total.style.fontSize = totalSize + 'px';
      }
    }
    fitOptionFont();
    fitChromeFont();
  }

  window.PBGM_Bet = {
    bind: bind,
    sync: sync,
    fitAmountFont: fitAmountFont,
    applyI18n: applyI18nStatic,
    onPage: onPage,
    reset: function () {
      state.round = 0;
      state.roundTotal = 0;
      state.totalHoldUntil = 0;
      renderTotal();
      resetDraft(true);
    },
    onPlaceBet: function (fn) { hooks.placeBet = fn; },
    onCancelBets: function (fn) { hooks.cancelBets = fn; },
    onToast: function (fn) { hooks.toast = fn; },
    onBalance: function (fn) { hooks.onBalance = fn; },
    onDraw: function (fn) { hooks.onDraw = fn; },
    releaseVeil: releaseVeil,
    labelFor: modeLabel,
    AMOUNTS: AMOUNTS,
  };
})();
