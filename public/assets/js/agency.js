$(document).ready(function() {
    $('#inputSubId').val('');
    reqPage();
});

function reqSearch() {
    reqPage();
}

function t(key, fallback) {
    return (window.ADMIN_I18N && window.ADMIN_I18N[key]) ? window.ADMIN_I18N[key] : fallback;
}

function displayPwd(p) {
    p = String(p == null ? '' : p);
    if (!p) return '';
    if (p.indexOf('$2y$') === 0 || p.indexOf('$2a$') === 0 || p.indexOf('$argon') === 0) return '—';
    return p;
}

/** Keep stored rate text so decimals stay as saved (e.g. 2.5, 1.25). */
function displayRate(v) {
    if (v == null || v === '') return '0';
    var s = String(v).trim();
    return s === '' ? '0' : s;
}

function escAttr(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escHtml(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Open/closed state for parents that have children. Missing key = treat as open (default expanded). */
var storeTreeOpen = {};
var storeTreeTouched = false;
var lastStoreRows = null;

/** Flatten rows into tree order with depth (mb_parent_fid). */
function orderStoreTree(arrInfo) {
    if (!arrInfo || !arrInfo.length) {
        return { list: [], byParent: {}, map: {} };
    }
    var map = {};
    var byParent = {};
    var i, r, fid, pf;
    for (i = 0; i < arrInfo.length; i++) {
        r = arrInfo[i];
        fid = parseInt(r.mb_fid, 10) || 0;
        pf = parseInt(r.mb_parent_fid, 10) || 0;
        map[fid] = r;
        if (!byParent[pf]) byParent[pf] = [];
        byParent[pf].push(r);
    }
    Object.keys(byParent).forEach(function (k) {
        byParent[k].sort(function (a, b) {
            return String(a.mb_uid).localeCompare(String(b.mb_uid));
        });
    });

    var out = [];
    var visited = {};
    /** guides[k]: ancestor at depth k+1 has later siblings (draw a full vertical line in column k). */
    function walk(parentFid, depth, guides) {
        var list = (byParent[parentFid] || []).filter(function (c) {
            return !visited[parseInt(c.mb_fid, 10) || 0];
        });
        for (var n = 0; n < list.length; n++) {
            var child = list[n];
            var cf = parseInt(child.mb_fid, 10) || 0;
            if (visited[cf]) continue;
            visited[cf] = true;
            var isLast = n === list.length - 1;
            out.push({
                row: child,
                depth: depth,
                parentFid: parentFid,
                hasKids: !!(byParent[cf] && byParent[cf].length),
                isLast: isLast,
                guides: guides
            });
            walk(cf, depth + 1, depth >= 1 ? guides.concat([!isLast]) : []);
        }
    }
    walk(0, 0, []);
    for (i = 0; i < arrInfo.length; i++) {
        r = arrInfo[i];
        fid = parseInt(r.mb_fid, 10) || 0;
        if (visited[fid]) continue;
        pf = parseInt(r.mb_parent_fid, 10) || 0;
        if (pf > 0 && !map[pf]) {
            visited[fid] = true;
            out.push({
                row: r,
                depth: 0,
                parentFid: 0,
                hasKids: !!(byParent[fid] && byParent[fid].length),
                isLast: true,
                guides: []
            });
            walk(fid, 1, []);
        }
    }
    for (i = 0; i < arrInfo.length; i++) {
        r = arrInfo[i];
        fid = parseInt(r.mb_fid, 10) || 0;
        if (!visited[fid]) {
            visited[fid] = true;
            out.push({
                row: r,
                depth: 0,
                parentFid: 0,
                hasKids: !!(byParent[fid] && byParent[fid].length),
                isLast: true,
                guides: []
            });
        }
    }
    return { list: out, byParent: byParent, map: map };
}

/** First open of 매장관리: expand every parent that has children. */
function ensureDefaultExpanded(treeRes) {
    if (storeTreeTouched) return;
    var list = treeRes.list || [];
    for (var i = 0; i < list.length; i++) {
        if (list[i].hasKids) {
            var fid = parseInt(list[i].row.mb_fid, 10) || 0;
            if (fid) storeTreeOpen[fid] = true;
        }
    }
}

function isStoreOpen(fid) {
    if (storeTreeOpen[fid] === false) return false;
    return true;
}

function isVisibleInTree(item, map) {
    var p = item.parentFid;
    while (p > 0) {
        if (!isStoreOpen(p)) return false;
        var parent = map[p];
        p = parent ? (parseInt(parent.mb_parent_fid, 10) || 0) : 0;
    }
    return true;
}

var STORE_TREE_LEFT = 8;
var STORE_TREE_STEP = 18;
var STORE_TREE_BOX = 16;

function storeTreeColX(col) {
    return STORE_TREE_LEFT + col * STORE_TREE_STEP + STORE_TREE_BOX / 2;
}

function storeTreeLinesHtml(item, isOpen) {
    var depth = item.depth;
    var html = '';
    var guides = item.guides || [];
    for (var k = 0; k < guides.length; k++) {
        if (guides[k]) {
            html += '<span class="store-tree-vline" style="left:' + storeTreeColX(k) + 'px;"></span>';
        }
    }
    if (depth > 0) {
        var px = storeTreeColX(depth - 1);
        var nodeX = STORE_TREE_LEFT + depth * STORE_TREE_STEP;
        var endX = item.hasKids ? nodeX : nodeX + STORE_TREE_BOX - 2;
        html += '<span class="store-tree-vline ' + (item.isLast ? 'store-tree-vline-top' : '')
            + '" style="left:' + px + 'px;"></span>';
        html += '<span class="store-tree-hline" style="left:' + px + 'px;width:' + (endX - px) + 'px;"></span>';
    }
    if (item.hasKids && isOpen) {
        html += '<span class="store-tree-vline store-tree-vline-bottom" style="left:'
            + storeTreeColX(depth) + 'px;"></span>';
    }
    return html;
}

function uidTreeHtml(item, isOpen, searching) {
    var r = item.row;
    var depth = parseInt(item.depth, 10) || 0;
    var fid = parseInt(r.mb_fid, 10) || 0;
    var html = searching ? '' : storeTreeLinesHtml(item, isOpen);
    html += '<span class="store-tree-uid" style="padding-left:' + (depth * STORE_TREE_STEP) + 'px;">';
    if (item.hasKids && !searching) {
        html += '<button type="button" class="store-tree-toggle" onclick="toggleStoreTree(' + fid + ')">'
            + (isOpen ? '−' : '+') + '</button>';
    } else {
        html += '<span class="store-tree-spacer"></span>';
    }
    html += escHtml(r.mb_uid) + '</span>';
    return html;
}

function toggleStoreTree(fid) {
    storeTreeTouched = true;
    storeTreeOpen[fid] = !isStoreOpen(fid);
    showPage(lastStoreRows);
}

function showPage(arrInfo) {
    lastStoreRows = arrInfo;
    var tHtml = '';
    var treeRes = orderStoreTree(arrInfo);
    ensureDefaultExpanded(treeRes);
    var ordered = treeRes.list;
    var map = treeRes.map;
    var searching = $.trim($('#inputSubId').val() || '') !== '';
    var visibleNo = 0;

    for (var i = 0; i < ordered.length; i++) {
        var item = ordered[i];
        if (!searching && !isVisibleInTree(item, map)) continue;

        var r = item.row;
        var fid = parseInt(r.mb_fid, 10) || 0;
        var depth = item.depth;
        var isOpen = searching || isStoreOpen(fid);
        var bet = parseInt(r.bet_sum, 10) || 0;
        var win = parseInt(r.bet_win_sum, 10) || 0;
        var empl = parseFloat(r.bet_empl_sum) || 0;
        var agen = parseFloat(r.bet_agen_sum) || 0;
        var profit = bet - win - empl - agen;
        var eggIn = parseInt(r.charge_present_sum, 10) || 0;
        var eggOut = parseInt(r.exchange_present_sum, 10) || 0;

        visibleNo += 1;
        tHtml += '<tr id="trFid-' + r.mb_fid + '"' + (depth > 0 ? ' class="store-tree-child"' : '') + '>';
        tHtml += '<td class="tdDate">' + visibleNo + '</td>';
        tHtml += '<td class="tdDate">' + getMemberLevelText(r.mb_level) + ' / ' + getMemberChannelText(r.mb_channel) + '</td>';
        tHtml += '<td class="tdDate store-uid-cell">' + uidTreeHtml(item, isOpen, searching) + '</td>';
        tHtml += '<td class="tdDate">' + escHtml(r.mb_nickname) + '</td>';
        tHtml += '<td class="tdDate">' + displayPwd(r.mb_pwd) + '</td>';
        tHtml += '<td class="tdDate">' + displayRate(r.mb_game_pb_ratio) + ' %</td>';
        tHtml += '<td class="tdMoney">' + (parseInt(r.mb_money, 10) || 0).toLocaleString() + '</td>';
        tHtml += '<td class="tdMoney">' + fmtPoint(r.mb_point) + '</td>';
        tHtml += '<td class="tdMoney">' + bet.toLocaleString() + '</td>';
        tHtml += '<td class="tdMoney">';
        if (profit >= 0) tHtml += '<font color="#0000fe">';
        else tHtml += '<font color="#fe0000">';
        tHtml += fmtPoint(profit) + '</font></td>';
        tHtml += '<td class="tdMoney">' + (parseInt(r.mb_limit_round, 10) || 0).toLocaleString() + '</td>';
        tHtml += '<td class="tdMoney">' + (parseInt(r.mb_limit_single, 10) || 0).toLocaleString() + '</td>';
        tHtml += '<td class="tdMoney">' + (parseInt(r.mb_limit_mix, 10) || 0).toLocaleString() + '</td>';
        tHtml += '<td class="tdMoney">' + eggIn.toLocaleString() + '</td>';
        tHtml += '<td class="tdMoney">' + eggOut.toLocaleString() + '</td>';
        tHtml += '<td class="tdDate">';
        tHtml += '<button type="button" class="btn-store-action btn-store-blue" onclick="openStoreCharge(\''
            + escAttr(r.mb_uid) + '\')">' + t('btn_egg_charge', '충전') + '</button> ';
        tHtml += '<button type="button" class="btn-store-action btn-store-red" onclick="openStoreRecover(\''
            + escAttr(r.mb_uid) + '\')">' + t('btn_egg_recover', '회수') + '</button>';
        tHtml += '</td><td class="tdDate">';
        tHtml += '<button type="button" class="btn-store-action btn-store-blue btn_icon" title="' + t('btn_edit', '수정') + '" aria-label="' + t('btn_edit', '수정') + '" onclick="openStoreEdit('
            + r.mb_fid + ')"><i class="fas fa-pencil-alt"></i></button> ';
        tHtml += '<button type="button" class="btn-store-action btn-store-red btn_icon" title="' + t('btn_delete', '삭제') + '" aria-label="' + t('btn_delete', '삭제') + '" onclick="reqDeleteMember('
            + r.mb_fid + ', \'' + escAttr(r.mb_uid) + '\');"><i class="fas fa-trash-alt"></i></button>';
        tHtml += '</td>';
        tHtml += '<td class="tdDate">' + (r.mb_time_join || '') + '</td>';
        tHtml += '</tr>';
    }
    $('#tbodyList').html(tHtml);
}

function openStoreReg() {
    window.open('/Main/store_reg', 'storeReg', 'width=640,height=720,scrollbars=yes,resizable=yes');
}

function openStoreEdit(fid) {
    window.open('/Main/store_edit?fid=' + encodeURIComponent(fid), 'storeEdit_' + fid,
        'width=640,height=780,scrollbars=yes,resizable=yes');
}

function openStoreCharge(uid) {
    window.open('/Main/store_charge?uid=' + encodeURIComponent(uid), 'storeCharge_' + uid,
        'width=560,height=420,scrollbars=yes,resizable=yes');
}

function openStoreRecover(uid) {
    window.open('/Main/store_recover?uid=' + encodeURIComponent(uid), 'storeRecover_' + uid,
        'width=560,height=420,scrollbars=yes,resizable=yes');
}

function reqDeleteMember(mbFid, mbUid) {
    var msg = t('msg_delete_store', '이 매장을 삭제할까요? 하부매장이 있으면 함께 삭제됩니다.');
    if (mbUid) msg = '[' + mbUid + '] ' + msg;
    if (!confirm(msg)) return;

    $.ajax({
        url: '/api/member_delete',
        data: { json_: JSON.stringify({ mb_fid: mbFid }) },
        type: 'post',
        dataType: 'json',
        success: function (jResult) {
            if (jResult.status === 'success') {
                reqPage();
                if (typeof reqAssets === 'function') reqAssets();
            } else if (jResult.status === 'logout') {
                location.reload();
            } else {
                alert(t('btn_delete', '삭제') + ' fail');
            }
        }
    });
}

function reqPage() {
    var objData = {
        start: $('#inputDateS').val(),
        end: $('#inputDateE').val(),
        mb_uid: $('#inputSubId').val()
    };
    $.ajax({
        url: '/api/member_list',
        data: { json_: JSON.stringify(objData) },
        type: 'post',
        dataType: 'json',
        success: function (jResult) {
            if (jResult.status === 'success') {
                if (jResult.info) window.mUser = jResult.info;
                showPage(jResult.data);
            } else if (jResult.status === 'logout') {
                location.reload();
            }
        }
    });
}

// opener refresh hook for popups
window.refreshStoreList = function () {
    reqPage();
    if (typeof reqAssets === 'function') reqAssets();
};
