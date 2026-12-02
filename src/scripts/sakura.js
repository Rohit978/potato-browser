// POTATO Browser - Sakura Petal Animation
class SakuraEffect {
    constructor() {
        this.container = null;
        this.isEnabled = true;
        this.petalCount = 15;
        this.petals = [];

        this.init();
    }

    init() {
        // Create container
        this.container = document.createElement('div');
        this.container.className = 'sakura-container';
        this.container.id = 'sakuraContainer';
        document.body.appendChild(this.container);

        // Load saved preference
        this.isEnabled = localStorage.getItem('potato_sakura') !== 'false';

        if (this.isEnabled) {
            this.start();
        }
    }

    createPetal() {
        const petal = document.createElement('div');
        petal.className = 'sakura-petal';

        // Random properties
        const startX = Math.random() * window.innerWidth;
        const size = 8 + Math.random() * 10;
        const duration = 8 + Math.random() * 6;
        const delay = Math.random() * 10;
        const swayAmount = 50 + Math.random() * 100;

        petal.style.cssText = `
      left: ${startX}px;
      width: ${size}px;
      height: ${size}px;
      animation-duration: ${duration}s;
      animation-delay: ${delay}s;
    `;

        // Add sway movement
        const swayKeyframes = `
      @keyframes sway${Date.now()} {
        0%, 100% { margin-left: 0; }
        25% { margin-left: ${swayAmount}px; }
        50% { margin-left: ${-swayAmount / 2}px; }
        75% { margin-left: ${swayAmount / 2}px; }
      }
    `;

        const styleSheet = document.createElement('style');
        styleSheet.textContent = swayKeyframes;
        document.head.appendChild(styleSheet);

        this.container.appendChild(petal);

        // Remove petal after animation
        setTimeout(() => {
            petal.remove();
            styleSheet.remove();

            // Recreate if still enabled
            if (this.isEnabled) {
                this.createPetal();
            }
        }, (duration + delay) * 1000);

        return petal;
    }

    start() {
        this.isEnabled = true;
        localStorage.setItem('potato_sakura', 'true');

        // Create initial petals
        for (let i = 0; i < this.petalCount; i++) {
            setTimeout(() => {
                if (this.isEnabled) {
                    this.createPetal();
                }
            }, i * 600);
        }
    }

    stop() {
        this.isEnabled = false;
        localStorage.setItem('potato_sakura', 'false');

        // Remove all existing petals
        this.container.innerHTML = '';
    }

    toggle() {
        if (this.isEnabled) {
            this.stop();
        } else {
            this.start();
        }
        return this.isEnabled;
    }

    // Create a burst of petals at a specific location (for special events)
    burst(x, y, count = 10) {
        for (let i = 0; i < count; i++) {
            const petal = document.createElement('div');
            petal.className = 'sakura-petal petal-burst';

            const angle = (i / count) * 360;
            const distance = 50 + Math.random() * 50;
            const size = 6 + Math.random() * 8;

            petal.style.cssText = `
        left: ${x}px;
        top: ${y}px;
        width: ${size}px;
        height: ${size}px;
        transform-origin: center;
        animation: petalBurst 0.8s ease-out forwards;
        --angle: ${angle}deg;
        --distance: ${distance}px;
      `;

            // Custom burst animation
            const burstStyle = document.createElement('style');
            burstStyle.textContent = `
        .petal-burst {
          animation: petalBurstCustom 0.8s ease-out forwards !important;
        }
        @keyframes petalBurstCustom {
          0% {
            transform: translate(0, 0) rotate(0deg) scale(1);
            opacity: 1;
          }
          100% {
            transform: translate(
              calc(cos(var(--angle)) * var(--distance)),
              calc(sin(var(--angle)) * var(--distance))
            ) rotate(720deg) scale(0);
            opacity: 0;
          }
        }
      `;

            this.container.appendChild(petal);
            document.head.appendChild(burstStyle);

            setTimeout(() => {
                petal.remove();
                burstStyle.remove();
            }, 800);
        }
    }
}

export { SakuraEffect };

