$(document).ready(function () {
    reqDetailSearch();
});

function reqDetailSearch() {
    var objData = {
        game: 0,
        start: $('#inputDateS').val(),
        end: $('#inputDateE').val(),
        mb_uid: window.DETAIL_UID || '',
        page: 1,
        cntper: 500
    };
    $.ajax({
        url: '/api/pbbetlist_page',
        data: { json_: JSON.stringify(objData) },
        type: 'post',
        dataType: 'json',
        success: function (jResult) {
            if (jResult.status === 'success') {
                showDetail(jResult.data);
            } else if (jResult.status === 'logout') {
                window.close();
            }
        }
    });
}

function showDetail(arrInfo) {
    var tHtml = '';
    var prevRound = null;
    if (arrInfo != null) {
        for (var idx in arrInfo) {
            var r = arrInfo[idx];
            var round = r.bet_round_no || r.bet_round_fid || '';
            var amount = parseInt(r.bet_money, 10) || 0;
            var win = parseInt(r.bet_state, 10) === 2;
            var winAmt = win ? (parseInt(r.bet_win_money, 10) || 0) : 0;
            var stakeHit = win ? amount : 0;
            var point = (r.bet_empl_point != null) ? r.bet_empl_point : 0;
            var trCls = (typeof betHistRowClass === 'function') ? betHistRowClass(r.bet_mode) : '';
            if (prevRound != null && String(prevRound) !== String(round)) {
                trCls += ' m-bets-sep';
            }
            tHtml += '<tr class="' + trCls + '">';
            tHtml += '<td>' + esc(round) + '</td>';
            tHtml += '<td>' + esc(r.mb_uid) + '</td>';
            tHtml += '<td>' + esc(r.mb_nickname) + '</td>';
            tHtml += '<td>' + esc(r.bet_time) + '</td>';
            tHtml += '<td>' + getBetTypeHtml(r.bet_mode) + '</td>';
            tHtml += '<td>' + getBetHistResultHtml(r) + '</td>';
            tHtml += '<td class="tdMoney">' + amount.toLocaleString() + '</td>';
            tHtml += '<td class="tdMoney">' + stakeHit.toLocaleString() + '</td>';
            tHtml += '<td>' + fmtBetRatio(r.bet_ratio) + '</td>';
            tHtml += '<td class="tdMoney">' + fmtPoint(point) + '</td>';
            tHtml += '<td class="tdMoney">' + winAmt.toLocaleString() + '</td>';
            tHtml += '</tr>';
            prevRound = round;
        }
    }
    if (!tHtml) {
        tHtml = '<tr><td colspan="11">-</td></tr>';
    }
    $('#tbodyDetail').html(tHtml);
}

function esc(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
