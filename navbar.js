/* ============================================================
 *  Slexion 全站悬浮 Liquid Glass 导航栏
 *  用法：在每个页面 </body> 前、i18n.js 之前引入
 *    <script src="/navbar.js"></script>
 *    <script src="/i18n.js"></script>
 * ============================================================ */
(function () {
    'use strict';
    /* ---------- 资源版本号：更新注入的脚本后必须同步递增，绕过浏览器 12h 缓存 ---------- */
    var ASSET_VER = '20260925.1';

    /* ---------- 自动注入全站动画 ---------- */
    (function loadAnimations() {
        if (window.__animationsLoaded) return;
        window.__animationsLoaded = true;
        var s = document.createElement('script');
        s.src = '/animations.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();

    /* ---------- 自动注入全站 UI 材质系统 ---------- */
    (function loadMaterialSystem() {
        if (window.__materialSystemLoaded) return;
        window.__materialSystemLoaded = true;
        var s = document.createElement('script');
        s.src = '/material.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();

    /* ---------- 自动注入 OS26 Liquid Glass 引擎（材质为 liquidglass 时激活） ---------- */
    (function loadLiquidGlass() {
        if (window.__lg26Loaded) return;
        window.__lg26Loaded = true;
        var s = document.createElement('script');
        s.src = '/liquid-glass.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();

    /* ---------- 自动注入光标光效（Win10 风格：光斑跟随 + 近距控件发光，仅鼠标设备） ---------- */
    (function loadCursorGlow() {
        if (window.__cursorGlowLoaded) return;
        window.__cursorGlowLoaded = true;
        var s = document.createElement('script');
        s.src = '/cursor-glow.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();

    /* ---------- 自动注入通用弹窗拖动（全站弹窗可拖动，鼠标+触屏） ---------- */
    (function loadDraggable() {
        if (window.__draggableLoaded) return;
        window.__draggableLoaded = true;
        var s = document.createElement('script');
        s.src = '/draggable.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();

    /* ---------- 自动注入深浅色主题切换按钮 ---------- */
    (function loadThemeToggle() {
        if (window.__themeToggleLoaded) return;
        window.__themeToggleLoaded = true;
        var s = document.createElement('script');
        s.src = '/theme.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();



    /* ---------- 自动注入全站触屏增强 ---------- */
    (function loadTouchSupport() {
        if (window.__touchLoaded) return;
        window.__touchLoaded = true;
        var s = document.createElement('script');
        s.src = '/touch.js?v=' + ASSET_VER;
        s.defer = true;
        document.head.appendChild(s);
    })();
    var NAV_ITEMS = [
        { href: '/home',          zh: '主页',       en: 'Home' },
        { href: '/products',      zh: '产品',       en: 'Products' },
        { href: '/vlog',          zh: 'VLOG',       en: 'VLOG' },
        { href: '/feedback',      zh: '反馈',       en: 'Feedback' },
        { href: '/games',         zh: '小游戏',     en: 'Games' },
        { href: '/clock',         zh: '时钟',       en: 'Clock' },
        { href: '/accountcenter', zh: '用户中心',   en: 'User Center' },
        { href: '/eula/eula.html', zh: 'EULA',     en: 'EULA' }
    ];

    /* ---------- 注入 CSS ---------- */
    var css = [
        '.glass-nav{',
        '  position:fixed;top:14px;left:50%;transform:translateX(-50%);',
        '  display:flex;align-items:center;gap:4px;',
        '  padding:7px 10px;',
        '  background:rgba(255,255,255,0.08);',
        '  -webkit-backdrop-filter:blur(22px) saturate(180%) brightness(1.12);',
        '  backdrop-filter:blur(22px) saturate(180%) brightness(1.12);',
        '  border:1px solid rgba(255,255,255,0.18);',
        '  border-radius:999px;',
        '  box-shadow:0 8px 32px rgba(0,0,0,0.45),inset 0 1px 0 rgba(255,255,255,0.28),inset 0 -1px 0 rgba(0,0,0,0.10);',
        '  z-index:10000;',
        '  max-width:calc(100vw - 180px);',
        '  overflow-x:auto;overflow-y:hidden;',
        '  scrollbar-width:none;',
        '  -webkit-overflow-scrolling:touch;',
        '}',
        '.glass-nav::-webkit-scrollbar{display:none;}',
        '.glass-nav a{',
        '  display:inline-flex;align-items:center;justify-content:center;',
        '  padding:8px 18px;',
        '  border-radius:999px;',
        '  color:rgba(255,255,255,0.82);',
        '  text-decoration:none;',
        '  font-size:15px;',
        '  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;',
        '  white-space:nowrap;',
        '  transition:background .25s ease,color .25s ease,box-shadow .25s ease,transform .28s cubic-bezier(.34,1.56,.64,1);',
        '}',
        '@media (hover:hover) and (pointer:fine){',
        '.glass-nav a:hover{',
        '  background:rgba(255,255,255,0.14);',
        '  color:#fff;',
        '  transform:scale(1.06);',
        '}',
        '}',
        '.glass-nav a:active{transform:scale(0.96);}',
        '.glass-nav a.active{',
        '  background:linear-gradient(135deg,#00e5ff,#ff00ff);',
        '  color:#000;',
        '  font-weight:600;',
        '  box-shadow:0 4px 16px rgba(0,229,255,0.35);',
        '}',
        'body.glass-nav-loaded{padding-top:76px;}',
        '@media (max-width:900px){',
        '  .glass-nav{gap:2px;padding:6px 8px;flex-wrap:wrap;justify-content:center;}',
        '  .glass-nav a{padding:7px 14px;font-size:13px;}',
        '  body.glass-nav-loaded{padding-top:112px;}',
        '}',
        '@media (max-width:640px){',
        '  /* 小屏：导航允许换行，不再横向截断 */',
        '  .glass-nav{top:8px;left:12px;transform:none;gap:2px;padding:5px 8px;max-width:calc(100vw - 24px);flex-wrap:wrap;justify-content:center;}',
        '  .glass-nav a{padding:6px 10px;font-size:12px;}',
        '  body.glass-nav-loaded{padding-top:96px;}',
        '}',
        '/* ===== 全站全局圆角 ===== */',
        'button, input[type="button"], input[type="submit"], input[type="reset"], .btn { border-radius: 10px !important; }',
        'input, select, textarea { border-radius: 8px; }',
        '.card, .panel, .box, .modal, .dialog, .popup { border-radius: 16px; }',
        'img { border-radius: 8px; }',
        '/* ===== 全站底部版权 ===== */',
        '.site-footer{',
        '  text-align:center;padding:20px 16px 24px;',
        '  color:rgba(255,255,255,0.45);font-size:13px;',
        '  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;',
        '  position:relative;z-index:1;',
        '  margin-top:20px;',
        '}',
        '.site-footer a{color:rgba(0,229,255,0.7);text-decoration:none;}',
        '.site-footer a:hover{color:#00e5ff;}',
        '.site-footer .footer-sep{margin:0 8px;opacity:.4;}',
        '/* ===== flex 布局页面页脚修复（防止被挤到一侧） ===== */',
        'body.footer-flex-fix{flex-wrap:wrap;}',
        'body.footer-flex-fix .site-footer{flex-basis:100%;flex-shrink:0;}',
        '/* ===== 触屏优化：去点击高亮 + 消除双击缩放延迟 ===== */',
        'html{-webkit-tap-highlight-color:transparent;}',
        'a, button, [role=button], input, select, textarea, label { touch-action: manipulation; }',
        '/* ===== 全站控件 hover 弹性放大（仅鼠标设备；触屏 :hover 会粘住不放） ===== */',
        '@media (hover:hover) and (pointer:fine){',
        'button:hover,.btn:hover,.card:hover,.panel:hover,.box:hover,.item:hover,.tab:hover,.chip:hover,.icon-btn:hover,[role=button]:hover,.game-card:hover,.vlog-item:hover,.stat-card:hover,.center-card:hover,.auth-tab:hover,.acct-tab:hover,.acct-dd-item:hover,.btn-primary:hover,.btn-ghost:hover,.submit-btn:hover{',
        '  transform:scale(1.04);',
        '  transition:transform .22s cubic-bezier(.34,1.56,.64,1),background .2s ease,box-shadow .2s ease;',
        '}',
        '}',
        'button:active,.btn:active,.card:active,.panel:active,.item:active,.tab:active,.chip:active,.icon-btn:active,[role=button]:active,.btn-primary:active,.btn-ghost:active,.submit-btn:active{transform:scale(0.97);}',
        '/* 输入框/下拉/文本域 hover 只发光不放大（仅鼠标设备） */',
        '@media (hover:hover) and (pointer:fine){',
        'input:hover,select:hover,textarea:hover{',
        '  box-shadow:0 0 12px rgba(0,229,255,.45) !important;',
        '  outline:1px solid rgba(0,229,255,.5);outline-offset:-1px;',
        '  transition:box-shadow .15s ease,outline-color .15s ease;',
        '}',
        '}',
        /* 触屏/键盘聚焦发光（触屏设备没有 hover，用 focus 补齐反馈） */
        'input:focus,select:focus,textarea:focus{',
        '  box-shadow:0 0 14px rgba(0,229,255,.5) !important;',
        '  outline:1px solid rgba(0,229,255,.55);outline-offset:-1px;',
        '}',
        'label:hover{cursor:pointer;}',
    ].join('\n');

    /* ---------- 通用拖动函数 ---------- */
    function makeDraggable(el, storageKey, onMove) {
        var dragging = false, moved = false;
        var startX, startY, origX, origY;
        try {
            var saved = localStorage.getItem(storageKey);
            if (saved) {
                var pos = JSON.parse(saved);
                // 边界约束（防止历史异常数据把元素恢复到屏幕外）
                pos.x = Math.max(0, Math.min(window.innerWidth - el.offsetWidth, pos.x));
                pos.y = Math.max(0, Math.min(window.innerHeight - el.offsetHeight, pos.y));
                el.style.left = pos.x + 'px';
                el.style.top = pos.y + 'px';
                el.style.transform = 'none';
                el.style.right = 'auto';
                if (onMove) onMove(pos.x, pos.y);
            }
        } catch(e) {}
        function start(e) {
            var touch = e.touches ? e.touches[0] : e;
            dragging = true; moved = false;
            startX = touch.clientX; startY = touch.clientY;
            var rect = el.getBoundingClientRect();
            origX = rect.left; origY = rect.top;
            el.style.transition = 'none';
            el.style.cursor = 'grabbing';
            /* 不在 touchstart 阻止默认行为，否则触屏点击导航链接会失效 */
        }
        function move(e) {
            if (!dragging) return;
            var touch = e.touches ? e.touches[0] : e;
            var dx = touch.clientX - startX, dy = touch.clientY - startY;
            if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            moved = true;
            if (e.cancelable) e.preventDefault();
            var nx = Math.max(0, Math.min(window.innerWidth - el.offsetWidth, origX + dx));
            var ny = Math.max(0, Math.min(window.innerHeight - el.offsetHeight, origY + dy));
            el.style.left = nx + 'px';
            el.style.top = ny + 'px';
            el.style.transform = 'none';
            el.style.right = 'auto';
            if (onMove) onMove(nx, ny);
        }
        function end() {
            if (!dragging) return;
            dragging = false;
            el.style.transition = '';
            el.style.cursor = '';
            if (moved) {
                var rect = el.getBoundingClientRect();
                try { localStorage.setItem(storageKey, JSON.stringify({x: rect.left, y: rect.top})); } catch(e) {}
                setTimeout(function(){ moved = false; }, 150);
            }
        }
        el.addEventListener('mousedown', start);
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', end);
        el.addEventListener('touchstart', start, {passive:false});
        document.addEventListener('touchmove', move, {passive:false});
        document.addEventListener('touchend', end);
        el.addEventListener('click', function(e) {
            if (moved) { e.stopPropagation(); e.preventDefault(); }
        }, true);
    }
    var styleEl = document.createElement('style');
    styleEl.textContent = css;
    document.head.appendChild(styleEl);

    /* ---------- 构建导航 HTML ---------- */
    var nav = document.createElement('nav');
    nav.className = 'glass-nav';
    nav.setAttribute('aria-label', 'Site navigation');

    var currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (currentPath === '/' || currentPath === '/index.html' || currentPath === '/home/home.html') {
        currentPath = '/home';
    }
    var pathMap = {
        '/vlog/vlog.php': '/vlog',
        '/feedback/feedback.html': '/feedback',
        '/littlegames/lg.html': '/games',
        '/macosclock/AboutmacOSClock.html': '/clock'
    };
    if (pathMap[currentPath]) currentPath = pathMap[currentPath];

    NAV_ITEMS.forEach(function (item) {
        var a = document.createElement('a');
        a.href = item.href;
        a.textContent = item.zh;
        a.setAttribute('data-en', item.en);
        a.setAttribute('data-zh', item.zh);
        var norm = item.href.replace(/\/+$/, '');
        if (currentPath === norm || currentPath.endsWith(norm)) {
            a.className = 'active';
        }
        nav.appendChild(a);
    });

    /* ---------- 加载 busuanzi 统计 ---------- */
    (function loadBusuanzi() {
        if (window.__busuanzi_loaded) return;
        window.__busuanzi_loaded = true;
        var s = document.createElement('script');
        s.async = true;
        s.src = '//busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js';
        document.head.appendChild(s);
    })();

    /* ---------- 语言同步：主动监听 i18nchange + 轮询兜底 ---------- */
    var lastLang = null;
    function syncNavLang(lang) {
        if (lang === lastLang) return;
        lastLang = lang;
        var en = (lang === 'en');
        nav.querySelectorAll('a').forEach(function (a, i) {
            if (NAV_ITEMS[i]) {
                a.textContent = en ? NAV_ITEMS[i].en : NAV_ITEMS[i].zh;
            }
        });
    }
    // 轮询检查语言状态（兜底，防止事件丢失）
    function pollLang() {
        if (window.I18N && window.I18N.lang) {
            syncNavLang(window.I18N.lang);
        }
    }
    pollLang();
    setInterval(pollLang, 500);
    window.addEventListener('i18nchange', function (e) {
        syncNavLang(e.detail.lang);
    });

    /* ---------- 插入到 body 最前面 ---------- */
    function inject() {
        if (document.body) {
            document.body.insertBefore(nav, document.body.firstChild);
            document.body.classList.add('glass-nav-loaded');
            makeDraggable(nav, 'slexion_nav_pos');
            // 注入底部版权
            injectFooter();
        } else {
            document.addEventListener('DOMContentLoaded', inject, { once: true });
        }
    }

    /* ---------- 注入底部版权 ---------- */
    function injectFooter() {
        // 避免重复注入
        if (document.querySelector('.site-footer')) return;
        var footer = document.createElement('footer');
        footer.className = 'site-footer';
        footer.innerHTML = 'Copyright © Slexion 2026' +
            '<span class="footer-sep">|</span>' +
            '<a href="/eula/eula.html" data-en="User Agreement">用户协议</a>' +
            '<span class="footer-sep">|</span>' +
            '<a href="/feedback/feedback.html" data-en="Feedback">意见反馈</a>' +
            '<span class="footer-sep">|</span>' +
            '<a href="https://github.com/SlexionEX/Slexion-Web" target="_blank" rel="noopener">GitHub</a>' +
            '<span class="footer-sep">|</span>' +
            '<span class="footer-stats">' +
            '<span data-en="Views">总访问</span> <span id="busuanzi_value_site_pv">-</span>' +
            '<span class="footer-sep">·</span>' +
            '<span data-en="Visitors">访客</span> <span id="busuanzi_value_site_uv">-</span>' +
            '</span>';
        // 插入到 body 最后
        document.body.appendChild(footer);

        // flex 布局页面：让页脚独占一行（防止被挤到一侧）
        try {
            var bdStyle = window.getComputedStyle(document.body);
            if (bdStyle.display === 'flex' || bdStyle.display === 'inline-flex') {
                document.body.classList.add('footer-flex-fix');
            }
        } catch (e) { /* 静默失败 */ }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', inject, { once: true });
    } else {
        inject();
    }
})();
