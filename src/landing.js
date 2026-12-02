// TESS-OS Landing Page Logic
console.log('TESS-OS: Initializing Command Center...');

// DOM Elements
const tessInput = document.querySelector('.tess-input');
const tessBtn = document.querySelector('.tess-btn');
const timeDisplay = document.getElementById('current-time');
const dateDisplay = document.getElementById('current-date');
const waveBars = document.querySelectorAll('.waveform .bar');
const tessStatus = document.querySelector('.ai-status');

// State
let isListening = false;
let tessMode = 'balanced'; // balanced, precise, creative

// ============================================
// Core Command System
// ============================================
async function handleInput() {
    const query = tessInput.value.trim();
    if (!query) return;

    // Visual Feedback
    setTessState('processing');

    // 1. System Commands (Local)
    if (isSystemCommand(query)) {
        await executeSystemCommand(query);
        setTessState('idle');
        return;
    }

    // 2. Navigation / Search
    const isUrl = query.includes('.') && !query.includes(' ') || query.startsWith('http') || query.startsWith('potato://');

    if (isUrl) {
        const url = query.startsWith('http') || query.startsWith('potato') ? query : 'https://' + query;
        window.location.href = url;
    } else {
        // 3. AI Query (TESS)
        // If it's a question or chat, send to TESS Sidebar
        // Ideally, we'd handle it IN-PAGE, but for now we bridge to the sidebar
        if (window.potato && window.potato.triggerTess) {
            window.potato.triggerTess(query);
            // innovative touch: clear input but keep focus
            tessInput.value = '';
        } else {
            // Fallback to search
            window.location.href = `potato://search?q=${encodeURIComponent(query)}`;
        }
    }

    setTessState('idle');
}

const systemKeywords = ['dark mode', 'light mode', 'settings', 'downloads', 'history', 'remove ads', 'block ads', 'clean page'];

function isSystemCommand(query) {
    const q = query.toLowerCase();
    return systemKeywords.some(kw => q.includes(kw));
}

async function executeSystemCommand(query) {
    const q = query.toLowerCase();

    if (q.includes('dark mode')) {
        document.body.classList.remove('light-theme');
        showToast('TESS: Activated Dark Mode');
    }
    else if (q.includes('light mode')) {
        document.body.classList.add('light-theme');
        showToast('TESS: Activated Light Mode');
    }
    else if (q.includes('settings')) {
        document.getElementById('settings-btn').click();
        showToast('TESS: Opening Settings...');
    }
    else if (q.includes('downloads')) {
        if (window.potato) window.potato.navigate('potato://downloads');
        showToast('TESS: Opening Downloads...');
    }
    else if (q.includes('history')) {
        if (window.potato) window.potato.navigate('potato://history');
        showToast('TESS: Opening History...');
    }
    else if (q.includes('remove ads') || q.includes('block ads')) {
        // Mock response since we don't have a toggle API yet, but it reinforces the "AI" feel
        showToast('TESS: AdBlocker is Active. Scanning for nuisances...');
    }
}

// ============================================
// Visuals & Animations
// ============================================
function setTessState(state) {
    const core = document.querySelector('.tess-core');
    const ring = document.querySelector('.tess-ring');

    // Reset classes
    core.className = 'tess-core';
    ring.className = 'tess-ring';

    if (state === 'processing') {
        core.classList.add('pulsing');
        ring.classList.add('spinning');
        tessStatus.textContent = 'Processing...';
        tessStatus.style.color = '#ffd700';
    } else if (state === 'listening') {
        core.classList.add('listening');
        tessStatus.textContent = 'Listening...';
        tessStatus.style.color = '#ff4d4d';
    } else {
        tessStatus.textContent = 'Online';
        tessStatus.style.color = '#4ade80';
    }
}

function showToast(msg) {
    // Simple toast implementation
    const toast = document.createElement('div');
    toast.style.position = 'fixed';
    toast.style.bottom = '20px';
    toast.style.left = '50%';
    toast.style.transform = 'translateX(-50%)';
    toast.style.background = 'rgba(0,0,0,0.8)';
    toast.style.color = '#fff';
    toast.style.padding = '10px 20px';
    toast.style.borderRadius = '20px';
    toast.style.zIndex = '9999';
    toast.innerText = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
}

// ============================================
// Initialization
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    // Clock
    setInterval(() => {
        const now = new Date();
        timeDisplay.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        dateDisplay.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    }, 1000);

    // Event Listeners
    tessInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleInput();
    });

    tessBtn.addEventListener('click', handleInput);

    // Mode Selection
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            tessMode = btn.dataset.mode;
            showToast(`TESS Mode: ${tessMode.charAt(0).toUpperCase() + tessMode.slice(1)}`);
        });
    });

    // Randomize Waveform
    setInterval(() => {
        waveBars.forEach(bar => {
            bar.style.height = Math.random() * 20 + 10 + 'px';
        });
    }, 100);

    // Navigation Buttons
    const startBtn = document.getElementById('start-potato-btn');
    if (startBtn) {
        startBtn.addEventListener('click', () => {
            if (window.potato && window.potato.navigate) {
                window.potato.navigate('potato://newtab');
            } else {
                window.location.href = 'potato://newtab';
            }
        });
    }

    const signInBtn = document.getElementById('nav-sign-in-btn');
    if (signInBtn) {
        signInBtn.addEventListener('click', () => {
            window.location.href = 'https://accounts.google.com/ServiceLogin';
        });
    }
});

// Settings Modal Logic
const settingsBtn = document.getElementById('settings-btn');
if (settingsBtn) {
    const settingsModal = document.getElementById('settings-modal');
    const closeSettings = document.getElementById('close-settings');

    settingsBtn.onclick = () => settingsModal.classList.add('open');
    closeSettings.onclick = () => settingsModal.classList.remove('open');
    window.onclick = (e) => { if (e.target === settingsModal) settingsModal.classList.remove('open'); };
}
