// POTATO Browser - AI Writing Assistant
class WritingAssistant {
    constructor(app) {
        this.app = app;
        this.menu = null;
        this.createMenu();
        this.init();
    }

    createMenu() {
        this.menu = document.createElement('div');
        this.menu.className = 'writing-assistant-menu';
        this.menu.innerHTML = `
            <button class="wa-btn" data-action="improve">✨ Improve</button>
            <button class="wa-btn" data-action="summarize">📝 Summarize</button>
            <button class="wa-btn" data-action="translate">🇯🇵 Translate</button>
            <button class="wa-btn" data-action="fix">✅ Fix Grammar</button>
        `;
        document.body.appendChild(this.menu);

        this.menu.querySelectorAll('.wa-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = btn.dataset.action;
                this.handleAction(action);
            });
        });
    }

    init() {
        document.addEventListener('mouseup', (e) => {
            const selection = window.getSelection().toString().trim();
            if (selection && selection.length > 5) {
                const range = window.getSelection().getRangeAt(0);
                const rect = range.getBoundingClientRect();

                this.menu.style.left = `${rect.left + (rect.width / 2) - (this.menu.offsetWidth / 2)}px`;
                this.menu.style.top = `${rect.top - 50 + window.scrollY}px`;
                this.menu.classList.add('open');
            } else {
                this.menu.classList.remove('open');
            }
        });

        document.addEventListener('mousedown', (e) => {
            if (!this.menu.contains(e.target)) {
                this.menu.classList.remove('open');
            }
        });
    }

    async handleAction(action) {
        const selection = window.getSelection().toString().trim();
        this.menu.classList.remove('open');

        // Open AI sidebar and send prompt
        this.app.ai.open();
        let prompt = "";

        switch (action) {
            case 'improve': prompt = `Improve this writing: "${selection}"`; break;
            case 'summarize': prompt = `Summarize this text: "${selection}"`; break;
            case 'translate': prompt = `Translate this to Japanese: "${selection}"`; break;
            case 'fix': prompt = `Fix grammar in this: "${selection}"`; break;
        }

        this.app.ai.input.value = prompt;
        this.app.ai.sendMessage();
    }
}

export { WritingAssistant };
