/* ============================================================
 *  Slexion Liquid Glass — OS26 引擎 (v3)
 *  真实玻璃质感：SDF 边缘折射 + RGB 色散 + 镜面高光 + 流光
 *
 *  工作方式：
 *   - 由 navbar.js 自动注入全站，无需每个页面手动引用
 *   - 仅当用户材质为 liquidglass 时激活（兼容材质系统）
 *   - Chromium：SVG feDisplacementMap 实折射（带色散）
 *   - Safari/Firefox：自动降级为低模糊玻璃 + 镜面高光
 *
 *  手动开关（控制台）：
 *   slexionLiquidGlass.activate() / .deactivate() / .refresh()
 * ============================================================ */
(function () {
    'use strict';

    if (window.__lg26Engine) return;
    window.__lg26Engine = true;

    var MATERIAL = 'liquidglass';
    var MAX_ELEMENTS = 6;           // 最多应用折射的元素数（性能保护，优先大元素）
    var MAX_AREA = 500000;          // 单个元素最大像素数，超过则跳过折射
    var MIN_W_DISP = 100;           // 折射滤镜最小宽度（小元素只给高光，不挂位移滤镜）
    var MIN_H_DISP = 36;            // 折射滤镜最小高度

    /* ---------- 能力检测 ---------- */
    var supportsSVGBackdrop = !!(window.chrome && window.CSS &&
        CSS.supports && CSS.supports('backdrop-filter', 'url(#x)'));
    var reduceMotion = !!(window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* ---------- 数学工具 ---------- */
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

    function smoothstep(e0, e1, x) {
        var t = clamp((x - e0) / (e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    /* 圆角矩形有向距离（负值在内部） */
    function sdRoundRect(px, py, w, h, r) {
        var qx = Math.abs(px - w / 2) - (w / 2 - r);
        var qy = Math.abs(py - h / 2) - (h / 2 - r);
        var ax = Math.max(qx, 0), ay = Math.max(qy, 0);
        return Math.min(Math.max(qx, qy), 0) + Math.sqrt(ax * ax + ay * ay) - r;
    }

    /* ---------- 状态 ---------- */
    var state = {
        active: false,
        items: new Map(),      // el -> entry
        svg: null,
        defs: null,
        styleEl: null,
        ro: null,
        mo: null,
        seq: 0
    };

    var TARGETS = [
        '.glass-nav',
        '.card', '.glass-card', '.glass-panel', '.glass-modal',
        '.modal', '.modal-content', '.dialog', '.popup',
        '.vlog-item', '.center-card', '.widget', '.panel', '.box',
        'div[class*="card"]', 'div[class*="panel"]'
    ];

    var SKIP_TAGS = { BUTTON: 1, INPUT: 1, TEXTAREA: 1, SELECT: 1, A: 1, IMG: 1 };

    /* ---------- 参数（联动材质系统的滑块） ---------- */
    function getBlur() {
        var blur = 8;
        try {
            var s = localStorage.getItem('slexion_mat_' + MATERIAL);
            if (s) {
                var o = JSON.parse(s);
                if (o && typeof o.blur === 'number') blur = o.blur;
            }
        } catch (e) { /* ignore */ }
        return clamp(blur, 0, 40);
    }

    function currentMaterial() {
        try { return localStorage.getItem('slexion_material') || 'acrylic'; }
        catch (e) { return 'acrylic'; }
    }

    /* ---------- OS26 材质样式（镜面高光 / 流光 / 控件玻璃） ---------- */
    var CSS_TEXT = [
        /* 定位：只为原本 static 的元素补 relative（高光伪元素需要定位父级），
           绝不能碰 fixed/absolute/sticky，否则会破坏悬浮导航栏等元素的定位 */
        'html[data-material="liquidglass"] .lg26.lg26-rel{position:relative;}',
        /* 镜面边缘：上亮下暗 + 内侧微光 + 外部投影（真实玻璃受光感） */
        'html[data-material="liquidglass"] .lg26::before{',
        '  content:"";position:absolute;inset:0;border-radius:inherit;',
        '  pointer-events:none;z-index:-1;',
        '  box-shadow:',
        '    inset 0 1px 1px -1px rgba(255,255,255,.62),',
        '    inset 0 -1px 2px -1px rgba(255,255,255,.18),',
        '    inset 1px 0 1px -1px rgba(255,255,255,.32),',
        '    inset -1px 0 1px -1px rgba(255,255,255,.32),',
        '    0 12px 40px rgba(0,0,0,.32);',
        '}',
        /* 流光扫过 + 跟随指针的镜面反射（z-index:-1 = 背景之上、文字之下，
           玻璃元素的 backdrop-filter 自带层叠上下文，负层级不会漏到卡片后面） */
        'html[data-material="liquidglass"] .lg26::after{',
        '  content:"";position:absolute;inset:0;border-radius:inherit;',
        '  pointer-events:none;z-index:-1;',
        '  background:',
        '    radial-gradient(220px circle at var(--lg-mx,50%) var(--lg-my,-80px), rgba(255,255,255,.15), transparent 62%),',
        '    linear-gradient(115deg, transparent 28%, rgba(255,255,255,.08) 44%, rgba(255,255,255,.17) 50%, rgba(255,255,255,.08) 56%, transparent 72%);',
        '  background-size:100% 100%,260% 100%;',
        '  background-position:0 0,100% 0;',
        '  animation:lg26-sheen 9s ease-in-out infinite;',
        '}',
        '@keyframes lg26-sheen{',
        '  0%,16%{background-position:0 0,100% 0;}',
        '  60%,100%{background-position:0 0,0% 0;}',
        '}',
        /* 小控件（按钮等）：不加位移，只给镜面边缘 */
        'html[data-material="liquidglass"] button,',
        'html[data-material="liquidglass"] .btn,',
        'html[data-material="liquidglass"] .btn-ghost{',
        '  box-shadow:',
        '    inset 0 1px 0 rgba(255,255,255,.36),',
        '    inset 0 -1px 0 rgba(0,0,0,.18),',
        '    0 4px 14px rgba(0,0,0,.26) !important;',
        '}',
        '@media (prefers-reduced-motion:reduce){',
        '  html[data-material="liquidglass"] .lg26::after{animation:none;}',
        '}',
        /* lite（无折射滤镜的小元素）：只留静态高光，不跑动画 */
        'html[data-material="liquidglass"] .lg26.lg26-lite::after{',
        '  animation:none;',
        '  background:linear-gradient(115deg, transparent 30%, rgba(255,255,255,.10) 48%, rgba(255,255,255,.16) 50%, rgba(255,255,255,.10) 52%, transparent 70%);',
        '}'
    ].join('\n');

    /* ---------- SVG 基础设施 ---------- */
    var svgNS = 'http://www.w3.org/2000/svg';
    var XLINK = 'http://www.w3.org/1999/xlink';

    function elNS(tag, attrs) {
        var n = document.createElementNS(svgNS, tag);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        return n;
    }

    function ensureSvg() {
        if (state.svg && state.svg.parentNode) return;
        state.svg = elNS('svg', { width: '0', height: '0' });
        state.svg.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:0;';
        state.defs = elNS('defs', {});
        state.svg.appendChild(state.defs);
        document.body.appendChild(state.svg);
    }

    function ensureStyle() {
        if (state.styleEl && state.styleEl.parentNode) return;
        state.styleEl = document.createElement('style');
        state.styleEl.id = 'slexion-lg26';
        state.styleEl.textContent = CSS_TEXT;
        document.head.appendChild(state.styleEl);
    }

    /* ---------- 折射滤镜（三通道色散：R/G/B 不同折射率） ---------- */
    function buildFilter(id) {
        var f = elNS('filter', {
            id: id,
            filterUnits: 'userSpaceOnUse',
            'color-interpolation-filters': 'sRGB',
            x: '0', y: '0', width: '10', height: '10'
        });

        var image = elNS('feImage', { result: 'lgMap', preserveAspectRatio: 'none' });
        f.appendChild(image);

        /* 每个通道：位移 -> 只保留该颜色 -> screen 叠加（还原全彩） */
        var keepChan = [
            '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', /* 只留 R */
            '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', /* 只留 G */
            '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'  /* 只留 B */
        ];
        var dms = [];
        var prev = null;
        for (var i = 0; i < 3; i++) {
            var dm = elNS('feDisplacementMap', {
                in: 'SourceGraphic', in2: 'lgMap',
                xChannelSelector: 'R', yChannelSelector: 'G',
                scale: '0', result: 'd' + i
            });
            f.appendChild(dm);
            dms.push(dm);

            var cm = elNS('feColorMatrix', {
                in: 'd' + i, type: 'matrix', values: keepChan[i], result: 'c' + i
            });
            f.appendChild(cm);

            if (i === 0) {
                prev = 'c0';
            } else {
                var blend = elNS('feBlend', {
                    in: prev, in2: 'c' + i, mode: 'screen', result: 'b' + i
                });
                f.appendChild(blend);
                prev = 'b' + i;
            }
        }
        return { filter: f, image: image, dms: dms };
    }

    /* ---------- 位移贴图：圆角 SDF，边缘向中心采样（凸透镜效果） ---------- */
    function drawDisplacementMap(canvas, w, h, r) {
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        var img = ctx.createImageData(w, h);
        var data = img.data;

        var cx = w / 2, cy = h / 2;
        var band = clamp(Math.min(w, h) * 0.45, 16, 56); // 折射边缘带宽
        var k = 0.55;                                     // 边缘向中心拉取样
        var cap = band;                                   // 单点最大位移

        var dxs = new Float32Array(w * h);
        var dys = new Float32Array(w * h);
        var maxLen = 1e-6;

        for (var y = 0; y < h; y++) {
            for (var x = 0; x < w; x++) {
                var d = sdRoundRect(x + 0.5, y + 0.5, w, h, r);
                var inside = -d;                       // 越靠里越大
                var t = smoothstep(band, 0, inside);    // 边缘=1 内部=0
                if (t <= 0) continue;

                var dx = (cx - (x + 0.5)) * t * k;
                var dy = (cy - (y + 0.5)) * t * k;

                /* 限制位移幅度，避免长条元素横向拉过头 */
                var len = Math.sqrt(dx * dx + dy * dy);
                if (len > cap) { var s = cap / len; dx *= s; dy *= s; }

                var idx = y * w + x;
                dxs[idx] = dx;
                dys[idx] = dy;
                if (len > maxLen) maxLen = len;
            }
        }

        /* 归一化编码：R=x位移 G=y位移（0.5=无位移） */
        var p = 0;
        for (var i = 0; i < w * h; i++) {
            data[p]     = clamp(dxs[i] / maxLen * 127.5 + 127.5, 0, 255);
            data[p + 1] = clamp(dys[i] / maxLen * 127.5 + 127.5, 0, 255);
            data[p + 2] = 0;
            data[p + 3] = 255;
            p += 4;
        }
        ctx.putImageData(img, 0, 0);

        /* 色散：蓝光折射率最高，红光最低（真实玻璃特性） */
        var scales = [maxLen * 0.94, maxLen * 1.0, maxLen * 1.08];
        return scales;
    }

    /* ---------- 单个元素 ---------- */
    function apply(el) {
        if (state.items.has(el) || el.dataset.lg26 === '1' || el.getAttribute('data-lg') === 'off') return;
        if (SKIP_TAGS[el.tagName]) return;

        var rect = el.getBoundingClientRect();
        var w = Math.round(rect.width);
        var h = Math.round(rect.height);
        if (w < 40 || h < 28 || w > 1600 || h > 1600 || w * h > MAX_AREA) return;
        if (rect.top >= innerHeight || rect.bottom <= 0) {
            /* 视口外先不处理，滚动时由 observer 补 */
        }

        var cs = getComputedStyle(el);
        var r = parseFloat(cs.borderRadius) || 16;
        r = clamp(r, 0, Math.min(w, h) / 2);

        el.classList.add('lg26');
        if (cs.position === 'static') el.classList.add('lg26-rel');
        el.dataset.lg26 = '1';

        var entry = {
            el: el,
            w: w, h: h, r: r,
            filter: null,
            image: null,
            dms: null,
            canvas: null,
            origBackdrop: el.style.getPropertyValue('backdrop-filter') || '',
            origWebkit: el.style.getPropertyValue('-webkit-backdrop-filter') || '',
            onMove: null, onLeave: null
        };

        /* Chromium + 尺寸达标：真折射；小元素/其他浏览器：纯 CSS 玻璃（只加高光） */
        if (supportsSVGBackdrop && w >= MIN_W_DISP && h >= MIN_H_DISP && w * h <= MAX_AREA) {
            ensureSvg();
            var id = 'lg26-f' + (++state.seq);
            var built = buildFilter(id);
            entry.filter = built.filter;
            entry.image = built.image;
            entry.dms = built.dms;
            entry.canvas = document.createElement('canvas');

            state.defs.appendChild(built.filter);
            updateMap(entry);
            applyBackdrop(entry);
        } else {
            /* 无滤镜：静态高光即可，不跑流光动画（数量多时不值得） */
            el.classList.add('lg26-lite');
        }

        /* 指针镜面反射 */
        if (!reduceMotion) {
            trackPointer(entry);
        }

        state.items.set(el, entry);
    }

    function updateMap(entry) {
        var w = entry.w, h = entry.h;
        if (w < 40 || h < 28 || w * h > MAX_AREA) return;
        var scales = drawDisplacementMap(entry.canvas, w, h, entry.r);
        var url = entry.canvas.toDataURL();
        try { entry.image.setAttribute('href', url); } catch (e) { /* ignore */ }
        try { entry.image.setAttributeNS(XLINK, 'xlink:href', url); } catch (e) { /* ignore */ }
        entry.image.setAttribute('width', w);
        entry.image.setAttribute('height', h);
        for (var i = 0; i < 3; i++) {
            entry.dms[i].setAttribute('scale', Math.round(scales[i] * 10) / 10);
        }
        entry.filter.setAttribute('width', w);
        entry.filter.setAttribute('height', h);
    }

    function applyBackdrop(entry) {
        if (!entry.filter) return;
        var blur = getBlur();
        var chain = 'url(#' + entry.filter.id + ') blur(' + blur + 'px) saturate(1.55) brightness(1.08)';
        entry.el.style.setProperty('backdrop-filter', chain, 'important');
        entry.el.style.setProperty('-webkit-backdrop-filter', chain, 'important');
    }

    function trackPointer(entry) {
        var el = entry.el;
        var pending = false, lx = 0, ly = 0;

        entry.onMove = function (e) {
            var r = el.getBoundingClientRect();
            lx = e.clientX - r.left;
            ly = e.clientY - r.top;
            if (pending) return;
            pending = true;
            requestAnimationFrame(function () {
                pending = false;
                el.style.setProperty('--lg-mx', lx + 'px');
                el.style.setProperty('--lg-my', ly + 'px');
            });
        };
        entry.onLeave = function () {
            el.style.setProperty('--lg-my', '-80px');
        };
        el.addEventListener('pointermove', entry.onMove, { passive: true });
        el.addEventListener('pointerleave', entry.onLeave, { passive: true });
    }

    function unapply(entry) {
        var el = entry.el;
        el.classList.remove('lg26');
        el.classList.remove('lg26-rel');
        el.classList.remove('lg26-lite');
        delete el.dataset.lg26;
        if (entry.onMove) el.removeEventListener('pointermove', entry.onMove);
        if (entry.onLeave) el.removeEventListener('pointerleave', entry.onLeave);
        if (entry.filter && entry.filter.parentNode) entry.filter.parentNode.removeChild(entry.filter);
        if (entry.origBackdrop) el.style.setProperty('backdrop-filter', entry.origBackdrop, 'important');
        else el.style.removeProperty('backdrop-filter');
        if (entry.origWebkit) el.style.setProperty('-webkit-backdrop-filter', entry.origWebkit, 'important');
        else el.style.removeProperty('-webkit-backdrop-filter');
    }

    /* ---------- 批量应用 ---------- */
    function applyAll() {
        if (!state.active) return;
        try {
            applyAllInner();
        } catch (err) {
            if (!window.__lg26Errors) window.__lg26Errors = [];
            window.__lg26Errors.push('applyAll: ' + String(err && err.message || err));
        }
    }

    function applyAllInner() {
        ensureStyle();

        /* 清理已断开的元素 */
        state.items.forEach(function (entry, el) {
            if (!el.isConnected) {
                unapply(entry);
                state.items.delete(el);
            }
        });

        var found = new Set();
        for (var i = 0; i < TARGETS.length; i++) {
            try {
                var els = document.querySelectorAll(TARGETS[i]);
                for (var j = 0; j < els.length; j++) {
                    var el = els[j];
                    if (state.items.has(el) || found.has(el)) continue;
                    if (SKIP_TAGS[el.tagName] || el.getAttribute('data-lg') === 'off') continue;
                    found.add(el);
                }
            } catch (e) { /* ignore */ }
        }

        /* 折射名额有限：按面积降序优先给大元素（导航栏/卡片），
           小元素只拿高光 class，不占滤镜名额
           注意：Set 不是类数组，必须用 Array.from（slice.call 对 Set 返回空数组） */
        var sorted = Array.from(found);
        sorted.sort(function (a, b) {
            var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
            return (rb.width * rb.height) - (ra.width * ra.height);
        });
        window.__lg26Debug = {
            found: sorted.length,
            active: state.active,
            readyState: document.readyState,
            hasBody: !!document.body,
            navCount: document.querySelectorAll('.glass-nav').length
        };

        var count = state.items.size;
        sorted.forEach(function (el) {
            /* 跳过嵌套目标：父元素已应用时不再给子元素加位移 */
            var p = el.parentElement;
            while (p) {
                if (state.items.has(p)) return;
                p = p.parentElement;
            }
            if (count >= MAX_ELEMENTS) {
                /* 名满后：小元素仍可拿高光（无滤镜），但避免给一堆列表项全加 class 造成重排 */
                var r2 = el.getBoundingClientRect();
                if (r2.width >= MIN_W_DISP && r2.height >= MIN_H_DISP) return;
            }
            try {
                apply(el);
            } catch (err) {
                /* 单个元素失败不拖垮整页，记录供排查 */
                if (!window.__lg26Errors) window.__lg26Errors = [];
                window.__lg26Errors.push(String(err && err.message || err) + ' @ ' + (el.tagName + '.' + el.className));
            }
            count++;
        });
    }

    /* ---------- 激活 / 停用 ---------- */
    function activate() {
        if (state.active) return;
        state.active = true;
        ensureStyle();
        applyAll();
        startObservers();
        startVisibilityPause();
        /* 看门狗延迟启动：跳过首屏渲染高峰，采样更真实 */
        setTimeout(startFpsWatchdog, 2000);
        /* 兜底：晚加载的内容（异步渲染的卡片/弹窗）延迟补扫 */
        setTimeout(applyAll, 1200);
    }

    function deactivate() {
        if (!state.active) return;
        state.active = false;
        stopObservers();
        state.items.forEach(function (entry) { unapply(entry); });
        state.items.clear();
    }

    function sync() {
        if (currentMaterial() === MATERIAL) activate();
        else deactivate();
    }

    /* ---------- 观察器 ---------- */
    var roTimer = 0;
    function startObservers() {
        if (!state.ro && 'ResizeObserver' in window) {
            state.ro = new ResizeObserver(function () {
                clearTimeout(roTimer);
                roTimer = setTimeout(function () {
                    state.items.forEach(function (entry, el) {
                        if (!el.isConnected) return;
                        var rect = el.getBoundingClientRect();
                        var w = Math.round(rect.width), h = Math.round(rect.height);
                        if (w !== entry.w || h !== entry.h) {
                            entry.w = w; entry.h = h;
                            if (supportsSVGBackdrop && entry.filter) updateMap(entry);
                        }
                    });
                }, 250);
            });
            state.items.forEach(function (entry) { state.ro.observe(entry.el); });
        } else if (state.ro) {
            state.items.forEach(function (entry) { state.ro.observe(entry.el); });
        }

        if (!state.mo) {
            /* 过滤引擎自身造成的变更（class/style/data-lg26），避免 观察→修改→再观察 的反馈循环 */
            state.mo = new MutationObserver(function (mutations) {
                for (var i = 0; i < mutations.length; i++) {
                    var m = mutations[i];
                    if (m.type === 'attributes') {
                        var t = m.target;
                        if (t && t.nodeType === 1 &&
                            (t.hasAttribute && t.hasAttribute('data-lg26') || (t.classList && t.classList.contains('lg26')))) {
                            continue; /* 自己改的，忽略 */
                        }
                        return debouncedScan(); /* 别人改的，需要扫描 */
                    }
                    return debouncedScan(); /* childList 新增节点 */
                }
            });
        }
        /* 停用后重新激活时需要重新 observe（observe 对已观察目标是幂等的） */
        state.mo.observe(document.body, {
            childList: true, subtree: true,
            attributes: true, attributeFilter: ['class', 'style']
        });
    }

    function stopObservers() {
        if (state.ro) { state.ro.disconnect(); }
        if (state.mo) { state.mo.disconnect(); }
    }

    var moTimer = 0;
    function debouncedScan() {
        clearTimeout(moTimer);
        moTimer = setTimeout(applyAll, 300);
    }

    /* ---------- 自适应画质（卡顿自动降级） ---------- */
    var perf = { degraded: false, io: null };

    /* FPS 看门狗：持续掉帧时摘除全部折射滤镜（保留镜面高光），一次性降级不反复横跳 */
    function startFpsWatchdog() {
        if (perf.watchdogOn || reduceMotion) return;
        perf.watchdogOn = true;
        var last = performance.now(), slow = 0, samples = 0;
        function tick(now) {
            var dt = now - last; last = now; samples++;
            if (dt > 34) slow++;             // >34ms ≈ 低于30fps的帧
            if (samples >= 90) {             // 约1.5s的帧样本
                if (slow / samples > 0.25) { degrade('fps'); return; }
                samples = 0; slow = 0;
            }
            requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    }

    function degrade(reason) {
        if (perf.degraded) return;
        perf.degraded = true;
        state.items.forEach(function (entry) {
            if (entry.filter) {
                /* 摘滤镜：保留普通毛玻璃（blur+饱和），去掉 url(#id) 折射 */
                var blur = getBlur();
                var chain = 'blur(' + blur + 'px) saturate(1.55) brightness(1.08)';
                entry.el.style.setProperty('backdrop-filter', chain, 'important');
                entry.el.style.setProperty('-webkit-backdrop-filter', chain, 'important');
                if (entry.filter.parentNode) entry.filter.parentNode.removeChild(entry.filter);
                entry.filter = null;
                entry.el.classList.add('lg26-lite');
            }
        });
        try {
            console.info('[LG26] 已自动降级为普通玻璃（原因: ' + reason + '），刷新页面可重试折射效果');
        } catch (e) { /* ignore */ }
    }

    /* 视口暂停：滚出屏幕的玻璃元素摘掉 backdrop-filter，回视口再恢复 */
    function startVisibilityPause() {
        if (perf.io || !('IntersectionObserver' in window)) return;
        perf.io = new IntersectionObserver(function (entries) {
            if (perf.degraded) return;
            entries.forEach(function (en) {
                var entry = state.items.get(en.target);
                if (!entry || !entry.filter) return;
                if (en.isIntersecting) {
                    applyBackdrop(entry);
                } else {
                    entry.el.style.setProperty('backdrop-filter', 'none', 'important');
                    entry.el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
                }
            });
        }, { rootMargin: '80px' });
        state.items.forEach(function (entry) { perf.io.observe(entry.el); });
    }

    /* 新元素也要观察尺寸变化 */
    var origSet = state.items.set.bind(state.items);
    state.items.set = function (el, entry) {
        if (state.ro) state.ro.observe(el);
        if (perf.io) perf.io.observe(el);
        return origSet(el, entry);
    };

    /* ---------- 事件 ---------- */
    window.addEventListener('materialchange', function (e) {
        sync();
        /* 滑块实时调整模糊 */
        if (state.active && e && e.detail && typeof e.detail.blur === 'number') {
            state.items.forEach(function (entry) { applyBackdrop(entry); });
        }
    });

    /* ---------- 初始化 ---------- */
    function init() {
        ensureStyle();
        if (currentMaterial() === MATERIAL) activate();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    /* 全局 API */
    window.slexionLiquidGlass = {
        activate: activate,
        deactivate: deactivate,
        forceApply: applyAll,   /* 强制重扫（无论 active 状态） */
        refresh: function () {
            state.items.forEach(function (entry, el) {
                if (!el.isConnected) return;
                if (supportsSVGBackdrop && entry.filter) updateMap(entry);
                applyBackdrop(entry);
            });
        },
        get supported() { return supportsSVGBackdrop; },
        get active() { return state.active; },
        get errors() { return window.__lg26Errors || []; },
        get count() { return state.items.size; }
    };
})();
