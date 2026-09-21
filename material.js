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

    // ===== 获取材质参数 =====
    function getMaterialParams(material) {
        var saved = localStorage.getItem('slexion_mat_' + material);
        if (saved) {
            try {
                var parsed = JSON.parse(saved);
                var merged = { ...materialDefaults[material], ...parsed };
                // liquidglass 旧参数迁移：旧默认 blur=40 与 OS26 引擎（低模糊+折射）不匹配
                if (material === 'liquidglass' && merged.blur > 20) {
                    merged = { ...materialDefaults[material] };
                    localStorage.setItem('slexion_mat_' + material, JSON.stringify(merged));
                }
                return merged;
            } catch (e) {}
        }
        return { ...materialDefaults[material] };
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

        // 设置 CSS 变量
        document.documentElement.style.setProperty('--material-bg', bg);
        document.documentElement.style.setProperty('--material-backdrop', backdrop);
        document.documentElement.style.setProperty('--material-border', preset.border);
        document.documentElement.setAttribute('data-material', material);
    }

    // ===== 初始化 =====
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

        /* 通配兜底（单独一条规则：老浏览器不支持复杂 :not 时整条丢弃，不影响上面的规则）。
           关键：排除嵌套——已经是卡片/条目/面板容器内部的元素（如 .vlog-item-time 文字行）
           不再重复套材质，否则每行文字上都会浮一层小卡片 */
        'div[class*="card"]:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *),',
        'div[class*="item"]:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *),',
        'div[class*="panel"]:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *),',
        'div[class*="box"]:not([class*="card"] *):not([class*="item"] *):not([class*="panel"] *):not([class*="box"] *) {',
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
        '}'
    ].join('\n');

    // 注入样式
    var styleEl = document.createElement('style');
    styleEl.textContent = css;
    styleEl.id = 'slexion-material-system';
    document.head.appendChild(styleEl);

})();
