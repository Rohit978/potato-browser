'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

let QRCode = null;
try {
    QRCode = require('qrcode');
} catch (_e) {}

const MAX_HISTORY = 30;

let server = null;
let tunnelProc = null;
let activeToken = '';
let activeProvider = 'cloudflared';
let activePort = 4790;
let activeUrl = '';
let localUrl = '';
let sseClients = new Set();
let pollClients = new Map();
let eventHistory = [];
let eventSeq = 0;
let latestStatusText = '';
let heartbeatTimer = null;
let onAskCallback = null;
let onClientCountCallback = null;

function getLanIp() {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
        for (const net of nets[name] || []) {
            if (net.family === 'IPv4' && !net.internal) {
                return net.address;
            }
        }
    }
    return '127.0.0.1';
}

function findExecutable(name, fallbacks = []) {
    for (const p of fallbacks) {
        try {
            if (p && fs.existsSync(p)) return p;
        } catch (_e) {}
    }
    return name;
}

function buildMobileHtml(token) {
    const safeToken = String(token || '').replace(/[^a-f0-9]/gi, '');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>TESS Live Audio · Mobile</title>
<style>
  :root {
    --bg: #f4efe4;
    --card: #fbf8f1;
    --ink: #1e1a16;
    --muted: #6f665c;
    --border: rgba(30, 26, 22, 0.12);
    --accent: #e04819;
    --ok: #1b7a46;
  }
  [data-theme="dark"] {
    --bg: #151210;
    --card: #1f1b18;
    --ink: #f3ede2;
    --muted: #a69c90;
    --border: rgba(243, 237, 226, 0.12);
    --accent: #e8562a;
    --ok: #34b86d;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: var(--bg);
    color: var(--ink);
    display: flex;
    flex-direction: column;
    height: 100dvh;
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    background: var(--card);
    gap: 8px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    font-size: 15px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--muted);
  }
  .dot.live { background: var(--ok); box-shadow: 0 0 0 4px rgba(52, 184, 109, 0.2); }
  .dot.err { background: #d93829; }
  .hdr-actions { display: flex; gap: 6px; }
  .pill-btn {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--ink);
    border-radius: 999px;
    padding: 5px 10px;
    font-size: 12px;
    cursor: pointer;
  }
  .pill-btn.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  main {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .empty {
    margin: auto;
    text-align: center;
    color: var(--muted);
    max-width: 280px;
    line-height: 1.5;
    font-size: 14px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 14px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.04);
    animation: fadeIn 0.2s ease-out;
  }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .card-meta {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--muted);
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .answer {
    font-size: 16px;
    line-height: 1.55;
    word-break: break-word;
  }
  .answer code {
    background: rgba(128,128,128,0.14);
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 0.9em;
  }
  .transcript {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px dashed var(--border);
    font-size: 12.5px;
    color: var(--muted);
    line-height: 1.4;
  }
  footer {
    padding: 10px 12px;
    border-top: 1px solid var(--border);
    background: var(--card);
    display: flex;
    gap: 8px;
  }
  footer input {
    flex: 1;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--ink);
    border-radius: 999px;
    padding: 10px 14px;
    font-size: 14px;
    outline: none;
  }
  footer button {
    border: none;
    background: var(--accent);
    color: #fff;
    border-radius: 999px;
    padding: 0 16px;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
  }
</style>
</head>
<body data-theme="dark">
  <header>
    <div class="brand">
      <span id="conn-dot" class="dot"></span>
      <span>TESS Live</span>
      <span id="conn-text" style="font-weight:400;font-size:12px;color:var(--muted);">Connecting…</span>
    </div>
    <div class="hdr-actions">
      <button id="vib-btn" class="pill-btn active" type="button">Buzz</button>
      <button id="theme-btn" class="pill-btn" type="button">Theme</button>
      <button id="sum-btn" class="pill-btn" type="button">Summarize</button>
    </div>
  </header>
  <main id="feed">
    <div class="empty" id="empty-state">
      Connected to POTATO Browser.<br><br>
      Listening to your desktop audio — answers will appear here automatically.
    </div>
  </main>
  <footer>
    <input id="ask-input" type="text" placeholder="Ask TESS about the audio…">
    <button id="ask-btn" type="button">Send</button>
  </footer>
<script>
  const TOKEN = ${JSON.stringify(safeToken)};
  const feed = document.getElementById('feed');
  const empty = document.getElementById('empty-state');
  const dot = document.getElementById('conn-dot');
  const connText = document.getElementById('conn-text');
  const vibBtn = document.getElementById('vib-btn');
  const themeBtn = document.getElementById('theme-btn');
  const sumBtn = document.getElementById('sum-btn');
  const askInput = document.getElementById('ask-input');
  const askBtn = document.getElementById('ask-btn');
  let buzz = true;
  const seen = new Set();

  vibBtn.onclick = () => { buzz = !buzz; vibBtn.classList.toggle('active', buzz); };
  themeBtn.onclick = () => {
    const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    document.body.dataset.theme = next;
  };

  function esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function fmt(s) {
    return esc(s)
      .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
      .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
      .replace(/\\n/g, '<br>');
  }

  function addCard(ev) {
    if (!ev || !ev.answer) return;
    if (ev.id && seen.has(ev.id)) return;
    if (ev.id) seen.add(ev.id);
    if (empty) empty.style.display = 'none';
    const card = document.createElement('div');
    card.className = 'card';
    const timeStr = ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    card.innerHTML =
      '<div class="card-meta"><span>' + esc(ev.mode || 'TESS') + '</span><span>' + esc(timeStr) + '</span></div>' +
      '<div class="answer">' + fmt(ev.answer) + '</div>' +
      (ev.transcript ? '<div class="transcript"><strong>Heard:</strong> ' + esc(ev.transcript) + '</div>' : '');
    feed.appendChild(card);
    feed.scrollTop = feed.scrollHeight;
    if (buzz && navigator.vibrate) {
      try { navigator.vibrate(40); } catch (_) {}
    }
  }

  const CID = 'm-' + Math.random().toString(36).slice(2, 10);
  let lastSeq = 0;
  let inFlight = false;

  async function pollOnce() {
    if (inFlight) return;
    inFlight = true;
    try {
      const res = await fetch('/poll?token=' + encodeURIComponent(TOKEN) + '&seq=' + lastSeq + '&cid=' + encodeURIComponent(CID), {
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      dot.className = 'dot live';
      connText.textContent = data.status ? ('Heard: ' + String(data.status).slice(0, 34)) : 'Live';
      if (Array.isArray(data.events)) {
        for (const ev of data.events) {
          addCard(ev);
          if (ev.seq && ev.seq > lastSeq) lastSeq = ev.seq;
        }
      }
      if (data.seq && data.seq > lastSeq) lastSeq = data.seq;
    } catch (_) {
      dot.className = 'dot err';
      connText.textContent = 'Reconnecting…';
    } finally {
      inFlight = false;
    }
  }
  pollOnce();
  setInterval(pollOnce, 1200);

  async function sendPrompt(text) {
    const q = String(text || '').trim();
    if (!q) return;
    await fetch('/ask?token=' + encodeURIComponent(TOKEN), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: q })
    });
  }
  askBtn.onclick = () => { sendPrompt(askInput.value); askInput.value = ''; };
  askInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { sendPrompt(askInput.value); askInput.value = ''; }
  });
  sumBtn.onclick = () => sendPrompt('Summarize the recent audio clearly in bullet points.');
</script>
</body>
</html>`;
}

function getActiveClientCount() {
    const cutoff = Date.now() - 8000;
    for (const [cid, ts] of pollClients.entries()) {
        if (ts < cutoff) pollClients.delete(cid);
    }
    return Math.max(sseClients.size, pollClients.size);
}

function broadcastClientCount() {
    if (typeof onClientCountCallback === 'function') {
        try {
            onClientCountCallback(getActiveClientCount());
        } catch (_e) {}
    }
}

function pushMobileEvent(event) {
    if (!event || typeof event !== 'object') return;
    if (event.type === 'status') {
        latestStatusText = String(event.transcript || '');
        const statusPayload = `data: ${JSON.stringify({ type: 'status', transcript: latestStatusText })}\n\n`;
        for (const res of sseClients) {
            try {
                res.write(statusPayload);
            } catch (_e) {
                sseClients.delete(res);
            }
        }
        return;
    }
    eventSeq += 1;
    const entry = {
        seq: eventSeq,
        id: event.id || `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: event.timestamp || Date.now(),
        mode: String(event.mode || 'TESS'),
        transcript: String(event.transcript || ''),
        answer: String(event.answer || '')
    };
    eventHistory.push(entry);
    if (eventHistory.length > MAX_HISTORY) {
        eventHistory = eventHistory.slice(-MAX_HISTORY);
    }
    const payload = `data: ${JSON.stringify(entry)}\n\n`;
    for (const res of sseClients) {
        try {
            res.write(payload);
        } catch (_e) {
            sseClients.delete(res);
        }
    }
}

function spawnCloudflared(port) {
    return new Promise((resolve, reject) => {
        const exe = findExecutable('cloudflared', [
            'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
            'C:\\Program Files\\cloudflared\\cloudflared.exe'
        ]);
        const proc = spawn(exe, ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'], {
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe']
        });
        tunnelProc = proc;
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error('cloudflared tunnel timed out waiting for URL'));
            }
        }, 20000);

        const handleData = (chunk) => {
            const text = chunk.toString('utf8');
            const matches = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi) || [];
            const valid = matches.find((u) => !/^https:\/\/api\.trycloudflare\.com$/i.test(u));
            if (valid && !settled) {
                settled = true;
                clearTimeout(timer);
                resolve(valid);
            }
        };
        proc.stdout.on('data', handleData);
        proc.stderr.on('data', handleData);
        proc.on('error', (err) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err);
            }
        });
        proc.on('exit', (code) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(new Error(`cloudflared exited early (${code})`));
            }
        });
    });
}

function spawnNgrok(port) {
    return new Promise((resolve, reject) => {
        const exe = findExecutable('ngrok', [
            path.join(os.homedir(), 'AppData\\Local\\Programs\\Python\\Python310\\Scripts\\ngrok.exe')
        ]);
        const proc = spawn(exe, ['http', String(port), '--log=stdout'], {
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe']
        });
        tunnelProc = proc;
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error('ngrok tunnel timed out waiting for URL (is ngrok authtoken configured?)'));
            }
        }, 16000);

        const handleData = (chunk) => {
            const text = chunk.toString('utf8');
            const m = text.match(/url=(https:\/\/[^\s]+)/i);
            if (m && !settled) {
                settled = true;
                clearTimeout(timer);
                resolve(m[1]);
            }
        };
        proc.stdout.on('data', handleData);
        proc.stderr.on('data', handleData);
        proc.on('error', (err) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err);
            }
        });
        proc.on('exit', (code) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(new Error(`ngrok exited early (${code})`));
            }
        });
    });
}

async function generateQrSvg(text) {
    if (!QRCode) return '';
    try {
        return await QRCode.toString(text, {
            type: 'svg',
            margin: 1,
            width: 210,
            color: { dark: '#1e1a16', light: '#fbf8f1' }
        });
    } catch (_e) {
        return '';
    }
}

async function startMobileTunnel({ provider = 'cloudflared', port = 0, onAsk = null, onClientCountChange = null } = {}) {
    await stopMobileTunnel();

    activeProvider = provider || 'cloudflared';
    const requestedPort = Number.isFinite(Number(port)) ? Number(port) : 0;
    activePort = requestedPort;
    activeToken = crypto.randomBytes(12).toString('hex');
    onAskCallback = onAsk;
    onClientCountCallback = onClientCountChange;
    eventHistory = [];
    eventSeq = 0;
    latestStatusText = '';
    pollClients.clear();

    const bindHost = activeProvider === 'lan' ? '0.0.0.0' : '127.0.0.1';

    server = http.createServer((req, res) => {
        const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${activePort}`);
        const token = reqUrl.searchParams.get('token') || '';
        if (token !== activeToken) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Unauthorized: invalid pairing token' }));
            return;
        }

        if (req.method === 'GET' && reqUrl.pathname === '/') {
            res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
                'X-Robots-Tag': 'noindex, nofollow',
                'Referrer-Policy': 'no-referrer'
            });
            res.end(buildMobileHtml(activeToken));
            return;
        }

        if (req.method === 'GET' && reqUrl.pathname === '/poll') {
            const since = Number(reqUrl.searchParams.get('seq') || 0);
            const cid = String(reqUrl.searchParams.get('cid') || req.socket.remoteAddress || 'anon').slice(0, 40);
            const prevCount = getActiveClientCount();
            pollClients.set(cid, Date.now());
            const nextCount = getActiveClientCount();
            if (nextCount !== prevCount) broadcastClientCount();

            const items = eventHistory.filter((item) => item.seq > since);
            res.writeHead(200, {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store, no-cache, must-revalidate'
            });
            res.end(JSON.stringify({
                ok: true,
                seq: eventSeq,
                status: latestStatusText,
                events: items
            }));
            return;
        }

        if (req.method === 'GET' && reqUrl.pathname === '/events') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                'X-Accel-Buffering': 'no',
                Connection: 'keep-alive'
            });
            res.write('retry: 2000\n\n');
            for (const item of eventHistory) {
                res.write(`data: ${JSON.stringify(item)}\n\n`);
            }
            sseClients.add(res);
            broadcastClientCount();
            req.on('close', () => {
                sseClients.delete(res);
                broadcastClientCount();
            });
            return;
        }

        if (req.method === 'POST' && reqUrl.pathname === '/ask') {
            let body = '';
            req.on('data', (chunk) => {
                body += chunk;
                if (body.length > 8192) req.destroy();
            });
            req.on('end', () => {
                try {
                    const parsed = JSON.parse(body || '{}');
                    const prompt = String(parsed.prompt || '').trim();
                    if (prompt && typeof onAskCallback === 'function') {
                        onAskCallback(prompt);
                    }
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true }));
                } catch (_e) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: 'Invalid JSON' }));
                }
            });
            return;
        }

        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
    });

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(requestedPort, bindHost, () => {
            server.removeListener('error', reject);
            const addr = server.address();
            if (addr && typeof addr === 'object' && addr.port) {
                activePort = addr.port;
            }
            resolve();
        });
    });

    heartbeatTimer = setInterval(() => {
        for (const res of sseClients) {
            try {
                res.write(': ping\n\n');
            } catch (_e) {
                sseClients.delete(res);
            }
        }
    }, 15000);

    const lanIp = getLanIp();
    localUrl = `http://${lanIp}:${activePort}/?token=${activeToken}`;

    if (activeProvider === 'lan') {
        activeUrl = localUrl;
    } else if (activeProvider === 'ngrok') {
        const base = await spawnNgrok(activePort);
        activeUrl = `${base.replace(/\/$/, '')}/?token=${activeToken}`;
    } else {
        const base = await spawnCloudflared(activePort);
        activeUrl = `${base.replace(/\/$/, '')}/?token=${activeToken}`;
    }

    const qrSvg = await generateQrSvg(activeUrl);
    return {
        ok: true,
        provider: activeProvider,
        url: activeUrl,
        localUrl,
        token: activeToken,
        qrSvg,
        clients: getActiveClientCount()
    };
}

async function stopMobileTunnel() {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
    for (const res of sseClients) {
        try {
            res.end();
        } catch (_e) {}
    }
    sseClients.clear();
    pollClients.clear();
    eventSeq = 0;
    latestStatusText = '';
    broadcastClientCount();

    if (tunnelProc) {
        const p = tunnelProc;
        tunnelProc = null;
        try {
            p.kill();
        } catch (_e) {}
    }

    if (server) {
        const s = server;
        server = null;
        await new Promise((resolve) => {
            try {
                s.close(() => resolve());
            } catch (_e) {
                resolve();
            }
        });
    }
    activeUrl = '';
    localUrl = '';
    activeToken = '';
    return { ok: true };
}

function getTunnelStatus() {
    return {
        running: Boolean(server),
        provider: activeProvider,
        url: activeUrl,
        localUrl,
        clients: getActiveClientCount()
    };
}

module.exports = {
    startMobileTunnel,
    stopMobileTunnel,
    pushMobileEvent,
    getTunnelStatus
};
