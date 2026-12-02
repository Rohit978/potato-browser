// POTATO Browser - Particle System (Snow, Fireflies, Autumn Leaves, Sakura)
class ParticleSystem {
    constructor() {
        this.container = null;
        this.particles = [];
        this.animationId = null;
        this.currentEffect = 'sakura';

        this.effects = {
            sakura: { emoji: '🌸', count: 30, speed: 2, size: [16, 24], sway: true },
            snow: { emoji: '❄️', count: 50, speed: 1.5, size: [12, 20], sway: true },
            fireflies: { emoji: '✨', count: 25, speed: 0.5, size: [8, 14], sway: false, glow: true },
            autumn: { emoji: '🍂', count: 25, speed: 2.5, size: [18, 28], sway: true },
            hearts: { emoji: '💕', count: 20, speed: 1.8, size: [14, 22], sway: true },
            none: { count: 0 }
        };
    }

    init(effect = 'sakura') {
        this.stop();
        this.currentEffect = effect;

        if (effect === 'none') return;

        this.container = document.createElement('div');
        this.container.className = 'particle-container';
        document.body.appendChild(this.container);

        const config = this.effects[effect];
        this.createParticles(config);
        this.animate();
    }

    createParticles(config) {
        for (let i = 0; i < config.count; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            particle.textContent = config.emoji;

            const size = config.size[0] + Math.random() * (config.size[1] - config.size[0]);
            particle.style.fontSize = `${size}px`;
            particle.style.left = `${Math.random() * 100}%`;
            particle.style.top = `${-20 - Math.random() * 100}px`;
            particle.style.opacity = 0.6 + Math.random() * 0.4;

            if (config.glow) {
                particle.style.filter = 'drop-shadow(0 0 6px gold)';
            }

            this.container.appendChild(particle);
            this.particles.push({
                el: particle,
                x: parseFloat(particle.style.left),
                y: parseFloat(particle.style.top),
                speed: config.speed * (0.5 + Math.random()),
                sway: config.sway ? (Math.random() - 0.5) * 2 : 0,
                swaySpeed: Math.random() * 0.02,
                swayOffset: Math.random() * Math.PI * 2
            });
        }
    }

    animate() {
        const height = window.innerHeight;

        this.particles.forEach(p => {
            p.y += p.speed;
            if (p.sway) {
                p.swayOffset += p.swaySpeed;
                p.x += Math.sin(p.swayOffset) * 0.3;
            }

            if (p.y > height + 50) {
                p.y = -50;
                p.x = Math.random() * 100;
            }

            p.el.style.top = `${p.y}px`;
            p.el.style.left = `${p.x}%`;
        });

        this.animationId = requestAnimationFrame(() => this.animate());
    }

    stop() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        this.particles = [];
        this.container?.remove();
        this.container = null;
    }

    setEffect(effect) {
        this.init(effect);
    }
}

export { ParticleSystem };
