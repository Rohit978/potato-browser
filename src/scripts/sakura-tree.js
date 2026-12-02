// POTATO Browser - CPU-Optimized Sakura Petals (Canvas 2D)
// Designed for maximum performance on integrated graphics and older CPUs.
// Only falling petals - tree removed for cleaner aesthetic

class SakuraPetals {
    constructor(container) {
        this.container = container;
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.container.appendChild(this.canvas);

        this.petals = [];
        this.basePetalCount = 80;
        this.mouse = { x: -1000, y: -1000 };
        this.theme = localStorage.getItem('potato_sakura_theme') || 'classic'; // 'classic', 'autumn', 'midnight'

        this.init();
    }

    init() {
        this.resize();
        window.addEventListener('resize', () => this.resize(), { passive: true });
        window.addEventListener('mousemove', (e) => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
        }, { passive: true });

        this.createPetals();
        this.animate();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    createPetals() {
        // Adjust count based on open tabs (if available)
        const tabFactor = window.tabs ? Math.min(window.tabs.length * 10, 100) : 0;
        const count = this.basePetalCount + tabFactor;

        this.petals = [];
        for (let i = 0; i < count; i++) {
            this.petals.push(this.resetPetal({}, true));
        }
    }

    resetPetal(p, initial = false) {
        p.x = Math.random() * this.canvas.width;
        p.y = initial ? Math.random() * this.canvas.height : -20 - Math.random() * 50;
        p.size = 4 + Math.random() * 6;
        p.speedX = (Math.random() - 0.5) * 1.5;
        p.speedY = 0.8 + Math.random() * 1.5;
        p.rotation = Math.random() * 360;
        p.rotSpd = (Math.random() - 0.5) * 4;
        p.opacity = 0.5 + Math.random() * 0.4;
        p.wobble = Math.random() * Math.PI * 2;
        p.wobbleSpeed = 0.02 + Math.random() * 0.02;
        return p;
    }

    getThemeColors() {
        switch (this.theme) {
            case 'autumn':
                return ['255, 150, 50', '255, 100, 30', '200, 80, 20']; // Orange/Gold
            case 'midnight':
                return ['100, 150, 255', '50, 100, 255', '30, 80, 200']; // Blue
            default:
                return ['255, 220, 230', '255, 192, 203', '255, 160, 180']; // Classic Pink
        }
    }

    animate() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        const colors = this.getThemeColors();

        this.petals.forEach(p => {
            // Mouse Repulsion Physics
            const dx = p.x - this.mouse.x;
            const dy = p.y - this.mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const forceRange = 150;

            if (dist < forceRange) {
                const angle = Math.atan2(dy, dx);
                const force = (forceRange - dist) / forceRange;
                p.x += Math.cos(angle) * force * 5;
                p.y += Math.sin(angle) * force * 5;
            }

            // Normal Motion
            p.wobble += p.wobbleSpeed;
            p.x += p.speedX + Math.sin(p.wobble) * 0.5;
            p.y += p.speedY;
            p.rotation += p.rotSpd;

            if (p.y > this.canvas.height + 20 || p.x < -20 || p.x > this.canvas.width + 20) {
                this.resetPetal(p);
            }

            this.ctx.save();
            this.ctx.translate(p.x, p.y);
            this.ctx.rotate(p.rotation * Math.PI / 180);

            const gradient = this.ctx.createRadialGradient(0, 0, 0, 0, 0, p.size);
            gradient.addColorStop(0, `rgba(${colors[0]}, ${p.opacity})`);
            gradient.addColorStop(0.5, `rgba(${colors[1]}, ${p.opacity})`);
            gradient.addColorStop(1, `rgba(${colors[2]}, ${p.opacity * 0.7})`);

            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.ellipse(0, 0, p.size, p.size / 2.5, 0, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
        });

        requestAnimationFrame(() => this.animate());
    }

    setTheme(theme) {
        this.theme = theme;
        localStorage.setItem('potato_sakura_theme', theme);
    }
}


// Export both names for backward compatibility
export { SakuraPetals, SakuraPetals as SakuraTree };
