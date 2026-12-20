var mUser;
var mWorker;
var mQnaVoiceTimer = null;

$(document).ready(function() {
    mUser = null;

    reqAssets();
    setTimeout(function() { reqAccount(); }, 500);
    setTimeout(function() { reqWaitTransfer(); }, 1000);
    startWorker();

    $(document).on('keydown', function (e) {
        if (e.key === 'Escape') closeAdminMenu();
    });

    bindPhoneListFit();
});


/** Phone landscape: short height and wider than tall. */
function isPhoneLandscape() {
    if (window.matchMedia) {
        return window.matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
    }
    return window.innerWidth > window.innerHeight && window.innerHeight <= 540;
}

function resetPhoneListFit(list, table) {
    list.classList.remove('is-land-wrap');
    list.style.overflowX = '';
    list.style.removeProperty('--fit-font');
    table.style.width = '';
    table.style.minWidth = '';
    table.style.maxWidth = '';
    table.style.fontSize = '';
}

/**
 * 기간별내역 / 충환전 / 베팅내역 / 취소내역:
 * portrait keeps horizontal scroll; landscape measures the list width and fills it.
 */
function fitPhoneListTables() {
    var lists = document.querySelectorAll('.divList.fit-phone-list');
    if (!lists.length) return;

    var landscape = isPhoneLandscape();
    for (var i = 0; i < lists.length; i++) {
        var list = lists[i];
        var table = list.querySelector('table.default_table');
        if (!table) continue;

        resetPhoneListFit(list, table);
        if (!landscape) continue;

        var avail = list.clientWidth;
        if (avail <= 0) continue;

        list.style.overflowX = 'hidden';
        table.style.width = avail + 'px';
        table.style.minWidth = '0';
        table.style.maxWidth = avail + 'px';

        var size = 12;
        var guard = 0;
        list.style.setProperty('--fit-font', size + 'px');
        while (table.scrollWidth > avail + 1 && size > 10 && guard < 8) {
            size -= 0.5;
            guard++;
            list.style.setProperty('--fit-font', size + 'px');
        }
        if (table.scrollWidth > avail + 1) {
            list.classList.add('is-land-wrap');
        }
    }
}
window.fitPhoneListTables = fitPhoneListTables;

function bindPhoneListFit() {
    if (!document.querySelector('.divList.fit-phone-list')) return;

    var timer = null;
    function scheduleFit(closeMenu) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () {
            if (closeMenu) closeAdminMenu();
            fitPhoneListTables();
        }, 80);
    }

    fitPhoneListTables();
    window.addEventListener('resize', function () { scheduleFit(false); });
    window.addEventListener('orientationchange', function () { scheduleFit(true); });
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', function () { scheduleFit(false); });
    }
}


function clickMenu(menuPage) {
    closeAdminMenu();
    location.href = '/Main/' + menuPage;
}

function toggleAdminMenu() {
    document.body.classList.toggle('admin-menu-open');
}

function closeAdminMenu() {
    document.body.classList.remove('admin-menu-open');
}

function openAdminMenu() {
    document.body.classList.add('admin-menu-open');
}

function logOut() {
    location.replace('/pages/logout');
}

/** 본사: 상단 사이트 점검 토글 */
function toggleSiteMaintain() {
    var $btn = $('#btnSiteMaintain');
    if (!$btn.length) return;
    var cur = parseInt($btn.attr('data-lock'), 10) || 0;
    var next = cur ? 0 : 1;
    if (next === 0) {
        if (!confirm('정상운영하시겠습니까?')) return;
    } else {
        if (!confirm('점검을 진행하시겠습니까?')) return;
    }
    $.ajax({
        url: '/api/maintain_change',
        data: { json_: JSON.stringify({ bet_lock: next }) },
        type: 'post',
        dataType: 'json',
        success: function (jResult) {
            if (jResult.status === 'success') {
                location.reload();
            } else if (jResult.status === 'logout') {
                location.reload();
            }
        }
    });
}

function showUserInfo(objUser) {
    if (objUser == null)
        return;

    mUser = objUser;
    $('#spanUserName').text(mUser.mb_nickname);
    $('#spanUserMoney').text(parseInt(mUser.mb_money).toLocaleString() + " 원");
    $('#spanUserPoint').text(fmtPoint(mUser.mb_point) + " 원");
    $('#spanUserIp').text(mUser.mb_ip_last);
    if (mUser.mb_level == 8) {
        $('#spanGameRate').text(mUser.mb_game_pb_ratio + " %");
    }
}


function showAccountInfo(arrInfo) {

    let mbLevel = 8;
    if (mUser != null) {
        mbLevel = mUser.mb_level;
    }
    if (!arrInfo || arrInfo.length < 2 || !arrInfo[0] || !arrInfo[1]) {
        return;
    }
    var tHtml = "";
    var bet_profit = 0,
        charge_profit = 0;
    //금일 베팅, 충환전
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[0].money_bet || 0).toLocaleString() + "</td>";
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[0].money_win || 0).toLocaleString() + "</td>";
    if (mbLevel == 8)
        tHtml += "<td class=\"tdMoney\">" + fmtPoint(Math.abs(arrInfo[0].point_agen || 0)) + "</td>";
    else
        tHtml += "<td class=\"tdMoney\">" + fmtPoint(Math.abs(arrInfo[0].point_agen || 0) + Math.abs(arrInfo[0].point_empl || 0)) + "</td>";
    bet_profit = Math.abs(arrInfo[0].money_bet || 0) - Math.abs(arrInfo[0].money_win || 0) - Math.abs(arrInfo[0].point_agen || 0) - Math.abs(arrInfo[0].point_empl || 0);
    tHtml += "<td class=\"tdMoney\">";
    if (bet_profit >= 0) {
        tHtml += "<font color=\"#0000fe\">";
    } else {
        tHtml += "<font color=\"#fe0000\">";
    }
    tHtml += fmtPoint(bet_profit) + "</font></td>";
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[0].money_charge || 0).toLocaleString() + "</td>";
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[0].money_exchange || 0).toLocaleString() + "</td>";
    charge_profit = Math.abs(arrInfo[0].money_charge || 0) - Math.abs(arrInfo[0].money_exchange || 0);
    tHtml += "<td class=\"tdMoney\">";
    if (charge_profit >= 0) {
        tHtml += "<font color=\"#0000fe\">";
    } else {
        tHtml += "<font color=\"#fe0000\">";
    }
    tHtml += charge_profit.toLocaleString() + "</font></td>";
    //월간 알충전/회수/충전/환전
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[1].money_give || 0).toLocaleString() + "</td>";
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[1].money_recovery || 0).toLocaleString() + "</td>";
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[1].money_charge || 0).toLocaleString() + "</td>";
    tHtml += "<td class=\"tdMoney\">" + Math.abs(arrInfo[1].money_exchange || 0).toLocaleString() + "</td>";
    charge_profit = Math.abs(arrInfo[1].money_charge || 0) - Math.abs(arrInfo[1].money_exchange || 0);
    tHtml += "<td class=\"tdMoney\">";
    if (charge_profit >= 0) {
        tHtml += "<font color=\"#0000fe\">";
    } else {
        tHtml += "<font color=\"#fe0000\">";
    }
    tHtml += charge_profit.toLocaleString() + "</font></td>";

    $('#tbAccount').html(tHtml);
}

function setWaitBadge(id, n) {
    var el = document.getElementById(id);
    if (!el) return;
    n = parseInt(n, 10) || 0;
    if (n > 0) {
        el.textContent = String(n);
        el.hidden = false;
    } else {
        el.textContent = '';
        el.hidden = true;
    }
}

function showWaitTansfer(arrInfo) {
    if (arrInfo == null)
        return;

    setWaitBadge('spanChargeCnt', arrInfo['charge']);
    setWaitBadge('spanExchangeCnt', arrInfo['exchange']);
    setWaitBadge('spanMemoCnt', arrInfo['memo']);
    setWaitBadge('spanQnaCnt', arrInfo['notice']);

    var t = window.ADMIN_I18N || {};
    var spoke = false;
    if (arrInfo['charge'] > 0) {

        speak(t.voice_charge_wait || "하부 충전요청이 도착하였습니다.", { rate: 1, pitch: 1.2 });
        spoke = true;
    } else if (arrInfo['exchange'] > 0) {
        speak(t.voice_exchange_wait || "하부 환전요청이 도착하였습니다.", { rate: 1, pitch: 1.2 });
        spoke = true;
    } else if (arrInfo['memo_account'] > 0) {
        speak(t.voice_account_wait || "충전계좌요청이 도착하였습니다.", { rate: 1, pitch: 1.2 });
        spoke = true;
    }

    // speak() cancels the current utterance, so the QNA voice must wait for the one above.
    if (mQnaVoiceTimer) {
        clearTimeout(mQnaVoiceTimer);
        mQnaVoiceTimer = null;
    }
    if (arrInfo['level'] == 8) {
        // 충전계좌요청 is counted in 'notice' too; only announce other inquiries here.
        var qnaOther = (parseInt(arrInfo['notice'], 10) || 0) - (parseInt(arrInfo['memo_account'], 10) || 0);
        if (qnaOther > 0) {
            mQnaVoiceTimer = setTimeout(function() {
                mQnaVoiceTimer = null;
                if (mUser != null) {
                    speak(mUser.mb_nickname, { rate: 1, pitch: 1.2 });
                }
                mQnaVoiceTimer = setTimeout(function() {
                    mQnaVoiceTimer = null;
                    speak(t.voice_qna_wait || "문의가 도착하였습니다.", { rate: 1, pitch: 1.2 });
                }, 1000);
            }, spoke ? 3000 : 0);
        }
    }

}


function pointToMoney() {
    if (!confirm('포인트를 전환하시겠습니까?'))
        return;

    $.ajax({
        url: '/api/point_change',
        type: 'post',
        dataType: "json",
        success: function(jResult) {
            // console.log(jResult);

            if (jResult.status == "success") {
                reqAssets();
            } else if (jResult.status == "logout") {
                location.reload();
            }
        },
        error: function(request, status, error) {
            // console.log("code:" + request.status + "\n" + "message:" + request.responseText + "\n" + "error:" + error);
        }

    });
}


function reqAssets() {

    $.ajax({
        type: "POST",
        dataType: "json",
        url: "/api/assets",
        success: function(jResult) {
            // console.log(jResult);
            if (jResult.status == "success") {
                showUserInfo(jResult.data);
            } else if (jResult.status == "logout") {
                location.replace('/');
            }
        },
        error: function(request, status, error) {
            // console.log("code:" + request.status + "\n" + "message:" + request.responseText + "\n" + "error:" + error);
        }
    });


}


function reqAccount() {

    $.ajax({
        type: "POST",
        dataType: "json",
        url: "/api/account_today",
        success: function(jResult) {
            // console.log(jResult);
            if (jResult.status == "success") {
                showAccountInfo(jResult.data);
            } else if (jResult.status == "logout") {
                location.replace('/');
            }
        },
        error: function(request, status, error) {
            // console.log("code:" + request.status + "\n" + "message:" + request.responseText + "\n" + "error:" + error);
        }
    });


}



function reqWaitTransfer() {

    $.ajax({
        type: "POST",
        dataType: "json",
        url: "/api/transfer_wait",
        success: function(jResult) {
            // console.log(jResult);
            if (jResult.status == "success") {
                showWaitTansfer(jResult.data);
            } else if (jResult.status == "logout") {
                location.reload();
            }
        },
        error: function(request, status, error) {
            // console.log("code:" + request.status + "\n" + "message:" + request.responseText + "\n" + "error:" + error);
        }
    });

}










/*=============MainLoop=============== */


// worker 실행
function startWorker() {

    // Worker 지원 유무 확인
    if (!!window.Worker) {

        // 실행하고 있는 워커 있으면 중지시키기
        if (mWorker) {
            stopWorker();
        }

        mWorker = new Worker('/assets/js/lib/worker.js');
        mWorker.postMessage('워커 실행'); // 워커에 메시지를 보낸다.

        // 워커로 부터 메시지를 수신한다.
        mWorker.onmessage = function(e) {
            showTime();

        };
    }

}


// worker 중지
function stopWorker() {


    if (mWorker) {
        mWorker.terminate();
        mWorker = null;
    }

}



function showTime() {

    let tmCurrent = new Date();

    let nCurSec = tmCurrent.getSeconds();
    let nCurMin = tmCurrent.getMinutes();


    if (nCurSec % 10 == 2) {
        reqAssets();
        if (typeof reqLoopSec !== 'undefined' && typeof reqLoopSec === 'function') {
            setTimeout(function() { reqLoopSec(); }, 1000);
        }
    }

    if (nCurSec % 10 == 4) {
        reqWaitTransfer();
    }

    if (nCurMin % 5 == 0 && nCurSec % 60 == 0) {
        reqAccount();

        if (typeof reqLoopRound !== 'undefined' && typeof reqLoopRound === 'function') {
            setTimeout(function() { reqLoopRound(); }, 1000);
        } 

    }

    if (nCurMin % 5 == 0 && (nCurSec % 60 == 15 || nCurSec % 60 == 0) ) {
        if (typeof reqBetPage !== 'undefined' && typeof reqBetPage === 'function') {
            setTimeout(function() { reqBetPage(); }, 1000);
        }
    }

}