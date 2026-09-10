/* ============================================================
 *  Slexion 增强版 Liquid Glass 效果
 *  基于 SVG feDisplacementMap 位移映射
 *  自动应用到全站所有玻璃元素（导航栏、卡片、弹窗等）
 * ============================================================ */
(function () {
    'use strict';

    if (window.liquidGlassEnhancedLoaded) return;
    window.liquidGlassEnhancedLoaded = true;

    /* ---------- 工具函数 ---------- */
    function smoothStep(a, b, t) {
        t = Math.max(0, Math.min(1, (t - a) / (b - a)));
        return t * t * (3 - 2 * t);
    }

    function length(x, y) {
        return Math.sqrt(x * x + y * y);
    }

    function roundedRectSDF(x, y, width, height, radius) {
        const qx = Math.abs(x) - width + radius;
        const qy = Math.abs(y) - height + radius;
        return Math.min(Math.max(qx, qy), 0) + length(Math.max(qx, 0), Math.max(qy, 0)) - radius;
    }

    function generateId() {
        return 'lg-enhanced-' + Math.random().toString(36).substr(2, 9);
    }

    /* ---------- 全局 SVG 容器 ---------- */
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('xmlns', svgNS);
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:0;';
    const defs = document.createElementNS(svgNS, 'defs');
    svg.appendChild(defs);

    /* ---------- 为单个元素创建 Liquid Glass 效果 ---------- */
    function createLiquidGlassForElement(el) {
        const id = generateId();
        const rect = el.getBoundingClientRect();
        const width = Math.max(10, Math.ceil(rect.width));
        const height = Math.max(10, Math.ceil(rect.height));

        // 计算圆角（从 CSS 读取或默认）
        const computedStyle = window.getComputedStyle(el);
        let borderRadius = parseFloat(computedStyle.borderRadius) || 16;
        borderRadius = Math.min(borderRadius, width / 2, height / 2);

        // 创建 filter
        const filter = document.createElementNS(svgNS, 'filter');
        filter.setAttribute('id', id);
        filter.setAttribute('filterUnits', 'userSpaceOnUse');
        filter.setAttribute('colorInterpolationFilters', 'sRGB');
        filter.setAttribute('x', '0');
        filter.setAttribute('y', '0');
        filter.setAttribute('width', width.toString());
        filter.setAttribute('height', height.toString());

        const feImage = document.createElementNS(svgNS, 'feImage');
        feImage.setAttribute('id', id + '_map');
        feImage.setAttribute('width', width.toString());
        feImage.setAttribute('height', height.toString());

        const feDisplacementMap = document.createElementNS(svgNS, 'feDisplacementMap');
        feDisplacementMap.setAttribute('in', 'SourceGraphic');
        feDisplacementMap.setAttribute('in2', id + '_map');
        feDisplacementMap.setAttribute('xChannelSelector', 'R');
        feDisplacementMap.setAttribute('yChannelSelector', 'G');

        filter.appendChild(feImage);
        filter.appendChild(feDisplacementMap);
        defs.appendChild(filter);

        // 创建 canvas 生成位移图
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // 生成位移图（根据元素实际尺寸计算边缘距离，适配各种形状）
        function updateDisplacementMap(mouseX, mouseY) {
            const data = new Uint8ClampedArray(width * height * 4);
            let maxScale = 0;
            const rawValues = [];

            // 根据元素尺寸计算边缘扭曲宽度（增大宽度，确保效果可见）
            const edgeWidth = Math.max(25, Math.min(width, height) * 0.6);
            const halfW = width / 2;
            const halfH = height / 2;

            for (let i = 0; i < data.length; i += 4) {
                const x = (i / 4) % width;
                const y = Math.floor(i / 4 / width);

                // ===== 根据元素实际尺寸计算边缘距离 =====
                // 计算到最近边缘的距离（像素）
                const distLeft = x;
                const distRight = width - x;
                const distTop = y;
                const distBottom = height - y;
                const distToEdge = Math.min(distLeft, distRight, distTop, distBottom);

                // 圆角处理：计算到圆角中心的距离
                const r = Math.min(borderRadius, Math.min(width, height) / 2);
                let cornerDist = 0;
                if (x < r && y < r) {
                    cornerDist = Math.sqrt((r - x) ** 2 + (r - y) ** 2) - r;
                } else if (x > width - r && y < r) {
                    cornerDist = Math.sqrt((x - (width - r)) ** 2 + (r - y) ** 2) - r;
                } else if (x < r && y > height - r) {
                    cornerDist = Math.sqrt((r - x) ** 2 + (y - (height - r)) ** 2) - r;
                } else if (x > width - r && y > height - r) {
                    cornerDist = Math.sqrt((x - (width - r)) ** 2 + (y - (height - r)) ** 2) - r;
                }
                const finalDist = Math.max(distToEdge, cornerDist);

                // 根据距离计算位移量（边缘位移大，中心位移小）
                const normalizedDist = finalDist / edgeWidth;
                const displacement = smoothStep(1.0, 0, normalizedDist);
                const scaled = smoothStep(0, 1, displacement);

                // 位移逻辑和示例 js 一样（注意：ix/iy 是 -0.5 到 0.5，不是 -1 到 1）
                const ix = (x / width) - 0.5;
                const iy = (y / height) - 0.5;
                const newX = ix * scaled + 0.5;
                const newY = iy * scaled + 0.5;

                const dxVal = newX * width - x;
                const dyVal = newY * height - y;
                maxScale = Math.max(maxScale, Math.abs(dxVal), Math.abs(dyVal));
                rawValues.push(dxVal, dyVal);
            }

            maxScale *= 0.5;

            let index = 0;
            for (let i = 0; i < data.length; i += 4) {
                const r = rawValues[index++] / maxScale + 0.5;
                const g = rawValues[index++] / maxScale + 0.5;
                data[i] = r * 255;
                data[i + 1] = g * 255;
                data[i + 2] = 0;
                data[i + 3] = 255;
            }

            ctx.putImageData(new ImageData(data, width, height), 0, 0);
            feImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', canvas.toDataURL());
            // 增大位移强度，确保效果可见（最小10，最大不限制）
            const finalScale = Math.max(10, maxScale * 1.5);
            feDisplacementMap.setAttribute('scale', finalScale.toString());
        }

        // 初始生成位移图
        updateDisplacementMap();

        // 应用 filter 到元素（完全使用示例 js 的 backdrop-filter 配置）
        const originalBackdropFilter = computedStyle.backdropFilter || computedStyle.webkitBackdropFilter;
        // 示例 js 的配置：url(#filter) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1)
        const glassFilter = `url(#${id}) blur(0.25px) contrast(1.2) brightness(1.05) saturate(1.1)`;
        el.style.setProperty('backdrop-filter', glassFilter, 'important');
        el.style.setProperty('-webkit-backdrop-filter', glassFilter, 'important');
        // 去掉元素本身的 filter 属性（如果有）
        el.style.setProperty('filter', 'none', 'important');

        // 鼠标移动时更新位移图（节流）
        let lastUpdate = 0;
        el.addEventListener('mousemove', function (e) {
            const now = Date.now();
            if (now - lastUpdate < 50) return;
            lastUpdate = now;
            const rect = el.getBoundingClientRect();
            updateDisplacementMap(e.clientX - rect.left, e.clientY - rect.top);
        });

        // 鼠标离开时恢复
        el.addEventListener('mouseleave', function () {
            updateDisplacementMap();
        });

        return {
            id: id,
            element: el,
            update: updateDisplacementMap,
            destroy: function () {
                filter.remove();
                el.style.backdropFilter = originalBackdropFilter;
                el.style.webkitBackdropFilter = originalBackdropFilter;
            }
        };
    }

    /* ---------- 查找所有玻璃元素并应用效果 ---------- */
    const glassSelectors = [
        // 导航栏及控件
        '.glass-nav',           // 导航栏
        '.glass-nav a',         // 导航栏链接
        '.glass-nav button',    // 导航栏按钮
        '.glass-nav select',    // 导航栏下拉框
        '.lang-selector',       // 语言选择器
        '.login-btn',           // 登录按钮
        '.user-menu',           // 用户菜单

        // 卡片和面板
        '.card',                // 卡片
        '.glass',               // 通用玻璃类
        '.glass-card',          // 玻璃卡片
        '.glass-panel',         // 玻璃面板
        '.glass-button',        // 玻璃按钮
        '.glass-input',         // 玻璃输入框
        '.cyber-btn',           // Cyberpunk 按钮

        // 弹窗和遮罩
        '.glass-modal',         // 玻璃弹窗
        '.glass-overlay',       // 玻璃遮罩
        '.glass-dropdown',      // 玻璃下拉菜单
        '.settings-panel',      // 设置面板
        '.modal-content',       // 弹窗内容
        '.overlay-content',     // 遮罩内容
        '.modal',               // 通用弹窗
        '.popup',               // 弹出框
        '.dialog',              // 对话框
        '.login-modal',         // 登录弹窗
        '.register-modal',      // 注册弹窗
        '.login-box',           // 登录框
        '.register-box',        // 注册框
        '.auth-modal',          // 认证弹窗
        '.feedback-modal',      // 反馈弹窗
        '.eula-modal',          // EULA弹窗
        '.confirm-dialog',      // 确认对话框
        '.alert-box',           // 警告框

        // vlog 页面
        '.vlog-item',           // vlog 条目
        '.vlog-textarea',       // vlog 输入框
        '.vlog-btn',            // vlog 按钮
        '.share-box',           // 分享框
        '.login-prompt',        // 登录提示
        '.login-prompt-btn',    // 登录提示按钮
        '.vlog-error',          // vlog 错误提示

        // 游戏页面
        '#topBar',              // Bubble游戏顶部栏
        '#bottomBar',           // Bubble游戏底部栏
        '.bubble-settings',     // Bubble设置
        '.game-panel',          // 游戏面板
        '.game-ui',             // 游戏UI
        '.score-board',         // 计分板
        '.game-settings',       // 游戏设置

        // 表单和输入
        'input[type="text"]',   // 文本输入框
        'input[type="email"]',  // 邮箱输入框
        'input[type="password"]', // 密码输入框
        'textarea',             // 文本域
        'select',               // 下拉框
        'button',               // 按钮（有 backdrop-filter 的）

        // 其他
        '.container',           // 容器（如果有玻璃效果）
        '.panel',               // 面板
        '.widget',              // 小部件
        '.tooltip',             // 工具提示
        '.dropdown-menu',       // 下拉菜单
        '.context-menu',        // 右键菜单
        '.notification',        // 通知
        '.toast',               // 轻提示
    ];

    const appliedElements = new Map();

    function applyToAll() {
        // 把 SVG 添加到页面
        if (!svg.parentNode) {
            document.body.appendChild(svg);
        }

        // 查找所有匹配的元素
        for (const selector of glassSelectors) {
            const elements = document.querySelectorAll(selector);
            for (const el of elements) {
                if (!appliedElements.has(el)) {
                    // 过滤：只对有玻璃效果的元素应用
                    const style = window.getComputedStyle(el);
                    const hasBackdropFilter = style.backdropFilter && style.backdropFilter !== 'none';
                    const hasWebkitBackdropFilter = style.webkitBackdropFilter && style.webkitBackdropFilter !== 'none';
                    const bgColor = style.backgroundColor;
                    const hasTransparentBg = bgColor && (bgColor.includes('rgba') || bgColor.includes('hsla'));
                    const isGlassElement = hasBackdropFilter || hasWebkitBackdropFilter || hasTransparentBg ||
                        el.classList.contains('glass-nav') || el.classList.contains('card') ||
                        el.classList.contains('glass') || el.classList.contains('modal') ||
                        el.classList.contains('popup') || el.classList.contains('vlog-item') ||
                        el.id === 'topBar' || el.id === 'bottomBar';

                    if (!isGlassElement) continue;

                    try {
                        const instance = createLiquidGlassForElement(el);
                        appliedElements.set(el, instance);
                    } catch (e) {
                        console.warn('Liquid Glass enhanced failed for', selector, e);
                    }
                }
            }
        }
    }

    /* ---------- 监听 DOM 变化，自动应用到新元素 ---------- */
    const observer = new MutationObserver(function (mutations) {
        let shouldReapply = false;
        for (const mutation of mutations) {
            if (mutation.addedNodes.length > 0) {
                shouldReapply = true;
                break;
            }
        }
        if (shouldReapply) {
            setTimeout(applyToAll, 100);
        }
    });

    /* ---------- 初始化 ---------- */
    function init() {
        applyToAll();
        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
        console.log('Liquid Glass Enhanced 已加载，应用到 ' + appliedElements.size + ' 个元素');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // 暴露全局方法
    window.liquidGlassEnhanced = {
        applyToAll: applyToAll,
        appliedElements: appliedElements,
        refresh: function () {
            for (const instance of appliedElements.values()) {
                instance.update();
            }
        }
    };
})();
