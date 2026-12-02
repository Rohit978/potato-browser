// POTATO Browser - Notes Manager
class NotesManager {
    constructor(app) {
        this.app = app;
        this.notes = [];
        this.activeNoteId = null;
        this.storageKey = 'potato_notes';

        this.list = document.getElementById('notesList');
        this.editor = document.getElementById('notesEditor');
        this.addBtn = document.getElementById('addNoteBtn');

        this.init();
    }

    init() {
        this.load();

        if (this.addBtn) {
            this.addBtn.addEventListener('click', () => {
                this.createNote();
            });
        }

        if (this.editor) {
            this.editor.addEventListener('input', () => {
                this.saveActiveNote();
            });
        }

        this.render();
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            this.notes = data ? JSON.parse(data) : [];
        } catch (e) {
            this.notes = [];
        }
    }

    save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.notes));
    }

    createNote() {
        const note = {
            id: Date.now(),
            title: 'New Note',
            content: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        this.notes.unshift(note);
        this.save();
        this.selectNote(note.id);
        this.render();

        if (this.editor) {
            this.editor.focus();
        }
    }

    selectNote(id) {
        this.activeNoteId = id;
        const note = this.notes.find(n => n.id === id);

        if (this.editor && note) {
            this.editor.value = note.content;
        }

        this.render();
    }

    saveActiveNote() {
        if (!this.activeNoteId) return;

        const note = this.notes.find(n => n.id === this.activeNoteId);
        if (note && this.editor) {
            note.content = this.editor.value;
            note.title = this.getTitleFromContent(note.content);
            note.updatedAt = new Date().toISOString();
            this.save();
            this.renderList();
        }
    }

    getTitleFromContent(content) {
        const firstLine = content.split('\n')[0].trim();
        return firstLine.substring(0, 50) || 'Untitled Note';
    }

    deleteNote(id) {
        this.notes = this.notes.filter(n => n.id !== id);

        if (this.activeNoteId === id) {
            this.activeNoteId = this.notes.length > 0 ? this.notes[0].id : null;
            if (this.editor) {
                this.editor.value = this.activeNoteId
                    ? this.notes.find(n => n.id === this.activeNoteId)?.content || ''
                    : '';
            }
        }

        this.save();
        this.render();
    }

    render() {
        this.renderList();
    }

    renderList() {
        if (!this.list) return;

        if (this.notes.length === 0) {
            this.list.innerHTML = '<div class="empty-state">No notes yet. Click "+ New Note" to create one.</div>';
            return;
        }

        this.list.innerHTML = this.notes.map(note => `
      <div class="panel-item note-item ${note.id === this.activeNoteId ? 'active' : ''}" data-id="${note.id}">
        <div class="panel-item-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 2V8H20" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <div class="panel-item-content">
          <div class="panel-item-title">${this.escapeHtml(note.title)}</div>
          <div class="panel-item-url">${this.formatDate(note.updatedAt)}</div>
        </div>
        <button class="panel-item-delete" data-id="${note.id}" title="Delete">
          <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2L12 12M12 2L2 12" stroke="currentColor" stroke-width="1.5"/></svg>
        </button>
      </div>
    `).join('');

        // Add styles for active note
        if (!document.getElementById('notes-styles')) {
            const style = document.createElement('style');
            style.id = 'notes-styles';
            style.textContent = `
        .note-item.active {
          background: var(--bg-tertiary);
          border-left: 2px solid var(--accent);
        }
      `;
            document.head.appendChild(style);
        }

        // Attach event listeners
        this.list.querySelectorAll('.note-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (!e.target.closest('.panel-item-delete')) {
                    this.selectNote(parseInt(item.dataset.id));
                }
            });
        });

        this.list.querySelectorAll('.panel-item-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (confirm('Delete this note?')) {
                    this.deleteNote(parseInt(btn.dataset.id));
                }
            });
        });
    }

    formatDate(isoString) {
        return new Date(isoString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
}

export { NotesManager };
