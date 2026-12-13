-- 创建用户表
-- 站内登录 / 注册 / 头像 / 存档 / 联机房间都基于这张表
CREATE TABLE IF NOT EXISTS users (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    username        VARCHAR(50)  NOT NULL,
    email           VARCHAR(190) NOT NULL,
    password        VARCHAR(255) NOT NULL,          -- password_hash() 结果
    avatar          VARCHAR(255) NOT NULL DEFAULT '',
    email_verified  TINYINT(1)   NOT NULL DEFAULT 0,
    failed_attempts INT          NOT NULL DEFAULT 0,
    lock_until      DATETIME     NULL,
    last_login      DATETIME     NULL,
    created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_username (username),
    UNIQUE KEY uniq_email (email),
    INDEX idx_lock (lock_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
