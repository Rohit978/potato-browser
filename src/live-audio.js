// Live Device Audio Capture, VAD Chunking, Whisper STT & LLM Mobile Push
(function () {
    const CHUNK_MS = 5000;
    const VAD_RMS_THRESHOLD = 0.002;
    const MAX_TRANSCRIPT_ITEMS = 14;
    const WHISPER_HALLUCINATION_RE = /^(thank you(\.| for watching\.?)?|thanks(\.| for watching\.?)?|you|bye\.?|subtitles by.*|\.+|\s*)$/i;

    const MODE_PROMPTS = {
        copilot: 'You are TESS, a real-time audio copilot. Read the recent transcript from the user\'s device audio. If a question or problem is heard, give a direct, concise answer in 1-3 short bullets or sentences. If the speaker is explaining a topic without a direct question, give a 1-sentence helpful takeaway or answer. Only reply with exactly [SKIP] for meaningless filler like "um" or "hello".',
        summary: 'You are TESS, a real-time audio summarizer. Summarize the newest key point(s) from the transcript in 1-3 crisp bullets. If nothing new or meaningful was said, reply with exactly [SKIP].',
        factcheck: 'You are TESS, a real-time technical & fact-check assistant. Define technical terms, verify factual claims, or highlight important caveats from the latest transcript in 1-3 short bullets. If nothing notable appeared, reply with exactly [SKIP].'
    };

    let active = false;
    let displayStream = null;
    let micStream = null;
    let audioCtx = null;
    let analyser = null;
    let sinkAudio = null;
    let recorder = null;
    let chunkTimer = null;
    let rafId = null;

    let includeMic = false;
    let mode = localStorage.getItem('potato_live_audio_mode') || 'copilot';
    let triggerMode = localStorage.getItem('potato_live_audio_trigger') || 'smart'; // 'smart' | 'always'
    let customPrompt = localStorage.getItem('potato_live_audio_custom_prompt') || '';
    let tunnelProvider = localStorage.getItem('potato_live_audio_tunnel') || 'cloudflared';

    let speechDetectedInChunk = false;
    let maxChunkRms = 0;
    let transcriptWindow = [];
    let processingQueue = Promise.resolve();

    const listeners = {
        state: new Set(),
        level: new Set(),
        result: new Set(),
        progress: new Set(),
        error: new Set()
    };

    function emit(type, data) {
        for (const fn of listeners[type] || []) {
            try { fn(data); } catch (_e) {}
        }
    }

    function pickMimeType() {
        const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
        for (const t of candidates) {
            if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) return t;
        }
        return '';
    }

    function startLevelLoop() {
        if (!analyser) return;
        const buf = new Float32Array(analyser.fftSize);
        const tick = () => {
            if (!active || !analyser) return;
            analyser.getFloatTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
                sum += buf[i] * buf[i];
            }
            const rms = Math.sqrt(sum / buf.length);
            if (rms > maxChunkRms) maxChunkRms = rms;
            if (rms >= VAD_RMS_THRESHOLD) {
                speechDetectedInChunk = true;
            }
            emit('level', Math.min(1, rms * 10));
            rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
    }

    function buildSystemPrompt() {
        if (mode === 'custom' && customPrompt.trim()) {
            return customPrompt.trim();
        }
        let base = MODE_PROMPTS[mode] || MODE_PROMPTS.copilot;
        if (triggerMode === 'always') {
            base = base.replace(/If .*? reply with exactly \[SKIP\]\./i, 'Always provide a concise 1-2 sentence takeaway or answer based on the latest speech.');
        }
        return base;
    }

    async function processAudioBlob(blob) {
        if (!blob || blob.size < 1200) return;
        if (!window.tessAI || typeof window.tessAI.transcribeAudio !== 'function') return;

        emit('progress', 'Transcribing device audio…');
        const text = (await window.tessAI.transcribeAudio(blob)).trim();
        if (!text || WHISPER_HALLUCINATION_RE.test(text)) return;

        emit('progress', `Heard: "${text.slice(0, 48)}" — asking TESS…`);
        // Notify phone status bar immediately so user sees live hearing status
        try {
            await window.potato?.liveAudio?.pushResult({
                type: 'status',
                transcript: text
            });
        } catch (_e) {}

        transcriptWindow.push(text);
        if (transcriptWindow.length > MAX_TRANSCRIPT_ITEMS) {
            transcriptWindow = transcriptWindow.slice(-MAX_TRANSCRIPT_ITEMS);
        }

        const sysPrompt = buildSystemPrompt();
        const answer = (await window.tessAI.analyzeLiveTranscript(transcriptWindow, sysPrompt)).trim();
        if (!answer || /^\[?SKIP\]?$/i.test(answer)) {
            emit('result', { skipped: true, transcript: text });
            return;
        }

        const entry = {
            id: `la-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: Date.now(),
            mode: mode.toUpperCase(),
            transcript: text,
            answer
        };
        emit('result', entry);
        try {
            await window.potato?.liveAudio?.pushResult(entry);
            emit('progress', 'Sent answer to mobile ✓');
        } catch (_e) {}
    }

    function startRecorderCycle(stream) {
        if (!active) return;
        const mimeType = pickMimeType();
        const chunks = [];
        speechDetectedInChunk = false;
        maxChunkRms = 0;

        try {
            recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        } catch (err) {
            emit('error', err?.message || 'Failed to start MediaRecorder');
            stop();
            return;
        }

        recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = () => {
            const hadSpeech = speechDetectedInChunk;
            const chunkPeakRms = maxChunkRms;
            const recordedBlob = chunks.length ? new Blob(chunks, { type: mimeType || 'audio/webm' }) : null;
            if (active) {
                startRecorderCycle(stream);
            }
            const shouldProcess = hadSpeech || (chunkPeakRms === 0 && recordedBlob && recordedBlob.size > 4000);
            if (shouldProcess && recordedBlob) {
                processingQueue = processingQueue
                    .then(() => processAudioBlob(recordedBlob))
                    .catch((err) => emit('error', err?.message || 'Audio analysis error'));
            }
        };

        recorder.start(1000);
        chunkTimer = setTimeout(() => {
            if (recorder && recorder.state === 'recording') {
                try { recorder.stop(); } catch (_e) {}
            }
        }, CHUNK_MS);
    }

    async function start(opts = {}) {
        if (active) return getStatus();
        if (typeof opts.includeMic === 'boolean') includeMic = opts.includeMic;
        if (opts.mode) setMode(opts.mode);
        if (opts.triggerMode) setTriggerMode(opts.triggerMode);
        if (opts.tunnelProvider) setTunnelProvider(opts.tunnelProvider);

        emit('state', { active: false, starting: true });

        try {
            try {
                displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            } catch (_gdmErr) {
                displayStream = null;
            }
            if (!displayStream || !displayStream.getAudioTracks().length) {
                if (displayStream) displayStream.getTracks().forEach((t) => t.stop());
                displayStream = await navigator.mediaDevices.getUserMedia({
                    audio: { mandatory: { chromeMediaSource: 'desktop' } },
                    video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 16, maxHeight: 16, maxFrameRate: 1 } }
                });
            }

            const sysAudioTracks = displayStream.getAudioTracks();
            if (!sysAudioTracks.length) {
                throw new Error('No system audio track captured. Make sure Windows audio output is active.');
            }

            const rawAudioStream = new MediaStream([sysAudioTracks[0]]);

            // Force Chromium to actively pump loopback audio frames into WebAudio/MediaRecorder
            sinkAudio = new Audio();
            sinkAudio.muted = true;
            sinkAudio.volume = 0;
            sinkAudio.srcObject = rawAudioStream;
            sinkAudio.play().catch(() => {});

            audioCtx = new AudioContext();
            if (audioCtx.state === 'suspended') {
                await audioCtx.resume();
            }
            const dest = audioCtx.createMediaStreamDestination();
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 1024;
            const zeroGain = audioCtx.createGain();
            zeroGain.gain.value = 0;

            const sysSource = audioCtx.createMediaStreamSource(rawAudioStream);
            sysSource.connect(analyser);
            analyser.connect(zeroGain);
            zeroGain.connect(audioCtx.destination);

            if (includeMic) {
                sysSource.connect(dest);
                try {
                    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    const micSource = audioCtx.createMediaStreamSource(micStream);
                    micSource.connect(analyser);
                    micSource.connect(dest);
                } catch (_micErr) {
                    emit('error', 'Mic unavailable; continuing with device audio only.');
                }
            }

            const tunnelInfo = await window.potato.liveAudio.startTunnel({
                provider: tunnelProvider,
                port: 0
            });

            active = true;
            transcriptWindow = [];
            startLevelLoop();
            const recordStream = (includeMic && micStream) ? dest.stream : rawAudioStream;
            startRecorderCycle(recordStream);

            emit('state', { active: true, starting: false, tunnel: tunnelInfo });
            return { ok: true, tunnel: tunnelInfo };
        } catch (err) {
            await stop();
            const msg = err?.message || 'Could not start live audio capture';
            emit('error', msg);
            return { ok: false, error: msg };
        }
    }

    async function stop() {
        active = false;
        if (chunkTimer) {
            clearTimeout(chunkTimer);
            chunkTimer = null;
        }
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch (_e) {}
        }
        recorder = null;

        if (sinkAudio) {
            try {
                sinkAudio.pause();
                sinkAudio.srcObject = null;
            } catch (_e) {}
            sinkAudio = null;
        }
        if (displayStream) {
            displayStream.getTracks().forEach((t) => t.stop());
            displayStream = null;
        }
        if (micStream) {
            micStream.getTracks().forEach((t) => t.stop());
            micStream = null;
        }
        if (audioCtx) {
            try { await audioCtx.close(); } catch (_e) {}
            audioCtx = null;
            analyser = null;
        }
        try {
            await window.potato?.liveAudio?.stopTunnel();
        } catch (_e) {}

        emit('level', 0);
        emit('state', { active: false, starting: false, tunnel: null });
        return { ok: true };
    }

    function setMode(nextMode) {
        mode = nextMode || 'copilot';
        localStorage.setItem('potato_live_audio_mode', mode);
    }

    function setTriggerMode(nextTrigger) {
        triggerMode = nextTrigger === 'always' ? 'always' : 'smart';
        localStorage.setItem('potato_live_audio_trigger', triggerMode);
    }

    function setCustomPrompt(text) {
        customPrompt = String(text || '');
        localStorage.setItem('potato_live_audio_custom_prompt', customPrompt);
    }

    function setTunnelProvider(nextProvider) {
        tunnelProvider = nextProvider || 'cloudflared';
        localStorage.setItem('potato_live_audio_tunnel', tunnelProvider);
    }

    function getStatus() {
        return {
            active,
            includeMic,
            mode,
            triggerMode,
            customPrompt,
            tunnelProvider,
            transcriptCount: transcriptWindow.length
        };
    }

    // Handle prompts sent from the connected mobile phone
    if (window.potato?.liveAudio?.onMobileAsk) {
        window.potato.liveAudio.onMobileAsk(async (prompt) => {
            if (!prompt || !window.tessAI?.analyzeLiveTranscript) return;
            try {
                const answer = await window.tessAI.analyzeLiveTranscript(
                    transcriptWindow.length ? transcriptWindow : ['(No speech captured yet)'],
                    `Answer the user's mobile request concisely based on the audio transcript: ${prompt}`
                );
                if (answer) {
                    const entry = {
                        id: `la-mob-${Date.now().toString(36)}`,
                        timestamp: Date.now(),
                        mode: 'MOBILE ASK',
                        transcript: prompt,
                        answer: answer.trim()
                    };
                    emit('result', entry);
                    await window.potato.liveAudio.pushResult(entry);
                }
            } catch (err) {
                emit('error', err?.message || 'Mobile ask failed');
            }
        });
    }

    window.liveAudioCopilot = {
        start,
        stop,
        setMode,
        setTriggerMode,
        setCustomPrompt,
        setTunnelProvider,
        setIncludeMic: (v) => { includeMic = Boolean(v); },
        getStatus,
        on: (type, fn) => {
            listeners[type]?.add(fn);
            return () => listeners[type]?.delete(fn);
        }
    };
})();
