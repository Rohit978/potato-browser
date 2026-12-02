'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function readJsonSafe(filePath, fallback) {
    try {
        if (!fs.existsSync(filePath)) return fallback;
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (_e) {
        return fallback;
    }
}

function writeJsonSafe(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (_e) {
        return false;
    }
}

function getOrCreateAgentToken(userDataDir) {
    const tokenPath = path.join(userDataDir, 'agent-token.txt');
    try {
        if (fs.existsSync(tokenPath)) {
            const existing = fs.readFileSync(tokenPath, 'utf8').trim();
            if (existing.length >= 16) return existing;
        }
        const token = 'potato_' + crypto.randomBytes(18).toString('hex');
        fs.writeFileSync(tokenPath, token, 'utf8');
        return token;
    } catch (_e) {
        return 'potato_local_dev_token';
    }
}

// =========================================================================
// Reusable Workflow Macros Persistence
// =========================================================================
function getWorkflows(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'workflows.json'), []);
}

function saveWorkflow(userDataDir, wf) {
    const file = path.join(userDataDir, 'workflows.json');
    const list = getWorkflows(userDataDir);
    const entry = {
        id: wf.id || `wf-${Date.now().toString(36)}`,
        name: String(wf.name || 'Untitled Workflow').trim().slice(0, 60),
        goal: String(wf.goal || '').trim(),
        steps: Array.isArray(wf.steps) ? wf.steps : [],
        createdAt: new Date().toISOString()
    };
    const idx = list.findIndex((x) => x.id === entry.id);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    writeJsonSafe(file, list);
    return list;
}

function deleteWorkflow(userDataDir, id) {
    const file = path.join(userDataDir, 'workflows.json');
    const list = getWorkflows(userDataDir).filter((x) => x.id !== id);
    writeJsonSafe(file, list);
    return list;
}

// =========================================================================
// Structured Page-to-JSON Extractor Script (runs inside BrowserView)
// =========================================================================
const EXTRACT_STRUCTURED_SCRIPT = `(() => {
    const tables = Array.from(document.querySelectorAll('table')).slice(0, 5).map((tbl) => {
        const headers = Array.from(tbl.querySelectorAll('thead th, tr:first-child th')).map((th) => (th.innerText || '').trim());
        const rows = Array.from(tbl.querySelectorAll('tbody tr, tr')).slice(headers.length ? 0 : 1, 40).map((tr) => {
            const cells = Array.from(tr.querySelectorAll('td, th')).map((td) => (td.innerText || '').trim());
            if (headers.length > 0 && cells.length === headers.length) {
                const obj = {};
                headers.forEach((h, i) => { obj[h || ('col_' + i)] = cells[i]; });
                return obj;
            }
            return cells;
        }).filter((r) => Array.isArray(r) ? r.length > 0 : Object.keys(r).length > 0);
        return { headers, rows };
    });

    const links = Array.from(document.querySelectorAll('main a, article a, #rso a, a'))
        .map((a) => ({ text: (a.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 100), href: a.href }))
        .filter((x) => x.text && x.href && x.href.startsWith('http'))
        .slice(0, 40);

    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
        .map((h) => ({ tag: h.tagName.toLowerCase(), text: (h.innerText || '').trim() }))
        .filter((x) => x.text)
        .slice(0, 30);

    const meta = {};
    document.querySelectorAll('meta[name], meta[property]').forEach((m) => {
        const k = m.getAttribute('name') || m.getAttribute('property');
        const v = m.getAttribute('content');
        if (k && v && Object.keys(meta).length < 25) meta[k] = v.slice(0, 240);
    });

    return {
        url: location.href,
        title: document.title,
        meta,
        headings,
        tables,
        links
    };
})()`;

// =========================================================================
// Local HTTP Agent Control Server (127.0.0.1:4789)
// =========================================================================
function readBodyJson(req) {
    return new Promise((resolve) => {
        let raw = '';
        req.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > 1024 * 1024) req.destroy();
        });
        req.on('end', () => {
            if (!raw) return resolve({});
            try { resolve(JSON.parse(raw)); } catch (_e) { resolve({}); }
        });
        req.on('error', () => resolve({}));
    });
}

function startAgentHttpServer({ port = 4789, userDataDir, handlers }) {
    const token = getOrCreateAgentToken(userDataDir);

    const server = http.createServer(async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        const urlObj = new URL(req.url || '/', `http://127.0.0.1:${port}`);
        const pathname = urlObj.pathname;

        if (req.method === 'GET' && pathname === '/health') {
            res.writeHead(200);
            res.end(JSON.stringify({ ok: true, service: 'potato-agent-api', port }));
            return;
        }

        const authHeader = req.headers['authorization'] || '';
        if (authHeader !== `Bearer ${token}`) {
            res.writeHead(401);
            res.end(JSON.stringify({ ok: false, error: 'Unauthorized: missing or invalid Bearer token' }));
            return;
        }

        try {
            if (req.method === 'GET' && pathname === '/tabs') {
                const tabs = await handlers.listTabs();
                res.writeHead(200);
                res.end(JSON.stringify({ ok: true, tabs }));
                return;
            }

            if (req.method === 'POST' && pathname === '/navigate') {
                const body = await readBodyJson(req);
                const result = await handlers.navigate(body.url, Boolean(body.newTab));
                res.writeHead(200);
                res.end(JSON.stringify({ ok: true, ...result }));
                return;
            }

            if (req.method === 'GET' && pathname === '/observe') {
                const obs = await handlers.observe();
                res.writeHead(200);
                res.end(JSON.stringify({ ok: true, observation: obs }));
                return;
            }

            if (req.method === 'POST' && pathname === '/act') {
                const body = await readBodyJson(req);
                const actRes = await handlers.act(body);
                res.writeHead(200);
                res.end(JSON.stringify({ ok: Boolean(actRes?.success), result: actRes }));
                return;
            }

            if (req.method === 'POST' && pathname === '/extract') {
                const extracted = await handlers.extract();
                res.writeHead(200);
                res.end(JSON.stringify({ ok: true, data: extracted }));
                return;
            }

            if (req.method === 'GET' && pathname === '/workflows') {
                res.writeHead(200);
                res.end(JSON.stringify({ ok: true, workflows: getWorkflows(userDataDir) }));
                return;
            }

            res.writeHead(404);
            res.end(JSON.stringify({ ok: false, error: 'Not found' }));
        } catch (err) {
            res.writeHead(500);
            res.end(JSON.stringify({ ok: false, error: err.message }));
        }
    });

    server.on('error', (err) => {
        console.warn('[AGENT-API] Could not bind port', port, err.message);
    });

    server.listen(port, '127.0.0.1', () => {
        console.log(`[AGENT-API] Listening on http://127.0.0.1:${port}`);
    });
    server.unref();

    return { server, token, port };
}

module.exports = {
    getOrCreateAgentToken,
    getWorkflows,
    saveWorkflow,
    deleteWorkflow,
    EXTRACT_STRUCTURED_SCRIPT,
    startAgentHttpServer
};
