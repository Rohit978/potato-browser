// POTATO Browser 2.0 Next-Gen UI Controller
// Focus Soundscapes + Pomodoro, Developer Swiss-Army Toolbox, Notes/Clips/Watchlist/Clipboard,
// Workspaces (Spaces), Task & Memory Manager, Page QR Share, YouTube Summarizer & Read-Aloud TTS
(function () {
    const toast = (msg) => window.potatoShell?.showToast?.(msg);

    function openModal(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('hidden');
        window.potato?.setModalOpen?.(true);
    }

    function closeModal(id) {
        const el = document.getElementById(id);
        if (!el || el.classList.contains('hidden')) return;
        el.classList.add('hidden');
        window.potato?.setModalOpen?.(false);
    }

    window.potato?.onToastMessage?.((msg) => toast(msg));

    // =========================================================================
    // 1. Workspaces / Spaces Switcher
    // =========================================================================
    const spacesBtn = document.getElementById('spaces-btn');
    const spacesDot = document.getElementById('spaces-dot');
    const spacesLabel = document.getElementById('spaces-label');
    const spacesOverlay = document.getElementById('spaces-overlay');
    const spacesList = document.getElementById('spaces-list');
    const newSpaceInput = document.getElementById('new-space-name');

    async function refreshSpacesUI() {
        const state = await window.potato?.getSpaces?.();
        if (!state) return;
        const active = (state.spaces || []).find((s) => s.id === state.activeSpaceId) || state.spaces?.[0];
        if (active) {
            if (spacesLabel) spacesLabel.textContent = active.name;
            if (spacesDot) spacesDot.style.background = active.color || '#e04819';
            window.potatoShell?.setSpaceFilter?.(active.id);
        }
        if (!spacesList) return;
        spacesList.innerHTML = '';
        (state.spaces || []).forEach((sp) => {
            const row = document.createElement('div');
            row.className = 'tm-row';
            const left = document.createElement('div');
            left.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;';
            const dot = document.createElement('span');
            dot.className = 'space-dot';
            dot.style.background = sp.color || '#e04819';
            const name = document.createElement('strong');
            name.textContent = sp.name + (sp.id === state.activeSpaceId ? ' (Active)' : '');
            left.append(dot, name);
            left.onclick = async () => {
                await window.potato.switchSpace(sp.id);
                await refreshSpacesUI();
                closeModal('spaces-overlay');
                toast(`Switched to ${sp.name} space`);
            };
            row.appendChild(left);
            if (sp.id !== 'main') {
                const del = document.createElement('button');
                del.className = 'ghost-xs-btn danger';
                del.type = 'button';
                del.textContent = 'Delete';
                del.onclick = async () => {
                    await window.potato.deleteSpace(sp.id);
                    await refreshSpacesUI();
                };
                row.appendChild(del);
            }
            spacesList.appendChild(row);
        });
    }

    spacesBtn?.addEventListener('click', async () => {
        await refreshSpacesUI();
        openModal('spaces-overlay');
    });
    document.getElementById('spaces-close')?.addEventListener('click', () => closeModal('spaces-overlay'));
    spacesOverlay?.addEventListener('click', (e) => { if (e.target === spacesOverlay) closeModal('spaces-overlay'); });
    document.getElementById('new-space-btn')?.addEventListener('click', async () => {
        const name = (newSpaceInput?.value || '').trim();
        if (!name) return;
        const colors = ['#7c3aed', '#0891b2', '#d97706', '#db2777', '#1b7a46'];
        const color = colors[Math.floor(Math.random() * colors.length)];
        await window.potato.createSpace(name, color);
        if (newSpaceInput) newSpaceInput.value = '';
        await refreshSpacesUI();
    });
    setTimeout(refreshSpacesUI, 400);

    // =========================================================================
    // 2. Focus Soundscapes (Procedural WebAudio DSP) & Pomodoro Timer
    // =========================================================================
    const focusBtn = document.getElementById('focus-studio-btn');
    const focusOverlay = document.getElementById('focus-studio-overlay');
    const focusVol = document.getElementById('focus-volume');
    const pomoClock = document.getElementById('pomo-clock');
    const pomoPhase = document.getElementById('pomo-phase');
    const pomoToggleBtn = document.getElementById('pomo-toggle-btn');
    const pomoModeBtn = document.getElementById('pomo-mode-btn');
    const pomoResetBtn = document.getElementById('pomo-reset-btn');

    let soundCtx = null;
    let soundGain = null;
    let activeSoundNodes = [];
    let activeSoundType = '';

    function stopSoundscape() {
        activeSoundNodes.forEach((n) => {
            try { n.stop?.(); } catch (_e) {}
            try { n.disconnect?.(); } catch (_e) {}
        });
        activeSoundNodes = [];
        activeSoundType = '';
        document.querySelectorAll('.ng-sound-btn').forEach((b) => b.classList.remove('active'));
        updateFocusBadge();
    }

    function startSoundscape(type) {
        if (activeSoundType === type) {
            stopSoundscape();
            return;
        }
        stopSoundscape();
        if (!soundCtx) {
            soundCtx = new AudioContext();
            soundGain = soundCtx.createGain();
            soundGain.gain.value = (Number(focusVol?.value || 35) / 100) * 0.35;
            soundGain.connect(soundCtx.destination);
        }
        if (soundCtx.state === 'suspended') soundCtx.resume();

        const sr = soundCtx.sampleRate;
        if (type === 'brown' || type === 'rain' || type === 'vinyl') {
            const len = sr * 3;
            const buf = soundCtx.createBuffer(1, len, sr);
            const data = buf.getChannelData(0);
            let lastOut = 0;
            for (let i = 0; i < len; i++) {
                const white = Math.random() * 2 - 1;
                if (type === 'brown') {
                    lastOut = (lastOut + 0.02 * white) / 1.02;
                    data[i] = lastOut * 3.5;
                } else if (type === 'rain') {
                    data[i] = white * 0.45;
                } else {
                    const crackle = Math.random() < 0.0006 ? (Math.random() * 2 - 1) * 0.85 : 0;
                    lastOut = (lastOut + 0.015 * white) / 1.015;
                    data[i] = lastOut * 2.2 + crackle;
                }
            }
            const src = soundCtx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            const filter = soundCtx.createBiquadFilter();
            filter.type = type === 'rain' ? 'bandpass' : 'lowpass';
            filter.frequency.value = type === 'rain' ? 1100 : (type === 'vinyl' ? 1600 : 420);
            src.connect(filter);
            filter.connect(soundGain);
            src.start();
            activeSoundNodes = [src, filter];
        } else if (type === 'gamma') {
            const left = soundCtx.createOscillator();
            const right = soundCtx.createOscillator();
            const panL = soundCtx.createStereoPanner();
            const panR = soundCtx.createStereoPanner();
            left.frequency.value = 200;
            right.frequency.value = 240; // 40Hz Gamma beat
            panL.pan.value = -0.8;
            panR.pan.value = 0.8;
            left.connect(panL).connect(soundGain);
            right.connect(panR).connect(soundGain);
            left.start();
            right.start();
            activeSoundNodes = [left, right, panL, panR];
        }

        activeSoundType = type;
        document.querySelectorAll('.ng-sound-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.sound === type);
        });
        updateFocusBadge();
    }

    let pomoSeconds = 25 * 60;
    let pomoIsBreak = false;
    let pomoTimer = null;

    function formatPomo(sec) {
        const m = String(Math.floor(sec / 60)).padStart(2, '0');
        const s = String(sec % 60).padStart(2, '0');
        return `${m}:${s}`;
    }

    function updateFocusBadge() {
        const running = Boolean(pomoTimer || activeSoundType);
        focusBtn?.classList.toggle('ng-active', running);
        if (focusBtn) {
            focusBtn.title = running
                ? `Focus Active (${formatPomo(pomoSeconds)}${activeSoundType ? ' · ' + activeSoundType : ''})`
                : 'Focus Soundscapes & Pomodoro Timer';
        }
    }

    function renderPomo() {
        if (pomoClock) pomoClock.textContent = formatPomo(pomoSeconds);
        if (pomoPhase) pomoPhase.textContent = pomoIsBreak ? 'Short Break (5 min)' : 'Deep Focus (25 min)';
        if (pomoToggleBtn) pomoToggleBtn.textContent = pomoTimer ? 'Pause' : 'Start Focus';
        updateFocusBadge();
    }

    pomoToggleBtn?.addEventListener('click', () => {
        if (pomoTimer) {
            clearInterval(pomoTimer);
            pomoTimer = null;
        } else {
            pomoTimer = setInterval(() => {
                pomoSeconds = Math.max(0, pomoSeconds - 1);
                if (pomoSeconds === 0) {
                    clearInterval(pomoTimer);
                    pomoTimer = null;
                    toast(pomoIsBreak ? 'Break complete! Ready to focus.' : 'Focus session complete! Take a 5m break.');
                }
                renderPomo();
            }, 1000);
        }
        renderPomo();
    });

    pomoModeBtn?.addEventListener('click', () => {
        if (pomoTimer) { clearInterval(pomoTimer); pomoTimer = null; }
        pomoIsBreak = !pomoIsBreak;
        pomoSeconds = pomoIsBreak ? 5 * 60 : 25 * 60;
        if (pomoModeBtn) pomoModeBtn.textContent = pomoIsBreak ? 'Focus (25m)' : 'Break (5m)';
        renderPomo();
    });

    pomoResetBtn?.addEventListener('click', () => {
        if (pomoTimer) { clearInterval(pomoTimer); pomoTimer = null; }
        pomoSeconds = pomoIsBreak ? 5 * 60 : 25 * 60;
        renderPomo();
    });

    document.querySelectorAll('.ng-sound-btn').forEach((btn) => {
        btn.addEventListener('click', () => startSoundscape(btn.dataset.sound));
    });
    focusVol?.addEventListener('input', () => {
        if (soundGain) soundGain.gain.value = (Number(focusVol.value) / 100) * 0.35;
    });
    focusBtn?.addEventListener('click', () => openModal('focus-studio-overlay'));
    document.getElementById('focus-close')?.addEventListener('click', () => closeModal('focus-studio-overlay'));
    focusOverlay?.addEventListener('click', (e) => { if (e.target === focusOverlay) closeModal('focus-studio-overlay'); });

    // =========================================================================
    // 3. Developer Swiss-Army Toolbox (Ctrl+Shift+E)
    // =========================================================================
    const devHubBtn = document.getElementById('devtools-hub-btn');
    const devHubOverlay = document.getElementById('devtools-hub-overlay');
    const devInspectOut = document.getElementById('dev-inspect-output');

    async function runPageInspect() {
        if (!devInspectOut) return;
        devInspectOut.textContent = 'Inspecting active tab…';
        const data = await window.potato?.inspectActivePage?.();
        if (!data) {
            devInspectOut.textContent = 'Open a webpage to inspect its metadata, stack & structure.';
            return;
        }
        const lines = [
            `Title:       ${data.title}`,
            `URL:         ${data.url}`,
            `Canonical:   ${data.canonical || '(none)'}`,
            `Description: ${data.description || '(none)'}`,
            `Theme Color: ${data.themeColor || '(none)'}`,
            `Design Mode: ${data.designMode}`,
            `Tech Stack:  ${(data.techStack || []).join(', ') || '(vanilla / undetected)'}`,
            `Counts:      ${data.counts?.links || 0} links · ${data.counts?.images || 0} imgs · ${data.counts?.scripts || 0} scripts · ${data.counts?.forms || 0} forms · ${data.counts?.cookies || 0} cookies`,
            `RSS Feeds:   ${(data.rssFeeds || []).map((f) => f.href).join(', ') || '(none)'}`,
            '',
            'Headings Outline:',
            ...(data.headings || []).map((h) => `  [${h.tag}] ${h.text}`)
        ];
        devInspectOut.textContent = lines.join('\n');
    }

    devHubBtn?.addEventListener('click', () => { openModal('devtools-hub-overlay'); runPageInspect(); });
    document.getElementById('devhub-close')?.addEventListener('click', () => closeModal('devtools-hub-overlay'));
    devHubOverlay?.addEventListener('click', (e) => { if (e.target === devHubOverlay) closeModal('devtools-hub-overlay'); });
    document.getElementById('dev-refresh-inspect')?.addEventListener('click', runPageInspect);
    document.getElementById('dev-design-mode-btn')?.addEventListener('click', async () => {
        const res = await window.potato?.toggleDesignMode?.();
        toast(`Live Page Edit Mode: ${(res?.designMode || 'off').toUpperCase()}`);
        runPageInspect();
    });
    document.getElementById('dev-wayback-btn')?.addEventListener('click', async () => {
        closeModal('devtools-hub-overlay');
        toast('Opening closest Wayback Time Machine snapshot…');
        await window.potato?.openWayback?.();
    });

    document.querySelectorAll('[data-devtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.devtab;
            document.querySelectorAll('[data-devtab]').forEach((b) => b.classList.toggle('active', b === btn));
            document.querySelectorAll('.devtab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== `devtab-${target}`));
        });
    });

    // Offline JWT Decoder
    const jwtIn = document.getElementById('dev-jwt-in');
    const jwtOut = document.getElementById('dev-jwt-out');
    function decodeB64Url(str) {
        const pad = str.replace(/-/g, '+').replace(/_/g, '/');
        return decodeURIComponent(escape(atob(pad + '='.repeat((4 - (pad.length % 4)) % 4))));
    }
    jwtIn?.addEventListener('input', () => {
        const raw = jwtIn.value.trim();
        if (!raw) { jwtOut.textContent = 'Header & Payload appear here.'; return; }
        try {
            const parts = raw.split('.');
            if (parts.length < 2) throw new Error('Invalid JWT format (need header.payload.sig)');
            const header = JSON.parse(decodeB64Url(parts[0]));
            const payload = JSON.parse(decodeB64Url(parts[1]));
            const expNote = payload.exp ? `\nExpires: ${new Date(payload.exp * 1000).toLocaleString()} (${Date.now() / 1000 > payload.exp ? 'EXPIRED' : 'VALID'})` : '';
            jwtOut.textContent = `HEADER:\n${JSON.stringify(header, null, 2)}\n\nPAYLOAD:\n${JSON.stringify(payload, null, 2)}${expNote}`;
        } catch (err) {
            jwtOut.textContent = `Decode error: ${err.message}`;
        }
    });

    // JSON Formatter
    const jsonIn = document.getElementById('dev-json-in');
    document.getElementById('dev-json-pretty')?.addEventListener('click', () => {
        try { jsonIn.value = JSON.stringify(JSON.parse(jsonIn.value), null, 2); } catch (e) { toast(`Invalid JSON: ${e.message}`); }
    });
    document.getElementById('dev-json-mini')?.addEventListener('click', () => {
        try { jsonIn.value = JSON.stringify(JSON.parse(jsonIn.value)); } catch (e) { toast(`Invalid JSON: ${e.message}`); }
    });
    document.getElementById('dev-json-copy')?.addEventListener('click', () => {
        navigator.clipboard.writeText(jsonIn?.value || '').then(() => toast('JSON copied ✓')).catch(() => {});
    });

    // Encode / Hash / UUID
    const encIn = document.getElementById('dev-enc-in');
    const encOut = document.getElementById('dev-enc-out');
    document.getElementById('dev-b64-enc')?.addEventListener('click', () => {
        try { encOut.textContent = btoa(unescape(encodeURIComponent(encIn.value))); } catch (e) { encOut.textContent = e.message; }
    });
    document.getElementById('dev-b64-dec')?.addEventListener('click', () => {
        try { encOut.textContent = decodeURIComponent(escape(atob(encIn.value.trim()))); } catch (e) { encOut.textContent = e.message; }
    });
    document.getElementById('dev-url-enc')?.addEventListener('click', () => { encOut.textContent = encodeURIComponent(encIn.value); });
    document.getElementById('dev-url-dec')?.addEventListener('click', () => {
        try { encOut.textContent = decodeURIComponent(encIn.value); } catch (e) { encOut.textContent = e.message; }
    });
    document.getElementById('dev-sha256')?.addEventListener('click', async () => {
        const bytes = new TextEncoder().encode(encIn.value);
        const hash = await crypto.subtle.digest('SHA-256', bytes);
        encOut.textContent = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
    });
    document.getElementById('dev-uuid')?.addEventListener('click', () => {
        encOut.textContent = crypto.randomUUID ? crypto.randomUUID() : 'uuid-unavailable';
    });

    // =========================================================================
    // 4. Notes, Clips, Watchlist & Clipboard Panel (#panel-notes)
    // =========================================================================
    let editingNoteId = null;
    const noteTitleEl = document.getElementById('ng-note-title');
    const noteBodyEl = document.getElementById('ng-note-body');
    const notesListEl = document.getElementById('ng-notes-list');
    const clipsListEl = document.getElementById('ng-clips-list');
    const watchListEl = document.getElementById('ng-watch-list');
    const clipListEl = document.getElementById('ng-clip-list');

    async function renderNotesPanel() {
        const notes = await window.potato?.getNotes?.() || [];
        if (!notesListEl) return;
        notesListEl.innerHTML = '';
        if (!notes.length) {
            const emp = document.createElement('div');
            emp.className = 'empty-state';
            emp.textContent = 'No notes yet. Jot down ideas while browsing.';
            notesListEl.appendChild(emp);
            return;
        }
        notes.forEach((n) => {
            const card = document.createElement('div');
            card.className = 'tm-row';
            card.style.cursor = 'pointer';
            const left = document.createElement('div');
            left.style.cssText = 'flex:1;min-width:0;';
            const t = document.createElement('div');
            t.style.fontWeight = '600';
            t.textContent = n.title;
            const sub = document.createElement('div');
            sub.className = 'tm-meta';
            sub.textContent = (n.content || '').slice(0, 60);
            left.append(t, sub);
            left.onclick = () => {
                editingNoteId = n.id;
                if (noteTitleEl) noteTitleEl.value = n.title;
                if (noteBodyEl) noteBodyEl.value = n.content;
            };
            const rm = document.createElement('button');
            rm.className = 'ghost-xs-btn danger';
            rm.type = 'button';
            rm.textContent = '×';
            rm.onclick = async (e) => {
                e.stopPropagation();
                await window.potato.deleteNote(n.id);
                if (editingNoteId === n.id) editingNoteId = null;
                renderNotesPanel();
            };
            card.append(left, rm);
            notesListEl.appendChild(card);
        });
    }

    async function renderClipsPanel(overrideList) {
        const clips = overrideList || await window.potato?.getClips?.() || [];
        if (!clipsListEl) return;
        clipsListEl.innerHTML = '';
        if (!clips.length) {
            const emp = document.createElement('div');
            emp.className = 'empty-state';
            emp.textContent = 'No web clips yet.';
            clipsListEl.appendChild(emp);
            return;
        }
        clips.forEach((c) => {
            const card = document.createElement('div');
            card.className = 'la-log-item';
            const quote = document.createElement('div');
            quote.textContent = `"${c.text}"`;
            const foot = document.createElement('div');
            foot.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:6px;gap:6px;';
            const link = document.createElement('button');
            link.className = 'ghost-xs-btn';
            link.type = 'button';
            link.textContent = (c.title || c.url || 'Source').slice(0, 32);
            link.onclick = () => { if (c.url) window.potato.newTab(c.url); };
            const del = document.createElement('button');
            del.className = 'ghost-xs-btn danger';
            del.type = 'button';
            del.textContent = '×';
            del.onclick = async () => { await window.potato.deleteClip(c.id); renderClipsPanel(); };
            foot.append(link, del);
            card.append(quote, foot);
            clipsListEl.appendChild(card);
        });
    }

    async function renderWatchlistPanel(overrideList) {
        const list = overrideList || await window.potato?.getWatchlist?.() || [];
        if (!watchListEl) return;
        watchListEl.innerHTML = '';
        if (!list.length) {
            const emp = document.createElement('div');
            emp.className = 'empty-state';
            emp.textContent = 'Watch any product or docs page for price drops & content changes.';
            watchListEl.appendChild(emp);
            return;
        }
        list.forEach((w) => {
            const card = document.createElement('div');
            card.className = 'la-log-item';
            const top = document.createElement('div');
            top.style.cssText = 'display:flex;justify-content:space-between;gap:6px;align-items:center;';
            const title = document.createElement('strong');
            title.textContent = w.title;
            title.style.cursor = 'pointer';
            title.onclick = () => window.potato.newTab(w.url);
            const del = document.createElement('button');
            del.className = 'ghost-xs-btn danger';
            del.type = 'button';
            del.textContent = '×';
            del.onclick = async () => { renderWatchlistPanel(await window.potato.removeWatchItem(w.id)); };
            top.append(title, del);
            const meta = document.createElement('div');
            meta.className = 'tm-meta';
            const priceText = w.lastPrice ? (w.previousPrice ? `${w.previousPrice} → ${w.lastPrice}` : w.lastPrice) : 'Text hash';
            meta.textContent = `${w.changed ? 'CHANGED · ' : ''}${priceText} · ${new Date(w.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            card.append(top, meta);
            watchListEl.appendChild(card);
        });
    }

    async function renderClipboardPanel() {
        const list = await window.potato?.getClipboardHistory?.() || [];
        if (!clipListEl) return;
        clipListEl.innerHTML = '';
        if (!list.length) {
            const emp = document.createElement('div');
            emp.className = 'empty-state';
            emp.textContent = 'Clipboard history is empty (enable Session Clipboard Ring in Settings).';
            clipListEl.appendChild(emp);
            return;
        }
        list.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'tm-row';
            const txt = document.createElement('div');
            txt.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            txt.textContent = item.text;
            const copy = document.createElement('button');
            copy.className = 'ghost-xs-btn';
            copy.type = 'button';
            copy.textContent = 'Copy';
            copy.onclick = () => navigator.clipboard.writeText(item.text).then(() => toast('Copied snippet ✓')).catch(() => {});
            row.append(txt, copy);
            clipListEl.appendChild(row);
        });
    }

    const subMap = [
        ['notes-sub-notes', 'pane-notes', renderNotesPanel],
        ['notes-sub-clips', 'pane-clips', () => renderClipsPanel()],
        ['notes-sub-watch', 'pane-watch', () => renderWatchlistPanel()],
        ['notes-sub-clip', 'pane-clip', renderClipboardPanel]
    ];
    subMap.forEach(([btnId, paneId, loader]) => {
        document.getElementById(btnId)?.addEventListener('click', () => {
            subMap.forEach(([b, p]) => {
                document.getElementById(b)?.classList.toggle('active', b === btnId);
                document.getElementById(p)?.classList.toggle('hidden', p !== paneId);
            });
            loader();
        });
    });

    document.getElementById('ng-note-save')?.addEventListener('click', async () => {
        const title = (noteTitleEl?.value || '').trim() || 'Quick Note';
        const content = noteBodyEl?.value || '';
        const active = window.potatoShell?.getActiveTab?.();
        await window.potato.saveNote({ id: editingNoteId, title, content, sourceUrl: active?.url || '' });
        toast('Note saved ✓');
        renderNotesPanel();
    });
    document.getElementById('ng-note-new')?.addEventListener('click', () => {
        editingNoteId = null;
        if (noteTitleEl) noteTitleEl.value = '';
        if (noteBodyEl) noteBodyEl.value = '';
        noteTitleEl?.focus();
    });
    document.getElementById('ng-note-polish')?.addEventListener('click', () => {
        const body = (noteBodyEl?.value || '').trim();
        if (!body) { toast('Write a note first'); return; }
        window.potatoShell?.openSidePanel?.('ai');
        window.tessAI?.ask(`Polish, structure, and summarize this note cleanly:\n\n${body}`);
    });
    document.getElementById('ng-note-export')?.addEventListener('click', () => {
        const title = (noteTitleEl?.value || 'potato-note').replace(/[^a-z0-9_-]+/gi, '-');
        const blob = new Blob([`# ${noteTitleEl?.value || 'Note'}\n\n${noteBodyEl?.value || ''}`], { type: 'text/markdown' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${title}.md`;
        a.click();
    });

    document.getElementById('ng-watch-add-btn')?.addEventListener('click', async () => {
        const list = await window.potato.addWatchActiveTab();
        renderWatchlistPanel(list);
        toast('Added active page to Watchlist ✓');
    });
    document.getElementById('ng-watch-check-btn')?.addEventListener('click', async () => {
        toast('Checking watched pages…');
        const list = await window.potato.checkWatchlistNow();
        renderWatchlistPanel(list);
        const changed = list.filter((w) => w.changed).length;
        toast(changed ? `${changed} watched page(s) changed!` : 'All watched pages checked — no changes.');
    });
    document.getElementById('ng-clip-clear-btn')?.addEventListener('click', async () => {
        await window.potato.clearClipboardHistory();
        renderClipboardPanel();
    });
    window.potato?.onClipsUpdated?.((list) => renderClipsPanel(list));

    // =========================================================================
    // 5. Browser Task & Memory Manager (Shift+Esc)
    // =========================================================================
    const tmOverlay = document.getElementById('task-manager-overlay');
    const tmList = document.getElementById('tm-list');
    const tmSummary = document.getElementById('tm-summary');

    async function openTaskManager() {
        openModal('task-manager-overlay');
        const data = await window.potato?.getBrowserMetrics?.();
        if (!data || !tmList) return;
        const totalMem = (data.metrics || []).reduce((acc, m) => acc + (m.memMB || 0), 0);
        if (tmSummary) tmSummary.textContent = `${data.tabs.length} tab(s) · ${Math.round(totalMem)} MB total Chromium RAM`;
        tmList.innerHTML = '';
        data.tabs.forEach((t) => {
            const row = document.createElement('div');
            row.className = 'tm-row';
            const left = document.createElement('div');
            left.style.cssText = 'flex:1;min-width:0;';
            const name = document.createElement('div');
            name.style.cssText = 'font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
            name.textContent = (t.isHibernated ? '☾ ' : '') + (t.title || 'Tab');
            const meta = document.createElement('div');
            meta.className = 'tm-meta';
            meta.textContent = `${t.memMB} MB · CPU ${t.cpu}% · PID ${t.pid || '-'}`;
            left.append(name, meta);

            const acts = document.createElement('div');
            acts.style.cssText = 'display:flex;gap:4px;';
            if (!t.isHibernated && !t.isPinned) {
                const slp = document.createElement('button');
                slp.className = 'ghost-xs-btn';
                slp.type = 'button';
                slp.textContent = 'Sleep';
                slp.onclick = async () => { await window.potato.hibernateTab(t.id); openTaskManager(); };
                acts.appendChild(slp);
            }
            const cls = document.createElement('button');
            cls.className = 'ghost-xs-btn danger';
            cls.type = 'button';
            cls.textContent = 'Close';
            cls.onclick = () => { window.potato.closeTab(t.id); setTimeout(openTaskManager, 200); };
            acts.appendChild(cls);

            row.append(left, acts);
            tmList.appendChild(row);
        });
    }

    document.getElementById('settings-task-manager-btn')?.addEventListener('click', openTaskManager);
    document.getElementById('tm-close')?.addEventListener('click', () => closeModal('task-manager-overlay'));
    tmOverlay?.addEventListener('click', (e) => { if (e.target === tmOverlay) closeModal('task-manager-overlay'); });
    document.getElementById('tm-sleep-all')?.addEventListener('click', async () => {
        const count = await window.potato.hibernateInactiveTabs();
        toast(`Hibernated ${count} inactive tab(s) ☾`);
        openTaskManager();
    });

    // =========================================================================
    // 6. Page QR Share, Zen Mode, YouTube Summarizer & Read-Aloud TTS
    // =========================================================================
    const qrBtn = document.getElementById('qr-page-btn');
    const qrOverlay = document.getElementById('qr-share-overlay');
    const qrSvgBox = document.getElementById('qr-share-svg');
    const qrUrlInput = document.getElementById('qr-share-url');

    async function openQrShare() {
        const active = window.potatoShell?.getActiveTab?.();
        const url = active?.rawUrl || active?.url || '';
        if (!url || url.startsWith('potato://') || url.startsWith('file:')) {
            toast('Open a website first to generate a QR code');
            return;
        }
        const svg = await window.potato.generateQrSvg(url);
        if (qrSvgBox) qrSvgBox.innerHTML = svg || '';
        if (qrUrlInput) qrUrlInput.value = url;
        openModal('qr-share-overlay');
    }

    qrBtn?.addEventListener('click', openQrShare);
    document.getElementById('qr-share-close')?.addEventListener('click', () => closeModal('qr-share-overlay'));
    qrOverlay?.addEventListener('click', (e) => { if (e.target === qrOverlay) closeModal('qr-share-overlay'); });
    document.getElementById('qr-share-copy')?.addEventListener('click', () => {
        navigator.clipboard.writeText(qrUrlInput?.value || '').then(() => toast('URL copied ✓')).catch(() => {});
    });

    document.getElementById('settings-zen-mode-btn')?.addEventListener('click', async () => {
        const res = await window.potato.toggleZenMode();
        toast(res?.zenMode ? 'Zen Mode ON (Ctrl+Shift+Z to exit)' : 'Zen Mode OFF');
    });

    // Settings toggles for Auto-Hibernate, Chameleon, Clipboard Ring
    const prefAutoHib = document.getElementById('pref-auto-hibernate');
    const prefChameleon = document.getElementById('pref-chameleon');
    const prefClipRing = document.getElementById('pref-clipboard-ring');
    prefAutoHib?.addEventListener('change', () => window.potato.updatePrivacySetting('autoHibernateTabs', prefAutoHib.checked));
    prefChameleon?.addEventListener('change', () => {
        window.potato.updatePrivacySetting('chameleonMode', prefChameleon.checked);
        document.body.classList.toggle('chameleon-active', prefChameleon.checked);
    });
    prefClipRing?.addEventListener('change', () => window.potato.updatePrivacySetting('clipboardRing', prefClipRing.checked));

    window.potato?.onShieldsUpdated?.((st) => {
        if (prefAutoHib) prefAutoHib.checked = Boolean(st.autoHibernateTabs);
        if (prefChameleon) {
            prefChameleon.checked = Boolean(st.chameleonMode);
            document.body.classList.toggle('chameleon-active', Boolean(st.chameleonMode));
        }
        if (prefClipRing) prefClipRing.checked = Boolean(st.clipboardRing);
    });

    async function summarizeYoutubeActiveTab() {
        toast('Extracting YouTube captions…');
        const res = await window.potato.getYoutubeTranscript();
        if (!res?.ok) {
            toast(res?.error || 'Could not extract YouTube captions');
            return;
        }
        window.potatoShell?.openSidePanel?.('ai');
        window.tessAI?.ask(`Summarize this YouTube video "${res.videoTitle}" with timestamped chapters and key takeaways:\n\n${res.transcript}`);
    }

    async function readPageAloud() {
        if (!window.speechSynthesis) { toast('Speech synthesis unavailable'); return; }
        if (window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
            toast('Stopped reading aloud');
            return;
        }
        const ctx = await window.potato.getActiveTabContext();
        const text = (ctx?.content || '').trim().slice(0, 4000);
        if (!text) { toast('No readable text on this page'); return; }
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.08;
        window.speechSynthesis.speak(utter);
        toast('Reading page aloud (run again to stop)');
    }

    window.potatoNextGen = {
        openTaskManager,
        openDevToolbox: () => { openModal('devtools-hub-overlay'); runPageInspect(); },
        openFocusStudio: () => openModal('focus-studio-overlay'),
        openQrShare,
        openSpaces: async () => { await refreshSpacesUI(); openModal('spaces-overlay'); },
        refreshNotes: renderNotesPanel,
        summarizeYoutubeActiveTab,
        readPageAloud
    };
})();
