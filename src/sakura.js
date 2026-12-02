const canvas = document.getElementById('sakura-canvas');
const ctx = canvas.getContext('2d');

let animationId;
let isEnabled = localStorage.getItem('sakura-enabled') !== 'false';

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Petal {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height - canvas.height;
        this.size = Math.random() * 10 + 5;
        this.speedX = Math.random() * 2 - 1;
        this.speedY = Math.random() * 1 + 1;
        this.rotation = Math.random() * 360;
        this.rotationSpeed = Math.random() * 2 - 1;
        this.opacity = Math.random() * 0.5 + 0.2;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.rotation += this.rotationSpeed;

        if (this.y > canvas.height) {
            this.reset();
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation * Math.PI / 180);
        ctx.globalAlpha = this.opacity;
        ctx.fillStyle = '#ffc0cb'; // Sakura pink

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(this.size, this.size, this.size, this.size * 2, 0, this.size * 3);
        ctx.bezierCurveTo(-this.size, this.size * 2, -this.size, this.size, 0, 0);
        ctx.fill();

        ctx.restore();
    }
}

const petals = Array.from({ length: 15 }, () => new Petal()); // Reduced from 40 for performance

let lastFrame = 0;
const frameInterval = 1000 / 30; // Limit to 30 FPS for performance

function animate(timestamp) {
    if (!isEnabled) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
    }

    if (timestamp - lastFrame < frameInterval) {
        animationId = requestAnimationFrame(animate);
        return;
    }
    lastFrame = timestamp;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    petals.forEach(petal => {
        petal.update();
        petal.draw();
    });
    animationId = requestAnimationFrame(animate);
}

window.sakuraControl = {
    enable: () => {
        if (!isEnabled) {
            isEnabled = true;
            localStorage.setItem('sakura-enabled', 'true');
            animate();
        }
    },
    disable: () => {
        isEnabled = false;
        localStorage.setItem('sakura-enabled', 'false');
        cancelAnimationFrame(animationId);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    status: () => isEnabled
};

if (isEnabled) animate();
else canvas.style.display = 'none';
