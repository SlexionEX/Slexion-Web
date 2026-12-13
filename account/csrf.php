<?php
/**
 * CSRF Token 生成与验证
 */
require_once __DIR__ . '/config.php';

/**
 * 生成 CSRF Token（存入 Session）
 */
function csrf_token() {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

/**
 * 验证 CSRF Token
 */
function csrf_verify($token) {
    if (empty($_SESSION['csrf_token']) || empty($token)) return false;
    return hash_equals($_SESSION['csrf_token'], $token);
}

/**
 * 输出隐藏的 CSRF input 字段（供表单使用）
 */
function csrf_field() {
    return '<input type="hidden" name="csrf_token" value="' . htmlspecialchars(csrf_token()) . '">';
}

/**
 * 兼容别名。
 *
 * account/login.php、account/register.php、account/upload_avatar.php、
 * vlog/vlog.php 用的是 verify_csrf()，而本文件定义的正式名字是
 * csrf_verify() —— 两边对不上会直接抛 "Call to undefined function"。
 *
 * 用 function_exists() 兜底：万一部署环境里的 config.php 已经自己定义过
 * verify_csrf()，这里就不会重复声明，避免 "Cannot redeclare" 致命错误。
 */
if (!function_exists('verify_csrf')) {
    function verify_csrf($token) {
        return csrf_verify($token);
    }
}
