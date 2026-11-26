/**
 * Mobile lottery veil animation (C2): port miniview countdown/rail/guards,
 * vertical DOM with local pbg assets. Balls fly flask → left rail (CCW) → down to slots.
 */
(function () {
  'use strict';

  var PLAY_SRC = 'assets/img/pbg/lottery_play.gif';
  var BALL_STAGGER_MS = 1400;
  var BALL_FLIGHT_MS = 900;
  var END_BUFFER_MS = 300;
  var TOTAL_BALLS = 6;
  /* Miniview #lotteryResult uses 45px sprite balls from sp_miniview.png */
  var LOT_BALL_PX = 45;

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
  var _gifArmedForRound = null;
  var _rafId = 0;
  var _timers = [];
  var _debugActive = false;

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
    var widthPx = availW;
    if (ratioSum > 0) {
      var fullH = availW * ratioSum;
      if (fullH > availH + 0.5) {
        widthPx = availH / ratioSum;
      }
    }

    widthPx = Math.max(120, Math.min(availW, widthPx));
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

  /** Miniview: clone #lotteryResult → #beforeResult (strip ids) */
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

  /* Miniview: default stays as base; .play GIF overlays on top (never hide default). */
  function showDefaultImg() {
    var def = $('mLotteryDefault');
    var play = $('mLotteryPlay');
    if (def) def.hidden = false;
    if (play) play.hidden = true;
    if (state.veilOn || _debugActive) {
      requestAnimationFrame(fitStage);
    }
  }

  function showPlayGif(forceRestart) {
    var def = $('mLotteryDefault');
    var play = $('mLotteryPlay');
    if (def) def.hidden = false;
    if (!play) return;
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

  /**
   * Path: pop from flask top → left rail (CCW half-arc) → down into result row.
   * Coordinates relative to .m-lottery-stage top-left.
   */
  function pathForSlot(index, ballSize) {
    var stage = $('mLotteryStage');
    var machine = $('mLotteryMachine');
    if (!stage || !machine) return null;
    var sw = stage.clientWidth || 300;
    var mh = machine.clientHeight || Math.round(sw * 0.72);
    var end = slotCenter(index);
    if (!end) {
      end = {
        x: sw * 0.14 + index * ballSize,
        y: mh + Math.round(sw * (73 / 392)),
      };
    }
    var p0 = { x: sw * 0.48 - ballSize / 2, y: mh * 0.06 };
    var p1 = { x: sw * 0.10 - ballSize / 2, y: mh * 0.18 };
    var p2 = { x: sw * 0.06 - ballSize / 2, y: mh * 0.78 };
    var p3 = { x: end.x, y: end.y };
    return { p0: p0, p1: p1, p2: p2, p3: p3 };
  }

  function flyBall(num, index, kind, animGen, delayMs, flightMs) {
    later(function () {
      if (animGen !== _animGen) return;
      var flyer = $('mLotteryFlyer');
      var stage = $('mLotteryStage');
      var result = $('mLotteryResult');
      if (!flyer || !stage || !result) return;
      if (_rafId) {
        cancelAnimationFrame(_rafId);
        _rafId = 0;
      }
      fitBallSize();
      var ballSize = currentBallSize();
      var path = pathForSlot(index, ballSize);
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

      var t0 = performance.now();
      function step(now) {
        if (animGen !== _animGen) {
          hideFlyer();
          return;
        }
        var t = Math.min(1, (now - t0) / flightMs);
        var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        var x = cubic(path.p0.x, path.p1.x, path.p2.x, path.p3.x, e);
        var y = cubic(path.p0.y, path.p1.y, path.p2.y, path.p3.y, e);
        flyer.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        if (t < 1) {
          _rafId = requestAnimationFrame(step);
          return;
        }
        _rafId = 0;
        hideFlyer();
        if (slotEl) slotEl.style.visibility = '';
      }
      _rafId = requestAnimationFrame(step);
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

  function startRailAnimation(draw) {
    var r = parseInt(draw && draw.round, 10);
    if (!draw || isNaN(r) || r <= 0) return;
    if (_lastAnimatedRound === r) return;
    if (_railRunning) return;

    _lastAnimatedRound = r;
    var animGen = ++_animGen;
    _railRunning = true;
    clearTimers();
    hideFlyer();

    /* Miniview updateResult: move current→before unless already done at 10s */
    if (!_movedToBefore) {
      moveCurrentResultToBefore();
      _movedToBefore = true;
    }
    emptyCurrentResult();
    setRoundTitle(r);
    showPlayGif(false);
    fitStage();

    var list = drawBallList(draw);
    for (var i = 0; i < list.length; i++) {
      flyBall(list[i].n, i, list[i].kind, animGen, i * BALL_STAGGER_MS, BALL_FLIGHT_MS);
    }

    later(function () {
      if (animGen !== _animGen) return;
      _railRunning = false;
      showDefaultImg();
      hideFlyer();
      var nodes = document.querySelectorAll('#mLotteryResult [id^="mLotteryBallSlot_"]');
      for (var k = 0; k < nodes.length; k++) nodes[k].style.visibility = '';
      fitStage();
    }, BALL_STAGGER_MS * (TOTAL_BALLS - 1) + BALL_FLIGHT_MS + END_BUFFER_MS);
  }

  function renderInstant(draw) {
    if (!draw) return;
    if (_railRunning) return;
    var r = parseInt(draw.round, 10);
    if (!isNaN(r) && r > 0) _lastAnimatedRound = r;
    showDefaultImg();
    fillCurrentResult(draw);
    hideFlyer();
  }

  /** Round currently being drawn while veil is up */
  function expectedDrawRound() {
    var round = parseInt(state.round, 10) || 0;
    if (!round) return 0;
    if (!state.canBet) return round;
    return Math.max(0, round - 1);
  }

  function handleCountdownPhase() {
    var remain = state.remain | 0;
    if (!state.veilOn) return;

    if (remain > 10) {
      showDefaultImg();
      if (!_countdownCleared && !_railRunning) {
        fillBothPanels(state.lastDraw, state.prevDraw);
      }
      return;
    }

    /* ≤10s: GIF + move 직전→이전 + clear 직전 + update round title (miniview) */
    if (_gifArmedForRound !== state.round) {
      _gifArmedForRound = state.round;
      if (!_movedToBefore) {
        moveCurrentResultToBefore();
        _movedToBefore = true;
      }
      emptyCurrentResult();
      setRoundTitle(expectedDrawRound());
      showPlayGif(true);
      _countdownCleared = true;
    } else {
      showPlayGif(false);
    }
  }

  function tryStartFromDraw() {
    if (!state.veilOn || _railRunning) return;
    var draw = state.lastDraw;
    if (!draw) return;
    var dr = parseInt(draw.round, 10);
    if (isNaN(dr) || dr <= 0) return;
    if (_lastAnimatedRound === dr) return;

    var expect = expectedDrawRound();
    var remain = state.remain | 0;

    /* Miniview probes from ≤5s; user also wants fill from 0s — allow both */
    if (expect && dr === expect) {
      if (_countdownCleared || remain <= 5 || state.canBet) {
        startRailAnimation(draw);
      }
      return;
    }

    if (dr > (_lastAnimatedRound || 0) && (_countdownCleared || remain <= 5 || state.canBet)) {
      startRailAnimation(draw);
    }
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
      var next = parseInt(payload.round, 10) || 0;
      if (next && next !== state.round) {
        _countdownCleared = false;
        _movedToBefore = false;
        _gifArmedForRound = null;
      }
      state.round = next;
    }
    if (payload.lastDraw !== undefined) state.lastDraw = payload.lastDraw;
    if (payload.prevDraw !== undefined) state.prevDraw = payload.prevDraw;
    if (payload.veilOn != null) {
      var was = state.veilOn;
      state.veilOn = !!payload.veilOn;
      if (state.veilOn && !was) {
        bindImageFitListeners();
        _movedToBefore = false;
        _countdownCleared = false;
        _gifArmedForRound = null;
        fitStage();
        if ((state.remain | 0) > 10) {
          fillBothPanels(state.lastDraw, state.prevDraw);
        } else {
          handleCountdownPhase();
        }
      }
      if (!state.veilOn && was && !_railRunning) {
        showDefaultImg();
        hideFlyer();
      }
    }

    if (!state.veilOn && !_railRunning) return;

    handleCountdownPhase();
    tryStartFromDraw();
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
   * Debug: treat as betting-closed — show both panels, then 10s GIF+move, then rail.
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
    _countdownCleared = false;
    _movedToBefore = false;
    _gifArmedForRound = null;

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

    bindImageFitListeners();
    showDefaultImg();
    fillBothPanels(cur, prev);
    requestAnimationFrame(fitStage);

    /* Simulate remain→10: GIF + move current→before + clear + title update */
    later(function () {
      if (!_debugActive) return;
      state.remain = 10;
      handleCountdownPhase();
      fitStage();
    }, 1200);

    /* Simulate result ready (~0s / ≤5s): rail into 직전 회차 */
    later(function () {
      if (!_debugActive) return;
      state.remain = 0;
      state.lastDraw = demoDraw;
      _lastAnimatedRound = null;
      startRailAnimation(demoDraw);
    }, 3500);
  }

  function closeDebug(silent) {
    _debugActive = false;
    clearTimers();
    _animGen += 1;
    _railRunning = false;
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
    _countdownCleared = false;
    _movedToBefore = false;
    _gifArmedForRound = null;
    hideFlyer();
    showDefaultImg();
    emptyCurrentResult();
    fillBeforeResult(null);
    setRoundTitle(0);
  }

  window.PBGM_LotteryAnim = {
    sync: sync,
    reset: reset,
    fit: fitStage,
    debugRun: debugRun,
    closeDebug: closeDebug,
    isDebug: function () { return _debugActive; },
    isRailRunning: function () { return _railRunning; },
  };
})();
