/* ============================================================
 *  Slexion 光标光效（Win10 风格）
 *  1. 光斑跟随：柔和光晕跟随鼠标移动（带惯性拖尾）
 *  2. 近距发光：鼠标附近的可交互控件（按钮/链接/输入框/卡片）微微发光
 *  仅精确指针设备（鼠标）启用；触屏/减少动画模式自动关闭
 *  由 navbar.js 自动注入全站
 * ============================================================ */
(function () {
    'use strict';

    if (window.__slexionCursorGlow) return;
    window.__slexionCursorGlow = true;

    /* ---------- 启用条件 ---------- */
    var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer) return;

    var LIGHT = reduceMotion ? false : true;   /* 拖尾光斑：减少动画时关闭 */
    var PROXIMITY = true;                       /* 近距发光始终可用（无动画成本） */
    var RADIUS = 110;                           /* 近距发光判定半径 px */
    var MAX_NEAR = 5;                           /* 同时发光的元素上限 */

    /* ---------- 样式 ---------- */
    var style = document.createElement('style');
    style.id = 'slexion-cursor-glow';
    style.textContent = [
        /* 跟随光斑 */
        '#slexion-cursor-light{',
        '  position:fixed;left:0;top:0;width:280px;height:280px;',
        '  margin:-140px 0 0 -140px;border-radius:50%;',
        '  pointer-events:none;z-index:2147483000;',
        '  background:radial-gradient(circle, rgba(0,229,255,.10) 0%, rgba(0,180,255,.05) 38%, transparent 68%);',
        '  opacity:0;transition:opacity .35s ease;',
        '  will-change:transform;',
        '}',
        'body.slexion-cl-on #slexion-cursor-light{opacity:1;}',
        /* 近距发光：Win10 Reveal Highlight 风格——只有控件边缘亮，
           且高光沿边缘跟随光标（径向渐变 + mask 只画边框环） */
        '.slexion-near-st{position:relative;}',
        '@supports (-webkit-mask-composite: xor) or (mask-composite: exclude){',
        '.slexion-near::after{',
        '  content:"";position:absolute;inset:0;border-radius:inherit;',
        '  padding:2px;',
        '  background:radial-gradient(150px circle at var(--nx,-300px) var(--ny,-300px),',
        '    rgba(0,229,255,.95), rgba(0,229,255,.28) 50%, rgba(0,229,255,.10) 75%, transparent 100%);',
        '  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);',
        '  -webkit-mask-composite:xor;',
        '  mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);',
        '  mask-composite:exclude;',
        '  pointer-events:none;',
        '}',
        '}',
        /* 输入类控件不支持伪元素 / 不支持 mask 的老内核：退化为边框高亮 */
        'input.slexion-near,select.slexion-near,textarea.slexion-near{',
        '  border-color:rgba(0,229,255,.55) !important;',
        '}'
    ].join('\n');
    document.head.appendChild(style);

    /* ---------- 光斑跟随 ---------- */
    var light = null, lx = -999, ly = -999, tx = -999, ty = -999, rafPending = false;

    if (LIGHT) {
        light = document.createElement('div');
        light.id = 'slexion-cursor-light';
        document.body.appendChild(light);
    }

    function lightTick() {
        rafPending = false;
        /* 惯性拖尾：每帧向目标位置靠近 22%，速度感自然 */
        lx += (tx - lx) * 0.22;
        ly += (ty - ly) * 0.22;
        if (light) light.style.transform = 'translate3d(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px,0)';
        if (Math.abs(tx - lx) > 0.5 || Math.abs(ty - ly) > 0.5) requestAnimationFrame(lightTick);
    }

    /* ---------- 近距发光 ---------- */
    var INTERACTIVE = 'a, button, input, select, textarea, [role=button], [class*=btn], [class*=card], [class*=item], .lg26';
    var cache = [];          /* {el, rect, big} */
    var nearSet = [];
    var cacheTimer = 0;

    function rebuildCache() {
        cache.length = 0;
        var els = document.querySelectorAll(INTERACTIVE);
        var vh = window.innerHeight, vw = window.innerWidth;
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            /* 跳过不可见元素 */
            var r = el.getBoundingClientRect();
            if (r.width < 8 || r.height < 8) continue;
            if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
            /* static 元素需要补 relative 才能承载边缘发光伪元素；
               fixed/absolute/sticky 一律不碰（避免破坏悬浮导航栏等定位） */
            var st = false;
            try { st = window.getComputedStyle(el).position === 'static'; } catch (e) { /* ignore */ }
            cache.push({ el: el, x1: r.left, y1: r.top, x2: r.right, y2: r.bottom, st: st });
            if (cache.length > 400) break;               /* 性能保护 */
        }
    }

    function scheduleRebuild() {
        clearTimeout(cacheTimer);
        cacheTimer = setTimeout(rebuildCache, 400);
    }

    function clearNear() {
        for (var i = 0; i < nearSet.length; i++) {
            nearSet[i].classList.remove('slexion-near', 'slexion-near-big');
        }
        nearSet.length = 0;
    }

    function updateNear(x, y) {
        /* 距离平方比较，避免开方 */
        var r2 = RADIUS * RADIUS;
        var found = [];
        for (var i = 0; i < cache.length && found.length < MAX_NEAR; i++) {
            var c = cache[i];
            /* 到矩形的最短距离 */
            var dx = Math.max(c.x1 - x, 0, x - c.x2);
            var dy = Math.max(c.y1 - y, 0, y - c.y2);
            if (dx * dx + dy * dy <= r2) found.push(c);
        }
        /* 增量更新：写入光标相对元素坐标，让边缘高光跟着光标走 */
        var keep = [];
        for (var j = 0; j < found.length; j++) {
            var f = found[j];
            var el = f.el;
            el.classList.add('slexion-near');
            if (f.st) el.classList.add('slexion-near-st');
            el.style.setProperty('--nx', Math.round(x - f.x1) + 'px');
            el.style.setProperty('--ny', Math.round(y - f.y1) + 'px');
            keep.push(el);
        }
        for (var k = 0; k < nearSet.length; k++) {
            if (keep.indexOf(nearSet[k]) === -1) {
                nearSet[k].classList.remove('slexion-near', 'slexion-near-st', 'slexion-near-big');
            }
        }
        nearSet = keep;
    }

    /* ---------- 指针事件（rAF 节流） ---------- */
    var lastNearRun = 0;
    document.addEventListener('pointermove', function (e) {
        tx = e.clientX; ty = e.clientY;
        if (LIGHT && !rafPending) {
            rafPending = true;
            requestAnimationFrame(lightTick);
        }
        if (!PROXIMITY) return;
        var now = performance.now();
        if (now - lastNearRun < 50) return;   /* 20fps 足够 */
        lastNearRun = now;
        updateNear(tx, ty);
    }, { passive: true });

    document.addEventListener('pointerleave', function () {
        document.body.classList.remove('slexion-cl-on');
        clearNear();
    });
    document.addEventListener('pointerenter', function () {
        if (LIGHT) document.body.classList.add('slexion-cl-on');
    });
    document.addEventListener('pointerdown', function () {
        if (LIGHT) document.body.classList.add('slexion-cl-on');
    });

    window.addEventListener('scroll', function () {
        clearNear();
        scheduleRebuild();
    }, { passive: true });
    window.addEventListener('resize', scheduleRebuild);

    /* 新增 DOM（弹窗/动态卡片）后重建缓存 */
    var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
            if (muts[i].addedNodes.length) { scheduleRebuild(); return; }
        }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    /* ---------- 初始化 ---------- */
    function init() {
        rebuildCache();
        /* 首次移动前光斑隐藏；进入视口即开启 */
        if (LIGHT && tx > -900) document.body.classList.add('slexion-cl-on');
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
