/* ============================================================
 *  Slexion 全站 UI 材质系统
 *  用法：在每个页面 </body> 前引入
 *    <script src="/material.js"></script>
 * ============================================================ */

(function () {
    'use strict';

    // ===== 材质默认参数（每个材质独立） =====
    var materialDefaults = {
        acrylic: { opacity: 72, blur: 24, bgColor: '30, 30, 30' },
        mica: { opacity: 100, blur: 0, bgColor: 'from-cyberbg' },  // Mica 从 cyberbg 提取颜色，完全不透明
        aero: { opacity: 55, blur: 32, bgColor: '100, 160, 230' },
        liquidglass: { opacity: 15, blur: 8, bgColor: '235, 242, 255' }  // OS26 清晰玻璃：低模糊低浊度，折射由 liquid-glass.js 引擎负责
    };

    var currentMaterial = localStorage.getItem('slexion_material') || 'acrylic';

    // ===== ES5 安全的对象合并（老移动端内核不支持 {...x} 展开语法） =====
    function mergeDefaults(base, extra) {
        var out = {};
        for (var k in base) { if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k]; }
        if (extra) { for (var k2 in extra) { if (Object.prototype.hasOwnProperty.call(extra, k2)) out[k2] = extra[k2]; } }
        return out;
    }

    // ===== 独立调节（全局覆盖模糊/α） =====
    function getIndep() {
        try {
            var raw = localStorage.getItem('slexion_indep');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return null;
    }

    // ===== 界面主题 =====
    function applyTheme(theme) {
        if (theme) document.documentElement.setAttribute('data-theme', theme);
        else document.documentElement.removeAttribute('data-theme');
    }
    window.addEventListener('themechange', function (e) {
        if (e.detail && typeof e.detail.theme === 'string') {
            applyTheme(e.detail.theme);
            // 材质变量依赖主题（浅色下 --material-bg 需切换），切换后重应用
            currentParams = getMaterialParams(currentMaterial);
            applyMaterial(currentMaterial, currentParams);
        }
    });

    // ===== 获取材质参数 =====
    function getMaterialParams(material) {
        var saved = localStorage.getItem('slexion_mat_' + material);
        if (saved) {
            try {
                var parsed = JSON.parse(saved);
                var merged = mergeDefaults(materialDefaults[material], parsed);
                // liquidglass 旧默认参数迁移：只精确匹配旧默认组合（25/40 或 40/40）才重置。
                // 不能用 blur>20 判断——那会把用户主动调高的模糊每次刷新都重置掉。
                if (material === 'liquidglass' && parsed &&
                    parsed.blur === 40 && (parsed.opacity === 25 || parsed.opacity === 40)) {
                    merged = mergeDefaults(materialDefaults[material], null);
                    localStorage.setItem('slexion_mat_' + material, JSON.stringify(merged));
                }
                return merged;
            } catch (e) {}
        }
        return mergeDefaults(materialDefaults[material], null);
    }

    // ===== 保存材质参数 =====
    function saveMaterialParams(material, params) {
        localStorage.setItem('slexion_mat_' + material, JSON.stringify(params));
    }

    // ===== 材质预设样式 =====
    var materialPresets = {
        acrylic: {
            backdropSuffix: ' saturate(180%)',
            border: '1px solid rgba(255, 255, 255, 0.15)'
        },
        mica: {
            backdropSuffix: ' saturate(160%) brightness(1.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)'
        },
        aero: {
            backdropSuffix: ' saturate(120%) hue-rotate(10deg)',
            border: '1px solid rgba(255, 255, 255, 0.3)'
        },
        liquidglass: {
            backdropSuffix: ' saturate(170%) brightness(1.1)',
            border: '1px solid rgba(255, 255, 255, 0.22)'
        }
    };

    // ===== 应用材质 =====
    function applyMaterial(material, params) {
        var preset = materialPresets[material] || materialPresets.acrylic;

        // 独立调节覆盖：开启后统一覆盖所有材质的模糊/透明度
        var indep = getIndep();
        if (indep && indep.on) {
            if (typeof indep.blur === 'number') params.blur = indep.blur;
            if (typeof indep.alpha === 'number') params.opacity = indep.alpha;
        }

        var opacityVal = params.opacity / 100;

        var bg;
        var backdrop;
        
        if (params.bgColor === 'from-cyberbg') {
            // Mica：从 cyberbg 提取颜色，完全不透明
            bg = '#1a1a2e';  // cyberbg 的主色调：深蓝黑色
            backdrop = 'none';
        } else {
            bg = 'rgba(' + params.bgColor + ', ' + opacityVal.toFixed(2) + ')';
            backdrop = 'blur(' + params.blur + 'px)' + preset.backdropSuffix;
        }

        // 浅色主题：材质变量同步切换为浅色（深色 rgba 在浅色页面会变成黑块）
        if (document.documentElement.getAttribute('data-theme') === 'light') {
            if (params.bgColor !== 'from-cyberbg') {
                bg = 'rgba(255, 255, 255, ' + Math.max(0.45, opacityVal * 0.8).toFixed(2) + ')';
                preset = {
                    backdropSuffix: preset.backdropSuffix,
                    border: '1px solid rgba(120, 140, 190, 0.30)'
                };
            } else {
                bg = '#eef1f7';
            }
        }

        // 设置 CSS 变量
        document.documentElement.style.setProperty('--material-bg', bg);
        document.documentElement.style.setProperty('--material-backdrop', backdrop);
        document.documentElement.style.setProperty('--material-border', preset.border);
        document.documentElement.setAttribute('data-material', material);
    }

    // ===== 初始化（先主题后材质：浅色主题下材质变量需按主题生成） =====
    applyTheme(localStorage.getItem('slexion_theme') || '');
    var currentParams = getMaterialParams(currentMaterial);
    applyMaterial(currentMaterial, currentParams);

    // ===== 监听设置变化 =====
    window.addEventListener('materialchange', function (e) {
        if (!e.detail) return;

        var m = e.detail.material;
        var o = e.detail.opacity;
        var b = e.detail.blur;

        if (m) {
            // 切换材质
            currentMaterial = m;
            localStorage.setItem('slexion_material', m);
            currentParams = getMaterialParams(m);
        } else {
            // 只调整当前材质的参数
            if (o !== undefined) currentParams.opacity = o;
            if (b !== undefined) currentParams.blur = b;
            saveMaterialParams(currentMaterial, currentParams);
        }

        applyMaterial(currentMaterial, currentParams);
    });

    // ===== 全站材质样式注入 =====
    var css = [
        /* 通用卡片材质（覆盖所有页面）——显式类名，所有浏览器安全 */
        '.glass-card, .center-card, .card, .panel, .box,',
        '.vlog-item, .vlog-card, .vlog-entry,',
        '.game-card, .game-item, .game-tile,',
        '.feedback-card, .feedback-item,',
        '.clock-card, .clock-widget,',
        '.home-card, .home-feature, .feature-card,',
        '.account-card, .profile-card,',
        '.share-box, .login-box {',
        '  background: var(--material-bg, rgba(30,30,30,0.72)) !important;',
        '  backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  -webkit-backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  border: var(--material-border, 1px solid rgba(255,255,255,0.15)) !important;',
        '}',

        /* 通配兜底（单独一条规则：老浏览器不支持复杂选择器时整条丢弃，不影响上面的规则）。
           关键1：排除嵌套——卡片/条目/面板容器内部的元素（如 .vlog-item-time 文字行）不再重复套材质。
           关键2：:not 列表包 :where() 把特异性降到 (0,1,1)，否则会压过主题系统
           （html[data-theme] .card = (0,2,1)）的 win9x 实色覆盖规则 */
        'div[class*="card"]:where(:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *)),',
        'div[class*="item"]:where(:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *)),',
        'div[class*="panel"]:where(:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *)),',
        'div[class*="box"]:where(:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *)) {',
        '  background: var(--material-bg, rgba(30,30,30,0.72)) !important;',
        '  backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  -webkit-backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  border: var(--material-border, 1px solid rgba(255,255,255,0.15)) !important;',
        '}',
        
        /* 导航栏材质 */
        '.glass-nav, .navbar, .nav-bar, nav {',
        '  background: var(--material-bg, rgba(30,30,30,0.72)) !important;',
        '  backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  -webkit-backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  border: var(--material-border, 1px solid rgba(255,255,255,0.15)) !important;',
        '}',
        
        /* 按钮材质 */
        '.btn-ghost, button[class*="ghost"], .secondary-btn,',
        'button, .btn {',
        '  background: var(--material-bg, rgba(255,255,255,0.08)) !important;',
        '  backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  -webkit-backdrop-filter: var(--material-backdrop, blur(24px) saturate(180%)) !important;',
        '  border: var(--material-border, 1px solid rgba(255,255,255,0.18)) !important;',
        '}',
        
        /* 弹窗材质 */
        '.modal, .dialog, .popup, .overlay {',
        '  background: var(--material-bg, rgba(30,30,30,0.85)) !important;',
        '  backdrop-filter: var(--material-backdrop, blur(32px) saturate(180%)) !important;',
        '  -webkit-backdrop-filter: var(--material-backdrop, blur(32px) saturate(180%)) !important;',
        '  border: var(--material-border, 1px solid rgba(255,255,255,0.15)) !important;',
        '}',
        
        /* 减少动画模式 */
        'body.reduce-motion .glass-card,',
        'body.reduce-motion .glass-nav,',
        'body.reduce-motion .btn-ghost {',
        '  transition: none !important;',
        '}',

        /* ============================================================
         *  界面主题系统（覆盖材质规则：圆角/阴影/边框/字体，按 OS 时代风格）
         * ============================================================ */
        /* Windows 10：Fluent 之前的扁平设计，一律直角，不做毛玻璃圆角卡片 */
        'html[data-theme="win10"]{--t-rc:0px;--t-rb:0px;--t-ri:0px;--t-rn:0px;--t-sh:0 2px 10px rgba(0,0,0,.28);--t-f:"Segoe UI",system-ui,sans-serif;}',
        'html[data-theme="win11"]{--t-rc:10px;--t-rb:6px;--t-ri:5px;--t-rn:12px;--t-sh:0 8px 28px rgba(0,0,0,.30);--t-f:"Segoe UI Variable","Segoe UI",system-ui,sans-serif;}',
        'html[data-theme="macos26"]{--t-rc:18px;--t-rb:12px;--t-ri:10px;--t-rn:999px;--t-sh:0 18px 50px rgba(0,0,0,.45);--t-f:-apple-system,"SF Pro Text","PingFang SC","HarmonyOS Sans SC",sans-serif;}',
        'html[data-theme="gnome"]{--t-rc:12px;--t-rb:8px;--t-ri:8px;--t-rn:14px;--t-sh:0 5px 18px rgba(0,0,0,.32);--t-f:"Cantarell","Adwaita Sans",system-ui,sans-serif;}',
        'html[data-theme="win9x"]{--t-rc:0px;--t-rb:0px;--t-ri:0px;--t-rn:0px;--t-sh:none;--t-f:Tahoma,"MS Sans Serif","Microsoft YaHei",sans-serif;}',
        'html[data-theme="light"]{--t-rc:16px;--t-rb:10px;--t-ri:8px;--t-rn:999px;--t-sh:0 10px 34px rgba(60,80,140,.18);--t-f:system-ui,-apple-system,"Segoe UI","PingFang SC",sans-serif;}',

        /* ============================================================
         *  主题一致性补齐：导航指示器 / 下拉框 / 时钟页 / 字体 / 原生控件
         * ============================================================ */
        /* color-scheme：让浏览器原生控件（下拉列表、滚动条、日期选择）跟随主题 */
        'html[data-theme]{color-scheme:dark;}',
        'html[data-theme="light"]{color-scheme:light;}',
        /* 全局字体跟随主题（此前只有卡片/按钮跟随，正文仍是页面自带字体） */
        'html[data-theme] body, html[data-theme] .glass-nav a, html[data-theme] .site-footer{font-family:var(--t-f) !important;}',
        /* 导航栏链接圆角跟随主题（Win10 / 9.x 必须是直角） */
        'html[data-theme] .glass-nav a, html[data-theme] .glass-nav .nav-link{border-radius:var(--t-ri) !important;}',
        'html[data-theme="win10"] .glass-nav a.active{background:#0078d7 !important;color:#fff !important;box-shadow:none !important;border-radius:0 !important;}',
        /* Windows 9.x：当前项指示器改为凹陷实色块，不再是圆角 pill */
        'html[data-theme="win9x"] .glass-nav a.active{' +
        '  background:#3a3a3a !important;color:#fff !important;box-shadow:none !important;border-radius:0 !important;' +
        '  border:2px solid !important;border-color:#161616 #8a8a8a #8a8a8a #161616 !important;}',
        /* 下拉框：原生 select、option 与时钟页自定义 select 统一跟随主题 */
        'html[data-theme]:not([data-theme="light"]) select, html[data-theme]:not([data-theme="light"]) select option,' +
        'html[data-theme]:not([data-theme="light"]) .custom-select, html[data-theme]:not([data-theme="light"]) .custom-select-dropdown{' +
        '  background:rgba(30,30,30,0.94) !important;color:#eaf6ff !important;border-color:rgba(255,255,255,0.18) !important;}',
        'html[data-theme="light"] select, html[data-theme="light"] select option,' +
        'html[data-theme="light"] .custom-select, html[data-theme="light"] .custom-select-dropdown{' +
        '  background:#ffffff !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.35) !important;}',
        'html[data-theme] select, html[data-theme] .custom-select, html[data-theme] .custom-select-dropdown,' +
        'html[data-theme] .custom-select-option{border-radius:var(--t-ri) !important;font-family:var(--t-f) !important;}',
        /* 账号下拉菜单：此前只有浅色主题有覆盖，其余主题仍是硬编码深色 */
        'html[data-theme]:not([data-theme="light"]) .acct-dropdown, html[data-theme]:not([data-theme="light"]) .acct-menu{' +
        '  background:rgba(28,28,32,0.96) !important;color:#eaf6ff !important;border-color:rgba(255,255,255,0.18) !important;' +
        '  border-radius:var(--t-rc) !important;font-family:var(--t-f) !important;}',
        /* 时钟网页版：此前固定 28px 圆角 + acrylic，完全不随主题 */
        'html[data-theme] .clock-card, html[data-theme] .clock-card::before,' +
        'html[data-theme] .clock-panel, html[data-theme] .clock-widget{' +
        '  border-radius:var(--t-rc) !important;font-family:var(--t-f) !important;}',
        'html[data-theme="win9x"] .clock-card, html[data-theme="win9x"] .clock-card::before{' +
        '  border-radius:0 !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;' +
        '  background:#2b2b2b !important;box-shadow:none !important;' +
        '  border:2px solid !important;border-color:#7a7a7a #161616 #161616 #7a7a7a !important;}',
        'html[data-theme="win10"] .clock-card, html[data-theme="win10"] .clock-card::before{' +
        '  border-radius:0 !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}',
        /* 其余容器圆角/字体补齐 */
        'html[data-theme] .toast, html[data-theme] .modal-box, html[data-theme] .dialog-box,' +
        'html[data-theme] .tab, html[data-theme] .chip, html[data-theme] .badge,' +
        'html[data-theme] .seat, html[data-theme] .room-item, html[data-theme] .stat-card,' +
        'html[data-theme] .score-box, html[data-theme] .toolbar, html[data-theme] .menu{',
        '  border-radius:var(--t-rc) !important;',
        '  font-family:var(--t-f) !important;',
        '}',

        /* ============================================================
         *  浅色主题：全站浅色化（背景/文字/材质/光晕）
         * ============================================================ */
        /* 页面基底：浅色雾面背景替换深色宇宙背景 */
        'html[data-theme="light"] body{',
        '  background:#eef1f7 !important;',
        '  color:#1c2333 !important;',
        '  background-image:none !important;',
        '}',
        'html[data-theme="light"] body::before{display:none !important;}',
        /* 浅色光晕（替代深色 blobs） */
        'html[data-theme="light"] .blobs{',
        '  background:',
        '    radial-gradient(circle at 15% 20%, rgba(0,160,255,0.16), transparent 42%),',
        '    radial-gradient(circle at 85% 25%, rgba(255,80,200,0.12), transparent 42%),',
        '    radial-gradient(circle at 50% 85%, rgba(90,120,255,0.16), transparent 45%),',
        '    radial-gradient(circle at 90% 80%, rgba(150,90,255,0.10), transparent 40%) !important;',
        '  filter:blur(26px) !important;',
        '}',
        /* 主题标题/霓虹文字转深色 */
        'html[data-theme="light"] .cyber-title{color:#0a5fb0 !important;text-shadow:0 1px 2px rgba(10,95,176,0.18) !important;}',
        'html[data-theme="light"] .glitch-line{background:linear-gradient(90deg,#0a84d0,#c44fd8) !important;box-shadow:none !important;}',
        'html[data-theme="light"] .cyber-sub{color:#5a6478 !important;}',
        /* 材质浅色化：玻璃卡片/弹窗/导航 */
        'html[data-theme="light"] .glass-nav,',
        'html[data-theme="light"] .glass-card, html[data-theme="light"] .center-card, html[data-theme="light"] .card,',
        'html[data-theme="light"] .panel, html[data-theme="light"] .box, html[data-theme="light"] .vlog-item,',
        'html[data-theme="light"] .game-card, html[data-theme="light"] .game-item, html[data-theme="light"] .game-tile,',
        'html[data-theme="light"] .feedback-card, html[data-theme="light"] .clock-card, html[data-theme="light"] .clock-widget,',
        'html[data-theme="light"] .home-card, html[data-theme="light"] .feature-card, html[data-theme="light"] .account-card,',
        'html[data-theme="light"] .profile-card, html[data-theme="light"] .share-box, html[data-theme="light"] .login-box,',
        'html[data-theme="light"] .product-card, html[data-theme="light"] .stat-card, html[data-theme="light"] .board-card,',
        'html[data-theme="light"] .modal, html[data-theme="light"] .dialog, html[data-theme="light"] .popup{',
        '  background:rgba(255,255,255,0.62) !important;',
        '  border-color:rgba(120,140,190,0.30) !important;',
        '  box-shadow:0 10px 34px rgba(60,80,140,.14), inset 0 1px 0 rgba(255,255,255,0.85) !important;',
        '  color:#1c2333 !important;',
        '}',
        /* 按钮：浅色玻璃 */
        'html[data-theme="light"] button, html[data-theme="light"] .btn, html[data-theme="light"] .btn-ghost,',
        'html[data-theme="light"] .vlog-btn, html[data-theme="light"] .comment-send{',
        '  background:rgba(255,255,255,0.72) !important;',
        '  color:#0a5fb0 !important;',
        '  border:1px solid rgba(10,95,176,0.30) !important;',
        '}',
        'html[data-theme="light"] .btn-primary, html[data-theme="light"] .cyber-btn{',
        '  background:linear-gradient(135deg,#0a84d0,#8a3fd8) !important;',
        '  color:#fff !important;',
        '  border:none !important;',
        '}',
        'html[data-theme="light"] .login-prompt-btn{background:linear-gradient(90deg,#0a84d0,#8a3fd8) !important;color:#fff !important;}',
        /* 输入控件 */
        'html[data-theme="light"] input, html[data-theme="light"] select, html[data-theme="light"] textarea,',
        'html[data-theme="light"] .comment-input, html[data-theme="light"] .md-textarea{',
        '  background:rgba(255,255,255,0.80) !important;',
        '  color:#1c2333 !important;',
        '  border-color:rgba(10,95,176,0.30) !important;',
        '}',
        'html[data-theme="light"] input::placeholder, html[data-theme="light"] textarea::placeholder{color:#8a94a8 !important;}',
        /* 文字色系：霓虹青/灰字 → 深蓝/中灰 */
        'html[data-theme="light"] .vlog-item-time{color:#6a7488 !important;}',
        'html[data-theme="light"] .vlog-item-author, html[data-theme="light"] .stat-game,',
        'html[data-theme="light"] .board-card h4, html[data-theme="light"] .game-card h3{',
        '  color:#0a5fb0 !important;',
        '}',
        'html[data-theme="light"] .game-card p, html[data-theme="light"] .vlog-item-content,',
        'html[data-theme="light"] .p-readme, html[data-theme="light"] .file-name{color:#3a4258 !important;}',
        'html[data-theme="light"] .board-score, html[data-theme="light"] .stat-score{color:#0a5fb0 !important;text-shadow:none !important;}',
        'html[data-theme="light"] .board-row{color:#2a3245 !important;}',
        'html[data-theme="light"] .board-name{color:#2a3245 !important;}',
        'html[data-theme="light"] .board-rank{background:rgba(10,95,176,0.10) !important;color:#3a5a8a !important;}',
        'html[data-theme="light"] .stat-score small, html[data-theme="light"] .board-empty{color:#8a94a8 !important;}',
        /* Markdown 元素 */
        'html[data-theme="light"] .md-body code{background:rgba(10,95,176,0.08) !important;border-color:rgba(10,95,176,0.22) !important;color:#0a5fb0 !important;}',
        'html[data-theme="light"] .md-body pre{background:rgba(240,243,250,0.9) !important;border-color:rgba(120,140,190,0.3) !important;}',
        'html[data-theme="light"] .md-body pre code{color:#2a3245 !important;}',
        'html[data-theme="light"] .md-body blockquote{background:rgba(138,63,216,0.06) !important;color:#4a5268 !important;}',
        'html[data-theme="light"] .md-body h1, html[data-theme="light"] .md-body h2, html[data-theme="light"] .md-body h3{color:#0a5fb0 !important;}',
        /* 通用兜底：a 链接和剩余文字 */
        'html[data-theme="light"] a{color:#0a6fd0 !important;}',
        'html[data-theme="light"] .site-footer{color:#6a7488 !important;}',
        'html[data-theme="light"] .site-footer a{color:#0a6fd0 !important;}',
        /* 主题选择/设置控件 */
        'html[data-theme="light"] .material-btn{background:rgba(255,255,255,0.6) !important;color:#2a3245 !important;border:1px solid rgba(120,140,190,0.35) !important;}',
        'html[data-theme="light"] .material-btn.active{background:linear-gradient(135deg,#0a84d0,#8a3fd8) !important;color:#fff !important;}',
        /* 悬浮导航栏链接（navbar.js 硬编码青色，需单独覆盖） */
        'html[data-theme="light"] .glass-nav a, html[data-theme="light"] .glass-nav .nav-link{color:#0a5fb0 !important;}',
        'html[data-theme="light"] .glass-nav a.active, html[data-theme="light"] .glass-nav a:hover{color:#fff !important;background:rgba(10,132,208,0.85) !important;}',
        /* 账号菜单（account.js 注入） */
        'html[data-theme="light"] .acct-dropdown, html[data-theme="light"] .acct-menu{background:rgba(255,255,255,0.92) !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.30) !important;}',
        'html[data-theme="light"] .acct-btn, html[data-theme="light"] .acct-dropdown a{color:#0a5fb0 !important;}',
        /* 登录页变量（login.php 使用 --cyan/--magenta/--dark） */
        'html[data-theme="light"]{--cyan:#0a84d0;--magenta:#8a3fd8;--dark:#eef1f7;}',
        /* ===== 小游戏浅色化：斗地主 / 斗兽棋 / 2048 ===== */
        'html[data-theme="light"] .game-bg{background:linear-gradient(160deg,#eef2f9 0%,#e4eaf6 55%,#dfe6f4 100%) !important;}',
        'html[data-theme="light"] .lobby-card, html[data-theme="light"] .waiting-card{background:rgba(255,255,255,0.72) !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.30) !important;}',
        'html[data-theme="light"] .game-title{color:#0a5fb0 !important;text-shadow:none !important;}',
        'html[data-theme="light"] .lobby-sub, html[data-theme="light"] .waiting-sub, html[data-theme="light"] .waiting-tip,',
        'html[data-theme="light"] .room-meta, html[data-theme="light"] .room-players, html[data-theme="light"] .room-id,',
        'html[data-theme="light"] .control-label, html[data-theme="light"] .game-tip, html[data-theme="light"] .game-info,',
        'html[data-theme="light"] .login-tip, html[data-theme="light"] .score-label{color:#5a6478 !important;}',
        'html[data-theme="light"] .room-item, html[data-theme="light"] .waiting-player, html[data-theme="light"] .seat{background:rgba(255,255,255,0.60) !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.28) !important;}',
        'html[data-theme="light"] .player-name, html[data-theme="light"] .player-cards, html[data-theme="light"] .seat-name,',
        'html[data-theme="light"] .waiting-name, html[data-theme="light"] .owner-tag{color:#1c2333 !important;}',
        'html[data-theme="light"] .room-join-btn:disabled{background:rgba(140,150,170,0.35) !important;color:#6a7488 !important;}',
        'html[data-theme="light"] .card-back{background:linear-gradient(135deg,#5b8def,#8a3fd8) !important;border-color:rgba(255,255,255,0.65) !important;}',
        'html[data-theme="light"] .table-ellipse{background:radial-gradient(ellipse at center, rgba(90,140,220,0.20) 0%, rgba(138,63,216,0.10) 50%, transparent 70%) !important;}',
        'html[data-theme="light"] .toast{background:rgba(255,255,255,0.95) !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.30) !important;}',
        'html[data-theme="light"] .result-overlay, html[data-theme="light"] .call-overlay, html[data-theme="light"] .disbanded-overlay,',
        'html[data-theme="light"] .game-overlay, html[data-theme="light"] .login-overlay{background:rgba(238,241,247,0.86) !important;}',
        'html[data-theme="light"] .call-box, html[data-theme="light"] .result-box, html[data-theme="light"] .disbanded-box,',
        'html[data-theme="light"] .overlay-content, html[data-theme="light"] .login-box{background:rgba(255,255,255,0.94) !important;color:#1c2333 !important;}',
        'html[data-theme="light"] .call-box h2, html[data-theme="light"] #result-title, html[data-theme="light"] .disbanded-box h1,',
        'html[data-theme="light"] .final-score, html[data-theme="light"] .score-value{color:#0a5fb0 !important;}',
        /* 2048 棋盘容器 */
        'html[data-theme="light"] .game-container, html[data-theme="light"] .board-wrapper, html[data-theme="light"] .scores,',
        'html[data-theme="light"] .score-box, html[data-theme="light"] .game-controls{background:rgba(255,255,255,0.70) !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.28) !important;}',
        'html[data-theme="light"] .board, html[data-theme="light"] .grid-bg{background:rgba(226,232,244,0.95) !important;}',
        'html[data-theme="light"] .grid-cell{background:rgba(255,255,255,0.85) !important;}',

        /* 卡片/面板：圆角 + 阴影 + 字体 */
        'html[data-theme] .glass-card, html[data-theme] .center-card, html[data-theme] .card,',
        'html[data-theme] .panel, html[data-theme] .box, html[data-theme] .vlog-item,',
        'html[data-theme] .vlog-card, html[data-theme] .game-card, html[data-theme] .game-item,',
        'html[data-theme] .game-tile, html[data-theme] .feedback-card, html[data-theme] .clock-card,',
        'html[data-theme] .clock-widget, html[data-theme] .home-card, html[data-theme] .feature-card,',
        'html[data-theme] .account-card, html[data-theme] .profile-card, html[data-theme] .share-box,',
        'html[data-theme] .login-box, html[data-theme] .product-card, html[data-theme] .modal,',
        'html[data-theme] .dialog, html[data-theme] .popup {',
        '  border-radius: var(--t-rc) !important;',
        '  box-shadow: var(--t-sh) !important;',
        '  font-family: var(--t-f) !important;',
        '}',
        /* 按钮 */
        'html[data-theme] button, html[data-theme] .btn, html[data-theme] .btn-primary,',
        'html[data-theme] .btn-ghost, html[data-theme] .cyber-btn, html[data-theme] .p-btn {',
        '  border-radius: var(--t-rb) !important;',
        '  font-family: var(--t-f) !important;',
        '}',
        /* 输入控件 */
        'html[data-theme] input, html[data-theme] select, html[data-theme] textarea {',
        '  border-radius: var(--t-ri) !important;',
        '  font-family: var(--t-f) !important;',
        '}',
        /* 悬浮导航栏 */
        'html[data-theme] .glass-nav {',
        '  border-radius: var(--t-rn) !important;',
        '  font-family: var(--t-f) !important;',
        '}',

        /* macOS 26：更强的玻璃感（白边 + 顶部高光） */
        'html[data-theme="macos26"] .glass-card, html[data-theme="macos26"] .card,',
        'html[data-theme="macos26"] .center-card, html[data-theme="macos26"] .vlog-item,',
        'html[data-theme="macos26"] .game-card, html[data-theme="macos26"] .product-card {',
        '  border-color: rgba(255,255,255,0.30) !important;',
        '  box-shadow: var(--t-sh), inset 0 1px 0 rgba(255,255,255,0.30) !important;',
        '}',

        /* Windows 9.x：实色不透明 + 立体斜切边框，取消毛玻璃 */
        'html[data-theme="win9x"] .glass-card, html[data-theme="win9x"] .center-card, html[data-theme="win9x"] .card,',
        'html[data-theme="win9x"] .panel, html[data-theme="win9x"] .box, html[data-theme="win9x"] .vlog-item,',
        'html[data-theme="win9x"] .game-card, html[data-theme="win9x"] .product-card, html[data-theme="win9x"] .modal,',
        'html[data-theme="win9x"] .dialog, html[data-theme="win9x"] .popup {',
        '  background: #2b2b2b !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  border: 2px solid !important;',
        '  border-color: #7a7a7a #161616 #161616 #7a7a7a !important;',
        '  box-shadow: none !important;',
        '}',
        'html[data-theme="win9x"] button, html[data-theme="win9x"] .btn {',
        '  background: #3a3a3a !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  border: 2px solid !important;',
        '  border-color: #8a8a8a #1c1c1c #1c1c1c #8a8a8a !important;',
        '}',
        'html[data-theme="win9x"] .glass-nav {',
        '  background: #2b2b2b !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  border: 2px solid !important;',
        '  border-color: #7a7a7a #161616 #161616 #7a7a7a !important;',
        '}',
        'html[data-theme="win9x"] input, html[data-theme="win9x"] select, html[data-theme="win9x"] textarea {',
        '  background: #161616 !important;',
        '  border: 2px solid !important;',
        '  border-color: #161616 #7a7a7a #7a7a7a #161616 !important;',
        '}',

        /* ============================================================
         *  第二轮补齐：全局悬浮控件 / 登录弹窗 / 开关 / 下拉 / 排行榜
         * ============================================================ */
        /* --- 全局悬浮控件（语言/主题/配色/刷新/账号）跟主题 --- */
        'html[data-theme] #i18n-toggle, html[data-theme] #theme-toggle, html[data-theme] #color-toggle,' +
        'html[data-theme] #refresh-toggle, html[data-theme] #acct-btn{' +
        '  border-radius:var(--t-rn) !important;font-family:var(--t-f) !important;}',
        'html[data-theme="light"] #i18n-toggle, html[data-theme="light"] #refresh-toggle{' +
        '  background:rgba(255,255,255,0.80) !important;border-color:rgba(10,95,176,0.30) !important;' +
        '  color:#0a5fb0 !important;box-shadow:0 4px 14px rgba(60,80,140,0.18) !important;}',
        'html[data-theme="light"] #i18n-toggle span{color:rgba(10,95,176,0.55) !important;}',
        'html[data-theme="light"] #i18n-toggle span.active{color:#0a5fb0 !important;background:rgba(10,95,176,0.15) !important;text-shadow:none !important;}',
        'html[data-theme="light"] #i18n-toggle i{color:rgba(10,95,176,0.30) !important;}',
        'html[data-theme="light"] #acct-btn{background:rgba(255,255,255,0.80) !important;color:#0a5fb0 !important;' +
        '  border-color:rgba(10,95,176,0.30) !important;box-shadow:0 4px 14px rgba(60,80,140,0.18) !important;}',
        /* Windows 10：控件高光为银色，实色浅灰按钮 */
        'html[data-theme="win10"] #i18n-toggle, html[data-theme="win10"] #theme-toggle,' +
        'html[data-theme="win10"] #color-toggle, html[data-theme="win10"] #refresh-toggle, html[data-theme="win10"] #acct-btn{' +
        '  background:#f0f0f0 !important;color:#1a1a1a !important;border:1px solid #b5b5b5 !important;' +
        '  box-shadow:inset 0 1px 0 rgba(255,255,255,0.9),0 2px 6px rgba(0,0,0,0.25) !important;' +
        '  -webkit-backdrop-filter:none !important;backdrop-filter:none !important;}',
        /* Windows 9.x：3D 凸起实色块 */
        'html[data-theme="win9x"] #i18n-toggle, html[data-theme="win9x"] #theme-toggle,' +
        'html[data-theme="win9x"] #color-toggle, html[data-theme="win9x"] #refresh-toggle, html[data-theme="win9x"] #acct-btn{' +
        '  background:#3a3a3a !important;color:#eaeaea !important;border:2px solid !important;' +
        '  border-color:#8a8a8a #1c1c1c #1c1c1c #8a8a8a !important;box-shadow:none !important;' +
        '  -webkit-backdrop-filter:none !important;backdrop-filter:none !important;}',
        /* GNOME：实色深灰 */
        'html[data-theme="gnome"] #i18n-toggle, html[data-theme="gnome"] #theme-toggle,' +
        'html[data-theme="gnome"] #color-toggle, html[data-theme="gnome"] #refresh-toggle, html[data-theme="gnome"] #acct-btn{' +
        '  background:#353535 !important;color:#f2f2f2 !important;border:1px solid rgba(255,255,255,0.14) !important;}',
        /* Win10 全局控件：银色高光取代霓虹青光 */
        'html[data-theme="win10"] button, html[data-theme="win10"] .btn{' +
        '  box-shadow:inset 0 1px 0 rgba(255,255,255,0.50) !important;}',
        'html[data-theme="win10"] button:hover, html[data-theme="win10"] .btn:hover,' +
        'html[data-theme="win10"] input:hover, html[data-theme="win10"] select:hover, html[data-theme="win10"] textarea:hover,' +
        'html[data-theme="win10"] input:focus, html[data-theme="win10"] select:focus, html[data-theme="win10"] textarea:focus,' +
        'html[data-theme="win10"] .acct-input:focus{'+
        '  box-shadow:inset 0 1px 0 rgba(255,255,255,0.55),0 0 8px rgba(210,216,222,0.55) !important;' +
        '  outline-color:#c9cfd6 !important;}',
        'html[data-theme="win10"] .material-btn.active{background:#0078d7 !important;color:#fff !important;' +
        '  border-color:#0078d7 !important;border-radius:0 !important;box-shadow:inset 0 1px 0 rgba(255,255,255,0.35) !important;}',
        'html[data-theme="win9x"] .material-btn.active{background:#3a3a3a !important;color:#fff !important;' +
        '  border:2px solid !important;border-color:#161616 #8a8a8a #8a8a8a #161616 !important;box-shadow:none !important;border-radius:0 !important;}',
        /* --- 开关（apple-switch）：外形统一为胶囊，杜绝"方角套圆角" --- */
        'html[data-theme] .apple-switch, html[data-theme] .apple-switch:focus-visible,' +
        'html[data-theme] .apple-switch-track{border-radius:16px !important;}',
        'html[data-theme] .apple-switch{background:transparent !important;border:none !important;box-shadow:none !important;}',
        /* --- 下拉框：触发器与选项统一圆角，杜绝嵌套圆角不一致 --- */
        'html[data-theme] .custom-select-trigger{border-radius:var(--t-ri) !important;font-family:var(--t-f) !important;}',
        'html[data-theme]:not([data-theme="light"]) .custom-select-trigger{' +
        '  background:rgba(30,30,30,0.94) !important;color:#eaf6ff !important;border-color:rgba(255,255,255,0.18) !important;}',
        'html[data-theme="light"] .custom-select-trigger{' +
        '  background:#ffffff !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.35) !important;}',
        'html[data-theme="win9x"] .custom-select-trigger, html[data-theme="win9x"] .custom-select-dropdown{' +
        '  background:#161616 !important;color:#eaeaea !important;border:2px solid !important;' +
        '  border-color:#161616 #7a7a7a #7a7a7a #161616 !important;box-shadow:none !important;backdrop-filter:none !important;}',
        /* --- 登录弹窗 / 账号控件跟主题（修复登录框恒为 24px 圆角） --- */
        'html[data-theme] .acct-modal{border-radius:var(--t-rc) !important;font-family:var(--t-f) !important;}',
        'html[data-theme] .acct-input, html[data-theme] .acct-tab, html[data-theme] .acct-submit,' +
        'html[data-theme] .acct-error, html[data-theme] .acct-success{border-radius:var(--t-rb) !important;}',
        'html[data-theme]:not([data-theme="light"]) .acct-modal{background:rgba(28,28,32,0.96) !important;border-color:rgba(255,255,255,0.18) !important;}',
        'html[data-theme="light"] .acct-modal{background:rgba(255,255,255,0.94) !important;color:#1c2333 !important;border-color:rgba(120,140,190,0.35) !important;}',
        'html[data-theme="win9x"] .acct-modal{background:#2b2b2b !important;backdrop-filter:none !important;' +
        '  -webkit-backdrop-filter:none !important;border:2px solid !important;' +
        '  border-color:#7a7a7a #161616 #161616 #7a7a7a !important;box-shadow:none !important;}',
        /* --- 小游戏排行榜 / 游戏卡片：非浅色主题下文字转主题色，Win9x 实色 --- */
        'html[data-theme="light"] .board-title{color:#0a5fb0 !important;text-shadow:none !important;}',
        'html[data-theme="win10"] .board-title, html[data-theme="win9x"] .board-title,' +
        'html[data-theme="win10"] .game-card h3, html[data-theme="win9x"] .game-card h3,' +
        'html[data-theme="win10"] .board-card h4, html[data-theme="win9x"] .board-card h4,' +
        'html[data-theme="win10"] .board-score, html[data-theme="win9x"] .board-score,' +
        'html[data-theme="win10"] .subtitle, html[data-theme="win9x"] .subtitle{' +
        '  color:#d8dce2 !important;text-shadow:none !important;}',
        'html[data-theme="win9x"] .board-card{background:#2b2b2b !important;backdrop-filter:none !important;' +
        '  -webkit-backdrop-filter:none !important;border:2px solid !important;' +
        '  border-color:#7a7a7a #161616 #161616 #7a7a7a !important;box-shadow:none !important;}',
        /* --- 小屏：悬浮控件列下移，避让换行后的导航栏 --- */
        '@media (max-width:640px){',
        '  #i18n-toggle{top:110px !important;}',
        '  #theme-toggle{top:154px !important;}',
        '  #color-toggle{top:200px !important;}',
        '  #refresh-toggle{top:246px !important;}',
        '}'
    ].join('\n');

    // 注入样式
    var styleEl = document.createElement('style');
    styleEl.textContent = css;
    styleEl.id = 'slexion-material-system';
    document.head.appendChild(styleEl);

    // 应用已保存的主题
    applyTheme(localStorage.getItem('slexion_theme') || '');

})();
