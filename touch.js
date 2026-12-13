/* ============================================================
 *  Slexion 全站触屏增强（由 navbar.js 注入，无需页面手动引入）
 *  1) 触屏设备自动加 html.is-touch，供 CSS 区分
 *  2) 通用「hover → 点按」：扫描样式表里所有 :hover 规则，
 *     生成一份等价的 .tap-hover 规则，手指按下时临时加上该类，
 *     抬起后移除。这样全站任何 hover 效果（卡片浮起、菜单展开、
 *     图标高亮）在手机上都能通过触摸触发，无需逐个页面改代码。
 *  3) 触摸滚动/点击时及时清除，避免 hover 状态粘住
 *  4) 移动端表单控件字号 ≥16px，避免 iOS 自动缩放
 *  5) 小屏点击目标放大到 44px 级别，符合触控规范
 * ============================================================ */
(function () {
    'use strict';

    var isTouch = ('ontouchstart' in window) ||
        (navigator.maxTouchPoints > 0) ||
        (navigator.msMaxTouchPoints > 0);
    if (!isTouch) return;

    var html = document.documentElement;
    html.classList.add('is-touch');

    /* ---------- 1. 把样式表里的 :hover 规则复制成 .tap-hover ---------- */
    function buildTapHoverSheet() {
        var out = [];
        try {
            var sheets = document.styleSheets;
            for (var i = 0; i < sheets.length; i++) {
                var rules;
                try { rules = sheets[i].cssRules; } catch (e) { continue; }
                if (!rules) continue;
                for (var j = 0; j < rules.length; j++) {
                    var r = rules[j];
                    if (!r || !r.selectorText) continue;
                    if (r.selectorText.indexOf(':hover') === -1) continue;
                    var parts = r.selectorText.split(',');
                    var mapped = [];
                    for (var k = 0; k < parts.length; k++) {
                        var s = parts[k].trim();
                        if (s.indexOf(':hover') === -1) continue;
                        // 只处理元素自身的 :hover，跳过后代 hover（如 ".a:hover .b"）
                        // 这类规则作用于后代元素，改成 .tap-hover 需作用在祖先上
                        if (/:hover\s+\S/.test(s)) {
                            mapped.push(s.replace(/:hover/, '.tap-hover'));
                        } else {
                            mapped.push(s.replace(/:hover/g, '.tap-hover'));
                        }
                    }
                    if (!mapped.length) continue;
                    var css = '';
                    try { css = r.style.cssText; } catch (e) { css = ''; }
                    if (css) out.push(mapped.join(',\n') + '{' + css + '}');
                }
            }
        } catch (e) {}
        if (!out.length) return;
        var st = document.createElement('style');
        st.id = 'slexion-tap-hover';
        st.textContent = out.join('\n');
        document.head.appendChild(st);
    }

    buildTapHoverSheet();
    // 样式表可能异步注入（navbar.js / material.js / liquid-glass.js），延迟再扫一次
    setTimeout(buildTapHoverSheet, 600);
    window.addEventListener('load', buildTapHoverSheet);

    /* ---------- 2. 触摸时给目标加 .tap-hover ---------- */
    var TAP_SELECTOR = [
        'a', 'button', '[role=button]', '.card', '.panel', '.box', '.item',
        '.chip', '.tab', '.icon-btn', '.game-card', '.game-tile', '.game-item',
        '.vlog-item', '.vlog-card', '.stat-card', '.center-card', '.feature-card',
        '.home-card', '.product-card', '.acct-btn', '.material-btn', '.room-item',
        '.seat', '.btn', '.btn-ghost', '.btn-primary', '.cyber-btn', '.p-btn',
        '.clock-card', '.md-body a', '.toolbar button', '.control-btn'
    ].join(',');

    var current = null;
    function clear() {
        if (current) {
            try { current.classList.remove('tap-hover'); } catch (e) {}
            current = null;
        }
    }

    document.addEventListener('touchstart', function (e) {
        var el = e.target;
        if (!el || !el.closest) { clear(); return; }
        var t = el.closest(TAP_SELECTOR);
        if (!t) { clear(); return; }
        if (t !== current) {
            clear();
            t.classList.add('tap-hover');
            current = t;
        }
    }, { passive: true });

    // 滑动（滚动页面）时立即取消，避免列表项一路亮过去
    document.addEventListener('touchmove', function () { clear(); }, { passive: true });
    document.addEventListener('touchcancel', clear, { passive: true });
    document.addEventListener('touchend', function () { setTimeout(clear, 260); }, { passive: true });
    // 页面切换/软键盘等场景兜底
    window.addEventListener('pagehide', clear);

    /* ---------- 3. 触屏基础体验 CSS ---------- */
    var css = document.createElement('style');
    css.id = 'slexion-touch-support';
    css.textContent = [
        /* iOS 上小于 16px 的输入框会触发自动缩放 */
        '@media (max-width:768px){',
        '  html.is-touch input, html.is-touch select, html.is-touch textarea{font-size:16px !important;}',
        '}',
        /* 触控目标最小 44px（只作用于小屏，避免影响桌面布局） */
        '@media (max-width:768px){',
        '  html.is-touch .glass-nav a,',
        '  html.is-touch .icon-btn,',
        '  html.is-touch .acct-btn,',
        '  html.is-touch .material-btn,',
        '  html.is-touch .control-btn{min-height:44px;display:inline-flex;align-items:center;}',
        '}',
        /* 点按反馈：hover 无法在触屏表达的，用 active 补 */
        'html.is-touch .tap-hover{transition:transform .15s ease, background .2s ease, box-shadow .2s ease;}',
        'html.is-touch a:active, html.is-touch button:active,',
        'html.is-touch [role=button]:active, html.is-touch .card:active,',
        'html.is-touch .game-card:active, html.is-touch .vlog-item:active{',
        '  transform:scale(0.97);',
        '}',
        /* 触屏点按态过渡，让 hover 视觉效果平滑出现 */
        /* 长文可选中，但按钮不选中，避免误触选中文字 */
        'html.is-touch button, html.is-touch .btn, html.is-touch .icon-btn{user-select:none;-webkit-user-select:none;}',
        /* 横向滚动的导航/列表在触屏上顺滑滚动 */
        'html.is-touch .glass-nav, html.is-touch .room-list, html.is-touch .board-wrapper{',
        '  -webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;',
        '}'
    ].join('\n');
    document.head.appendChild(css);
})();
