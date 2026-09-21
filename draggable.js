/* ============================================================
 *  Slexion 通用弹窗拖动工具 v3
 *  - 自动附加到全站所有弹窗/对话框/浮层（无需 .draggable 类）
 *  - Pointer 事件：鼠标 + 触屏 + 手写笔统一支持
 *  - 拖动把手：.drag-handle > 标题(h1/h2/h3) > .modal-title > 顶部条
 *  - 视口边界约束、拖动时置顶、松手后位置保持
 *  由 navbar.js 自动注入全站；老页面手动调用 window.initDraggable 仍兼容
 * ============================================================ */
(function () {
    'use strict';

    if (window.__slexionDraggableV3) return;
    window.__slexionDraggableV3 = true;

    /* ---------- 容器与盒子的识别 ---------- */
    /* overlay 类容器：点它背景通常关闭弹窗，真正的盒子是其内的弹窗主体 */
    var OVERLAY_SEL = [
        '.acct-modal-overlay',
        '[class*="modal-overlay"]',
        '[class*="overlay"][class*="modal"]'
    ].join(',');
    /* 弹窗主体（盒子） */
    var BOX_SEL = [
        '.draggable',
        '.acct-modal',
        '[class*="modal"]:not([class*="overlay"]):not([class*="modal-"])',
        '[class*="dialog"]',
        '[class*="popup"]',
        '[class*="dialog"] > div'
    ].join(',');
    /* 盒子内部的把手优先级 */
    var HANDLE_SEL = '.drag-handle, .modal-title, .modal-header, .dialog-title, h1, h2, h3, header';

    var NO_DRAG_TAGS = { BUTTON: 1, INPUT: 1, TEXTAREA: 1, SELECT: 1, A: 1, LABEL: 1, OPTION: 1, IMG: 1 };

    function makeDragHandle(handle, box) {
        if (handle.dataset.dragHandle === '1') return;
        handle.dataset.dragHandle = '1';
        handle.style.cursor = 'move';
        handle.style.userSelect = 'none';
        handle.style.webkitUserSelect = 'none';
        handle.style.touchAction = 'none';   /* 触屏：拖动时不触发页面滚动 */

        var dragging = false, moved = false;
        var sx = 0, sy = 0, ox = 0, oy = 0;
        var capturedPid = null;

        function onStart(e) {
            if (dragging) return;
            if (!box.isConnected) return;
            /* 交互控件上按下不启动拖动 */
            var t = e.target;
            while (t && t !== handle) {
                if (NO_DRAG_TAGS[t.tagName] || t.isContentEditable) return;
                t = t.parentElement;
            }
            /* 只响应主键/触摸/笔 */
            if (e.pointerType === 'mouse' && e.button !== 0) return;

            dragging = true; moved = false;
            sx = e.clientX; sy = e.clientY;
            var rect = box.getBoundingClientRect();
            ox = rect.left; oy = rect.top;

            /* 切换到 fixed 定位（相对视口），无论父级如何定位都能稳定拖动 */
            box.style.position = 'fixed';
            box.style.margin = '0';
            box.style.transform = 'none';
            box.style.left = rect.left + 'px';
            box.style.top = rect.top + 'px';
            box.style.right = 'auto';
            box.style.bottom = 'auto';
            box.style.maxHeight = 'calc(100vh - 24px)';

            /* 拖动时置顶 + 视觉反馈 */
            var zi = parseInt(getComputedStyle(box).zIndex, 10);
            box.style.zIndex = (isNaN(zi) ? 100 : zi) + 5000;
            box.classList.add('slexion-dragging');

            try { handle.setPointerCapture(e.pointerId); capturedPid = e.pointerId; } catch (err) { /* ignore */ }
            e.preventDefault();
            e.stopPropagation();   /* 不触发 overlay 的点击关闭 */
        }

        function onMove(e) {
            if (!dragging) return;
            var dx = e.clientX - sx, dy = e.clientY - sy;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
            var nl = ox + dx, nt = oy + dy;
            /* 边界约束：至少露出把手高度的一角 */
            nl = Math.max(-box.offsetWidth + 90, Math.min(nl, window.innerWidth - 90));
            nt = Math.max(0, Math.min(nt, window.innerHeight - 48));
            box.style.left = nl + 'px';
            box.style.top = nt + 'px';
            e.preventDefault();
        }

        function onEnd(e) {
            if (!dragging) return;
            dragging = false;
            box.classList.remove('slexion-dragging');
            if (capturedPid !== null && e.pointerId === capturedPid) {
                try { handle.releasePointerCapture(capturedPid); } catch (err) { /* ignore */ }
                capturedPid = null;
            }
            /* 防止拖完误触点击 */
            if (moved) {
                setTimeout(function () { moved = false; }, 100);
            }
        }

        handle.addEventListener('pointerdown', onStart);
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onEnd);
        handle.addEventListener('pointercancel', onEnd);
        /* capture 失效兜底（如元素被移除重建） */
        document.addEventListener('pointerup', onEnd);

        handle.addEventListener('click', function (e) {
            if (moved) { e.stopPropagation(); e.preventDefault(); }
        }, true);
    }

    /* ---------- 给一个弹窗盒子装配拖动 ---------- */
    function initDraggable(box) {
        if (!box || !box.isConnected || box.dataset.draggableInit === '1') return;
        box.dataset.draggableInit = '1';

        var handle = box.querySelector(HANDLE_SEL);
        if (handle) {
            makeDragHandle(handle, box);
            return;
        }
        /* 无标题的弹窗：生成一条顶部透明拖动条 */
        var strip = document.createElement('div');
        strip.className = 'slexion-drag-strip';
        strip.style.cssText = 'position:absolute;top:0;left:0;right:0;height:34px;cursor:move;touch-action:none;z-index:5;';
        if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
        box.appendChild(strip);
        makeDragHandle(strip, box);
    }

    /* ---------- overlay 容器：找到里面的盒子 ---------- */
    function initOverlay(overlay) {
        if (!overlay || overlay.dataset.draggableInit === '1') return;
        overlay.dataset.draggableInit = '1';
        var box = overlay.querySelector('.acct-modal, [class*="modal"]:not([class*="overlay"]), [class*="dialog"], [class*="box"], [class*="card"]');
        if (box) initDraggable(box);
    }

    /* ---------- 全站扫描 ---------- */
    function initAll(root) {
        try {
            /* 先处理 overlay，再处理独立盒子（data 标记防重复） */
            var overlays = (root || document).querySelectorAll(OVERLAY_SEL);
            for (var i = 0; i < overlays.length; i++) initOverlay(overlays[i]);
            var boxes = (root || document).querySelectorAll(BOX_SEL);
            for (var j = 0; j < boxes.length; j++) {
                var b = boxes[j];
                if (!b.dataset.draggableInit && !b.closest('[data-draggable-init-parent]')) initDraggable(b);
            }
        } catch (e) { /* 单页失败不影响其他 */ }
    }

    /* 拖动中的视觉反馈样式 */
    var style = document.createElement('style');
    style.textContent = [
        '.slexion-dragging{',
        '  box-shadow:0 24px 70px rgba(0,0,0,.55), 0 0 0 1px rgba(0,229,255,.30) !important;',
        '  cursor:grabbing;',
        '}',
        /* 告诉用户这个弹窗可以拖动：把手 hover 时提示 */
        '@media (hover:hover) and (pointer:fine){',
        '  [data-drag-handle="1"]:hover{',
        '    box-shadow:0 0 14px rgba(0,229,255,.25);',
        '    border-radius:8px;',
        '  }',
        '}'
    ].join('\n');
    document.head.appendChild(style);

    /* 兼容旧 API */
    window.initDraggable = function (el) {
        if (!el) return;
        if (el.matches && el.matches(OVERLAY_SEL)) initOverlay(el);
        else initDraggable(el);
    };
    window.initAllDraggable = function () { initAll(document); };

    function boot() {
        initAll(document);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

    /* 延迟补扫（弹窗常在脚本加载后才创建）+ 监听新增节点 */
    var mo = new MutationObserver(function (muts) {
        var pending = [];
        for (var i = 0; i < muts.length; i++) {
            muts[i].addedNodes.forEach(function (n) {
                if (n.nodeType === 1) pending.push(n);
            });
        }
        if (!pending.length) return;
        /* 等弹窗内容渲染完（标题等）再装配 */
        setTimeout(function () {
            for (var i = 0; i < pending.length; i++) {
                var n = pending[i];
                if (n.matches && n.matches(OVERLAY_SEL)) initOverlay(n);
                else if (n.matches && n.matches(BOX_SEL)) initDraggable(n);
                else if (n.querySelectorAll) initAll(n);
            }
        }, 60);
    });
    mo.observe(document.body, { childList: true, subtree: true });
})();
