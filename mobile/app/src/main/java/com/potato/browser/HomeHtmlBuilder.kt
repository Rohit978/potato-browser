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
        val recentHtml = if (isIncognito) "" else storage.getSearchCache().take(4).joinToString("") { item ->
            val h = escHtml(item.query)
            val js = escJsSingle(item.query)
            """
            <span class="pill">
              <button class="pill-btn" onclick="PotatoMobile.navigateFromHome('$js')">$h</button>
              <button class="pill-x" aria-label="Remove" onclick="event.stopPropagation();PotatoMobile.deleteCachedSearch('$js');this.parentElement.remove()">×</button>
            </span>
            """.trimIndent()
        }

        val bookmarksHtml = if (isIncognito) "" else storage.getBookmarks().take(4).joinToString("") { bm ->
            val title = escHtml(bm.title.take(14))
            val urlJs = escJsSingle(bm.url)
            "<a class=\"link\" onclick=\"PotatoMobile.navigateFromHome('$urlJs')\">$title</a>"
        }

        val modeClass = if (isIncognito) "incognito" else ""
        val title = if (isIncognito) "Private Tab" else "POTATO"
        val meta = if (isIncognito) {
            "Incognito · History & search cache paused"
        } else {
            "${storage.totalBlocked} ads & trackers blocked"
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
              --ink: #181310;
              --muted: #7A6E62;
              --border: rgba(24,19,16,0.10);
              --accent: #E04819;
            }
            @media (prefers-color-scheme: dark) {
              :root {
                --bg: #12100E;
                --surface: #1E1A17;
                --ink: #FAF4EC;
                --muted: #9E9285;
                --border: rgba(250,244,236,0.10);
                --accent: #F05D2E;
              }
            }
            html.incognito {
              --bg: #161320;
              --surface: #221E32;
              --ink: #F4F0FF;
              --muted: #9D93BC;
              --border: rgba(244,240,255,0.12);
              --accent: #A78BFA;
            }
            * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
            body {
              margin: 0;
              min-height: 82vh;
              padding: 24px 22px;
              display: flex;
              flex-direction: column;
              justify-content: center;
              align-items: center;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: var(--bg);
              color: var(--ink);
            }
            .wrap { width: 100%; max-width: 400px; text-align: center; }
            .dot {
              width: 8px; height: 8px; border-radius: 50%;
              background: var(--accent); margin: 0 auto 14px;
            }
            h1 {
              margin: 0;
              font-family: Georgia, "Times New Roman", serif;
              font-size: 28px; font-weight: 700; letter-spacing: -0.02em;
            }
            .meta {
              margin: 6px 0 26px;
              font-size: 12px; color: var(--muted);
            }
            .search {
              display: flex; align-items: center; gap: 6px;
              padding: 5px 6px 5px 16px;
              border-radius: 999px;
              background: var(--surface);
              border: 1px solid var(--border);
            }
            .search input {
              flex: 1; min-width: 0; border: none; outline: none; background: transparent;
              padding: 9px 0; font-size: 14.5px; color: var(--ink);
            }
            .search input::placeholder { color: var(--muted); }
            .go {
              width: 34px; height: 34px; border-radius: 50%;
              border: none; background: var(--accent); color: #fff;
              font-size: 15px; font-weight: 700;
              display: flex; align-items: center; justify-content: center;
            }
            .pills {
              margin-top: 18px;
              display: flex; flex-wrap: wrap; justify-content: center; gap: 7px;
            }
            .pill {
              display: inline-flex; align-items: center;
              background: var(--surface); border: 1px solid var(--border);
              border-radius: 999px;
            }
            .pill-btn {
              border: none; background: transparent; color: var(--muted);
              padding: 5px 4px 5px 11px; font-size: 12px;
            }
            .pill-x {
              border: none; background: transparent; color: var(--muted);
              padding: 5px 9px 5px 2px; font-size: 13px; opacity: 0.7;
            }
            .links {
              margin-top: 26px;
              display: flex; flex-wrap: wrap; justify-content: center; gap: 16px;
            }
            .link {
              font-size: 12.5px; color: var(--muted); text-decoration: none;
              font-weight: 500;
            }
            .link:active { color: var(--accent); }
          </style>
        </head>
        <body>
          <div class="wrap">
            <div class="dot"></div>
            <h1>$title</h1>
            <div class="meta">$meta</div>

            <div class="search">
              <input id="q" placeholder="Search or enter URL..." onkeydown="if(event.key==='Enter')PotatoMobile.navigateFromHome(this.value)">
              <button class="go" onclick="PotatoMobile.navigateFromHome(document.getElementById('q').value)">→</button>
            </div>

            ${if (recentHtml.isNotEmpty()) "<div class=\"pills\">$recentHtml</div>" else ""}

            <div class="links">
              <a class="link" onclick="PotatoMobile.navigateFromHome('https://www.youtube.com')">YouTube</a>
              <a class="link" onclick="PotatoMobile.navigateFromHome('https://github.com')">GitHub</a>
              <a class="link" onclick="PotatoMobile.navigateFromHome('https://news.ycombinator.com')">Hacker News</a>
              <a class="link" onclick="PotatoMobile.navigateFromHome('https://search.brave.com')">Brave</a>
              $bookmarksHtml
            </div>
          </div>
        </body>
        </html>
        """.trimIndent()
    }
}
