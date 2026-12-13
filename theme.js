/* ============================================================
 *  Slexion 全站深浅色主题切换（悬浮按钮）
 *  用法：由 navbar.js 自动注入，无需在页面手动引入
 *  存储：
 *    slexion_theme      当前主题（'' = 默认深色，'light' = 浅色，或 win11/macos26 等）
 *    slexion_theme_prev 进入浅色前的主题，切回深色时恢复
 *    slexion_theme_pos  按钮拖动位置
 *  切换后派发 themechange 事件，material.js 会同步材质变量
 * ============================================================ */
(function () {
    'use strict';

    var KEY = 'slexion_theme';
    var PREV_KEY = 'slexion_theme_prev';
    var POS_KEY = 'slexion_theme_pos';

    var SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
        '<circle cx="12" cy="12" r="4.2"/>' +
        '<path d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M19.2 4.8l-1.7 1.7M6.5 17.5l-1.7 1.7"/>' +
        '</svg>';
    var MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">' +
        '<path d="M20.5 14.8A8.6 8.6 0 1 1 9.2 3.5a6.9 6.9 0 0 0 11.3 11.3z"/>' +
        '</svg>';

    function read() {
        try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
    }
    function write(v) {
        try { localStorage.setItem(KEY, v); } catch (e) {}
    }
    function isLight() { return read() === 'light'; }

    function T(zh, en) {
        return (window.I18N && window.I18N.t) ? window.I18N.t(zh, en) : zh;
    }

    /* ---------- 切换主题 ---------- */
    function setTheme(next) {
        if (next === 'light') {
            var cur = read();
            if (cur && cur !== 'light') {
                try { localStorage.setItem(PREV_KEY, cur); } catch (e) {}
            }
            write('light');
        } else {
            var prev = '';
            try { prev = localStorage.getItem(PREV_KEY) || ''; } catch (e) {}
            write(prev);
        }
        var t = read();
        try {
            window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: t } }));
        } catch (e) {}
        update();
    }

    /* ---------- 拖动（与 i18n.js 同一套交互，位置独立存储） ---------- */
    function makeDraggable(el, storageKey) {
        var dragging = false, moved = false;
        var startX, startY, origX, origY;
        try {
            var saved = localStorage.getItem(storageKey);
            if (saved) {
                var pos = JSON.parse(saved);
                el.style.left = pos.x + 'px';
                el.style.top = pos.y + 'px';
                el.style.right = 'auto';
            }
        } catch (e) {}

        function start(e) {
            var touch = e.touches ? e.touches[0] : e;
            dragging = true; moved = false;
            startX = touch.clientX; startY = touch.clientY;
            var rect = el.getBoundingClientRect();
            origX = rect.left; origY = rect.top;
            el.style.transition = 'none';
            /* 注意：不要在 touchstart 里 preventDefault —— 否则浏览器不再派发
               后续 click，触屏上按钮会"点了没反应"。改为在 move 超过阈值后才接管。 */
        }
        function move(e) {
            if (!dragging) return;
            var touch = e.touches ? e.touches[0] : e;
            var dx = touch.clientX - startX, dy = touch.clientY - startY;
            /* 未超过阈值不介入，保证轻点仍能触发 click */
            if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            moved = true;
            if (e.cancelable) e.preventDefault();
            var nx = Math.max(0, Math.min(window.innerWidth - el.offsetWidth, origX + dx));
            var ny = Math.max(0, Math.min(window.innerHeight - el.offsetHeight, origY + dy));
            el.style.left = nx + 'px';
            el.style.top = ny + 'px';
            el.style.right = 'auto';
        }
        function end() {
            if (!dragging) return;
            dragging = false;
            el.style.transition = '';
            if (moved) {
                var rect = el.getBoundingClientRect();
                try { localStorage.setItem(storageKey, JSON.stringify({ x: rect.left, y: rect.top })); } catch (e) {}
                setTimeout(function () { moved = false; }, 150);
            }
        }
        el.addEventListener('mousedown', start);
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', end);
        el.addEventListener('touchstart', start, { passive: false });
        document.addEventListener('touchmove', move, { passive: false });
        document.addEventListener('touchend', end);
        el.addEventListener('click', function (e) {
            if (moved) { e.stopPropagation(); e.preventDefault(); }
        }, true);
    }

    /* ---------- 悬浮按钮 ---------- */
    function inject() {
        if (document.getElementById('theme-toggle')) return;
        var hasNav = !!document.querySelector('.cyber-nav, nav, .glass-nav');
        var d = document.createElement('div');
        d.id = 'theme-toggle';
        d.innerHTML = '<span class="tt-icon"></span>';
        d.style.cssText =
            'position:fixed;' +
            'top:' + (hasNav ? '114px' : '58px') + ';' +
            'right:16px;' +
            'z-index:10001;' +
            'display:flex;align-items:center;justify-content:center;' +
            'width:38px;height:38px;border-radius:999px;' +
            'background:rgba(255,255,255,0.10);' +
            '-webkit-backdrop-filter:blur(14px) saturate(160%) brightness(1.1);' +
            'backdrop-filter:blur(14px) saturate(160%) brightness(1.1);' +
            'border:1px solid rgba(255,255,255,0.22);' +
            'box-shadow:inset 0 1px 0 rgba(255,255,255,0.25),0 6px 18px rgba(0,0,0,0.35);' +
            'cursor:pointer;user-select:none;color:#eaf6ff;' +
            'transition:transform .18s, background .2s, color .2s, border-color .2s;';
        d.addEventListener('click', function () {
            setTheme(isLight() ? '' : 'light');
        });
        document.body.appendChild(d);
        makeDraggable(d, POS_KEY);

        var st = document.createElement('style');
        st.id = 'slexion-theme-toggle-style';
        st.textContent =
            '#theme-toggle .tt-icon{display:flex;align-items:center;justify-content:center;pointer-events:none;}' +
            '#theme-toggle .tt-icon svg{display:block;}' +
            '#theme-toggle:active{transform:scale(0.92);}' +
            'html[data-theme="light"] #theme-toggle{' +
            '  background:rgba(255,255,255,0.80) !important;' +
            '  border-color:rgba(10,95,176,0.30) !important;' +
            '  color:#0a5fb0 !important;' +
            '  box-shadow:0 4px 14px rgba(60,80,140,0.18) !important;' +
            '}';
        document.head.appendChild(st);
    }

    function update() {
        var el = document.getElementById('theme-toggle');
        if (!el) return;
        var light = isLight();
        var icon = el.querySelector('.tt-icon');
        if (icon) icon.innerHTML = light ? MOON : SUN;
        var tip = light ? T('切换到深色主题', 'Switch to dark theme') : T('切换到浅色主题', 'Switch to light theme');
        el.setAttribute('title', tip);
        el.setAttribute('aria-label', tip);
    }

    /* ============================================================
     *  自定义前景色 / 背景色
     *  存储：slexion_bg / slexion_fg（空 = 跟随主题默认）
     * ============================================================ */
    var BG_KEY = 'slexion_bg';
    var FG_KEY = 'slexion_fg';
    var STYLE_ID = 'slexion-user-colors';

    var BG_PRESETS = ['#0b0e14', '#141922', '#1d2430', '#222831', '#2b2b2b', '#eef1f7', '#f5f7fa', '#ffffff'];
    var FG_PRESETS = ['#eaf6ff', '#ffffff', '#00e5ff', '#8be9fd', '#ff6ec7', '#ffd166', '#1c2333', '#000000'];

    function hex2rgb(h) {
        h = String(h || '').replace('#', '');
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var n = parseInt(h, 16);
        if (isNaN(n)) return [0, 0, 0];
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    function mix(a, b, t) {
        return [
            Math.round(a[0] + (b[0] - a[0]) * t),
            Math.round(a[1] + (b[1] - a[1]) * t),
            Math.round(a[2] + (b[2] - a[2]) * t)
        ];
    }
    function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
    function lum(c) { return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }

    function getBg() { try { return localStorage.getItem(BG_KEY) || ''; } catch (e) { return ''; } }
    function getFg() { try { return localStorage.getItem(FG_KEY) || ''; } catch (e) { return ''; } }

    var CARD_SEL = [
        '.glass-card', '.center-card', '.card', '.panel', '.box', '.vlog-item', '.vlog-card',
        '.game-card', '.game-item', '.game-tile', '.feedback-card', '.clock-card', '.clock-widget',
        '.home-card', '.feature-card', '.account-card', '.profile-card', '.share-box', '.login-box',
        '.product-card', '.stat-card', '.board-card', '.modal', '.dialog', '.popup', '.overlay-content',
        '.lobby-card', '.waiting-card', '.room-item', '.seat', '.waiting-player', '.toast',
        '.result-box', '.call-box', '.disbanded-box', '.game-container', '.score-box', '.game-controls'
    ].join(',\n');
    var BTN_SEL = [
        'button', '.btn', '.btn-primary', '.btn-ghost', '.cyber-btn', '.p-btn', '.vlog-btn',
        '.comment-send', '.material-btn', '.acct-btn', '.room-join-btn', '.control-btn'
    ].join(',\n');

    function applyUserColors() {
        var bg = getBg(), fg = getFg();
        var old = document.getElementById(STYLE_ID);
        if (old) old.remove();
        if (!bg && !fg) {
            document.documentElement.removeAttribute('data-user-colors');
            return;
        }
        var bRgb = hex2rgb(bg), fRgb = hex2rgb(fg);
        if (!bg) bRgb = hex2rgb(lum(fRgb) > 0.5 ? '#eef1f7' : '#0b0e14');
        if (!fg) fRgb = hex2rgb(lum(bRgb) > 0.5 ? '#1c2333' : '#eaf6ff');
        var bgHex = 'rgb(' + bRgb.join(',') + ')';
        var fgHex = 'rgb(' + fRgb.join(',') + ')';
        var cardBg = rgba(mix(bRgb, fRgb, 0.10), 0.72);
        var cardSolid = rgba(mix(bRgb, fRgb, 0.16), 0.88);
        var border = rgba(mix(bRgb, fRgb, 0.45), 0.55);
        var muted = rgba(mix(fRgb, bRgb, 0.38), 1);

        document.documentElement.setAttribute('data-user-colors', '1');
        var st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = [
            'html[data-user-colors] body{background:' + bgHex + ' !important;background-image:none !important;color:' + fgHex + ' !important;}',
            'html[data-user-colors] body::before, html[data-user-colors] .blobs,',
            'html[data-user-colors] .bg-canvas{display:none !important;}',
            'html[data-user-colors] ' + CARD_SEL + '{background:' + cardBg + ' !important;color:' + fgHex + ' !important;border-color:' + border + ' !important;}',
            'html[data-user-colors] .glass-nav{background:' + cardSolid + ' !important;border-color:' + border + ' !important;}',
            'html[data-user-colors] .glass-nav a{color:' + fgHex + ' !important;}',
            'html[data-user-colors] .glass-nav a.active{background:' + fgHex + ' !important;color:' + bgHex + ' !important;}',
            'html[data-user-colors] ' + BTN_SEL + '{background:' + cardSolid + ' !important;color:' + fgHex + ' !important;border-color:' + border + ' !important;}',
            'html[data-user-colors] input, html[data-user-colors] select, html[data-user-colors] textarea{background:' + cardSolid + ' !important;color:' + fgHex + ' !important;border-color:' + border + ' !important;}',
            'html[data-user-colors] a, html[data-user-colors] .cyber-title, html[data-user-colors] .game-title,',
            'html[data-user-colors] h1, html[data-user-colors] h2, html[data-user-colors] h3,',
            'html[data-user-colors] .card h3, html[data-user-colors] .card h4{color:' + fgHex + ' !important;}',
            'html[data-user-colors] .cyber-sub, html[data-user-colors] .site-footer,',
            'html[data-user-colors] .site-footer a, html[data-user-colors] .game-tip,',
            'html[data-user-colors] .room-meta, html[data-user-colors] .waiting-tip{color:' + muted + ' !important;}'
        ].join('\n');
        // 追加到 head 末尾，确保优先级高于主题样式
        document.head.appendChild(st);
    }

    /* ---------- 调色按钮 + 面板 ---------- */
    function injectColorPanel(hasNav) {
        if (document.getElementById('color-toggle')) return;
        var btn = document.createElement('div');
        btn.id = 'color-toggle';
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12 2.5a9.5 9.5 0 1 0 0 19c1.4 0 2-1 1.4-1.9-.6-.9.2-2.1 1.4-2.1h1.7A4.5 4.5 0 0 0 21.5 13c0-5.8-4.2-10.5-9.5-10.5z"/>' +
            '<circle cx="7.6" cy="12.4" r="1.1" fill="currentColor"/>' +
            '<circle cx="10.4" cy="7.9" r="1.1" fill="currentColor"/>' +
            '<circle cx="15.4" cy="8.6" r="1.1" fill="currentColor"/>' +
            '</svg>';
        btn.style.cssText =
            'position:fixed;top:' + (hasNav ? '160px' : '104px') + ';right:16px;z-index:10001;' +
            'display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;' +
            'background:rgba(255,255,255,0.10);' +
            '-webkit-backdrop-filter:blur(14px) saturate(160%) brightness(1.1);' +
            'backdrop-filter:blur(14px) saturate(160%) brightness(1.1);' +
            'border:1px solid rgba(255,255,255,0.22);' +
            'box-shadow:inset 0 1px 0 rgba(255,255,255,0.25),0 6px 18px rgba(0,0,0,0.35);' +
            'cursor:pointer;user-select:none;color:#eaf6ff;transition:transform .18s, background .2s;';
        btn.setAttribute('title', T('自定义配色', 'Custom colors'));
        document.body.appendChild(btn);
        makeDraggable(btn, 'slexion_color_pos');

        var panel = document.createElement('div');
        panel.id = 'color-panel';
        panel.style.cssText =
            'position:fixed;right:62px;top:' + (hasNav ? '150px' : '94px') + ';z-index:10002;display:none;' +
            'width:228px;padding:12px;border-radius:14px;' +
            'background:rgba(24,26,32,0.94);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);' +
            'border:1px solid rgba(255,255,255,0.18);box-shadow:0 12px 34px rgba(0,0,0,0.45);' +
            'color:#eaf6ff;font-size:13px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;';
        panel.innerHTML =
            '<div style="font-weight:600;margin-bottom:10px;">' + T('自定义配色', 'Custom colors') + '</div>' +
            '<div class="cp-row"><span>' + T('背景色', 'Background') + '</span><input type="color" id="cp-bg" value="#0b0e14"></div>' +
            '<div class="cp-swatches" data-target="bg"></div>' +
            '<div class="cp-row"><span>' + T('前景色', 'Text') + '</span><input type="color" id="cp-fg" value="#eaf6ff"></div>' +
            '<div class="cp-swatches" data-target="fg"></div>' +
            '<div style="display:flex;gap:8px;margin-top:10px;">' +
            '<button id="cp-reset" style="flex:1;padding:6px 0;border-radius:8px;border:1px solid rgba(255,255,255,0.22);' +
            'background:rgba(255,255,255,0.08);color:#eaf6ff;cursor:pointer;font-size:12px;">' +
            T('恢复默认', 'Reset') + '</button>' +
            '<button id="cp-close" style="flex:1;padding:6px 0;border-radius:8px;border:1px solid rgba(255,255,255,0.22);' +
            'background:rgba(255,255,255,0.08);color:#eaf6ff;cursor:pointer;font-size:12px;">' +
            T('收起', 'Close') + '</button></div>';
        document.body.appendChild(panel);

        var pstyle = document.createElement('style');
        pstyle.textContent =
            '#color-panel .cp-row{display:flex;align-items:center;justify-content:space-between;margin:8px 0 6px;}' +
            '#color-panel input[type=color]{width:52px;height:28px;padding:0;border:1px solid rgba(255,255,255,0.25);' +
            'border-radius:6px;background:transparent;cursor:pointer;}' +
            '#color-panel .cp-swatches{display:flex;flex-wrap:wrap;gap:6px;}' +
            '#color-panel .cp-swatch{width:22px;height:22px;border-radius:6px;border:1px solid rgba(255,255,255,0.30);' +
            'cursor:pointer;padding:0;}' +
            '#color-panel .cp-swatch.on{outline:2px solid #0a84d0;outline-offset:1px;}' +
            '#color-toggle:active{transform:scale(0.92);}' +
            'html[data-theme="light"] #color-toggle{background:rgba(255,255,255,0.80) !important;' +
            'border-color:rgba(10,95,176,0.30) !important;color:#0a5fb0 !important;}' +
            'html[data-theme="light"] #color-panel{background:rgba(255,255,255,0.95) !important;color:#1c2333 !important;' +
            'border-color:rgba(120,140,190,0.35) !important;}' +
            'html[data-theme="light"] #color-panel button{background:rgba(255,255,255,0.9) !important;color:#0a5fb0 !important;' +
            'border-color:rgba(10,95,176,0.30) !important;}';
        document.head.appendChild(pstyle);

        function swatches(target, list) {
            var box = panel.querySelector('.cp-swatches[data-target="' + target + '"]');
            box.innerHTML = '';
            list.forEach(function (c) {
                var b = document.createElement('button');
                b.className = 'cp-swatch';
                b.style.background = c;
                b.setAttribute('data-color', c);
                b.title = c;
                box.appendChild(b);
            });
        }
        swatches('bg', BG_PRESETS);
        swatches('fg', FG_PRESETS);

        function setColor(which, val) {
            try {
                if (val) localStorage.setItem(which === 'bg' ? BG_KEY : FG_KEY, val);
                else localStorage.removeItem(which === 'bg' ? BG_KEY : FG_KEY);
            } catch (e) {}
            applyUserColors();
            syncPanel();
        }

        function syncPanel() {
            var bg = getBg() || '#0b0e14', fg = getFg() || '#eaf6ff';
            var bgInput = panel.querySelector('#cp-bg'), fgInput = panel.querySelector('#cp-fg');
            if (bgInput) bgInput.value = bg;
            if (fgInput) fgInput.value = fg;
            panel.querySelectorAll('.cp-swatch').forEach(function (s) {
                var t = s.parentNode.getAttribute('data-target');
                var cur = (t === 'bg' ? getBg() : getFg());
                s.classList.toggle('on', !!cur && cur.toLowerCase() === s.getAttribute('data-color').toLowerCase());
            });
        }

        panel.addEventListener('change', function (e) {
            if (e.target.id === 'cp-bg') setColor('bg', e.target.value);
            if (e.target.id === 'cp-fg') setColor('fg', e.target.value);
        });
        panel.addEventListener('click', function (e) {
            var sw = e.target.closest ? e.target.closest('.cp-swatch') : null;
            if (sw) {
                var t = sw.parentNode.getAttribute('data-target');
                var cur = (t === 'bg' ? getBg() : getFg());
                // 再次点击同一色 = 取消该自定义色
                setColor(t, (cur && cur.toLowerCase() === sw.getAttribute('data-color').toLowerCase()) ? '' : sw.getAttribute('data-color'));
                return;
            }
            if (e.target.id === 'cp-reset') {
                try { localStorage.removeItem(BG_KEY); localStorage.removeItem(FG_KEY); } catch (err) {}
                applyUserColors();
                syncPanel();
            }
            if (e.target.id === 'cp-close') panel.style.display = 'none';
        });
        btn.addEventListener('click', function () {
            panel.style.display = (panel.style.display === 'block') ? 'none' : 'block';
            syncPanel();
        });
        document.addEventListener('click', function (e) {
            if (panel.style.display !== 'block') return;
            if (panel.contains(e.target) || btn.contains(e.target)) return;
            panel.style.display = 'none';
        });

        syncPanel();
    }

    /* ---------- 全局刷新按钮 ---------- */
    function injectRefresh(hasNav) {
        if (document.getElementById('refresh-toggle')) return;
        var btn = document.createElement('div');
        btn.id = 'refresh-toggle';
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/>' +
            '<path d="M20.5 3.5v4.9h-4.9"/>' +
            '</svg>';
        btn.style.cssText =
            'position:fixed;top:' + (hasNav ? '206px' : '150px') + ';right:16px;z-index:10001;' +
            'display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;' +
            'background:rgba(255,255,255,0.10);' +
            '-webkit-backdrop-filter:blur(14px) saturate(160%) brightness(1.1);' +
            'backdrop-filter:blur(14px) saturate(160%) brightness(1.1);' +
            'border:1px solid rgba(255,255,255,0.22);' +
            'box-shadow:inset 0 1px 0 rgba(255,255,255,0.25),0 6px 18px rgba(0,0,0,0.35);' +
            'cursor:pointer;user-select:none;color:#eaf6ff;transition:transform .18s, background .2s;';
        btn.setAttribute('title', T('刷新页面', 'Reload page'));
        btn.addEventListener('click', function () {
            var icon = btn.querySelector('svg');
            if (icon) { icon.style.transition = 'transform .5s'; icon.style.transform = 'rotate(360deg)'; }
            setTimeout(function () { location.reload(); }, 220);
        });
        document.body.appendChild(btn);
        makeDraggable(btn, 'slexion_refresh_pos');
    }

    /* ---------- 初始化 ---------- */
    inject();
    update();
    applyUserColors();
    var _hasNav = !!document.querySelector('.cyber-nav, nav, .glass-nav');
    injectColorPanel(_hasNav);
    injectRefresh(_hasNav);

    // 语言切换时刷新提示文案；其他页面改主题时同步图标
    window.addEventListener('i18nchange', update);
    // 主题变化时重新应用自定义配色（确保样式表始终排在主题样式之后）
    window.addEventListener('themechange', function () {
        update();
        setTimeout(applyUserColors, 0);
    });
    // 多标签页同步
    window.addEventListener('storage', function (e) {
        if (e.key === BG_KEY || e.key === FG_KEY) {
            applyUserColors();
            var p = document.getElementById('color-panel');
            if (p && p.style.display === 'block') {
                var b = p.querySelector('#cp-bg'), f = p.querySelector('#cp-fg');
                if (b) b.value = getBg() || '#0b0e14';
                if (f) f.value = getFg() || '#eaf6ff';
            }
        }
    });
})();
