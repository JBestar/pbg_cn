<?php
require __DIR__ . '/_bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    pbg_json(['status' => 'ok']);
}

$action = isset($_GET['action']) ? $_GET['action'] : '';
if ($action === '' && isset($_GET['a'])) {
    $action = $_GET['a'];
}

try {
    switch ($action) {
        case 'login':
            api_login();
            break;
        case 'logout':
            api_logout();
            break;
        case 'me':
            api_me();
            break;
        case 'status':
            api_status();
            break;
        case 'history':
            api_history();
            break;
        case 'draws':
            api_draws();
            break;
        case 'patterns':
            api_patterns();
            break;
        case 'pattern_pb_oddeven':
            api_pattern_pb_oddeven();
            break;
        case 'pattern_pb_underover':
            api_pattern_pb_underover();
            break;
        case 'pattern_sum_oddeven':
            api_pattern_sum_oddeven();
            break;
        case 'pattern_sum_underover':
            api_pattern_sum_underover();
            break;
        case 'bet':
            api_bet();
            break;
        case 'cancel':
            api_cancel();
            break;
        case 'settle':
            api_settle();
            break;
        case 'fetch_draw':
            api_fetch_draw();
            break;
        case 'point_convert':
            api_point_convert();
            break;
        case 'point_convert_list':
            api_point_convert_list();
            break;
        case 'charge_request':
            api_charge_request();
            break;
        case 'charge_list':
            api_charge_list();
            break;
        case 'account_request':
            api_account_request();
            break;
        case 'memo_list':
            api_memo_list();
            break;
        case 'memo_delete':
            api_memo_delete();
            break;
        case 'notice_list':
            api_notice_list();
            break;
        case 'exchange_request':
            api_exchange_request();
            break;
        case 'exchange_list':
            api_exchange_list();
            break;
        case 'downline':
            api_downline();
            break;
        default:
            pbg_json(['status' => 'fail', 'message' => 'unknown action'], 400);
    }
} catch (Throwable $e) {
    pbg_json(['status' => 'fail', 'message' => $e->getMessage()], 500);
}

function api_login()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $body = pbg_body();
    $uid = isset($body['uid']) ? trim((string)$body['uid']) : '';
    $pwd = isset($body['pwd']) ? (string)$body['pwd'] : '';
    $machineCode = isset($body['machine']) ? trim((string)$body['machine']) : '';
    if ($uid === '' || $pwd === '') {
        pbg_json(['status' => 'fail', 'code' => 'NEED_CREDENTIALS', 'message' => '아이디와 비밀번호를 입력하세요']);
    }
    $member = pbg_get_member_by_uid($uid);
    if (!$member || !pbg_verify_password($pwd, $member['mb_pwd'])) {
        pbg_json(['status' => 'fail', 'code' => 'BAD_CREDENTIALS', 'message' => '아이디 또는 비밀번호가 올바르지 않습니다']);
    }
    if ((int)$member['mb_state_active'] !== 1) {
        pbg_json(['status' => 'fail', 'code' => 'INACTIVE', 'message' => '비활성 계정입니다']);
    }
    if ((int)$member['mb_level'] !== 7) {
        pbg_json(['status' => 'fail', 'code' => 'NOT_STORE', 'message' => '매장 계정으로 로그인하세요']);
    }
    // 게임기 클라이언트는 client 를 보내지 않으므로 항상 게임기(0) 계정만 허용됨
    $client = isset($body['client']) ? (string)$body['client'] : '';
    $requiredChannel = ($client === 'mobile') ? 1 : 0;
    $memberChannel = isset($member['mb_channel']) ? (int)$member['mb_channel'] : 0;
    if ($memberChannel !== $requiredChannel) {
        pbg_json([
            'status' => 'fail',
            'code' => ($client === 'mobile') ? 'NOT_MOBILE' : 'NOT_CABINET',
            'message' => ($client === 'mobile') ? '모바일 계정으로 로그인하세요' : '게임기 계정으로 로그인하세요',
        ]);
    }
    // 매장·총판은 평문 비번 유지 (관리자만 해시)

    $db = pbg_db();
    $fid = (int)$member['mb_fid'];
    $db->query("DELETE FROM sess_list WHERE sess_mb_fid=" . $fid);
    $token = pbg_new_token();
    $level = (int)$member['mb_level'];
    $emp = (int)$member['mb_emp_fid'];
    $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
    $ins = $db->prepare('INSERT INTO sess_list (sess_id, sess_mb_fid, sess_mb_uid, sess_mb_level, sess_emp_fid, sess_ip, sess_machine_code, sess_update_time) VALUES (?,?,?,?,?,?,?,NOW())');
    $ins->bind_param('sisiiis', $token, $fid, $uid, $level, $emp, $ip, $machineCode);
    $ins->execute();
    $ins->close();

    $db->query("UPDATE member SET mb_time_last=NOW(), mb_ip_last='" . $db->real_escape_string($ip) . "' WHERE mb_fid=" . $fid);
    if ($machineCode !== '') {
        $m = $db->prepare('UPDATE machines SET last_mb_uid=? WHERE code=?');
        $m->bind_param('ss', $uid, $machineCode);
        $m->execute();
        $m->close();
    }

    pbg_json([
        'status' => 'success',
        'data' => [
            'token' => $token,
            'member' => [
                'uid' => $member['mb_uid'],
                'name' => $member['mb_nickname'],
                'balance' => (float)$member['mb_money'],
                'point' => (float)$member['mb_point'],
                'level' => (int)$member['mb_level'],
            ],
        ],
    ]);
}

function api_logout()
{
    $token = pbg_request_token();
    if ($token !== '') {
        $db = pbg_db();
        $stmt = $db->prepare('DELETE FROM sess_list WHERE sess_id=?');
        $stmt->bind_param('s', $token);
        $stmt->execute();
        $stmt->close();
    }
    pbg_json(['status' => 'success']);
}

function api_me()
{
    $auth = pbg_auth_member(true);
    $m = $auth['member'];
    pbg_json([
        'status' => 'success',
        'data' => [
            'uid' => $m['mb_uid'],
            'name' => $m['mb_nickname'],
            'balance' => (float)$m['mb_money'],
            'point' => (float)$m['mb_point'],
        ],
    ]);
}

/** Sum of the member's non-cancelled bets (1=wait 2=lose 3=win) in one round. */
function pbg_round_bet_total($mbFid, $round)
{
    $mbFid = (int)$mbFid;
    $round = (int)$round;
    if ($mbFid < 1 || $round < 1) {
        return 0.0;
    }
    $db = pbg_db();
    // state IN (...) AND round=? lets MySQL use idx_state_round
    $stmt = pbg_prepare(
        $db,
        'SELECT COALESCE(SUM(amount),0) AS total FROM bets
         WHERE state IN (1,2,3) AND round=? AND mb_fid=?'
    );
    $stmt->bind_param('ii', $round, $mbFid);
    $stmt->execute();
    $row = pbg_stmt_fetch_one($stmt);
    $stmt->close();
    return $row ? (float)$row['total'] : 0.0;
}

function api_status()
{
    $auth = pbg_auth_member(true);
    $m = $auth['member'];
    $cfg = pbg_config();
    $round = pbg_current_round_info();
    $conf = pbg_get_conf();
    pbg_json([
        'status' => 'success',
        'data' => [
            'round_total' => pbg_round_bet_total($m['mb_fid'], $round['round']),
            'machine' => [
                'code' => $m['mb_uid'],
                'name' => $m['mb_nickname'],
                'balance' => (float)$m['mb_money'],
                'point' => (float)$m['mb_point'],
            ],
            'member' => [
                'uid' => $m['mb_uid'],
                'name' => $m['mb_nickname'],
                'balance' => (float)$m['mb_money'],
                'point' => (float)$m['mb_point'],
            ],
            'round' => $round,
            'odds' => [
                1 => (float)$conf['ratio_1'],
                2 => (float)$conf['ratio_1'],
                3 => (float)$conf['ratio_2'],
                4 => (float)$conf['ratio_2'],
                5 => (float)$conf['ratio_5'],
                6 => (float)$conf['ratio_6'],
                7 => (float)$conf['ratio_7'],
                8 => (float)$conf['ratio_8'],
                9 => (float)$conf['ratio_3'],
                10 => (float)$conf['ratio_3'],
                11 => (float)$conf['ratio_4'],
                12 => (float)$conf['ratio_4'],
                13 => (float)$conf['ratio_9'],
                14 => (float)$conf['ratio_10'],
                15 => (float)$conf['ratio_11'],
                16 => (float)$conf['ratio_12'],
                30 => (float)$conf['ratio_23'],
                31 => (float)$conf['ratio_23'],
                32 => (float)$conf['ratio_23'],
                33 => (float)$conf['ratio_23'],
                34 => (float)$conf['ratio_23'],
                35 => (float)$conf['ratio_23'],
                36 => (float)$conf['ratio_23'],
                37 => (float)$conf['ratio_23'],
                38 => (float)$conf['ratio_23'],
                39 => (float)$conf['ratio_23'],
            ],
            'powerball_base_url' => $cfg['powerball_base_url'],
            'currency_symbol' => $cfg['currency_symbol'],
        ],
    ]);
}

function api_history()
{
    $auth = pbg_auth_member(true);
    $m = $auth['member'];
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
    $round = isset($_GET['round']) ? (int)$_GET['round'] : 0;
    $date = isset($_GET['date']) ? trim((string)$_GET['date']) : '';
    if ($date !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        $date = '';
    }
    // 1=대기 2=미적중 3=적중 4=취소 — omitted or out of range = all states
    $betState = isset($_GET['state']) ? (int)$_GET['state'] : 0;
    if ($betState < 1 || $betState > 4) {
        $betState = 0;
    }
    $db = pbg_db();
    $fid = (int)$m['mb_fid'];

    $sql = 'SELECT * FROM bets WHERE mb_fid=?';
    $types = 'i';
    $args = [$fid];
    if ($round > 0) {
        $sql .= ' AND round=?';
        $types .= 'i';
        $args[] = $round;
    }
    if ($betState > 0) {
        $sql .= ' AND state=?';
        $types .= 'i';
        $args[] = $betState;
    } elseif (!empty($_GET['hide_cancel'])) {
        $sql .= ' AND state<>4';
    }
    if ($date !== '') {
        $from = $date . ' 00:00:00';
        $to = $date . ' 23:59:59';
        $sql .= ' AND created_at BETWEEN ? AND ?';
        $types .= 'ss';
        $args[] = $from;
        $args[] = $to;
    }
    // Inline LIMIT — some mysqli builds mishandle bound LIMIT params
    $sql .= ' ORDER BY id DESC LIMIT ' . $limit;

    $stmt = pbg_prepare($db, $sql);
    $stmt->bind_param($types, ...$args);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $rows = [];
    foreach ($raw as $r) {
        $rows[] = format_bet_row($r);
    }
    pbg_json([
        'status' => 'success',
        'data' => $rows,
        'meta' => [
            // mb_game_pb_ratio is a percent (3.5 = 3.5%); display as a fraction like 0.03500
            'rolling' => round(((float)$m['mb_game_pb_ratio']) / 100.0, 5),
        ],
    ]);
}

function format_bet_row($r)
{
    $stateMap = [1 => '等待', 2 => '未中', 3 => '中奖', 4 => '取消'];
    $st = (int)$r['state'];
    return [
        'id' => (int)$r['id'],
        'uid' => isset($r['mb_uid']) ? (string)$r['mb_uid'] : '',
        'round' => (int)$r['round'],
        'mode' => (int)$r['mode'],
        'label' => pbg_mode_label_cn($r['mode']),
        'amount' => (float)$r['amount'],
        'after_money' => isset($r['after_money']) ? (float)$r['after_money'] : 0.0,
        'point' => isset($r['empl_point']) ? (float)$r['empl_point'] : 0.0,
        'win_amount' => (float)$r['win_amount'],
        'ratio' => (float)$r['ratio'],
        'state' => $st,
        'state_label' => isset($stateMap[$st]) ? $stateMap[$st] : '',
        'result' => isset($r['result']) ? (string)$r['result'] : '',
        'created_at' => $r['created_at'],
        'settled_at' => $r['settled_at'],
    ];
}

function api_draws()
{
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
    $drawDb = pbg_db('draw_db');
    $stmt = pbg_prepare($drawDb, 'SELECT round, ball1, ball2, ball3, ball4, ball5, powerball, ball_sum, drawn_at FROM draw_results ORDER BY round DESC LIMIT ?');
    $stmt->bind_param('i', $limit);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $rows = [];
    foreach ($raw as $r) {
        $cls = pbg_classify_draw($r['powerball'], $r['ball_sum']);
        $rows[] = [
            'round' => (int)$r['round'],
            'balls' => [(int)$r['ball1'], (int)$r['ball2'], (int)$r['ball3'], (int)$r['ball4'], (int)$r['ball5']],
            'powerball' => (int)$r['powerball'],
            'ball_sum' => (int)$r['ball_sum'],
            'drawn_at' => $r['drawn_at'],
            'date_label' => pbg_date_label($r['drawn_at']),
            'pick_sprite_key' => pbg_pick_sprite_key($r['powerball'], $r['ball_sum']),
            'pb_oe' => $cls['pb_oe'],
            'pb_uo' => $cls['pb_uo'],
            'sum_oe' => $cls['sum_oe'],
            'sum_uo' => $cls['sum_uo'],
            'sum_size' => $cls['sum_size'],
        ];
    }

    $roundInfo = pbg_current_round_info();
    pbg_json([
        'status' => 'success',
        'data' => $rows,
        'next_round' => (int)$roundInfo['round'],
        'next_date_label' => pbg_date_label(date('Y-m-d H:i:s')),
    ]);
}

function api_patterns()
{
    $limit = isset($_GET['limit']) ? max(10, min(300, (int)$_GET['limit'])) : 100;
    $drawDb = pbg_db('draw_db');
    $stmt = pbg_prepare($drawDb, 'SELECT powerball, ball_sum FROM draw_results ORDER BY round DESC LIMIT ?');
    $stmt->bind_param('i', $limit);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $stats = [
        'pb_oe' => ['单' => 0, '双' => 0],
        'pb_uo' => ['小' => 0, '大' => 0],
        'sum_oe' => ['单' => 0, '双' => 0],
        'sum_uo' => ['小' => 0, '大' => 0],
        'sum_size' => ['小' => 0, '中' => 0, '大' => 0],
        'streak' => [
            'pb_oe' => '', 'pb_uo' => '', 'sum_oe' => '', 'sum_uo' => '', 'sum_size' => '',
        ],
        'sample' => 0,
    ];
    $seq = ['pb_oe' => [], 'pb_uo' => [], 'sum_oe' => [], 'sum_uo' => [], 'sum_size' => []];
    foreach ($raw as $r) {
        $cls = pbg_classify_draw($r['powerball'], $r['ball_sum']);
        $stats['pb_oe'][$cls['pb_oe']]++;
        $stats['pb_uo'][$cls['pb_uo']]++;
        $stats['sum_oe'][$cls['sum_oe']]++;
        $stats['sum_uo'][$cls['sum_uo']]++;
        $stats['sum_size'][$cls['sum_size']]++;
        $seq['pb_oe'][] = $cls['pb_oe'];
        $seq['pb_uo'][] = $cls['pb_uo'];
        $seq['sum_oe'][] = $cls['sum_oe'];
        $seq['sum_uo'][] = $cls['sum_uo'];
        $seq['sum_size'][] = $cls['sum_size'];
        $stats['sample']++;
    }
    foreach ($seq as $k => $arr) {
        $stats['streak'][$k] = streak_summary($arr);
    }
    pbg_json(['status' => 'success', 'data' => $stats]);
}

function streak_summary($arr)
{
    // arr is newest-first
    if (!$arr) {
        return '';
    }
    $cur = $arr[0];
    $n = 1;
    for ($i = 1; $i < count($arr); $i++) {
        if ($arr[$i] === $cur) {
            $n++;
        } else {
            break;
        }
    }
    return $cur . 'x' . $n;
}

/**
 * Optional road grid size for pattern endpoints: rows (3-12, default 7), cols (10-400, default 30).
 * @return int[] [rows, cols]
 */
function pbg_pattern_grid_args()
{
    $rows = isset($_GET['rows']) ? (int)$_GET['rows'] : 7;
    $cols = isset($_GET['cols']) ? (int)$_GET['cols'] : 30;
    return [max(3, min(12, $rows)), max(10, min(400, $cols))];
}

/**
 * Powerball odd/even pattern HTML (always-on under mini view).
 * Query: date=Y-m-d (game day), mode='' (day) | latestLog, roundCnt, lang
 */
function api_pattern_pb_oddeven()
{
    pbg_config(); // Asia/Seoul before date()
    $date = isset($_GET['date']) ? trim($_GET['date']) : date('Y-m-d');
    $mode = isset($_GET['mode']) ? trim($_GET['mode']) : 'latestLog';
    if ($mode === '') {
        $mode = 'latestLog';
    }
    $roundCnt = isset($_GET['roundCnt']) ? (int)$_GET['roundCnt'] : 300;
    $lang = isset($_GET['lang']) ? trim($_GET['lang']) : 'ko';
    if ($lang !== 'ko' && $lang !== 'zh' && $lang !== 'en') {
        $lang = 'ko';
    }
    list($gridRows, $gridCols) = pbg_pattern_grid_args();
    $html = pbg_build_powerball_odd_even_pattern_html($date, $mode, $roundCnt, $lang, $gridRows, $gridCols);
    pbg_json([
        'status' => 'success',
        'content' => $html,
        'meta' => [
            'date' => $date,
            'mode' => $mode,
            'roundCnt' => $roundCnt,
            'lang' => $lang,
            'type' => 'powerball_oddEven',
        ],
    ]);
}

/**
 * Powerball under/over pattern HTML (always-on under odd/even box).
 * Same day window as pattern_pb_oddeven.
 */
function api_pattern_pb_underover()
{
    pbg_config();
    $date = isset($_GET['date']) ? trim($_GET['date']) : date('Y-m-d');
    $mode = isset($_GET['mode']) ? trim($_GET['mode']) : 'latestLog';
    if ($mode === '') {
        $mode = 'latestLog';
    }
    $roundCnt = isset($_GET['roundCnt']) ? (int)$_GET['roundCnt'] : 300;
    $lang = isset($_GET['lang']) ? trim($_GET['lang']) : 'ko';
    if ($lang !== 'ko' && $lang !== 'zh' && $lang !== 'en') {
        $lang = 'ko';
    }
    list($gridRows, $gridCols) = pbg_pattern_grid_args();
    $html = pbg_build_powerball_under_over_pattern_html($date, $mode, $roundCnt, $lang, $gridRows, $gridCols);
    pbg_json([
        'status' => 'success',
        'content' => $html,
        'meta' => [
            'date' => $date,
            'mode' => $mode,
            'roundCnt' => $roundCnt,
            'lang' => $lang,
            'type' => 'powerball_underOver',
        ],
    ]);
}

/**
 * Number-sum odd/even pattern (일반볼 홀/짝).
 */
function api_pattern_sum_oddeven()
{
    pbg_config();
    $date = isset($_GET['date']) ? trim($_GET['date']) : date('Y-m-d');
    $mode = isset($_GET['mode']) ? trim($_GET['mode']) : 'latestLog';
    if ($mode === '') {
        $mode = 'latestLog';
    }
    $roundCnt = isset($_GET['roundCnt']) ? (int)$_GET['roundCnt'] : 300;
    $lang = isset($_GET['lang']) ? trim($_GET['lang']) : 'ko';
    if ($lang !== 'ko' && $lang !== 'zh' && $lang !== 'en') {
        $lang = 'ko';
    }
    list($gridRows, $gridCols) = pbg_pattern_grid_args();
    $html = pbg_build_number_sum_odd_even_pattern_html($date, $mode, $roundCnt, $lang, $gridRows, $gridCols);
    pbg_json([
        'status' => 'success',
        'content' => $html,
        'meta' => [
            'date' => $date,
            'mode' => $mode,
            'roundCnt' => $roundCnt,
            'lang' => $lang,
            'type' => 'number_oddEven',
        ],
    ]);
}

/**
 * Number-sum under/over pattern (일반볼 언더/오버, 기준 72.5).
 */
function api_pattern_sum_underover()
{
    pbg_config();
    $date = isset($_GET['date']) ? trim($_GET['date']) : date('Y-m-d');
    $mode = isset($_GET['mode']) ? trim($_GET['mode']) : 'latestLog';
    if ($mode === '') {
        $mode = 'latestLog';
    }
    $roundCnt = isset($_GET['roundCnt']) ? (int)$_GET['roundCnt'] : 300;
    $lang = isset($_GET['lang']) ? trim($_GET['lang']) : 'ko';
    if ($lang !== 'ko' && $lang !== 'zh' && $lang !== 'en') {
        $lang = 'ko';
    }
    list($gridRows, $gridCols) = pbg_pattern_grid_args();
    $html = pbg_build_number_sum_under_over_pattern_html($date, $mode, $roundCnt, $lang, $gridRows, $gridCols);
    pbg_json([
        'status' => 'success',
        'content' => $html,
        'meta' => [
            'date' => $date,
            'mode' => $mode,
            'roundCnt' => $roundCnt,
            'lang' => $lang,
            'type' => 'number_underOver',
        ],
    ]);
}

function api_bet()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $body = pbg_body();
    $mode = isset($body['mode']) ? (int)$body['mode'] : 0;
    $amount = isset($body['amount']) ? (float)$body['amount'] : 0;
    $clientRound = isset($body['round']) ? (int)$body['round'] : 0;
    $machineCode = isset($body['machine']) ? trim((string)$body['machine']) : (isset($auth['sess']['sess_machine_code']) ? $auth['sess']['sess_machine_code'] : '');

    if ($amount <= 0) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AMOUNT', 'message' => '请选择金额']);
    }

    $conf = pbg_get_conf();
    $meta = pbg_mode_meta($mode, $conf);
    if (!$meta) {
        pbg_json(['status' => 'fail', 'code' => 'INVALID_MODE', 'message' => '无效投注项目']);
    }
    if ($amount < (float)$conf['min_bet']) {
        pbg_json(['status' => 'fail', 'code' => 'MIN_BET', 'message' => '低于最小投注']);
    }
    if ($amount > (float)$conf['max_bet']) {
        pbg_json(['status' => 'fail', 'code' => 'MAX_BET', 'message' => '超过最大投注']);
    }

    $roundInfo = pbg_current_round_info();
    if (!$roundInfo['can_bet']) {
        pbg_json(['status' => 'fail', 'code' => 'CLOSED', 'message' => '当前期已封盘']);
    }
    if ($clientRound > 0 && $clientRound !== (int)$roundInfo['round']) {
        pbg_json(['status' => 'fail', 'code' => 'ROUND', 'message' => '期号已变更，请重试']);
    }

    $machineId = 0;
    if ($machineCode !== '') {
        $mc = pbg_get_machine($machineCode);
        if ($mc) {
            $machineId = (int)$mc['id'];
        }
    }

    $db = pbg_db();
    pbg_ensure_bet_point_columns();
    $db->begin_transaction();
    try {
        $fid = (int)$member['mb_fid'];
        $stmt = pbg_prepare($db, 'SELECT mb_money, mb_point, mb_emp_fid, mb_uid, mb_level, mb_game_pb_ratio FROM member WHERE mb_fid=? FOR UPDATE');
        $stmt->bind_param('i', $fid);
        $stmt->execute();
        $row = pbg_stmt_fetch_one($stmt);
        $stmt->close();
        if (!$row) {
            throw new RuntimeException('member lock failed');
        }
        $bal = (float)$row['mb_money'];
        $empFid = (int)$row['mb_emp_fid'];
        $mbUid = $row['mb_uid'];

        if ($bal < $amount) {
            $db->rollback();
            pbg_json(['status' => 'fail', 'code' => 'BALANCE', 'message' => '余额不足']);
        }

        $after = $bal - $amount;
        $upd = $db->prepare('UPDATE member SET mb_money=? WHERE mb_fid=?');
        $upd->bind_param('di', $after, $fid);
        $upd->execute();
        $upd->close();

        // Commission (수수료→포인트): only when rates > 0; otherwise identical to prior behavior
        $storeForPb = array_merge($member, $row);
        $pb = pbg_employee_pb_points($storeForPb, $amount);
        $emplPoint = (float)$pb['store_point'];
        $agenPoint = (float)$pb['agen_point'];
        if ($emplPoint > 0) {
            pbg_adjust_point($db, $fid, $emplPoint, $mbUid, $empFid, PBG_POINTCHANGE_BET);
        }
        if ($agenPoint > 0 && (int)$pb['agen_fid'] > 0) {
            pbg_adjust_point(
                $db,
                (int)$pb['agen_fid'],
                $agenPoint,
                (string)$pb['agen_uid'],
                (int)$pb['agen_emp_fid'],
                PBG_POINTCHANGE_BET
            );
        }
        $uplinePoint = (float)$pb['upline_point'];
        foreach ($pb['uplines'] as $up) {
            if ($up['point'] > 0) {
                pbg_adjust_point($db, $up['fid'], $up['point'], $up['uid'], $up['emp_fid'], PBG_POINTCHANGE_BET);
            }
        }

        $round = (int)$roundInfo['round'];
        $target = $meta['target'];
        $ratio = (float)$meta['ratio'];
        $winAmt = 0.0;
        $stateWait = 1;
        $emptyResult = '';
        $mcode = $machineCode !== '' ? $machineCode : $mbUid;

        $ins = $db->prepare('INSERT INTO bets (mb_fid, mb_uid, emp_fid, machine_id, machine_code, round, mode, target, ratio, amount, win_amount, state, result, before_money, after_money, empl_point, agen_point, upline_point) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        $ins->bind_param(
            'isiisiisdddisddddd',
            $fid,
            $mbUid,
            $empFid,
            $machineId,
            $mcode,
            $round,
            $mode,
            $target,
            $ratio,
            $amount,
            $winAmt,
            $stateWait,
            $emptyResult,
            $bal,
            $after,
            $emplPoint,
            $agenPoint,
            $uplinePoint
        );
        if (!$ins->execute()) {
            throw new RuntimeException($ins->error);
        }
        $betId = (int)$ins->insert_id;
        $ins->close();

        foreach ($pb['uplines'] as $up) {
            if ($up['point'] <= 0) {
                continue;
            }
            $sh = $db->prepare('INSERT INTO point_share (bet_id, round, mb_fid, child_fid, from_fid, amount, created_at) VALUES (?,?,?,?,?,?,NOW())');
            $sh->bind_param('iiiiid', $betId, $round, $up['fid'], $up['child_fid'], $fid, $up['point']);
            $sh->execute();
            $sh->close();
        }

        pbg_money_log($machineId, $betId, PBG_MONEYCHANGE_BET, -$amount, $bal, $after, 'bet', $fid, $mbUid);
        $db->commit();

        pbg_settle_pending();

        $fresh = pbg_get_member_by_fid($fid);
        pbg_json([
            'status' => 'success',
            'data' => [
                'bet_id' => $betId,
                'balance' => (float)$fresh['mb_money'],
                'point' => (float)$fresh['mb_point'],
                'round' => $round,
                'round_total' => pbg_round_bet_total($fid, $round),
                'label' => pbg_mode_label_cn($mode),
            ],
        ]);
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}

function api_cancel()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $body = pbg_body();
    // bet_id: cancel one slip, only while its round is still open for betting
    $betId = isset($body['bet_id']) ? (int)$body['bet_id'] : 0;
    $openRound = 0;
    if ($betId > 0) {
        $roundInfo = pbg_current_round_info();
        if (!$roundInfo['can_bet']) {
            pbg_json(['status' => 'fail', 'code' => 'CLOSED', 'message' => '当前期已封盘']);
        }
        $openRound = (int)$roundInfo['round'];
    }

    pbg_settle_pending();

    $db = pbg_db();
    pbg_ensure_bet_point_columns();
    $drawDb = pbg_db('draw_db');
    $db->begin_transaction();
    try {
        $fid = (int)$member['mb_fid'];
        $mbUid = $member['mb_uid'];
        $empFid = (int)$member['mb_emp_fid'];
        if ($betId > 0) {
            $stmt = pbg_prepare($db, 'SELECT * FROM bets WHERE mb_fid=? AND state=1 AND id=? AND round=?');
            $stmt->bind_param('iii', $fid, $betId, $openRound);
        } else {
            $stmt = pbg_prepare($db, 'SELECT * FROM bets WHERE mb_fid=? AND state=1 ORDER BY id DESC');
            $stmt->bind_param('i', $fid);
        }
        $stmt->execute();
        $pending = pbg_stmt_fetch_all($stmt);
        $stmt->close();
        $bets = [];
        foreach ($pending as $r) {
            $rnd = (int)$r['round'];
            $chk = $drawDb->prepare('SELECT round FROM draw_results WHERE round=? LIMIT 1');
            if (!($chk instanceof mysqli_stmt)) {
                continue;
            }
            $chk->bind_param('i', $rnd);
            $chk->execute();
            $hasDraw = (bool)pbg_stmt_fetch_one($chk);
            $chk->close();
            if (!$hasDraw) {
                $bets[] = $r;
            }
        }

        if (!$bets) {
            $db->rollback();
            pbg_json(['status' => 'fail', 'code' => 'NO_CANCEL', 'message' => '没有可取消的投注']);
        }

        $lock = pbg_prepare($db, 'SELECT mb_money FROM member WHERE mb_fid=? FOR UPDATE');
        $lock->bind_param('i', $fid);
        $lock->execute();
        $lockRow = pbg_stmt_fetch_one($lock);
        $lock->close();
        if (!$lockRow) {
            throw new RuntimeException('member lock failed');
        }
        $bal = (float)$lockRow['mb_money'];

        $refunded = 0;
        $reclaimStore = 0.0;
        $reclaimAgenByFid = [];
        $reclaimUplineByFid = [];
        foreach ($bets as $bet) {
            $amt = (float)$bet['amount'];
            $before = $bal;
            $bal += $amt;
            $bid = (int)$bet['id'];
            $emplPt = isset($bet['empl_point']) ? (float)$bet['empl_point'] : 0.0;
            $agenPt = isset($bet['agen_point']) ? (float)$bet['agen_point'] : 0.0;
            $reclaimStore += $emplPt;
            $agenFid = (int)$bet['emp_fid'];
            if ($agenPt > 0 && $agenFid > 0) {
                if (!isset($reclaimAgenByFid[$agenFid])) {
                    $reclaimAgenByFid[$agenFid] = 0.0;
                }
                $reclaimAgenByFid[$agenFid] += $agenPt;
            }
            $shSel = $db->prepare('SELECT mb_fid, amount FROM point_share WHERE bet_id=?');
            $shSel->bind_param('i', $bid);
            $shSel->execute();
            foreach (pbg_stmt_fetch_all($shSel) as $sh) {
                $upFid = (int)$sh['mb_fid'];
                if (!isset($reclaimUplineByFid[$upFid])) {
                    $reclaimUplineByFid[$upFid] = 0.0;
                }
                $reclaimUplineByFid[$upFid] += (float)$sh['amount'];
            }
            $shSel->close();
            $shDel = $db->prepare('DELETE FROM point_share WHERE bet_id=?');
            $shDel->bind_param('i', $bid);
            $shDel->execute();
            $shDel->close();
            $updBet = $db->prepare('UPDATE bets SET state=4, empl_point=0, agen_point=0, upline_point=0, settled_at=NOW() WHERE id=? AND state=1');
            $updBet->bind_param('i', $bid);
            $updBet->execute();
            $updBet->close();
            pbg_money_log((int)$bet['machine_id'], $bid, PBG_MONEYCHANGE_CANCEL, $amt, $before, $bal, 'cancel', $fid, $mbUid);
            $refunded += $amt;
        }

        $upd = $db->prepare('UPDATE member SET mb_money=? WHERE mb_fid=?');
        $upd->bind_param('di', $bal, $fid);
        $upd->execute();
        $upd->close();

        if ($reclaimStore > 0) {
            pbg_adjust_point($db, $fid, 0 - $reclaimStore, $mbUid, $empFid, PBG_POINTCHANGE_CANCEL);
        }
        foreach ($reclaimAgenByFid as $agenFid => $agenPts) {
            if ($agenPts <= 0) {
                continue;
            }
            $agen = pbg_get_member_by_fid((int)$agenFid);
            if (!$agen) {
                continue;
            }
            pbg_adjust_point(
                $db,
                (int)$agenFid,
                0 - $agenPts,
                (string)$agen['mb_uid'],
                (int)$agen['mb_emp_fid'],
                PBG_POINTCHANGE_CANCEL
            );
        }
        foreach ($reclaimUplineByFid as $upFid => $upPts) {
            if ($upPts <= 0) {
                continue;
            }
            $up = pbg_get_member_by_fid((int)$upFid);
            if (!$up) {
                continue;
            }
            pbg_adjust_point($db, (int)$upFid, 0 - $upPts, (string)$up['mb_uid'], (int)$up['mb_emp_fid'], PBG_POINTCHANGE_CANCEL);
        }

        $db->commit();

        $fresh = pbg_get_member_by_fid($fid);
        pbg_json([
            'status' => 'success',
            'data' => [
                'cancelled' => count($bets),
                'refunded' => $refunded,
                'balance' => $bal,
                'point' => $fresh ? (float)$fresh['mb_point'] : 0.0,
            ],
        ]);
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}

/** F1: 포인트 → 게임머니 (money_history type 10). body.amount 있으면 일부, 없으면 전액. 소수 2자리(최소 0.01). */
function api_point_convert()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $body = pbg_body();
    $reqAmount = isset($body['amount']) ? (float)$body['amount'] : 0;

    $db = pbg_db();
    $db->begin_transaction();
    try {
        $fid = (int)$member['mb_fid'];
        $stmt = pbg_prepare($db, 'SELECT mb_money, mb_point, mb_emp_fid, mb_uid FROM member WHERE mb_fid=? FOR UPDATE');
        $stmt->bind_param('i', $fid);
        $stmt->execute();
        $row = pbg_stmt_fetch_one($stmt);
        $stmt->close();
        if (!$row) {
            throw new RuntimeException('member lock failed');
        }
        // Columns are DECIMAL(14,2): do the arithmetic in integer cents so float noise can never
        // push the unsigned mb_point below zero or leave a 0.0000001 remainder.
        $haveC = (int)round(((float)$row['mb_point']) * 100);
        if ($haveC <= 0) {
            $db->rollback();
            pbg_json(['status' => 'fail', 'code' => 'NO_POINT', 'message' => '전환할 포인트가 없습니다']);
        }
        // amount omitted or <=0 → convert all (legacy)
        $convC = ($reqAmount > 0) ? (int)round($reqAmount * 100) : $haveC;
        if ($convC < 1) {
            $db->rollback();
            pbg_json(['status' => 'fail', 'code' => 'NO_AMOUNT', 'message' => '금액을 입력하세요']);
        }
        if ($convC > $haveC) {
            $db->rollback();
            pbg_json(['status' => 'fail', 'code' => 'BALANCE', 'message' => '포인트가 부족합니다']);
        }
        $balC = (int)round(((float)$row['mb_money']) * 100);
        $convert = $convC / 100;
        $bal = $balC / 100;
        $afterMoney = ($balC + $convC) / 100;
        $afterPoint = ($haveC - $convC) / 100;
        $upd = $db->prepare('UPDATE member SET mb_money=?, mb_point=? WHERE mb_fid=?');
        $upd->bind_param('ddi', $afterMoney, $afterPoint, $fid);
        $upd->execute();
        $upd->close();

        $empFid = (int)$row['mb_emp_fid'];
        $mbUid = (string)$row['mb_uid'];
        $type = 10; // POINTCHANGE_EXCHANGE
        $h = $db->prepare(
            'INSERT INTO money_history (money_mb_fid, money_mb_uid, money_mb_emp_fid, money_amount, money_before, money_after, money_change_type, money_update_time) VALUES (?,?,?,?,?,?,?,NOW())'
        );
        $h->bind_param('isidddi', $fid, $mbUid, $empFid, $convert, $bal, $afterMoney, $type);
        $h->execute();
        $h->close();

        $db->commit();
        pbg_json([
            'status' => 'success',
            'data' => [
                'balance' => $afterMoney,
                'point' => $afterPoint,
                'converted' => $convert,
            ],
        ]);
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}

/** Point→money conversion history (money_change_type=10). */
function api_point_convert_list()
{
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
    $db = pbg_db();
    $fid = (int)$member['mb_fid'];
    $type = 10;
    $stmt = pbg_prepare(
        $db,
        'SELECT money_fid, money_amount, money_update_time
         FROM money_history
         WHERE money_mb_fid=? AND money_change_type=?
         ORDER BY money_fid DESC
         LIMIT ' . $limit
    );
    $stmt->bind_param('ii', $fid, $type);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $rows = [];
    foreach ($raw as $r) {
        $rows[] = [
            'id' => (int)$r['money_fid'],
            'amount' => abs((float)$r['money_amount']),
            'processed_at' => $r['money_update_time'],
        ];
    }
    pbg_json(['status' => 'success', 'data' => $rows]);
}

/** Mobile store → parent agency charge request (member_charge wait). */
function api_charge_request()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $body = pbg_body();
    $amount = isset($body['amount']) ? (float)$body['amount'] : 0;
    $name = isset($body['name']) ? trim((string)$body['name']) : '';
    if ($amount < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AMOUNT', 'message' => '금액을 입력하세요']);
    }
    if ($name === '') {
        $name = (string)$member['mb_uid'];
    }
    $empFid = (int)$member['mb_emp_fid'];
    if ($empFid < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AGENCY', 'message' => '상위 총판이 없습니다']);
    }
    $agency = pbg_get_member_by_fid($empFid);
    if (!$agency || (int)$agency['mb_level'] !== 8) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AGENCY', 'message' => '상위 총판이 없습니다']);
    }

    $db = pbg_db();
    $uid = (string)$member['mb_uid'];
    $wait = pbg_prepare(
        $db,
        "SELECT charge_fid FROM member_charge
         WHERE charge_client_delete=0 AND charge_type=0 AND charge_action_state=0 AND charge_mb_uid=?
         LIMIT 1"
    );
    $wait->bind_param('s', $uid);
    $wait->execute();
    $pending = pbg_stmt_fetch_one($wait);
    $wait->close();
    if ($pending) {
        pbg_json(['status' => 'fail', 'code' => 'CHARGE_PENDING', 'message' => '대기 중인 충전신청이 있습니다']);
    }

    $before = (float)$member['mb_money'];
    $ins = $db->prepare(
        'INSERT INTO member_charge
         (charge_emp_fid, charge_mb_uid, charge_mb_name, charge_type, charge_money,
          charge_time_require, charge_action_state, charge_money_before, charge_state_delete, charge_client_delete)
         VALUES (?,?,?,0,?,NOW(),0,?,0,0)'
    );
    $ins->bind_param('issdd', $empFid, $uid, $name, $amount, $before);
    if (!$ins->execute()) {
        $ins->close();
        pbg_json(['status' => 'fail', 'code' => 'DB', 'message' => '충전신청 실패']);
    }
    $id = (int)$ins->insert_id;
    $ins->close();

    pbg_json([
        'status' => 'success',
        'data' => [
            'id' => $id,
            'amount' => $amount,
            'state' => 0,
        ],
    ]);
}

function api_charge_list()
{
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
    $db = pbg_db();
    $uid = (string)$member['mb_uid'];
    // Inline LIMIT — some mysqli builds mishandle bound LIMIT params
    $stmt = pbg_prepare(
        $db,
        'SELECT charge_fid, charge_money, charge_mb_name, charge_action_state,
                charge_time_require, charge_time_process, charge_money_before, charge_money_after
         FROM member_charge
         WHERE charge_client_delete=0 AND charge_mb_uid=?
         ORDER BY charge_fid DESC
         LIMIT ' . $limit
    );
    $stmt->bind_param('s', $uid);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $rows = [];
    foreach ($raw as $r) {
        $st = (int)$r['charge_action_state'];
        $rows[] = [
            'id' => (int)$r['charge_fid'],
            'amount' => (float)$r['charge_money'],
            'name' => (string)$r['charge_mb_name'],
            'state' => $st,
            'requested_at' => $r['charge_time_require'],
            'processed_at' => $r['charge_time_process'],
        ];
    }
    pbg_json(['status' => 'success', 'data' => $rows]);
}

/** First-charge bank account inquiry → memo to parent agency. */
function api_account_request()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $empFid = (int)$member['mb_emp_fid'];
    if ($empFid < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AGENCY', 'message' => '상위 총판이 없습니다']);
    }
    $agency = pbg_get_member_by_fid($empFid);
    if (!$agency || (int)$agency['mb_level'] !== 8) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AGENCY', 'message' => '상위 총판이 없습니다']);
    }

    pbg_ensure_board_notice();
    $db = pbg_db();
    $sendUid = (string)$member['mb_uid'];
    $recvUid = (string)$agency['mb_uid'];
    $title = '충전계좌요청';
    $content = '매장 ' . $sendUid . ' 에서 충전계좌를 요청했습니다.';
    $type = 1; // NOTICE_TYPE_QNA

    // Avoid flooding: one unanswered account-request inquiry per store
    $dup = pbg_prepare(
        $db,
        "SELECT notice_fid FROM board_notice
         WHERE notice_type=? AND notice_send_uid=? AND notice_recv_uid=?
           AND notice_recv_delete=0 AND notice_answer_state=0 AND notice_title=?
         LIMIT 1"
    );
    $dup->bind_param('isss', $type, $sendUid, $recvUid, $title);
    $dup->execute();
    $exists = pbg_stmt_fetch_one($dup);
    $dup->close();
    if ($exists) {
        pbg_json([
            'status' => 'success',
            'data' => ['id' => (int)$exists['notice_fid'], 'dup' => true],
        ]);
    }

    $ins = $db->prepare(
        'INSERT INTO board_notice
         (notice_type, notice_title, notice_content, notice_send_uid, notice_recv_uid, notice_create_time,
          notice_send_read, notice_recv_read, notice_send_delete, notice_recv_delete, notice_answer_state)
         VALUES (?,?,?,?,?,NOW(),0,0,0,0,0)'
    );
    $ins->bind_param('issss', $type, $title, $content, $sendUid, $recvUid);
    if (!$ins->execute()) {
        $ins->close();
        pbg_json(['status' => 'fail', 'code' => 'DB', 'message' => '계좌요청 실패']);
    }
    $id = (int)$ins->insert_id;
    $ins->close();
    pbg_json(['status' => 'success', 'data' => ['id' => $id, 'dup' => false]]);
}

/** 1:1 inbox for the logged-in store: received memos + answered inquiries it sent. */
function api_memo_list()
{
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    pbg_ensure_board_notice();
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 50;
    $db = pbg_db();
    $uid = (string)$member['mb_uid'];
    $typeMsg = 2;
    $typeQna = 1;
    $stmt = pbg_prepare(
        $db,
        'SELECT * FROM (
            (SELECT notice_fid, notice_title, notice_content AS body, notice_send_uid AS from_uid,
                    notice_create_time, notice_recv_read AS is_read
             FROM board_notice
             WHERE notice_type=? AND notice_recv_uid=? AND notice_recv_delete=0
             ORDER BY notice_fid DESC
             LIMIT ' . $limit . ')
            UNION ALL
            (SELECT notice_fid, notice_title, notice_answer AS body, notice_recv_uid AS from_uid,
                    notice_create_time, notice_send_read AS is_read
             FROM board_notice
             WHERE notice_type=? AND notice_send_uid=? AND notice_send_delete=0
               AND notice_answer_state=1
             ORDER BY notice_fid DESC
             LIMIT ' . $limit . ')
         ) t
         ORDER BY notice_fid DESC
         LIMIT ' . $limit
    );
    $stmt->bind_param('isis', $typeMsg, $uid, $typeQna, $uid);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $rows = [];
    foreach ($raw as $r) {
        $rows[] = [
            'id' => (int)$r['notice_fid'],
            'from' => (string)$r['from_uid'],
            'title' => (string)$r['notice_title'],
            'content' => (string)($r['body'] ?? ''),
            'created_at' => $r['notice_create_time'],
            'read' => ((int)$r['is_read'] === 1),
        ];
    }
    pbg_json(['status' => 'success', 'data' => $rows]);
}

/** Soft-delete a received memo (store inbox). */
function api_memo_delete()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $body = pbg_body();
    $id = isset($body['id']) ? (int)$body['id'] : 0;
    if ($id < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NO_ID', 'message' => '삭제할 쪽지가 없습니다']);
    }
    pbg_ensure_board_notice();
    $db = pbg_db();
    $uid = (string)$member['mb_uid'];
    $type = 2;
    $stmt = pbg_prepare(
        $db,
        'UPDATE board_notice SET notice_recv_delete=1, notice_recv_read=1
         WHERE notice_fid=? AND notice_type=? AND notice_recv_uid=? AND notice_recv_delete=0'
    );
    $stmt->bind_param('iis', $id, $type, $uid);
    $stmt->execute();
    $n = $stmt->affected_rows;
    $stmt->close();
    if ($n < 1) {
        // Answered inquiry shown in the inbox: hide it on the sender (store) side only
        $typeQna = 1;
        $stmt = pbg_prepare(
            $db,
            'UPDATE board_notice SET notice_send_delete=1, notice_send_read=1
             WHERE notice_fid=? AND notice_type=? AND notice_send_uid=? AND notice_send_delete=0
               AND notice_answer_state=1'
        );
        $stmt->bind_param('iis', $id, $typeQna, $uid);
        $stmt->execute();
        $n = $stmt->affected_rows;
        $stmt->close();
    }
    if ($n < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NOT_FOUND', 'message' => '쪽지를 찾을 수 없습니다']);
    }
    pbg_json(['status' => 'success', 'data' => ['id' => $id]]);
}

/** Notices posted by the store's parent agency (read-only for stores). */
function api_notice_list()
{
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 50;

    $empFid = (int)$member['mb_emp_fid'];
    $agency = $empFid > 0 ? pbg_get_member_by_fid($empFid) : null;
    if (!$agency || (int)$agency['mb_level'] !== 8) {
        pbg_json(['status' => 'success', 'data' => []]);
    }

    pbg_ensure_board_notice();
    $db = pbg_db();
    $agencyUid = (string)$agency['mb_uid'];
    $type = 3; // NOTICE_TYPE_NOTICE
    $stmt = pbg_prepare(
        $db,
        'SELECT notice_fid, notice_title, notice_content, notice_create_time
         FROM board_notice
         WHERE notice_type=? AND notice_send_uid=? AND notice_send_delete=0
         ORDER BY notice_fid DESC
         LIMIT ' . $limit
    );
    $stmt->bind_param('is', $type, $agencyUid);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();

    $rows = [];
    foreach ($raw as $r) {
        $rows[] = [
            'id' => (int)$r['notice_fid'],
            'title' => (string)$r['notice_title'],
            'content' => (string)$r['notice_content'],
            'created_at' => $r['notice_create_time'],
        ];
    }
    pbg_json(['status' => 'success', 'data' => $rows]);
}

/**
 * Mobile store → parent agency exchange request (member_exchange wait).
 * Money moves only when agency confirms (exchangeproc_permit).
 */
function api_exchange_request()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        pbg_json(['status' => 'fail', 'message' => 'POST required'], 405);
    }
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $body = pbg_body();
    $amount = isset($body['amount']) ? (float)$body['amount'] : 0;
    if ($amount < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AMOUNT', 'message' => '금액을 입력하세요']);
    }
    $balance = (float)$member['mb_money'];
    if ($balance < $amount) {
        pbg_json(['status' => 'fail', 'code' => 'BALANCE', 'message' => '잔액이 부족합니다']);
    }
    $empFid = (int)$member['mb_emp_fid'];
    if ($empFid < 1) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AGENCY', 'message' => '상위 총판이 없습니다']);
    }
    $agency = pbg_get_member_by_fid($empFid);
    if (!$agency || (int)$agency['mb_level'] !== 8) {
        pbg_json(['status' => 'fail', 'code' => 'NO_AGENCY', 'message' => '상위 총판이 없습니다']);
    }

    $db = pbg_db();
    $uid = (string)$member['mb_uid'];
    $wait = pbg_prepare(
        $db,
        "SELECT exchange_fid FROM member_exchange
         WHERE exchange_client_delete=0 AND exchange_type=0 AND exchange_action_state=0 AND exchange_mb_uid=?
         LIMIT 1"
    );
    $wait->bind_param('s', $uid);
    $wait->execute();
    $pending = pbg_stmt_fetch_one($wait);
    $wait->close();
    if ($pending) {
        pbg_json(['status' => 'fail', 'code' => 'EXCHANGE_PENDING', 'message' => '대기 중인 환전신청이 있습니다']);
    }

    $ins = $db->prepare(
        'INSERT INTO member_exchange
         (exchange_emp_fid, exchange_mb_uid, exchange_type, exchange_money,
          exchange_time_require, exchange_action_state, exchange_money_before, exchange_money_after,
          exchange_bank_name, exchange_bank_owner, exchange_bank_number,
          exchange_state_delete, exchange_client_delete)
         VALUES (?,?,0,?,NOW(),0,?,0,\'\',\'\',\'\',0,0)'
    );
    $ins->bind_param('isdd', $empFid, $uid, $amount, $balance);
    if (!$ins->execute()) {
        $ins->close();
        pbg_json(['status' => 'fail', 'code' => 'DB', 'message' => '환전신청 실패']);
    }
    $id = (int)$ins->insert_id;
    $ins->close();

    pbg_json([
        'status' => 'success',
        'data' => [
            'id' => $id,
            'amount' => $amount,
            'state' => 0,
        ],
    ]);
}

function api_exchange_list()
{
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    $limit = isset($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
    $db = pbg_db();
    $uid = (string)$member['mb_uid'];
    $stmt = pbg_prepare(
        $db,
        'SELECT exchange_fid, exchange_money, exchange_action_state,
                exchange_time_require, exchange_time_process, exchange_money_before, exchange_money_after
         FROM member_exchange
         WHERE exchange_client_delete=0 AND exchange_mb_uid=?
         ORDER BY exchange_fid DESC
         LIMIT ' . $limit
    );
    $stmt->bind_param('s', $uid);
    $stmt->execute();
    $raw = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $rows = [];
    foreach ($raw as $r) {
        $st = (int)$r['exchange_action_state'];
        $rows[] = [
            'id' => (int)$r['exchange_fid'],
            'amount' => (float)$r['exchange_money'],
            'state' => $st,
            'requested_at' => $r['exchange_time_require'],
            'processed_at' => $r['exchange_time_process'],
        ];
    }
    pbg_json(['status' => 'success', 'data' => $rows]);
}

/**
 * 하부관리: my direct sub-stores with their own bets in the period and the points that reached me
 * through each of them (deeper sub-stores' points are added to the direct sub-store they hang under).
 * GET from, to (YYYY-MM-DD, default today), uid (optional exact/partial id filter).
 */
function api_downline()
{
    $auth = pbg_auth_member(true);
    $member = $auth['member'];
    pbg_ensure_downline_schema();
    $fid = (int)$member['mb_fid'];

    $today = date('Y-m-d');
    $from = isset($_GET['from']) ? trim((string)$_GET['from']) : '';
    $to = isset($_GET['to']) ? trim((string)$_GET['to']) : '';
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
        $from = $today;
    }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
        $to = $today;
    }
    if ($from > $to) {
        $tmp = $from;
        $from = $to;
        $to = $tmp;
    }
    $fromTs = $from . ' 00:00:00';
    $toTs = $to . ' 23:59:59';
    $search = isset($_GET['uid']) ? trim((string)$_GET['uid']) : '';

    $db = pbg_db();
    $sql = 'SELECT mb_fid, mb_uid, mb_nickname, mb_money, mb_point, mb_game_pb_ratio
            FROM member
            WHERE mb_parent_fid=? AND mb_level=7 AND mb_state_delete=0';
    if ($search !== '') {
        $sql .= ' AND mb_uid LIKE ?';
    }
    $sql .= ' ORDER BY mb_uid';
    $stmt = pbg_prepare($db, $sql);
    if ($search !== '') {
        $like = '%' . $search . '%';
        $stmt->bind_param('is', $fid, $like);
    } else {
        $stmt->bind_param('i', $fid);
    }
    $stmt->execute();
    $subs = pbg_stmt_fetch_all($stmt);
    $stmt->close();

    $betStmt = pbg_prepare(
        $db,
        'SELECT COALESCE(SUM(amount),0) AS bet_sum,
                COALESCE(SUM(CASE WHEN state=3 THEN win_amount ELSE 0 END),0) AS win_sum
         FROM bets
         WHERE mb_fid=? AND state IN (1,2,3) AND created_at BETWEEN ? AND ?'
    );
    $shareStmt = pbg_prepare(
        $db,
        'SELECT COALESCE(SUM(amount),0) AS pt FROM point_share
         WHERE mb_fid=? AND child_fid=? AND created_at BETWEEN ? AND ?'
    );
    $rows = [];
    foreach ($subs as $s) {
        $sf = (int)$s['mb_fid'];
        $betStmt->bind_param('iss', $sf, $fromTs, $toTs);
        $betStmt->execute();
        $b = pbg_stmt_fetch_one($betStmt);
        $shareStmt->bind_param('iiss', $fid, $sf, $fromTs, $toTs);
        $shareStmt->execute();
        $p = pbg_stmt_fetch_one($shareStmt);
        $bet = $b ? (float)$b['bet_sum'] : 0.0;
        $win = $b ? (float)$b['win_sum'] : 0.0;
        $rows[] = [
            'uid' => $s['mb_uid'],
            'name' => $s['mb_nickname'],
            'money' => (float)$s['mb_money'],
            'point' => (float)$s['mb_point'],
            'rate' => (float)$s['mb_game_pb_ratio'],
            'bet' => $bet,
            'win' => $win,
            'profit' => round($bet - $win, 2),
            'earned' => $p ? (float)$p['pt'] : 0.0,
        ];
    }
    $betStmt->close();
    $shareStmt->close();

    $tot = pbg_prepare(
        $db,
        'SELECT COALESCE(SUM(amount),0) AS pt FROM point_share WHERE mb_fid=? AND created_at BETWEEN ? AND ?'
    );
    $tot->bind_param('iss', $fid, $fromTs, $toTs);
    $tot->execute();
    $t = pbg_stmt_fetch_one($tot);
    $tot->close();

    pbg_json([
        'status' => 'success',
        'data' => [
            'from' => $from,
            'to' => $to,
            'my_rate' => (float)$member['mb_game_pb_ratio'],
            'my_point' => (float)$member['mb_point'],
            'earned_total' => $t ? (float)$t['pt'] : 0.0,
            'rows' => $rows,
        ],
    ]);
}

function api_settle()
{
    $n = pbg_settle_pending();
    pbg_json(['status' => 'success', 'data' => ['settled' => $n]]);
}

/**
 * Pull current/next draw from local powerball HTTP, then settle waits.
 * ?force=1 — ignore 5-min window (manual/debug)
 */
function api_fetch_draw()
{
    $force = isset($_GET['force']) && ($_GET['force'] === '1' || $_GET['force'] === 'true');
    $result = pbg_fetch_powerball_draw($force);
    $settled = 0;
    if (!empty($result['ok']) && !empty($result['fetched'])) {
        $settled = pbg_settle_pending();
    } elseif (!empty($result['ok'])) {
        // outside window: still try settle in case DB already has rows
        $settled = pbg_settle_pending();
    }

    if (empty($result['ok'])) {
        pbg_json([
            'status' => 'fail',
            'message' => $result['error'] ?: 'fetch failed',
            'data' => [
                'http_code' => $result['http_code'],
                'settled' => $settled,
            ],
        ], 502);
    }

    pbg_json([
        'status' => 'success',
        'data' => [
            'fetched' => !empty($result['fetched']),
            'skipped' => isset($result['skipped']) ? $result['skipped'] : '',
            'draw' => $result['draw'],
            'last_round' => isset($result['last_round']) ? $result['last_round'] : null,
            'settled' => $settled,
            'round_info' => pbg_current_round_info(),
        ],
    ]);
}

/**
 * Settle all wait bets whose draw_results row exists.
 */
function pbg_settle_pending()
{
    $db = pbg_db();
    $drawDb = pbg_db('draw_db');
    $roundRows = pbg_query_fetch_all($db, 'SELECT DISTINCT round FROM bets WHERE state=1 ORDER BY round ASC');
    $settled = 0;
    foreach ($roundRows as $rr) {
        $round = (int)$rr['round'];
        $stmt = $drawDb->prepare('SELECT * FROM draw_results WHERE round=? LIMIT 1');
        if (!($stmt instanceof mysqli_stmt)) {
            continue;
        }
        $stmt->bind_param('i', $round);
        if (!$stmt->execute()) {
            $stmt->close();
            continue;
        }
        $draw = pbg_stmt_fetch_one($stmt);
        $stmt->close();
        if (!$draw) {
            continue;
        }
        $cls = pbg_classify_draw($draw['powerball'], $draw['ball_sum']);
        $settled += pbg_settle_round($round, $cls);
    }
    return $settled;
}

function pbg_settle_round($round, $cls)
{
    $db = pbg_db();
    $stmt = $db->prepare('SELECT * FROM bets WHERE round=? AND state=1');
    if (!($stmt instanceof mysqli_stmt)) {
        return 0;
    }
    $stmt->bind_param('i', $round);
    if (!$stmt->execute()) {
        $stmt->close();
        return 0;
    }
    $bets = pbg_stmt_fetch_all($stmt);
    $stmt->close();
    $count = 0;
    foreach ($bets as $bet) {
        $db->begin_transaction();
        try {
            $bid = (int)$bet['id'];
            $chk = pbg_prepare($db, 'SELECT * FROM bets WHERE id=? AND state=1 FOR UPDATE');
            $chk->bind_param('i', $bid);
            $chk->execute();
            $row = pbg_stmt_fetch_one($chk);
            $chk->close();
            if (!$row) {
                $db->rollback();
                continue;
            }

            $win = pbg_is_win($row['mode'], $row['target'], $cls);
            $resultStr = $cls['result_1'] . $cls['result_2'] . $cls['result_3'] . $cls['result_4'];
            if ($win) {
                $winMoney = (int)((float)$row['amount'] * (float)$row['ratio']);
                $state = 3;
            } else {
                $winMoney = 0;
                $state = 2;
            }

            $upd = pbg_prepare($db, 'UPDATE bets SET state=?, win_amount=?, result=?, settled_at=NOW() WHERE id=?');
            $upd->bind_param('idsi', $state, $winMoney, $resultStr, $bid);
            $upd->execute();
            $upd->close();

            if ($win && $winMoney > 0) {
                $mbFid = (int)$row['mb_fid'];
                $mbUid = (string)$row['mb_uid'];
                if ($mbFid > 0) {
                    $lock = pbg_prepare($db, 'SELECT mb_money FROM member WHERE mb_fid=? FOR UPDATE');
                    $lock->bind_param('i', $mbFid);
                    $lock->execute();
                    $lockRow = pbg_stmt_fetch_one($lock);
                    $lock->close();
                    if (!$lockRow) {
                        throw new RuntimeException('member lock failed');
                    }
                    $bal = (float)$lockRow['mb_money'];
                    $after = $bal + $winMoney;
                    $um = pbg_prepare($db, 'UPDATE member SET mb_money=? WHERE mb_fid=?');
                    $um->bind_param('di', $after, $mbFid);
                    $um->execute();
                    $um->close();
                    pbg_money_log((int)$row['machine_id'], $bid, PBG_MONEYCHANGE_WIN, $winMoney, $bal, $after, 'win', $mbFid, $mbUid);
                } else {
                    $mid = (int)$row['machine_id'];
                    $lock = pbg_prepare($db, 'SELECT balance FROM machines WHERE id=? FOR UPDATE');
                    $lock->bind_param('i', $mid);
                    $lock->execute();
                    $lockRow = pbg_stmt_fetch_one($lock);
                    $lock->close();
                    if (!$lockRow) {
                        throw new RuntimeException('machine lock failed');
                    }
                    $bal = (float)$lockRow['balance'];
                    $after = $bal + $winMoney;
                    $um = pbg_prepare($db, 'UPDATE machines SET balance=? WHERE id=?');
                    $um->bind_param('di', $after, $mid);
                    $um->execute();
                    $um->close();
                    pbg_money_log($mid, $bid, PBG_MONEYCHANGE_WIN, $winMoney, $bal, $after, 'win');
                }
            }

            $db->commit();
            $count++;
        } catch (Throwable $e) {
            $db->rollback();
        }
    }
    return $count;
}
