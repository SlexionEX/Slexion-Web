# Slexion-Web

**[Slexion 官网](https://www.slexion.com/) 完整源码** —— 原生 HTML/CSS/JS + 原生 PHP，无框架依赖。

赛博朋克液态玻璃视觉、自研交互引擎、双语国际化、7 款小游戏、完整用户账号体系（注册 / 登录 / 存档 / 头像 / 反馈）。

![首页](docs/screenshot_home.png)

---

## 功能模块

| | |
|---|---|
| **首页** | 中英双语首页、动态导航栏、液态玻璃拟态背景 |
| **产品页** | 站内软件一览，版本号 / 体积 / 开源状态，支持在线版体验与 GitHub 跳转 |
| **用户系统** | 注册 / 登录 / 退出、个人中心、CSRF 防护、头像上传、游戏分数存档 |
| **小游戏** | 贪吃蛇、斗兽棋、斗地主、CS1.6 网页版、2048 无限模式、Bubble 泡泡龙、SpaceFight 空战 |
| **排行榜** | 全站 Top 10 榜单，登录后同步个人成绩 |
| **内容** | VLOG 博客、用户协议（中英双语）、问题反馈、自研浏览器介绍页、macOS 时钟页 |
| **底层** | 全局拖拽组件、i18n 国际化、触屏适配、光标光效、自研液态玻璃渲染引擎 |

![产品页](docs/screenshot_products.png)

![浏览器页](docs/screenshot_browser.png)

![小游戏](docs/screenshot_games.png)

## 技术栈

- **前端**：HTML5 / CSS3 / 原生 JavaScript（无框架、无构建步骤）
- **后端**：原生 PHP（PDO + MySQL）
- **视觉**：`material.js` / `liquid-glass.js` / `theme.js` 自研液态玻璃与主题引擎
- **交互**：`navbar.js`（导航）、`draggable.js`（窗口拖拽）、`cursor-glow.js`（光标光效）、`touch.js`（触屏适配）
- **国际化**：`i18n.js` + `data-i18n` 属性，运行时切换中英

## 部署

### 完整部署（PHP + MySQL）

把整个目录传到支持 PHP 的站点根目录，然后：

1. 新建数据库，建表（`account/users.sql` + `account/game_scores.sql`）
2. **复制 `account/config.php.example` 为 `account/config.php`**，填入数据库连接信息
3. 按需配置 `lib/mailer.php`（找回密码邮件）与 `lib/content_filter.php`（腾讯云内容安全密钥）
4. 导入 `rewrite_slexion.conf` 到 nginx（短路径重写，如 `/home` → `/home/home.html`）

> ⚠️ **敏感配置一律不进仓库**：`account/config.php`、`lib/mailer.php`、`.user.ini`
> 都已写进 `.gitignore`。仓库内只有 `YOUR_SECRET_ID` 这类占位符。
>
> `config.php.example` 需要提供这些接口（站内所有接口都依赖）：
> `db()` / `json_response()` / `input()` / `is_logged_in()` / `current_user()` / `get_client_ip()`，
> 以及常量 `MAX_FAILED_ATTEMPTS` / `MAX_LOGIN_ATTEMPTS` / `LOCK_DURATION_SECONDS` / `LOCK_DURATION_MINUTES`。

### 纯静态预览

直接用浏览器打开 `home/home.html` 即可看静态页面；
或用任意静态服务器：

```bash
python -m http.server 8080
```

此时登录、存档、联机房间等 PHP 功能不可用（前端会优雅降级）。

## 目录结构

```
Slexion-Web/
├── home/            首页（home.html / home_en.html）
├── products/        产品页
├── account/         账号后端（login / register / session / csrf / scores / 头像上传）
├── login/           登录相关
├── littlegames/     小游戏合集（贪吃蛇 / 斗兽棋 / 2048 / Bubble / SpaceFight / CS1.6）
├── doudizhu/        斗地主联机（房间 API + 前端）
├── csgo/            CS1.6 网页版（OPFS worker、诊断页）
├── download/        下载页
├── feedback/        反馈页
├── eula/            用户协议（中英）
├── vlog/            博客
├── slexionbrowser/  自研浏览器介绍
├── macosclock/      时钟工具页
├── lib/             公共库（内容过滤、腾讯云 TMS 客户端）
├── pic/             静态图片
├── docs/            README 截图
├── 404.html         404 页
├── material.js      液态玻璃引擎
├── liquid-glass.js  液态玻璃增强层
├── theme.js         主题引擎
├── navbar.js        导航栏
├── draggable.js     拖拽组件
├── cursor-glow.js   光标光效
├── touch.js         触屏适配
├── i18n.js          国际化
├── animations.js    动画系统
├── rewrite_slexion.conf  nginx 短路径重写规则
└── LICENSE
```

## 本仓库与其他项目的关系

站内几个桌面工具是独立仓库，本仓库只包含它们的介绍页与下载入口：

| 项目 | 仓库 |
|---|---|
| macOSClock | [github.com/SlexionEX/macOSClock](https://github.com/SlexionEX/macOSClock) |
| FullWinRT | [github.com/SlexionEX/FullWinRT](https://github.com/SlexionEX/FullWinRT) |
| SlxBrw（自研浏览器） | [github.com/SlexionEX/SlxBrw](https://github.com/SlexionEX/SlxBrw) |
| SlexionTools | [github.com/SlexionEX/SlexionTools](https://github.com/SlexionEX/SlexionTools) |
| UupIsoMaker | [github.com/SlexionEX/UupIsoMaker](https://github.com/SlexionEX/UupIsoMaker) |
| SlexionDownloader | [github.com/SlexionEX/SlexionDownloader](https://github.com/SlexionEX/SlexionDownloader) |

## 许可

MIT License —— 见 [LICENSE](LICENSE)。

Copyright (c) 2026 Slexion
