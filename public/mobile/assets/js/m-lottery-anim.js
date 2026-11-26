/**
 * Mobile lottery veil animation (C2): port miniview countdown/rail/guards,
 * vertical DOM with local pbg assets. Balls fly flask → left rail (CCW) → down to slots.
 */
(function () {
  'use strict';

  var PLAY_SRC = 'assets/img/pbg/lottery_play.gif';
  var BALL_STAGGER_MS = 1400;
  var BALL_FLIGHT_MS = 1500;
  /* Stagger must be ≥ flight, or the next ball cancels the previous RAF and leaves its slot hidden. */
  var BALL_GAP_MS = 80;
  var END_BUFFER_MS = 300;
  var TOTAL_BALLS = 6;
  /* After rail ends, keep veil this long then release to bet UI */
  var POST_RAIL_HOLD_MS = 1500;
  /* After play GIF starts, wait then slide current balls → before row */
  var SLIDE_TO_BEFORE_DELAY_MS = 200;
  var SLIDE_TO_BEFORE_MS = 500;
  /* Miniview #lotteryResult uses 45px sprite balls from sp_miniview.png */
  var LOT_BALL_PX = 45;

  var PHASE_IDLE = 'idle';
  var PHASE_DEFAULT = 'default';   /* remain > 10: default + ladderReady */
  var PHASE_AWAIT = 'await_draw'; /* ≤10 until result: play GIF */
  var PHASE_RAIL = 'rail';
  var PHASE_HOLD = 'hold';       /* post-rail pause before bet UI */

  var state = {
    remain: 999,
    canBet: true,
    round: 0,
    lastDraw: null,
    prevDraw: null,
    veilOn: false,
  };

  var _lastAnimatedRound = null;
  var _animGen = 0;
  var _railRunning = false;
  var _countdownCleared = false;
  var _movedToBefore = false;
  var _slidingToBefore = false;
  var _slideScheduled = false;
  var _gifArmedForRound = null;
  var _phase = PHASE_IDLE;
  var _awaitRound = 0;
  var _onCycleDone = null;
  var _rafId = 0;
  var _timers = [];
  var _debugActive = false;
  /* In-flight ball: shared flyer means only one path at a time. */
  var _activeFlight = null;

  function ballStaggerMs() {
    return Math.max(BALL_STAGGER_MS, BALL_FLIGHT_MS + BALL_GAP_MS);
  }

  function settleActiveFlight() {
    if (!_activeFlight) return;
    if (_activeFlight.rafId) {
      cancelAnimationFrame(_activeFlight.rafId);
    }
    if (_activeFlight.slotEl) {
      _activeFlight.slotEl.style.visibility = '';
    }
    _rafId = 0;
    _activeFlight = null;
  }

  function I18N() { return window.PBGM_I18N; }
  function $(id) { return document.getElementById(id); }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pad2(n) {
    n = parseInt(n, 10);
    if (!isFinite(n) || n < 0) return '00';
    return (n < 10 ? '0' : '') + n;
  }

  /**
   * Exact port of powerballMiniView.js ballColorSel.
   * Argument must be the same string form as miniview (e.g. '01','14','0').
   */
  function ballColorSel(num) {
    var ballColor = 'blue';
    switch (num) {
      case '01':
      case '1':
      case '05':
      case '5':
      case '09':
      case '9':
      case '13':
      case '17':
      case '21':
      case '25':
        ballColor = 'red';
        break;
      case '02':
      case '2':
      case '06':
      case '6':
      case '10':
      case '14':
      case '18':
      case '22':
      case '26':
        ballColor = 'yellow';
        break;
      case '03':
      case '3':
      case '07':
      case '7':
      case '11':
      case '15':
      case '19':
      case '23':
      case '27':
        ballColor = 'green';
        break;
      case '0':
      case '00':
      case '04':
      case '4':
      case '08':
      case '8':
      case '12':
      case '16':
      case '20':
      case '24':
      case '28':
        ballColor = 'blue';
        break;
    }
    return ballColor;
  }

  /* Miniview markup: <span class="ball_red"><span class="ballNumber">17</span></span> */
  function ballFaceHtml(num, kind) {
    var n = parseInt(num, 10);
    if (!isFinite(n) || n < 0) n = 0;
    /* pb: no leading zero (0 not 00); nb: always 2 digits — same as miniview */
    var label = kind === 'pb' ? String(n) : pad2(n);
    var color = ballColorSel(label);
    return '<span class="ball_' + color + '">'
      + '<span class="ballNumber">' + escHtml(label) + '</span>'
      + '</span>';
  }

  function clearTimers() {
    for (var i = 0; i < _timers.length; i++) clearTimeout(_timers[i]);
    _timers = [];
    settleActiveFlight();
    if (_rafId) {
      cancelAnimationFrame(_rafId);
      _rafId = 0;
    }
  }

  function later(fn, ms) {
    var id = setTimeout(fn, ms);
    _timers.push(id);
    return id;
  }

  function fitBallSize() {
    var board = $('mLotteryBoard');
    var stage = $('mLotteryStage');
    if (!board || !stage) return;
    /* Miniview cell 45px on 392-wide board → scale with current board width */
    var bw = board.clientWidth || 392;
    var size = Math.max(16, Math.round(bw * (LOT_BALL_PX / 392)));
    board.style.setProperty('--lot-ball', size + 'px');
    stage.style.setProperty('--lot-ball', size + 'px');
  }

  /** Pin veil between notice ticker and bottom menu */
  function layoutVeilFrame() {
    var veil = $('betVeil');
    if (!veil) return;
    var ticker = $('mTicker');
    var nav = document.getElementById('mNav') || document.querySelector('.m-nav');
    var top = 0;
    if (ticker && !ticker.hidden) {
      top = ticker.offsetHeight || 34;
    }
    var bottom = 64;
    if (nav && !nav.hidden) {
      bottom = nav.offsetHeight || 64;
    } else {
      bottom = 64 + (parseInt(getComputedStyle(document.documentElement).getPropertyValue('env(safe-area-inset-bottom)'), 10) || 0);
    }
    veil.style.top = top + 'px';
    veil.style.bottom = bottom + 'px';
  }

  /* Always size against default/bg — never GIF (411×310) or stage jumps after draw */
  var MACHINE_ASPECT = 265 / 395; /* lottery_default.jpg */
  var BOARD_ASPECT = 265 / 392; /* lottery_bg.jpg */

  /**
   * Under "베팅마감": lottery_default/play + lottery_bg.
   * Prefer full width; if sum of image heights > area, shrink width so
   * height(default)+height(bg) === available height.
   * Machine box is locked to default aspect (GIF stretched inside via CSS).
   */
  function fitStage() {
    layoutVeilFrame();
    var host = $('mLottery');
    var stage = $('mLotteryStage');
    if (!host || !stage) return;

    stage.style.width = '100%';
    stage.style.maxWidth = '100%';
    stage.style.transform = '';
    stage.style.marginBottom = '';

    var availW = host.clientWidth;
    var availH = host.clientHeight;
    if (!(availW > 20) || !(availH > 20)) {
      fitBallSize();
      return;
    }

    var rA = MACHINE_ASPECT;
    var rB = BOARD_ASPECT;
    var imgB = stage.querySelector('.m-lottery-board-bg');
    if (imgB && imgB.naturalWidth > 0) {
      rB = imgB.naturalHeight / imgB.naturalWidth;
    }

    var ratioSum = rA + rB;
    /* Stage has 5px black lips top/bottom for the red frame. */
    var framePadY = 10;
    var widthPx = availW;
    if (ratioSum > 0) {
      var fullH = availW * ratioSum + framePadY;
      if (fullH > availH + 0.5) {
        widthPx = (availH - framePadY) / ratioSum;
      }
    }

    /* Shrink vs full width so the red frame + black corners read clearly. */
    widthPx = Math.max(120, Math.min(availW, widthPx) * 0.92);
    stage.style.width = Math.round(widthPx) + 'px';
    fitBallSize();
  }

  function setRoundTitle(drawRound) {
    var el = $('mLotteryRoundTit');
    if (!el) return;
    var r = parseInt(drawRound, 10) || 0;
    el.textContent = r > 0 ? String(r) : '-';
  }

  function ballsHtmlFromDraw(draw) {
    if (!draw) return '';
    var balls = normalizeNbBalls(draw);
    var html = '';
    for (var i = 0; i < 5; i++) html += ballFaceHtml(balls[i], 'nb');
    html += ballFaceHtml(draw.powerball, 'pb');
    return html;
  }

  function resetResultSlideStyles() {
    var cur = $('mLotteryResult');
    if (!cur) return;
    cur.classList.remove('is-sliding');
    cur.style.transition = '';
    cur.style.transform = '';
    cur.style.zIndex = '';
  }

  /** Instant commit (no motion) — used when rail must start mid-slide. */
  function moveCurrentResultToBefore() {
    var cur = $('mLotteryResult');
    var before = $('mLotteryBefore');
    if (!cur || !before) return;
    if (!cur.children.length) return;
    var clone = cur.cloneNode(true);
    var withId = clone.querySelectorAll('[id]');
    for (var i = 0; i < withId.length; i++) withId[i].removeAttribute('id');
    before.innerHTML = '';
    while (clone.firstChild) before.appendChild(clone.firstChild);
    resetResultSlideStyles();
  }

  function commitResultChildrenToBefore() {
    var cur = $('mLotteryResult');
    var before = $('mLotteryBefore');
    if (!cur || !before) return;
    before.innerHTML = '';
    while (cur.firstChild) before.appendChild(cur.firstChild);
    var withId = before.querySelectorAll('[id]');
    for (var i = 0; i < withId.length; i++) withId[i].removeAttribute('id');
    resetResultSlideStyles();
  }

  /**
   * Parallel slide: #mLotteryResult row translates down onto #mLotteryBefore,
   * then nodes are committed into before and the result row is cleared.
   */
  function animateCurrentResultToBefore() {
    var cur = $('mLotteryResult');
    var before = $('mLotteryBefore');
    if (_movedToBefore || _slidingToBefore) return;
    if (!cur || !before || !cur.children.length) {
      _movedToBefore = true;
      _slidingToBefore = false;
      return;
    }

    _slidingToBefore = true;
    /* Keep previous-row balls in place; current row slides on top (z-index). */

    var dy = before.getBoundingClientRect().top - cur.getBoundingClientRect().top;
    cur.classList.add('is-sliding');
    cur.style.transition = 'none';
    cur.style.transform = 'translateY(0px)';
    cur.style.zIndex = '3';
    void cur.offsetWidth;
    cur.style.transition = 'transform ' + SLIDE_TO_BEFORE_MS + 'ms ease-in-out';
    cur.style.transform = 'translateY(' + dy + 'px)';

    later(function () {
      if (!_slidingToBefore) return;
      commitResultChildrenToBefore();
      _slidingToBefore = false;
      _movedToBefore = true;
    }, SLIDE_TO_BEFORE_MS + 30);
  }

  /** Schedule slide once play/mixing has started; safe to call every sync tick. */
  function scheduleSlideCurrentToBefore() {
    if (_movedToBefore || _slidingToBefore || _slideScheduled) return;
    var cur = $('mLotteryResult');
    if (!cur || !cur.children.length) {
      _movedToBefore = true;
      return;
    }
    _slideScheduled = true;
    later(function () {
      _slideScheduled = false;
      if (_movedToBefore || _slidingToBefore) return;
      animateCurrentResultToBefore();
    }, SLIDE_TO_BEFORE_DELAY_MS);
  }

  /** Snap any in-flight slide so rail can empty the result row. */
  function ensureMovedToBeforeSync() {
    if (_movedToBefore && !_slidingToBefore) return;
    _slideScheduled = false;
    if (_slidingToBefore || ($('mLotteryResult') && $('mLotteryResult').children.length)) {
      commitResultChildrenToBefore();
    }
    _slidingToBefore = false;
    _movedToBefore = true;
    emptyCurrentResult();
    resetResultSlideStyles();
  }

  function emptyCurrentResult() {
    var cur = $('mLotteryResult');
    if (cur) cur.innerHTML = '';
  }

  function fillCurrentResult(draw) {
    var cur = $('mLotteryResult');
    if (!cur || !draw) return;
    cur.innerHTML = ballsHtmlFromDraw(draw);
    setRoundTitle(draw.round);
    fitBallSize();
  }

  function fillBeforeResult(draw) {
    var before = $('mLotteryBefore');
    if (!before) return;
    before.innerHTML = draw ? ballsHtmlFromDraw(draw) : '';
    fitBallSize();
  }

  function fillBothPanels(currentDraw, prevDraw) {
    if (currentDraw) fillCurrentResult(currentDraw);
    else emptyCurrentResult();
    if (prevDraw) fillBeforeResult(prevDraw);
  }

  var _imgFitBound = false;
  function bindImageFitListeners() {
    if (_imgFitBound) return;
    _imgFitBound = true;
    ['mLotteryDefault', 'mLotteryPlay'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('load', function () {
        if (state.veilOn || _debugActive) fitStage();
      });
    });
    var boardBg = document.querySelector('#mLotteryBoard .m-lottery-board-bg');
    if (boardBg) {
      boardBg.addEventListener('load', function () {
        if (state.veilOn || _debugActive) fitStage();
      });
    }
  }

  function formatLastResultHtml(draw) {
    if (!draw) return '-';
    var balls = normalizeNbBalls(draw);
    var parts = [];
    for (var i = 0; i < 5; i++) parts.push(pad2(balls[i]));
    var pb = parseInt(draw.powerball, 10);
    if (!isFinite(pb) || pb < 0) pb = 0;
    var sum = draw.ball_sum != null ? parseInt(draw.ball_sum, 10) : NaN;
    if (!isFinite(sum)) {
      sum = 0;
      for (var j = 0; j < 5; j++) sum += parseInt(balls[j], 10) || 0;
    }
    /* Miniview: nb…, <cyan>pb</cyan>, <white>sum</white> */
    return parts.join(', ')
      + ', <span style="color:#66ffff;" class="b">' + pb + '</span>'
      + ', <span style="color:#fff;" class="b">' + sum + '</span>';
  }

  function updateReadyOverlay() {
    var minEl = $('mLotteryReadyMin');
    var secEl = $('mLotteryReadySec');
    var nextEl = $('mLotteryReadyNextRound');
    var lastEl = $('mLotteryReadyLastRound');
    var resEl = $('mLotteryReadyLastResult');
    var remain = Math.max(0, state.remain | 0);
    var m = Math.floor(remain / 60);
    var s = remain % 60;
    if (minEl) minEl.textContent = String(m);
    if (secEl) secEl.textContent = (s < 10 ? '0' : '') + s;
    var nextRound = parseInt(state.round, 10) || 0;
    if (nextEl) nextEl.textContent = nextRound > 0 ? String(nextRound) : '-';
    var lr = state.lastDraw ? parseInt(state.lastDraw.round, 10) : NaN;
    if (lastEl) lastEl.textContent = (!isNaN(lr) && lr > 0) ? String(lr) : '-';
    if (resEl) resEl.innerHTML = formatLastResultHtml(state.lastDraw);
  }

  function setReadyVisible(on) {
    var ready = $('mLotteryReady');
    if (!ready) return;
    ready.hidden = !on;
    if (on) updateReadyOverlay();
  }

  /* Miniview: default stays as base; .play GIF overlays on top (never hide default).
     #ladderReady shown only when not playing. */
  function showDefaultImg() {
    var def = $('mLotteryDefault');
    var play = $('mLotteryPlay');
    if (def) def.hidden = false;
    if (play) play.hidden = true;
    setReadyVisible(true);
    if (state.veilOn || _debugActive) {
      requestAnimationFrame(fitStage);
    }
  }

  function showPlayGif(forceRestart) {
    var def = $('mLotteryDefault');
    var play = $('mLotteryPlay');
    if (def) def.hidden = false;
    if (!play) return;
    setReadyVisible(false);
    if (forceRestart) {
      play.hidden = true;
      play.src = PLAY_SRC + '?t=' + Date.now();
    }
    play.hidden = false;
    if (state.veilOn || _debugActive) {
      requestAnimationFrame(fitStage);
    }
  }

  function hideFlyer() {
    var flyer = $('mLotteryFlyer');
    if (!flyer) return;
    flyer.hidden = true;
    flyer.innerHTML = '';
    flyer.style.transform = '';
  }

  /** Cubic bezier point */
  function cubic(p0, p1, p2, p3, t) {
    var u = 1 - t;
    return u * u * u * p0
      + 3 * u * u * t * p1
      + 3 * u * t * t * p2
      + t * t * t * p3;
  }

  function stageRect() {
    var stage = $('mLotteryStage');
    return stage ? stage.getBoundingClientRect() : null;
  }

  function currentBallSize() {
    var board = $('mLotteryBoard');
    if (!board) return LOT_BALL_PX;
    var raw = parseFloat(getComputedStyle(board).getPropertyValue('--lot-ball'));
    return (raw > 0 ? raw : LOT_BALL_PX);
  }

  function slotCenter(index) {
    var result = $('mLotteryResult');
    var stage = $('mLotteryStage');
    if (!result || !stage) return null;
    var ball = currentBallSize();
    var sr = stage.getBoundingClientRect();
    var rr = result.getBoundingClientRect();
    /* Landing x along the result row (6 cells, no gap) */
    return {
      x: rr.left - sr.left + index * ball,
      y: rr.top - sr.top,
    };
  }

  /* powerballMiniView.js TweenMax bezier (lotteryBox 395×265) */
  var MV_BOX_W = 395;
  var MV_BOX_H = 265;
  var MV_RAIL = [
    { x: 175, y: -10 },
    { x: -40, y: 15 },
    { x: -20, y: 280 },
    { x: 290, y: 215 },
  ];
  /* Fraction of flight spent on miniview rail (P0→P3); rest goes to result slot */
  var RAIL_FRAC = 0.8;

  /**
   * Rail P0–P3 = miniview path scaled into .m-lottery-machine;
   * P4 = current result-slot landing (already correct).
   * Coords relative to .m-lottery-stage top-left.
   */
  function pathForSlot(index) {
    var stage = $('mLotteryStage');
    var machine = $('mLotteryMachine');
    if (!stage || !machine) return null;

    var sr = stage.getBoundingClientRect();
    var mr = machine.getBoundingClientRect();
    var ox = mr.left - sr.left;
    var oy = mr.top - sr.top;
    var mw = machine.clientWidth || MV_BOX_W;
    var mh = machine.clientHeight || MV_BOX_H;
    var sx = mw / MV_BOX_W;
    var sy = mh / MV_BOX_H;

    function mapMv(pt) {
      return { x: ox + pt.x * sx, y: oy + pt.y * sy };
    }

    var p0 = mapMv(MV_RAIL[0]);
    var p1 = mapMv(MV_RAIL[1]);
    var p2 = mapMv(MV_RAIL[2]);
    var p3 = mapMv(MV_RAIL[3]);
    var p4 = slotCenter(index);
    if (!p4) {
      p4 = {
        x: ox + mw * 0.14 + index * currentBallSize(),
        y: oy + mh + 8,
      };
    }
    return { p0: p0, p1: p1, p2: p2, p3: p3, p4: p4 };
  }

  /** t in 0..1 (already eased): rail cubic then lerp to slot */
  function sampleFlight(path, t) {
    if (t <= RAIL_FRAC) {
      var u = t / RAIL_FRAC;
      return {
        x: cubic(path.p0.x, path.p1.x, path.p2.x, path.p3.x, u),
        y: cubic(path.p0.y, path.p1.y, path.p2.y, path.p3.y, u),
      };
    }
    var v = (t - RAIL_FRAC) / (1 - RAIL_FRAC);
    return {
      x: path.p3.x + (path.p4.x - path.p3.x) * v,
      y: path.p3.y + (path.p4.y - path.p3.y) * v,
    };
  }

  function flyBall(num, index, kind, animGen, delayMs, flightMs) {
    later(function () {
      if (animGen !== _animGen) return;
      var flyer = $('mLotteryFlyer');
      var stage = $('mLotteryStage');
      var result = $('mLotteryResult');
      if (!flyer || !stage || !result) return;
      /* Finish prior ball into its slot before reusing the single flyer. */
      settleActiveFlight();
      hideFlyer();
      fitBallSize();
      var ballSize = currentBallSize();
      var path = pathForSlot(index);
      if (!path) return;

      var ballId = 'mLotteryBallSlot_' + index;
      var html = ballFaceHtml(num, kind).replace(
        'class="ball_',
        'id="' + ballId + '" class="ball_'
      );

      flyer.innerHTML = ballFaceHtml(num, kind);
      flyer.hidden = false;
      flyer.style.width = ballSize + 'px';
      flyer.style.height = ballSize + 'px';
      flyer.style.transform = 'translate(' + path.p0.x + 'px,' + path.p0.y + 'px)';

      /* Miniview: append hidden ball into #lotteryResult on flight start */
      result.insertAdjacentHTML('beforeend', html);
      var slotEl = document.getElementById(ballId);
      if (slotEl) slotEl.style.visibility = 'hidden';

      var flight = { slotEl: slotEl, rafId: 0 };
      _activeFlight = flight;

      var t0 = performance.now();
      function step(now) {
        if (animGen !== _animGen) {
          hideFlyer();
          return;
        }
        var t = Math.min(1, (now - t0) / flightMs);
        /* Power1.easeInOut equivalent */
        var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        var pos = sampleFlight(path, e);
        flyer.style.transform = 'translate(' + pos.x + 'px,' + pos.y + 'px)';
        if (t < 1) {
          flight.rafId = requestAnimationFrame(step);
          _rafId = flight.rafId;
          return;
        }
        flight.rafId = 0;
        _rafId = 0;
        if (_activeFlight === flight) _activeFlight = null;
        hideFlyer();
        if (slotEl) slotEl.style.visibility = '';
      }
      flight.rafId = requestAnimationFrame(step);
      _rafId = flight.rafId;
    }, delayMs);
  }

  function normalizeNbBalls(draw) {
    var balls = [];
    if (Array.isArray(draw.balls) && draw.balls.length) {
      balls = draw.balls.slice(0, 5);
    } else {
      for (var i = 1; i <= 5; i++) {
        if (draw['ball' + i] != null) balls.push(draw['ball' + i]);
      }
    }
    while (balls.length < 5) balls.push(0);
    return balls;
  }

  function drawBallList(draw) {
    var balls = normalizeNbBalls(draw);
    return [
      { n: balls[0], kind: 'nb' },
      { n: balls[1], kind: 'nb' },
      { n: balls[2], kind: 'nb' },
      { n: balls[3], kind: 'nb' },
      { n: balls[4], kind: 'nb' },
      { n: draw.powerball, kind: 'pb' },
    ];
  }

  function isCycleActive() {
    return _phase !== PHASE_IDLE || _railRunning;
  }

  function needsDrawFetch() {
    return _phase === PHASE_AWAIT && _awaitRound > 0;
  }

  function getAwaitRound() {
    return _awaitRound | 0;
  }

  function resolveAwaitRound() {
    var r = parseInt(state.round, 10) || 0;
    if (!state.canBet && r > 0) return r;
    /* After slot wrap, status.round may already be N+1 — prefer locked value */
    if (_awaitRound > 0) return _awaitRound;
    var last = state.lastDraw ? parseInt(state.lastDraw.round, 10) : 0;
    if (r > 0 && state.canBet) return Math.max(0, r - 1);
    return last > 0 ? last + 1 : 0;
  }

  function resetCycleFlags() {
    _countdownCleared = false;
    _movedToBefore = false;
    _slidingToBefore = false;
    _slideScheduled = false;
    _gifArmedForRound = null;
    resetResultSlideStyles();
  }

  function finishCycle() {
    _phase = PHASE_IDLE;
    _awaitRound = 0;
    resetCycleFlags();
    /* Debug keeps veil until user leaves 설명서; real mode releases to bet UI */
    if (_debugActive) return;
    if (typeof _onCycleDone === 'function') {
      try { _onCycleDone(); } catch (e) { /* ignore */ }
    }
  }

  function beginClosedCycle() {
    bindImageFitListeners();
    resetCycleFlags();
    _awaitRound = resolveAwaitRound();
    if ((state.remain | 0) > 10) {
      _phase = PHASE_DEFAULT;
      showDefaultImg();
      fillBothPanels(state.lastDraw, state.prevDraw);
    } else {
      _phase = PHASE_AWAIT;
      armPlayPhase(true);
    }
    fitStage();
  }

  function armPlayPhase(forceRestartGif) {
    if (!_awaitRound) _awaitRound = resolveAwaitRound();
    _phase = PHASE_AWAIT;
    /* Mixing GIF first; current balls then slide parallel down into before. */
    scheduleSlideCurrentToBefore();
    if (_movedToBefore && !_slidingToBefore) {
      emptyCurrentResult();
    }
    setRoundTitle(_awaitRound);
    if (forceRestartGif || _gifArmedForRound !== _awaitRound) {
      _gifArmedForRound = _awaitRound;
      showPlayGif(true);
    } else {
      showPlayGif(false);
    }
    _countdownCleared = true;
  }

  function startRailAnimation(draw) {
    var r = parseInt(draw && draw.round, 10);
    if (!draw || isNaN(r) || r <= 0) return;
    if (_lastAnimatedRound === r) return;
    if (_railRunning) return;

    _lastAnimatedRound = r;
    _awaitRound = r;
    var animGen = ++_animGen;
    _railRunning = true;
    _phase = PHASE_RAIL;
    clearTimers();
    hideFlyer();

    /* Finish any pending result→before slide before new balls land. */
    ensureMovedToBeforeSync();
    setRoundTitle(r);
    showPlayGif(false);
    fitStage();

    var list = drawBallList(draw);
    var stagger = ballStaggerMs();
    for (var i = 0; i < list.length; i++) {
      flyBall(list[i].n, i, list[i].kind, animGen, i * stagger, BALL_FLIGHT_MS);
    }

    later(function () {
      if (animGen !== _animGen) return;
      settleActiveFlight();
      _railRunning = false;
      _phase = PHASE_HOLD;
      showDefaultImg();
      hideFlyer();
      var nodes = document.querySelectorAll('#mLotteryResult [id^="mLotteryBallSlot_"]');
      for (var k = 0; k < nodes.length; k++) nodes[k].style.visibility = '';
      fitStage();
      /* 1.5s then release veil → betting UI */
      later(function () {
        if (animGen !== _animGen) return;
        finishCycle();
      }, POST_RAIL_HOLD_MS);
    }, stagger * (TOTAL_BALLS - 1) + BALL_FLIGHT_MS + END_BUFFER_MS);
  }

  /**
   * default while remain > 10; once ≤10 (or already in await), keep play
   * until the locked await-round result arrives — ignore remain wrap to ~299.
   */
  function handleCountdownPhase() {
    if (_phase === PHASE_RAIL || _phase === PHASE_HOLD) return;
    if (!state.veilOn && _phase === PHASE_IDLE) return;

    if (!_awaitRound && state.veilOn) {
      _awaitRound = resolveAwaitRound();
    }

    /* Already waiting for draw: stay on play regardless of remain/canBet */
    if (_phase === PHASE_AWAIT || _countdownCleared) {
      armPlayPhase(false);
      return;
    }

    if ((state.remain | 0) > 10) {
      _phase = PHASE_DEFAULT;
      showDefaultImg();
      if (!_railRunning) fillBothPanels(state.lastDraw, state.prevDraw);
      return;
    }

    armPlayPhase(true);
  }

  function tryStartFromDraw() {
    if (_railRunning || _phase === PHASE_RAIL || _phase === PHASE_HOLD) return;
    if (_phase !== PHASE_AWAIT && !_countdownCleared) return;

    var expect = _awaitRound || resolveAwaitRound();
    if (!expect) return;

    var draw = state.lastDraw;
    if (!draw) return;
    var dr = parseInt(draw.round, 10);
    if (isNaN(dr) || dr <= 0) return;
    if (dr !== expect) return;
    if (_lastAnimatedRound === dr) return;

    startRailAnimation(draw);
  }

  function sync(payload) {
    payload = payload || {};
    if (_debugActive) {
      if (payload.lastDraw !== undefined && payload.lastDraw) state.lastDraw = payload.lastDraw;
      if (payload.prevDraw !== undefined) state.prevDraw = payload.prevDraw;
      return;
    }
    if (payload.remain != null) state.remain = payload.remain | 0;
    if (payload.canBet != null) state.canBet = !!payload.canBet;
    if (payload.round != null) {
      /* Do NOT reset await/play flags on round bump — cycle owns that */
      state.round = parseInt(payload.round, 10) || 0;
    }
    if (payload.lastDraw !== undefined) state.lastDraw = payload.lastDraw;
    if (payload.prevDraw !== undefined) state.prevDraw = payload.prevDraw;
    if (payload.veilOn != null) {
      var was = state.veilOn;
      state.veilOn = !!payload.veilOn;
      if (state.veilOn && !was) {
        /* Real close only — ignore veil flicker while canBet */
        if (_phase === PHASE_IDLE && !state.canBet) beginClosedCycle();
        else {
          bindImageFitListeners();
          fitStage();
        }
      }
      if (!state.veilOn && was && !isCycleActive()) {
        showDefaultImg();
        hideFlyer();
      }
    }

    if (!state.veilOn && !isCycleActive()) return;

    handleCountdownPhase();
    tryStartFromDraw();
    var ready = $('mLotteryReady');
    if (ready && !ready.hidden) updateReadyOverlay();
    fitStage();
  }

  function sampleDraw(round, balls, pb) {
    return {
      round: round || 999001,
      balls: balls || [15, 8, 12, 7, 16],
      powerball: pb != null ? pb : 1,
      ball_sum: 58,
    };
  }

  /**
   * Debug: same phase machine — default → play await → rail → 1.5s hold.
   */
  function debugRun(optDraw) {
    var veil = $('betVeil');
    if (!veil) return;

    closeDebug(true);
    _debugActive = true;
    clearTimers();
    _animGen += 1;
    _railRunning = false;
    _lastAnimatedRound = null;
    resetCycleFlags();
    _phase = PHASE_IDLE;
    _awaitRound = 0;

    var cur = optDraw && optDraw.round ? optDraw : sampleDraw(1644104, [15, 8, 12, 7, 16], 1);
    var prev = state.prevDraw || sampleDraw(
      (parseInt(cur.round, 10) || 1644104) - 1,
      [14, 8, 3, 2, 26],
      2
    );
    var nextRound = (parseInt(cur.round, 10) || 1644104) + 1;
    var demoDraw = {
      round: nextRound,
      balls: [17, 14, 28, 1, 18],
      powerball: 0,
      ball_sum: 78,
    };

    veil.hidden = false;
    veil.classList.remove('is-leave');
    veil.classList.add('is-debug');
    state.veilOn = true;
    state.canBet = false;
    state.round = nextRound;
    state.remain = 15;
    state.lastDraw = cur;
    state.prevDraw = prev;
    _awaitRound = nextRound;
    _phase = PHASE_DEFAULT;

    bindImageFitListeners();
    showDefaultImg();
    fillBothPanels(cur, prev);
    requestAnimationFrame(fitStage);

    later(function () {
      if (!_debugActive) return;
      state.remain = 10;
      handleCountdownPhase();
      fitStage();
    }, 1200);

    later(function () {
      if (!_debugActive) return;
      state.remain = 0;
      state.lastDraw = demoDraw;
      _lastAnimatedRound = null;
      tryStartFromDraw();
    }, 3500);
  }

  function closeDebug(silent) {
    _debugActive = false;
    clearTimers();
    _animGen += 1;
    _railRunning = false;
    _phase = PHASE_IDLE;
    _awaitRound = 0;
    resetCycleFlags();
    hideFlyer();
    showDefaultImg();
    var veil = $('betVeil');
    if (!veil) return;
    veil.classList.remove('is-debug');
    if (silent) {
      veil.hidden = true;
      veil.classList.remove('is-leave');
      state.veilOn = false;
      return;
    }
    veil.classList.add('is-leave');
    later(function () {
      if (_debugActive) return;
      veil.hidden = true;
      veil.classList.remove('is-leave');
      state.veilOn = false;
    }, 400);
  }

  function reset() {
    closeDebug(true);
    clearTimers();
    _animGen += 1;
    _railRunning = false;
    _phase = PHASE_IDLE;
    _awaitRound = 0;
    resetCycleFlags();
    hideFlyer();
    showDefaultImg();
    emptyCurrentResult();
    fillBeforeResult(null);
    setRoundTitle(0);
  }

  function applyI18n() {
    if (I18N() && typeof I18N().applyStatic === 'function') {
      var ready = $('mLotteryReady');
      if (ready) I18N().applyStatic(ready);
      var tit = $('mLotteryTit');
      if (tit) I18N().applyStatic(tit);
      var tit2 = $('mLotteryTit2');
      if (tit2) I18N().applyStatic(tit2);
    }
    updateReadyOverlay();
  }

  window.PBGM_LotteryAnim = {
    sync: sync,
    reset: reset,
    fit: fitStage,
    applyI18n: applyI18n,
    debugRun: debugRun,
    closeDebug: closeDebug,
    isDebug: function () { return _debugActive; },
    isRailRunning: function () { return _railRunning; },
    isCycleActive: isCycleActive,
    needsDrawFetch: needsDrawFetch,
    getAwaitRound: getAwaitRound,
    onCycleDone: function (fn) { _onCycleDone = fn; },
  };
})();
