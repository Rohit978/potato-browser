package com.potato.browser

import android.text.TextUtils

object HomeHtmlBuilder {

    private fun escHtml(s: String): String = TextUtils.htmlEncode(s)

    private fun escJsSingle(s: String): String = s
        .replace("\\", "\\\\")
        .replace("'", "\\'")
        .replace("\n", " ")
        .replace("\r", "")

    fun buildNewTabHtml(storage: BrowserStorage, isIncognito: Boolean): String {
        val recentHtml = if (isIncognito) "" else storage.getSearchCache().take(6).joinToString("") { item ->
            val h = escHtml(item.query)
            val js = escJsSingle(item.query)
            """
            <span class="chip-wrap">
              <button class="chip" onclick="PotatoMobile.navigateFromHome('$js')">
                <span class="chip-ico">↺</span>$h
              </button>
              <button class="chip-del" aria-label="Remove" onclick="event.stopPropagation();PotatoMobile.deleteCachedSearch('$js');this.parentElement.remove()">×</button>
            </span>
            """.trimIndent()
        }

        val bookmarkTiles = if (isIncognito) "" else storage.getBookmarks().take(4).joinToString("") { bm ->
            val title = escHtml(bm.title.take(16))
            val urlJs = escJsSingle(bm.url)
            val letter = escHtml((bm.title.firstOrNull() ?: '★').uppercase())
            """
            <button class="tile" onclick="PotatoMobile.navigateFromHome('$urlJs')">
              <span class="tile-badge" style="background:rgba(224,72,25,0.14);color:var(--accent);">$letter</span>
              <span class="tile-label">$title</span>
            </button>
            """.trimIndent()
        }

        val engineLabel = when (storage.searchEngine) {
            "brave" -> "Brave"
            "duckduckgo" -> "DDG"
            else -> "Google"
        }
        val modeClass = if (isIncognito) "incognito" else ""
        val heroTitle = if (isIncognito) "Private Vault" else "POTATO"
        val heroTag = if (isIncognito) {
            "Zero history · Zero search cache · Ad & Tracker Shields ON"
        } else {
            "Washi Editorial Browser · Speed + Privacy + TESS AI"
        }

        return """
        <!DOCTYPE html>
        <html class="$modeClass">
        <head>
          <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
          <style>
            :root {
              --bg: #F5EFE4;
              --surface: #FCF9F2;
              --surface-2: #EDE4D3;
              --ink: #181310;
              --muted: #726559;
              --border: rgba(24,19,16,0.10);
              --accent: #E04819;
              --accent-soft: rgba(224,72,25,0.12);
              --shield: #178048;
              --glow: radial-gradient(circle at 50% -10%, rgba(224,72,25,0.18), transparent 60%);
            }
            @media (prefers-color-scheme: dark) {
              :root {
                --bg: #12100E;
                --surface: #1E1A17;
                --surface-2: #2A241F;
                --ink: #FAF4EC;
                --muted: #A89B8D;
                --border: rgba(250,244,236,0.10);
                --accent: #F05D2E;
                --accent-soft: rgba(240,93,46,0.18);
                --shield: #34D399;
                --glow: radial-gradient(circle at 50% -10%, rgba(240,93,46,0.22), transparent 60%);
              }
            }
            html.incognito {
              --bg: #161320;
              --surface: #221E32;
              --surface-2: #2C2740;
              --ink: #F4F0FF;
              --muted: #A69CC4;
              --border: rgba(244,240,255,0.12);
              --accent: #A78BFA;
              --accent-soft: rgba(167,139,250,0.18);
              --shield: #34D399;
              --glow: radial-gradient(circle at 50% -10%, rgba(167,139,250,0.24), transparent 60%);
            }
            * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
            body {
              margin: 0;
              min-height: 100vh;
              padding: 26px 16px 36px;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: var(--glow), var(--bg);
              color: var(--ink);
            }
            .wrap { max-width: 520px; margin: 0 auto; }
            .hero { text-align: center; padding: 8px 0 18px; }
            .seal {
              width: 56px; height: 56px; margin: 0 auto 12px;
              border-radius: 18px;
              background: linear-gradient(135deg, var(--accent), #B8310C);
              display: flex; align-items: center; justify-content: center;
              box-shadow: 0 12px 28px rgba(224,72,25,0.24);
            }
            html.incognito .seal {
              background: linear-gradient(135deg, #A78BFA, #6D28D9);
              box-shadow: 0 12px 28px rgba(109,40,217,0.32);
            }
            .seal svg { width: 28px; height: 28px; fill: #FAF4EC; }
            h1 {
              margin: 0;
              font-family: Georgia, "Times New Roman", serif;
              font-size: 30px; font-weight: 700; letter-spacing: -0.02em;
            }
            .tagline { margin: 5px 0 14px; font-size: 12.5px; color: var(--muted); }
            .hud {
              display: inline-flex; align-items: center; gap: 10px;
              padding: 7px 14px; border-radius: 999px;
              background: var(--surface); border: 1px solid var(--border);
              font-size: 11.5px; color: var(--muted);
              box-shadow: 0 4px 16px rgba(0,0,0,0.04);
            }
            .hud b { color: var(--ink); font-weight: 700; }
            .hud .ok { color: var(--shield); font-weight: 700; }
            .search-card {
              margin-top: 16px; padding: 8px;
              border-radius: 22px; background: var(--surface);
              border: 1px solid var(--border);
              box-shadow: 0 10px 30px rgba(0,0,0,0.06);
              display: flex; align-items: center; gap: 8px;
            }
            .search-card input {
              flex: 1; border: none; outline: none; background: transparent;
              padding: 10px 8px 10px 12px; font-size: 15px; color: var(--ink);
            }
            .search-card input::placeholder { color: var(--muted); }
            .go-btn {
              border: none; border-radius: 16px;
              background: var(--accent); color: #fff;
              padding: 11px 16px; font-size: 13.5px; font-weight: 700;
            }
            .bangs {
              display: flex; gap: 6px; overflow-x: auto; padding: 10px 2px 2px;
              scrollbar-width: none;
            }
            .bangs::-webkit-scrollbar { display: none; }
            .bang {
              border: 1px solid var(--border); background: var(--surface);
              color: var(--muted); border-radius: 999px;
              padding: 5px 11px; font-size: 11.5px; font-weight: 600; white-space: nowrap;
            }
            .sec-title {
              margin: 20px 2px 10px; font-size: 11px; font-weight: 700;
              letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted);
              display: flex; justify-content: space-between; align-items: center;
            }
            .chips { display: flex; flex-wrap: wrap; gap: 8px; }
            .chip-wrap {
              display: inline-flex; align-items: center;
              background: var(--surface); border: 1px solid var(--border);
              border-radius: 999px; overflow: hidden;
            }
            .chip {
              border: none; background: transparent; color: var(--ink);
              padding: 7px 8px 7px 12px; font-size: 12.5px;
            }
            .chip-ico { color: var(--accent); margin-right: 5px; font-weight: 700; }
            .chip-del {
              border: none; background: transparent; color: var(--muted);
              padding: 7px 10px 7px 4px; font-size: 14px;
            }
            .grid {
              display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;
            }
            .tile {
              border: 1px solid var(--border); background: var(--surface);
              border-radius: 18px; padding: 12px 6px 10px;
              display: flex; flex-direction: column; align-items: center; gap: 7px;
              box-shadow: 0 4px 12px rgba(0,0,0,0.03);
            }
            .tile:active { transform: scale(0.96); }
            .tile-badge {
              width: 38px; height: 38px; border-radius: 13px;
              display: flex; align-items: center; justify-content: center;
              font-size: 16px; font-weight: 800;
            }
            .tile-label {
              font-size: 11.5px; font-weight: 600; color: var(--ink);
              max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
            }
            .tess-card {
              margin-top: 18px; padding: 14px;
              border-radius: 20px; background: var(--surface);
              border: 1px solid var(--border);
              box-shadow: 0 6px 20px rgba(0,0,0,0.04);
            }
            .tess-head {
              display: flex; align-items: center; gap: 8px;
              font-size: 13px; font-weight: 700; margin-bottom: 10px;
            }
            .tess-dot {
              width: 22px; height: 22px; border-radius: 8px;
              background: var(--accent-soft); color: var(--accent);
              display: inline-flex; align-items: center; justify-content: center;
            }
            .tess-prompts { display: flex; flex-wrap: wrap; gap: 7px; }
            .tp-btn {
              border: 1px solid var(--border); background: var(--surface-2);
              color: var(--ink); border-radius: 12px;
              padding: 8px 11px; font-size: 12px; font-weight: 600; text-align: left;
            }
          </style>
        </head>
        <body>
          <div class="wrap">
            <div class="hero">
              <div class="seal">
                <svg viewBox="0 0 24 24"><path d="M12,2L14.5,9.5L22,12L14.5,14.5L12,22L9.5,14.5L2,12L9.5,9.5Z"/></svg>
              </div>
              <h1>$heroTitle</h1>
              <div class="tagline">$heroTag</div>
              <div class="hud">
                <span class="ok">🛡 ${storage.totalBlocked} Blocked</span>
                <span>·</span>
                <span>HTTPS <b>${if (storage.httpsOnly) "ON" else "OFF"}</b></span>
                <span>·</span>
                <span><b>$engineLabel</b></span>
              </div>
            </div>

            <div class="search-card">
              <input id="q" placeholder="Search, URL, !bang, or math..." onkeydown="if(event.key==='Enter')PotatoMobile.navigateFromHome(this.value)">
              <button class="go-btn" onclick="PotatoMobile.navigateFromHome(document.getElementById('q').value)">Go</button>
            </div>

            <div class="bangs">
              <button class="bang" onclick="prefill('!yt ')">!yt YouTube</button>
              <button class="bang" onclick="prefill('!gh ')">!gh GitHub</button>
              <button class="bang" onclick="prefill('!w ')">!w Wiki</button>
              <button class="bang" onclick="prefill('!mdn ')">!mdn Docs</button>
              <button class="bang" onclick="prefill('!r ')">!r Reddit</button>
              <button class="bang" onclick="prefill('!so ')">!so StackOverflow</button>
            </div>

            ${if (recentHtml.isNotEmpty()) "<div class=\"sec-title\"><span>Recent Searches</span></div><div class=\"chips\">$recentHtml</div>" else ""}

            <div class="sec-title"><span>Quick Launch</span></div>
            <div class="grid">
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://www.youtube.com')">
                <span class="tile-badge" style="background:rgba(239,68,68,0.14);color:#EF4444;">▶</span>
                <span class="tile-label">YouTube</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://github.com')">
                <span class="tile-badge" style="background:rgba(120,113,108,0.16);color:var(--ink);">⌘</span>
                <span class="tile-label">GitHub</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://news.ycombinator.com')">
                <span class="tile-badge" style="background:rgba(249,115,22,0.16);color:#F97316;">Y</span>
                <span class="tile-label">HN</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://www.reddit.com')">
                <span class="tile-badge" style="background:rgba(255,69,0,0.14);color:#FF4500;">R</span>
                <span class="tile-label">Reddit</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://en.wikipedia.org')">
                <span class="tile-badge" style="background:rgba(59,130,246,0.14);color:#3B82F6;">W</span>
                <span class="tile-label">Wikipedia</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://search.brave.com')">
                <span class="tile-badge" style="background:rgba(249,115,22,0.15);color:#EA580C;">🦁</span>
                <span class="tile-label">Brave</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://stackoverflow.com')">
                <span class="tile-badge" style="background:rgba(245,158,11,0.15);color:#D97706;">S</span>
                <span class="tile-label">Stack</span>
              </button>
              <button class="tile" onclick="PotatoMobile.navigateFromHome('https://adblock-tester.com')">
                <span class="tile-badge" style="background:rgba(23,128,72,0.15);color:var(--shield);">🛡</span>
                <span class="tile-label">Ad Test</span>
              </button>
              $bookmarkTiles
            </div>

            <div class="tess-card">
              <div class="tess-head">
                <span class="tess-dot">✦</span>
                <span>Ask TESS AI Copilot</span>
              </div>
              <div class="tess-prompts">
                <button class="tp-btn" onclick="PotatoMobile.openTessWithPrompt('Give me a crisp briefing on major global tech news trends.')">⚡ Tech Briefing</button>
                <button class="tp-btn" onclick="PotatoMobile.openTessWithPrompt('Explain how HTTPS encryption and ad blockers protect mobile privacy in 4 bullets.')">🛡 Privacy Explained</button>
                <button class="tp-btn" onclick="PotatoMobile.openTessWithPrompt('')">💬 Open TESS Chat</button>
              </div>
            </div>
          </div>

          <script>
            function prefill(prefix) {
              var el = document.getElementById('q');
              el.value = prefix + el.value.replace(/^![a-z]+\s*/i, '');
              el.focus();
            }
          </script>
        </body>
        </html>
        """.trimIndent()
    }
}
