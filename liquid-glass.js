/* ============================================================
 *  Liquid Glass - 稳定版（参考 v0/shadcn 实现）
 *  核心：背景色 + backdrop-filter 放在元素本身，纯 CSS 实现
 * ============================================================ */
(function() {
    'use strict';

    function LiquidGlass(element, options) {
        this.element = element;
        this.options = options || {};
        this.alpha = this.options.alpha || 0.10;
        this.blur = this.options.blur || 24;
        this.saturation = this.options.saturation || 150;
        this.cornerRadius = this.options.cornerRadius || 24;
        this.elasticity = this.options.elasticity || 0;
        this.border = this.options.border !== false;
        this.highlight = this.options.highlight !== false;

        this.init();
    }

    LiquidGlass.prototype.init = function() {
        var el = this.element;

        // 保存原始样式
        this.originalStyle = {
            position: el.style.position,
            overflow: el.style.overflow,
            background: el.style.background,
            backgroundColor: el.style.backgroundColor,
            borderRadius: el.style.borderRadius,
            border: el.style.border,
            boxShadow: el.style.boxShadow,
            backdropFilter: el.style.backdropFilter,
            webkitBackdropFilter: el.style.webkitBackdropFilter,
            transform: el.style.transform
        };

        // ===== 元素本身：半透明白色背景 + 模糊 + 边框 + 阴影 =====
        el.style.position = 'relative';
        el.style.overflow = 'hidden';
        el.style.backgroundColor = 'rgba(255,255,255,' + this.alpha + ')';
        el.style.backdropFilter = 'blur(' + this.blur + 'px) saturate(' + this.saturation + '%)';
        el.style.webkitBackdropFilter = 'blur(' + this.blur + 'px) saturate(' + this.saturation + '%)';
        if (this.cornerRadius && this.cornerRadius !== 999) {
            el.style.borderRadius = this.cornerRadius + 'px';
        }
        if (this.border) {
            el.style.border = '1px solid rgba(255,255,255,0.20)';
        }
        el.style.boxShadow = '0 8px 40px rgba(0,0,0,0.35)';

        // ===== 内容层：把所有原始内容移进去，确保在最上层 =====
        this.contentWrapper = document.createElement('div');
        this.contentWrapper.className = 'liquid-glass-content';
        this.contentWrapper.style.cssText = [
            'position:relative',
            'z-index:1',
            'width:100%',
            'height:100%'
        ].join(';');

        while (el.firstChild) {
            this.contentWrapper.appendChild(el.firstChild);
        }
        el.appendChild(this.contentWrapper);

        // ===== 高光层（可选）=====
        if (this.highlight) {
            // 顶部 1px 渐变高光
            this.topHighlight = document.createElement('div');
            this.topHighlight.style.cssText = [
                'pointer-events:none',
                'position:absolute',
                'left:0', 'right:0', 'top:0',
                'height:1px',
                'background:linear-gradient(to right, transparent, rgba(255,255,255,0.6), transparent)',
                'z-index:2'
            ].join(';');
            el.appendChild(this.topHighlight);

            // 斜向光泽
            this.sheen = document.createElement('div');
            this.sheen.style.cssText = [
                'pointer-events:none',
                'position:absolute',
                'inset:0',
                'background:linear-gradient(135deg, rgba(255,255,255,0.18), transparent 45%)',
                'border-radius:inherit',
                'z-index:2'
            ].join(';');
            el.appendChild(this.sheen);

            // 内部环形阴影（增加深度）
            this.innerRing = document.createElement('div');
            this.innerRing.style.cssText = [
                'pointer-events:none',
                'position:absolute',
                'inset:0',
                'box-shadow:inset 0 1px 1px rgba(255,255,255,0.25)',
                'border-radius:inherit',
                'z-index:2'
            ].join(';');
            el.appendChild(this.innerRing);
        }

        // ===== 弹性效果（可选）=====
        if (this.elasticity > 0) {
            this.bindElasticEvents();
        }

        el.dataset.liquidGlassApplied = 'true';
        console.log('[LiquidGlass] init done, alpha:', this.alpha, 'blur:', this.blur);
    };

    LiquidGlass.prototype.bindElasticEvents = function() {
        var self = this;
        var el = this.element;
        var rafId = null;
        var targetX = 0, targetY = 0;
        var currentX = 0, currentY = 0;

        el.addEventListener('mousemove', function(e) {
            var rect = el.getBoundingClientRect();
            var x = (e.clientX - rect.left) / rect.width - 0.5;
            var y = (e.clientY - rect.top) / rect.height - 0.5;
            targetX = x * self.elasticity * 12;
            targetY = y * self.elasticity * 12;
        });

        el.addEventListener('mouseleave', function() {
            targetX = 0;
            targetY = 0;
        });

        function animate() {
            currentX += (targetX - currentX) * 0.15;
            currentY += (targetY - currentY) * 0.15;
            el.style.transform = 'translate(' + currentX + 'px, ' + currentY + 'px)';
            rafId = requestAnimationFrame(animate);
        }
        animate();

        this._elasticCleanup = function() {
            if (rafId) cancelAnimationFrame(rafId);
        };
    };

    LiquidGlass.prototype.destroy = function() {
        // 停止弹性动画
        if (this._elasticCleanup) this._elasticCleanup();

        // 移除高光层
        if (this.topHighlight) this.topHighlight.remove();
        if (this.sheen) this.sheen.remove();
        if (this.innerRing) this.innerRing.remove();

        // 恢复内容到元素本身
        if (this.contentWrapper) {
            while (this.contentWrapper.firstChild) {
                this.element.appendChild(this.contentWrapper.firstChild);
            }
            this.contentWrapper.remove();
        }

        // 恢复原始样式
        var el = this.element;
        var s = this.originalStyle;
        el.style.position = s.position;
        el.style.overflow = s.overflow;
        el.style.background = s.background;
        el.style.backgroundColor = s.backgroundColor;
        el.style.borderRadius = s.borderRadius;
        el.style.border = s.border;
        el.style.boxShadow = s.boxShadow;
        el.style.backdropFilter = s.backdropFilter;
        el.style.webkitBackdropFilter = s.webkitBackdropFilter;
        el.style.transform = s.transform;
        delete el.dataset.liquidGlassApplied;
    };

    // 全局 API
    window.applyLiquidGlass = function(selector, options) {
        var elements = document.querySelectorAll(selector);
        var instances = [];
        elements.forEach(function(el) {
            if (!el.dataset.liquidGlassApplied) {
                instances.push(new LiquidGlass(el, options));
            }
        });
        return instances;
    };

    console.log('[LiquidGlass] stable version loaded');
})();
