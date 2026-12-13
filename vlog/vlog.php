<?php
// 接入 Slexion Account 系统（session + current_user）
require_once __DIR__ . '/../account/config.php';

$isLogin = isset($_SESSION['user']);
$username = $isLogin ? $_SESSION['user']['username'] : '';
$host = "localhost";
$dbname = "slex_vlog";
$user = "slex_vlog";
$pass = "114514";
// ===== 管理员判定（服务端白名单，客户端无法伪造） =====
// 安全修复：旧版本用客户端 cookie `slexion_user` 匹配 '#Slexion$ZH' 判定管理员，
// 而该 cookie 从未由服务端下发，任何人都能自行伪造从而删任意 VLOG / 任意评论。
// 现改为服务端按 Slexion Account 用户 ID 白名单判定。
define('VLOG_ADMIN_IDS', [1]);        // 1 = SLEXADMIN（唯一管理员）
$ADMIN_PASSWORD = "Slexion1145DEL"; // 已废弃：不再参与任何权限判定

// 当前登录的 Slexion Account 用户
$acctUser = current_user();
$isAcctLoggedIn = $acctUser !== null;

// 管理员判定：仅白名单内的账号（服务端判定，cookie/session 均无法伪造）
$isAdmin = false;
if ($isAcctLoggedIn) {
    $uid = (int)($acctUser['id'] ?? 0);
    if ($uid > 0 && in_array($uid, VLOG_ADMIN_IDS, true)) {
        $isAdmin = true;
    }
}
// 清除旧版遗留的、可由客户端伪造的 admin 会话标记
if (isset($_SESSION['admin'])) { unset($_SESSION['admin']); }

// 数据库连接（表情支持）
try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8mb4", $user, $pass);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (Exception $e) {
    die("数据库连接失败");
}

// ===== 建表（vlogs + vlog_comments 评论表） =====
$pdo->exec("CREATE TABLE IF NOT EXISTS vlogs (id INT AUTO_INCREMENT PRIMARY KEY, content MEDIUMTEXT NOT NULL, ip VARCHAR(45) DEFAULT '', user_id INT DEFAULT 0, username VARCHAR(50) DEFAULT '', create_time DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
$pdo->exec("ALTER TABLE vlogs MODIFY content MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec("ALTER TABLE vlogs CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
foreach (['ip' => "ALTER TABLE vlogs ADD COLUMN ip VARCHAR(45) DEFAULT '' AFTER content",
          'user_id' => "ALTER TABLE vlogs ADD COLUMN user_id INT DEFAULT 0 AFTER ip",
          'username' => "ALTER TABLE vlogs ADD COLUMN username VARCHAR(50) DEFAULT '' AFTER user_id"] as $col => $ddl) {
    if (empty($pdo->query("SHOW COLUMNS FROM vlogs LIKE '$col'")->fetchAll())) {
        $pdo->exec($ddl);
    }
}
// 评论表
$pdo->exec("CREATE TABLE IF NOT EXISTS vlog_comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    vlog_id INT NOT NULL,
    user_id INT NOT NULL DEFAULT 0,
    username VARCHAR(50) NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    ip VARCHAR(45) DEFAULT '',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_vlog (vlog_id),
    INDEX idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

// ===== 配置 =====
define('VLOG_RATE_LIMIT', 10);       // VLOG：同一IP 10分钟 10 条
define('VLOG_RATE_WINDOW', 10);
define('COMMENT_RATE_LIMIT', 20);    // 评论：同一IP 10分钟 20 条
define('VLOG_MAX_LEN', 5000);        // VLOG（Markdown）最大长度
define('COMMENT_MAX_LEN', 500);      // 评论最大长度

// ===== AJAX 接口（JSON 响应） =====
if (isset($_GET['action'])) {
    header('Content-Type: application/json; charset=utf-8');
    $action = $_GET['action'];

    // 加载某条 VLOG 的评论
    if ($action === 'comments' && isset($_GET['vlog_id'])) {
        $vid = (int)$_GET['vlog_id'];
        $stmt = $pdo->prepare("SELECT id, user_id, username, content, create_time FROM vlog_comments WHERE vlog_id = ? ORDER BY id ASC");
        $stmt->execute([$vid]);
        echo json_encode(['success' => true, 'comments' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        exit;
    }

    // 发布评论（POST）
    if ($action === 'comment' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!$isAcctLoggedIn) { echo json_encode(['success' => false, 'error' => 'not_logged_in']); exit; }
        if (!verify_csrf($_POST['csrf'] ?? '')) { echo json_encode(['success' => false, 'error' => 'bad_csrf']); exit; }
        $vid = (int)($_POST['vlog_id'] ?? 0);
        $content = trim($_POST['content'] ?? '');
        if ($vid <= 0 || $content === '' || mb_strlen($content) > COMMENT_MAX_LEN) {
            echo json_encode(['success' => false, 'error' => 'invalid']); exit;
        }
        // 评论的 VLOG 必须存在
        $stmt = $pdo->prepare("SELECT id FROM vlogs WHERE id = ?");
        $stmt->execute([$vid]);
        if (!$stmt->fetch()) { echo json_encode(['success' => false, 'error' => 'no_vlog']); exit; }
        // 防刷
        $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM vlog_comments WHERE ip = ? AND create_time > DATE_SUB(NOW(), INTERVAL " . VLOG_RATE_WINDOW . " MINUTE)");
        $stmt->execute([$ip]);
        if ((int)$stmt->fetchColumn() >= COMMENT_RATE_LIMIT) {
            echo json_encode(['success' => false, 'error' => 'rate_limited']); exit;
        }
        $stmt = $pdo->prepare("INSERT INTO vlog_comments (vlog_id, user_id, username, content, ip) VALUES (?, ?, ?, ?, ?)");
        $stmt->execute([$vid, $acctUser['id'], $acctUser['username'], $content, $ip]);
        echo json_encode(['success' => true, 'comment' => [
            'id' => (int)$pdo->lastInsertId(), 'user_id' => (int)$acctUser['id'],
            'username' => $acctUser['username'], 'content' => $content,
            'create_time' => date('Y-m-d H:i:s')
        ]]);
        exit;
    }

    // 删除评论（POST：管理员、评论作者本人、或该 VLOG 的作者）
    if ($action === 'del_comment' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!$isAcctLoggedIn) { echo json_encode(['success' => false, 'error' => 'not_logged_in']); exit; }
        if (!verify_csrf($_POST['csrf'] ?? '')) { echo json_encode(['success' => false, 'error' => 'bad_csrf']); exit; }
        $cid = (int)($_POST['id'] ?? 0);
        if ($cid <= 0) { echo json_encode(['success' => false, 'error' => 'no_comment']); exit; }
        // 同时取出评论作者与该条 VLOG 的作者，用于归属判定
        $stmt = $pdo->prepare("SELECT c.user_id AS comment_uid, v.user_id AS vlog_uid
                               FROM vlog_comments c JOIN vlogs v ON v.id = c.vlog_id
                               WHERE c.id = ?");
        $stmt->execute([$cid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) { echo json_encode(['success' => false, 'error' => 'no_comment']); exit; }
        $me = (int)$acctUser['id'];
        $canDel = $isAdmin
            || ((int)$row['comment_uid'] === $me)
            || ((int)$row['vlog_uid'] === $me);
        if (!$canDel) { echo json_encode(['success' => false, 'error' => 'forbidden']); exit; }
        $stmt = $pdo->prepare("DELETE FROM vlog_comments WHERE id = ?");
        $stmt->execute([$cid]);
        echo json_encode(['success' => true]);
        exit;
    }
}

// ===== 表单提交（页面跳转型） =====
if ($_POST) {
    if ($_POST['action'] === 'logout') {
        session_destroy();
        setcookie("slexion_user", "", time() - 3600);
        header("Location: /vlog");
        exit;
    }

    if ($_POST['action'] === 'post') {
        if (!$isAcctLoggedIn) {
            $_SESSION['vlog_error'] = 'not_logged_in';
            header("Location: /vlog");
            exit;
        }
        $content = trim($_POST['content'] ?? '');
        if ($content && mb_strlen($content) <= VLOG_MAX_LEN) {
            $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
            $stmt = $pdo->prepare("SELECT COUNT(*) FROM vlogs WHERE ip = ? AND create_time > DATE_SUB(NOW(), INTERVAL " . VLOG_RATE_WINDOW . " MINUTE)");
            $stmt->execute([$ip]);
            if ((int)$stmt->fetchColumn() >= VLOG_RATE_LIMIT) {
                $_SESSION['vlog_error'] = 'rate_limited';
                header("Location: /vlog");
                exit;
            }
            $stmt = $pdo->prepare("INSERT INTO vlogs (content, ip, user_id, username) VALUES (?, ?, ?, ?)");
            $stmt->execute([$content, $ip, $acctUser['id'], $acctUser['username']]);
        }
        header("Location: /vlog");
        exit;
    }

    if ($_POST['action'] === 'del') {
        if (!verify_csrf($_POST['csrf'] ?? '')) {
            $_SESSION['vlog_error'] = 'bad_csrf';
            header("Location: /vlog");
            exit;
        }
        $id = (int)$_POST['id'];
        // 权限：管理员，或该 VLOG 的作者本人
        $stmt = $pdo->prepare("SELECT user_id FROM vlogs WHERE id = ?");
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        $canDel = $isAdmin
            || ($row && $isAcctLoggedIn && (int)$row['user_id'] === (int)$acctUser['id']);
        if (!$canDel) {
            $_SESSION['vlog_error'] = 'forbidden';
            header("Location: /vlog");
            exit;
        }
        $stmt = $pdo->prepare("DELETE FROM vlogs WHERE id=?");
        $stmt->execute([$id]);
        $stmt = $pdo->prepare("DELETE FROM vlog_comments WHERE vlog_id=?");
        $stmt->execute([$id]);
        header("Location: /vlog");
        exit;
    }
}

// 错误消息中英文映射
$VLOG_ERRORS = [
    'not_logged_in' => ['zh' => '请先登录 Slexion Account 后再发布 VLOG', 'en' => 'Please log in to Slexion Account before posting VLOG'],
    'rate_limited'  => ['zh' => '发布过于频繁，同一IP 10分钟内最多发布10条，请稍后再试', 'en' => 'Rate limit exceeded: max 10 posts per 10 minutes from the same IP, please try again later'],
    'bad_csrf'      => ['zh' => '请求已过期，请刷新页面后重试', 'en' => 'Request expired, please refresh the page and try again'],
    'forbidden'     => ['zh' => '没有权限执行该操作', 'en' => 'You do not have permission to do this'],
];

$vlogError = '';
$vlogErrorEn = '';
if (!empty($_SESSION['vlog_error'])) {
    $errKey = $_SESSION['vlog_error'];
    if (isset($VLOG_ERRORS[$errKey])) {
        $vlogError = $VLOG_ERRORS[$errKey]['zh'];
        $vlogErrorEn = $VLOG_ERRORS[$errKey]['en'];
    } else {
        $vlogError = $errKey;
    }
    unset($_SESSION['vlog_error']);
}

$list = $pdo->query("SELECT v.*, (SELECT COUNT(*) FROM vlog_comments c WHERE c.vlog_id = v.id) AS comment_count FROM vlogs v ORDER BY v.id DESC")->fetchAll(PDO::FETCH_ASSOC);
?>

<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <title>VLOG | Slexion</title>
    <style>
        *{margin:0;padding:0;box-sizing:border-box}
        body{background:#050118 url("/pic/cyberbg.png") no-repeat center center fixed;background-size:cover;color:#e0e0e0;font-family:sans-serif;position:relative}
        /* ===== Liquid Glass 背景彩色光晕 ===== */
        .blobs{position:fixed;inset:-10%;z-index:0;pointer-events:none;background:
            radial-gradient(circle at 15% 20%, rgba(0,255,255,0.30), transparent 42%),
            radial-gradient(circle at 85% 25%, rgba(255,0,255,0.26), transparent 42%),
            radial-gradient(circle at 50% 85%, rgba(60,110,255,0.32), transparent 45%),
            radial-gradient(circle at 90% 80%, rgba(140,60,255,0.24), transparent 40%);
            filter:blur(22px);animation:blobFloat 16s ease-in-out infinite alternate}
        @keyframes blobFloat{0%{transform:translate(0,0) scale(1);}100%{transform:translate(3%,2%) scale(1.06);}}
        .container{max-width:900px;margin:20px auto 40px;padding:0 20px}
        .cyber-title{font-size:32px;color:#0ff;text-shadow:0 0 10px #0ff}
        .glitch-line{height:3px;background:#f0f;margin:15px 0}
        .share-box{background:rgba(255,255,255,0.05);-webkit-backdrop-filter:blur(18px) saturate(180%) brightness(1.12);backdrop-filter:blur(18px) saturate(180%) brightness(1.12);border:1px solid rgba(255,255,255,0.14);border-left:4px solid #0ff;box-shadow:inset 0 1px 0 rgba(255,255,255,0.28),0 12px 32px rgba(0,0,0,0.40);padding:25px;margin-bottom:30px;border-radius:16px;position:relative;overflow:hidden}
        .share-box::before,.vlog-item::before{content:"";position:absolute;top:0;left:0;right:0;height:45%;background:linear-gradient(180deg,rgba(255,255,255,0.09),transparent);pointer-events:none}
        .vlog-btn{background:#0ff;color:#000;padding:12px 25px;border:none;cursor:pointer;margin-top:10px;border-radius:8px}
        .vlog-item{background:rgba(255,255,255,0.05);-webkit-backdrop-filter:blur(18px) saturate(180%) brightness(1.12);backdrop-filter:blur(18px) saturate(180%) brightness(1.12);border:1px solid rgba(255,255,255,0.14);border-left:4px solid #f0f;box-shadow:inset 0 1px 0 rgba(255,255,255,0.28),0 12px 32px rgba(0,0,0,0.40);padding:20px;margin:15px 0;position:relative;overflow:hidden;border-radius:16px}
        .vlog-item-time{color:#aaa;font-size:14px;margin-bottom:10px}
        .vlog-item-author{color:#0ff;font-size:13px;margin-bottom:8px;font-weight:bold}
        .vlog-item-author::before{content:"@ "}
        .admin-del{position:absolute;right:20px;top:20px;background:#ff3366;color:#fff;border:none;padding:6px 10px;font-size:12px;cursor:pointer}
        .vlog-error{background:rgba(255,51,102,0.15);border:1px solid #ff3366;color:#ff6688;padding:12px 16px;border-radius:8px;margin-bottom:15px;font-size:14px}
        .login-prompt{text-align:center;padding:30px 20px}
        .login-prompt p{color:#aaa;margin-bottom:15px;font-size:15px}
        .login-prompt-btn{background:linear-gradient(90deg,#0ff,#f0f);color:#000;padding:12px 30px;border:none;cursor:pointer;font-weight:bold;font-size:15px;border-radius:8px;box-shadow:0 0 15px rgba(0,255,255,0.4)}
        .login-prompt-btn:hover{box-shadow:0 0 25px rgba(0,255,255,0.6),0 0 35px rgba(255,0,255,0.4)}
        /* ===== Markdown 编辑器 ===== */
        .md-editor{background:rgba(255,255,255,0.06);border:2px solid rgba(0,255,255,0.5);border-radius:12px;overflow:hidden}
        .md-toolbar{display:flex;flex-wrap:wrap;gap:4px;padding:8px;border-bottom:1px solid rgba(0,255,255,0.25);background:rgba(0,0,0,0.25)}
        .md-tool{background:rgba(255,255,255,0.08);color:#0ff;border:1px solid rgba(0,255,255,0.3);border-radius:6px;padding:5px 10px;cursor:pointer;font-size:13px;font-family:inherit;min-width:34px}
        .md-tool:hover{background:rgba(0,255,255,0.15)}
        .md-tabs{display:flex;margin-left:auto;gap:4px}
        .md-tab{background:transparent;color:#aaa;border:1px solid transparent;border-radius:6px;padding:5px 12px;cursor:pointer;font-size:13px}
        .md-tab.active{color:#0ff;border-color:rgba(0,255,255,0.4);background:rgba(0,255,255,0.08)}
        .md-textarea{width:100%;height:150px;background:transparent;border:none;color:#fff;padding:12px;resize:vertical;font-family:ui-monospace,Consolas,monospace;font-size:14px;line-height:1.6;outline:none}
        .md-preview{display:none;padding:14px;min-height:150px;max-height:420px;overflow:auto;font-size:14px;line-height:1.7}
        .md-counter{text-align:right;color:#778;font-size:12px;padding:6px 10px}
        /* ===== Markdown 渲染样式 ===== */
        .md-body h1,.md-body h2,.md-body h3,.md-body h4{color:#0ff;margin:12px 0 6px;line-height:1.4}
        .md-body h1{font-size:22px}.md-body h2{font-size:19px}.md-body h3{font-size:16px}.md-body h4{font-size:14px}
        .md-body p{margin:6px 0}
        .md-body a{color:#0cf;text-decoration:none}
        .md-body a:hover{text-decoration:underline}
        .md-body code{background:rgba(0,255,255,0.10);border:1px solid rgba(0,255,255,0.25);border-radius:4px;padding:1px 6px;font-family:ui-monospace,Consolas,monospace;font-size:13px;color:#8ff}
        .md-body pre{background:rgba(0,0,0,0.5);border:1px solid rgba(0,255,255,0.2);border-radius:8px;padding:12px;overflow:auto;margin:8px 0}
        .md-body pre code{background:none;border:none;padding:0;color:#cfe}
        .md-body blockquote{border-left:3px solid #f0f;padding:4px 12px;margin:8px 0;color:#bbb;background:rgba(255,0,255,0.05)}
        .md-body ul,.md-body ol{margin:6px 0 6px 22px}
        .md-body li{margin:3px 0}
        .md-body hr{border:none;border-top:1px solid rgba(255,255,255,0.2);margin:12px 0}
        .md-body img{max-width:100%;border-radius:8px}
        .md-body del{color:#888}
        .md-body table{border-collapse:collapse;margin:8px 0}
        .md-body th,.md-body td{border:1px solid rgba(255,255,255,0.2);padding:5px 10px}
        .md-body th{background:rgba(0,255,255,0.08)}
        /* ===== 评论 ===== */
        .comment-toggle{background:rgba(255,255,255,0.06);color:#8fd;border:1px solid rgba(0,255,255,0.25);border-radius:8px;padding:7px 14px;cursor:pointer;font-size:13px;margin-top:12px}
        .comment-toggle:hover{background:rgba(0,255,255,0.10)}
        .comment-panel{display:none;margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.10)}
        .comment-panel.open{display:block}
        .comment-item{display:flex;gap:10px;padding:9px 0;border-bottom:1px dashed rgba(255,255,255,0.08);font-size:13px}
        .comment-item:last-child{border-bottom:none}
        .comment-avatar{width:30px;height:30px;flex:none;border-radius:50%;background:rgba(0,255,255,0.12);border:1px solid rgba(0,255,255,0.35);color:#0ff;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:13px}
        .comment-main{flex:1;min-width:0}
        .comment-head{color:#0ff;font-weight:bold;font-size:12px}
        .comment-time{color:#778;font-weight:normal;font-size:11px;margin-left:8px}
        .comment-text{color:#ccd;margin-top:3px;word-break:break-word;white-space:pre-wrap}
        .comment-del{color:#ff6688;background:none;border:none;cursor:pointer;font-size:11px;padding:2px 6px}
        .comment-form{display:flex;gap:8px;margin-top:10px}
        .comment-input{flex:1;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.2);border-radius:8px;color:#fff;padding:8px 12px;font-size:13px;outline:none}
        .comment-input:focus{border-color:rgba(0,255,255,0.5)}
        .comment-send{background:#0ff;color:#000;border:none;border-radius:8px;padding:8px 16px;cursor:pointer;font-weight:bold;font-size:13px}
        .comment-send:disabled{opacity:.5;cursor:default}
        .comment-hint{color:#778;font-size:12px;margin-top:6px}
    </style>
</head>
<body>
<div class="blobs"></div>
<div class="container">
    <h1 class="cyber-title" data-en="VLOG Center">VLOG 中心</h1><div class="glitch-line"></div>
    <?php if($isAdmin): ?>
    <div style="margin-bottom:15px">
        <span style="color:#0ff" data-en="✅ Admin logged in">✅ 已登录管理员</span>
        <form method="POST" style="display:inline;margin-left:10px">
            <button style="background:#ff3366;color:#fff;border:none;padding:6px 10px;cursor:pointer" type="submit" data-en="Logout">登出</button>
            <input type="hidden" name="action" value="logout">
        </form>
    </div>
    <?php endif; ?>

    <?php if($vlogError): ?>
    <div class="vlog-error" data-en="<?=htmlspecialchars($vlogErrorEn)?>"><?=htmlspecialchars($vlogError)?></div>
    <?php endif; ?>

    <?php if($isAcctLoggedIn): ?>
    <!-- 已登录：Markdown 可视化编辑器 -->
    <div class="share-box">
        <div style="margin-bottom:10px;color:#0ff;font-size:14px">
            <span data-en="Logged in as">当前登录：</span><strong><?=htmlspecialchars($acctUser['username'])?></strong>
            <span style="color:#778;font-size:12px;margin-left:12px" data-en="Markdown supported: **bold** # heading > quote \`code\`">支持 Markdown：**加粗** # 标题 > 引用 `代码`</span>
        </div>
        <form method="POST" id="vlogForm">
            <div class="md-editor">
                <div class="md-toolbar">
                    <button type="button" class="md-tool" data-md="bold" title="加粗 Ctrl+B"><b>B</b></button>
                    <button type="button" class="md-tool" data-md="italic" title="斜体"><i>I</i></button>
                    <button type="button" class="md-tool" data-md="strike" title="删除线"><s>S</s></button>
                    <button type="button" class="md-tool" data-md="h2" title="标题">H</button>
                    <button type="button" class="md-tool" data-md="quote" title="引用">❝</button>
                    <button type="button" class="md-tool" data-md="code" title="代码">&lt;/&gt;</button>
                    <button type="button" class="md-tool" data-md="ul" title="列表">•≡</button>
                    <button type="button" class="md-tool" data-md="ol" title="有序列表">1.</button>
                    <button type="button" class="md-tool" data-md="link" title="链接">🔗</button>
                    <button type="button" class="md-tool" data-md="img" title="图片">🖼</button>
                    <button type="button" class="md-tool" data-md="hr" title="分割线">―</button>
                    <div class="md-tabs">
                        <button type="button" class="md-tab active" id="tabEdit" data-en="Edit">编辑</button>
                        <button type="button" class="md-tab" id="tabPreview" data-en="Preview">预览</button>
                    </div>
                </div>
                <textarea name="content" class="md-textarea" id="mdText" maxlength="5000" placeholder="分享你的VLOG... 支持 Markdown" data-en-ph="Share your VLOG... Markdown supported"></textarea>
                <div class="md-preview md-body" id="mdPreview"></div>
                <div class="md-counter"><span id="mdCount">0</span>/5000</div>
            </div>
            <input type="hidden" name="action" value="post">
            <button class="vlog-btn" type="submit" data-en="Post VLOG">发布 VLOG</button>
        </form>
    </div>
    <?php else: ?>
    <!-- 未登录：显示登录提示 -->
    <div class="share-box">
        <div class="login-prompt">
            <p data-en="Please log in to post VLOG">请先登录 Slexion Account 后才能发布 VLOG</p>
            <button class="login-prompt-btn" onclick="document.getElementById('acct-btn').click()" data-en="Login / Register">登录 / 注册</button>
        </div>
    </div>
    <?php endif; ?>

    <h2 class="cyber-title" style="font-size:24px" data-en="Latest Updates">最新动态</h2><div class="glitch-line"></div>
    <?php if(empty($list)): ?>
        <div style="text-align:center;padding:30px" data-en="No VLOG yet">暂无 VLOG</div>
    <?php else: ?>
        <?php foreach($list as $item): ?>
        <div class="vlog-item" data-vid="<?=$item['id']?>" data-uid="<?=(int)$item['user_id']?>">
            <div class="vlog-item-time"><?=$item['create_time']?></div>
            <?php if(!empty($item['username'])): ?>
            <div class="vlog-item-author"><?=htmlspecialchars($item['username'])?></div>
            <?php endif; ?>
            <div class="vlog-item-content md-body" data-md-source="<?=htmlspecialchars($item['content'], ENT_QUOTES)?>"></div>
            <?php
                // 管理员可删任意动态，作者本人可删自己的动态
                $canDelVlog = $isAdmin || ($isAcctLoggedIn && (int)$item['user_id'] === (int)$acctUser['id']);
            ?>
            <?php if($canDelVlog): ?>
            <form method="POST" style="display:inline" onsubmit="return confirm(window.I18N ? I18N.t('确定删除？','Confirm delete?') : '确定删除？')">
                <button class="admin-del" type="submit" data-en="DELETE">删除</button>
                <input type="hidden" name="action" value="del">
                <input type="hidden" name="id" value="<?=$item['id']?>">
                <input type="hidden" name="csrf" value="<?=htmlspecialchars(csrf_token(), ENT_QUOTES)?>">
            </form>
            <?php endif; ?>
            <button class="comment-toggle" data-vid="<?=$item['id']?>">💬 <span data-en="Comments">评论</span> (<span class="c-count"><?=$item['comment_count']?></span>)</button>
            <div class="comment-panel" data-vid="<?=$item['id']?>">
                <div class="comment-list"></div>
                <?php if($isAcctLoggedIn): ?>
                <div class="comment-form">
                    <input class="comment-input" maxlength="500" placeholder="写下评论..." data-en-ph="Write a comment...">
                    <button class="comment-send" data-en="Send">发送</button>
                </div>
                <?php else: ?>
                <div class="comment-hint" data-en="Log in to comment">登录后才能评论</div>
                <?php endif; ?>
            </div>
        </div>
        <?php endforeach; ?>
    <?php endif; ?>
</div>

<script>
/* ============================================================
 *  安全 Markdown 渲染器（先转义 HTML 再解析，无 XSS 风险）
 * ============================================================ */
function mdEscape(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function mdInline(s) {
    // 行内元素：code / bold / italic / strike / img / link（仅 http(s)）
    s = s.replace(/`([^`]+)`/g, function(_, c){ return '<code>' + c + '</code>'; });
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, function(_, alt, url){ return '<img src="' + url + '" alt="' + alt + '" loading="lazy">'; });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function(_, t, url){ return '<a href="' + url + '" target="_blank" rel="noopener">' + t + '</a>'; });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return s;
}
function renderMarkdown(src) {
    var lines = mdEscape(src).split('\n');
    var out = [], i = 0;
    while (i < lines.length) {
        var line = lines[i];
        // 代码块
        if (/^```/.test(line)) {
            var code = [];
            i++;
            while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
            i++;
            out.push('<pre><code>' + code.join('\n') + '</code></pre>');
            continue;
        }
        // 标题
        var h = line.match(/^(#{1,4})\s+(.*)$/);
        if (h) { out.push('<h' + h[1].length + '>' + mdInline(h[2]) + '</h' + h[1].length + '>'); i++; continue; }
        // 分割线
        if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
        // 引用块
        if (/^&gt;\s?/.test(line)) {
            var q = [];
            while (i < lines.length && /^&gt;\s?/.test(lines[i])) { q.push(lines[i].replace(/^&gt;\s?/, '')); i++; }
            out.push('<blockquote>' + mdInline(q.join('<br>')) + '</blockquote>');
            continue;
        }
        // 无序列表
        if (/^\s*[-*]\s+/.test(line)) {
            var ul = [];
            while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { ul.push('<li>' + mdInline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>'); i++; }
            out.push('<ul>' + ul.join('') + '</ul>');
            continue;
        }
        // 有序列表
        if (/^\s*\d+\.\s+/.test(line)) {
            var ol = [];
            while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { ol.push('<li>' + mdInline(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>'); i++; }
            out.push('<ol>' + ol.join('') + '</ol>');
            continue;
        }
        // 空行
        if (line.trim() === '') { i++; continue; }
        // 段落（连续非空行合并）
        var p = [];
        while (i < lines.length && lines[i].trim() !== '' && !/^(#{1,4}\s|```|&gt;|\s*[-*]\s|\s*\d+\.\s)/.test(lines[i])) {
            p.push(mdInline(lines[i])); i++;
        }
        if (p.length) { out.push('<p>' + p.join('<br>') + '</p>'); continue; }
        i++;
    }
    return out.join('\n');
}

/* ===== 渲染所有 VLOG 内容 ===== */
document.querySelectorAll('.vlog-item-content').forEach(function(el) {
    var src = el.getAttribute('data-md-source') || '';
    el.innerHTML = renderMarkdown(src);
});

/* ============================================================
 *  Markdown 编辑器：工具栏 + 编辑/预览切换
 * ============================================================ */
(function() {
    var ta = document.getElementById('mdText');
    if (!ta) return;
    var preview = document.getElementById('mdPreview');
    var count = document.getElementById('mdCount');
    var tabEdit = document.getElementById('tabEdit');
    var tabPreview = document.getElementById('tabPreview');

    function updateCount() { count.textContent = ta.value.length; }
    ta.addEventListener('input', updateCount);
    updateCount();

    function surround(before, after, placeholder) {
        ta.focus();
        var s = ta.selectionStart, e = ta.selectionEnd;
        var sel = ta.value.slice(s, e) || placeholder || '';
        ta.value = ta.value.slice(0, s) + before + sel + after + ta.value.slice(e);
        ta.selectionStart = s + before.length;
        ta.selectionEnd = s + before.length + sel.length;
        updateCount();
    }
    function prefixLine(prefix) {
        ta.focus();
        var s = ta.selectionStart, e = ta.selectionEnd;
        var v = ta.value;
        var ls = v.lastIndexOf('\n', s - 1) + 1;
        var le = v.indexOf('\n', e); if (le === -1) le = v.length;
        var block = v.slice(ls, le);
        var lines = block.split('\n').map(function(l){ return prefix + l; }).join('\n');
        ta.value = v.slice(0, ls) + lines + v.slice(le);
        ta.selectionStart = ls; ta.selectionEnd = ls + lines.length;
        updateCount();
    }
    var tools = {
        bold: function(){ surround('**', '**', '加粗'); },
        italic: function(){ surround('*', '*', '斜体'); },
        strike: function(){ surround('~~', '~~', '删除线'); },
        h2: function(){ prefixLine('## '); },
        quote: function(){ prefixLine('> '); },
        code: function(){ surround('`', '`', 'code'); },
        ul: function(){ prefixLine('- '); },
        ol: function(){ prefixLine('1. '); },
        link: function(){ surround('[', '](https://)', '链接文字'); },
        img: function(){ surround('![', '](https://)', '图片描述'); },
        hr: function(){ surround('\n---\n', '', ''); }
    };
    document.querySelectorAll('.md-tool').forEach(function(btn) {
        btn.addEventListener('click', function() { tools[btn.dataset.md](); });
    });

    // Ctrl+B / Ctrl+I 快捷键
    ta.addEventListener('keydown', function(e) {
        if (e.ctrlKey && e.key === 'b') { e.preventDefault(); tools.bold(); }
        if (e.ctrlKey && e.key === 'i') { e.preventDefault(); tools.italic(); }
    });

    // 编辑/预览切换
    function show(edit) {
        ta.style.display = edit ? '' : 'none';
        preview.style.display = edit ? 'none' : 'block';
        tabEdit.classList.toggle('active', edit);
        tabPreview.classList.toggle('active', !edit);
        if (!edit) preview.innerHTML = renderMarkdown(ta.value) || '<p style="color:#778" data-en="Nothing to preview">暂无内容</p>';
    }
    tabEdit.addEventListener('click', function(){ show(true); });
    tabPreview.addEventListener('click', function(){ show(false); });

    // 空内容不提交
    document.getElementById('vlogForm').addEventListener('submit', function(e) {
        if (!ta.value.trim()) { e.preventDefault(); ta.focus(); }
    });
})();

/* ============================================================
 *  评论系统：展开加载 + AJAX 发布/删除
 * ============================================================ */
(function() {
    var loggedIn = <?= $isAcctLoggedIn ? 'true' : 'false' ?>;
    var myUid = <?= $isAcctLoggedIn ? (int)$acctUser['id'] : '0' ?>;
    var isAdmin = <?= $isAdmin ? 'true' : 'false' ?>;
    var CSRF = <?= json_encode(csrf_token()) ?>;

    function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
    function avatar(ch) { return ch ? ch.charAt(0).toUpperCase() : '?'; }

    // vlogUid: 该条 VLOG 的作者 ID（作者可删除自己 VLOG 下的评论）
    function commentNode(c, vlogUid) {
        var div = document.createElement('div');
        div.className = 'comment-item';
        var canDel = isAdmin
            || (myUid && c.user_id == myUid)
            || (myUid && vlogUid && vlogUid == myUid);
        div.innerHTML =
            '<div class="comment-avatar">' + esc(avatar(c.username)) + '</div>' +
            '<div class="comment-main">' +
            '<div class="comment-head">' + esc(c.username) +
            '<span class="comment-time">' + esc(c.create_time) + '</span></div>' +
            '<div class="comment-text">' + esc(c.content) + '</div></div>' +
            (canDel ? '<button class="comment-del" data-cid="' + c.id + '" data-en="Delete">删除</button>' : '');
        return div;
    }

    document.querySelectorAll('.comment-toggle').forEach(function(btn) {
        var vid = btn.dataset.vid;
        var panel = document.querySelector('.comment-panel[data-vid="' + vid + '"]');
        var list = panel.querySelector('.comment-list');
        var vItem = panel.closest('.vlog-item');
        var vlogUid = parseInt((vItem && vItem.dataset ? vItem.dataset.uid : '0') || '0', 10);
        var loaded = false;

        btn.addEventListener('click', function() {
            var open = panel.classList.toggle('open');
            if (open && !loaded) {
                loaded = true;
                fetch('/vlog/vlog.php?action=comments&vlog_id=' + vid)
                    .then(function(r){ return r.json(); })
                    .then(function(d) {
                        if (d.success && d.comments.length) {
                            d.comments.forEach(function(c){ list.appendChild(commentNode(c, vlogUid)); });
                        } else if (d.success) {
                            list.innerHTML = '<div class="comment-hint" data-en="No comments yet">还没有评论</div>';
                        }
                    })
                    .catch(function(){ list.innerHTML = '<div class="comment-hint">加载失败</div>'; loaded = false; });
            }
        });

        // 发布评论
        var form = panel.querySelector('.comment-form');
        if (form) {
            var input = form.querySelector('.comment-input');
            var send = form.querySelector('.comment-send');
            send.addEventListener('click', function() {
                var text = input.value.trim();
                if (!text) return;
                send.disabled = true;
                var fd = new FormData();
                fd.append('vlog_id', vid);
                fd.append('content', text);
                fd.append('csrf', CSRF);
                fetch('/vlog/vlog.php?action=comment', { method: 'POST', body: fd })
                    .then(function(r){ return r.json(); })
                    .then(function(d) {
                        send.disabled = false;
                        if (d.success) {
                            var empty = list.querySelector('.comment-hint');
                            if (empty) empty.remove();
                            list.appendChild(commentNode(d.comment, vlogUid));
                            input.value = '';
                            var cc = panel.closest('.vlog-item').querySelector('.c-count');
                            if (cc) cc.textContent = parseInt(cc.textContent || '0') + 1;
                        } else if (d.error === 'not_logged_in') {
                            alert(window.I18N ? I18N.t('请先登录', 'Please log in first') : '请先登录');
                        } else if (d.error === 'rate_limited') {
                            alert(window.I18N ? I18N.t('评论太频繁，稍后再试', 'Too many comments, try later') : '评论太频繁，稍后再试');
                        }
                    })
                    .catch(function(){ send.disabled = false; });
            });
            input.addEventListener('keydown', function(e) {
                if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send.click(); }
            });
        }

        // 删除评论（事件委托）
        panel.addEventListener('click', function(e) {
            var del = e.target.closest('.comment-del');
            if (!del) return;
            if (!confirm(window.I18N ? I18N.t('确定删除这条评论？', 'Delete this comment?') : '确定删除这条评论？')) return;
            var fd = new FormData();
            fd.append('id', del.dataset.cid);
            fd.append('csrf', CSRF);
            fetch('/vlog/vlog.php?action=del_comment', { method: 'POST', body: fd })
                .then(function(r){ return r.json(); })
                .then(function(d) {
                    if (d.success) {
                        del.closest('.comment-item').remove();
                        var cc = panel.closest('.vlog-item').querySelector('.c-count');
                        if (cc) cc.textContent = Math.max(0, parseInt(cc.textContent || '0') - 1);
                    } else {
                        alert(window.I18N ? I18N.t('删除失败：没有权限或请求已过期，请刷新后重试', 'Delete failed: no permission or request expired, please refresh') : '删除失败：没有权限或请求已过期，请刷新后重试');
                    }
                });
        });
    });
})();
</script>

<script>
const appleSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="vertical-align:middle;margin:0 2px;">
<path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
</svg>`;

function replaceAppleLogo(el) {
    const nodes = Array.from(el.childNodes);
    for (const node of nodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            if (node.textContent.includes('\uF8FF')) {
                const parts = node.textContent.split('\uF8FF');
                const frag = document.createDocumentFragment();
                for (let i = 0; i < parts.length; i++) {
                    frag.append(document.createTextNode(parts[i]));
                    if (i !== parts.length - 1) {
                        const span = document.createElement('span');
                        span.innerHTML = appleSvg;
                        frag.append(span);
                    }
                }
                node.replaceWith(frag);
            }
        } else {
            const tag = node.tagName?.toLowerCase();
            if (!['textarea','input'].includes(tag)) {
                replaceAppleLogo(node);
            }
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    replaceAppleLogo(document.body);
});
</script>
<script src="/navbar.js"></script>
<script src="/account/auth.js?v=20260925.1"></script>
<script src="/i18n.js"></script>
<script src="/account.js?v=20260925.1"></script>
</body>
</html>
