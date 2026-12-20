<!doctype html>
<html lang="<?= esc(service('request')->getLocale() ?: 'ko') ?>">
<head>
    <meta charset="utf-8">
    <meta content="width=device-width, initial-scale=1" name="viewport">
    <title><?= lang('Admin.title_bet_detail') ?></title>
    <link rel="stylesheet" href="/assets/css/lib/jquery-ui.css">
    <link rel="stylesheet" href="/assets/css/lib/all.css">
    <link rel="stylesheet" href="/assets/css/main.css?v=28">
    <link rel="stylesheet" href="/assets/css/button1.css">
    <script src="/assets/js/lib/jquery-1.12.4.min.js"></script>
    <script src="/assets/js/lib/jquery-ui-1.12.1.min.js"></script>
    <script src="/assets/js/lib/fontawesome.js"></script>
    <script src="/assets/js/util.js?v=13"></script>
    <script>
    window.ADMIN_I18N = {
        mark_p: <?= json_encode(lang('Admin.mark_p'), JSON_UNESCAPED_UNICODE) ?>,
        mark_b: <?= json_encode(lang('Admin.mark_b'), JSON_UNESCAPED_UNICODE) ?>,
        bet_waiting: <?= json_encode(lang('Admin.bet_waiting'), JSON_UNESCAPED_UNICODE) ?>,
        bet_lose: <?= json_encode(lang('Admin.bet_lose'), JSON_UNESCAPED_UNICODE) ?>,
        bet_win: <?= json_encode(lang('Admin.bet_win'), JSON_UNESCAPED_UNICODE) ?>,
        bet_void: <?= json_encode(lang('Admin.bet_void'), JSON_UNESCAPED_UNICODE) ?>,
        bet_cancel: <?= json_encode(lang('Admin.bet_cancel'), JSON_UNESCAPED_UNICODE) ?>,
        bet_odd: <?= json_encode(lang('Admin.bet_odd'), JSON_UNESCAPED_UNICODE) ?>,
        bet_even: <?= json_encode(lang('Admin.bet_even'), JSON_UNESCAPED_UNICODE) ?>,
        bet_under: <?= json_encode(lang('Admin.bet_under'), JSON_UNESCAPED_UNICODE) ?>,
        bet_over: <?= json_encode(lang('Admin.bet_over'), JSON_UNESCAPED_UNICODE) ?>
    };
    window.ADMIN_LOCALE = <?= json_encode(service('request')->getLocale() ?: 'ko', JSON_UNESCAPED_UNICODE) ?>;
    window.DETAIL_UID = <?= json_encode((string)$detail_uid, JSON_UNESCAPED_UNICODE) ?>;
    </script>
    <style>
        body { margin: 0; padding: 16px 20px 24px; background: #fff; }
        .detail-title { font-size: 20px; font-weight: 700; color: #1a3a6e; margin: 0 0 14px; }
        .detail-search { margin-bottom: 12px; }
        .detail-search .btn_search { margin-left: 8px; }
        .detail-footer { text-align: right; margin-top: 16px; }
        .detail-table-wrap { overflow-x: auto; }
        .btn-close-detail {
            display: inline-block; padding: 8px 28px; background: #1a73e8; color: #fff;
            border: none; border-radius: 4px; cursor: pointer; font-size: 14px;
        }
    </style>
</head>
<body>
    <div class="detail-title"><?= lang('Admin.title_bet_detail') ?></div>
    <div class="detail-search">
        <input type="date" id="inputDateS" value="<?= esc($start) ?>" class="inputDate">
        &nbsp;~&nbsp;
        <input type="date" id="inputDateE" value="<?= esc($end) ?>" class="inputDate">
        <button type="button" class="btn_search btn_icon" onclick="reqDetailSearch();" title="<?= lang('Admin.btn_search') ?>" aria-label="<?= lang('Admin.btn_search') ?>"><i class="fas fa-search"></i></button>
    </div>
    <div class="detail-table-wrap">
    <table class="default_table bet-hist-table">
        <thead>
            <tr>
                <th><?= lang('Admin.th_round') ?></th>
                <th><?= lang('Admin.th_bet_user') ?></th>
                <th><?= lang('Admin.th_name') ?></th>
                <th><?= lang('Admin.th_bet_hist_time') ?></th>
                <th><?= lang('Admin.th_bet_pick') ?></th>
                <th><?= lang('Admin.th_win_result') ?></th>
                <th><?= lang('Admin.th_bet_hist_amount') ?></th>
                <th><?= lang('Admin.th_stake_hit') ?></th>
                <th><?= lang('Admin.th_odds') ?></th>
                <th><?= lang('Admin.th_point') ?></th>
                <th><?= lang('Admin.th_hit_amount') ?></th>
            </tr>
        </thead>
        <tbody id="tbodyDetail"></tbody>
    </table>
    </div>
    <div class="detail-footer">
        <button type="button" class="btn-close-detail" onclick="window.close();"><?= lang('Admin.btn_close') ?></button>
    </div>
    <script src="/assets/js/bet_detail.js?v=<?= time() ?>"></script>
</body>
</html>
