package com.potato.browser

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.*
import android.widget.*
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONTokener
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class BrowserTab(
    val id: Long,
    val webView: WebView,
    val isIncognito: Boolean,
    var title: String = "New Tab",
    var url: String = "about:newtab",
    val perSiteBlocks: MutableMap<String, Int> = mutableMapOf(),
    var pageBlockedCount: Int = 0
)

class MainActivity : AppCompatActivity() {

    private lateinit var storage: BrowserStorage
    private lateinit var urlInput: EditText
    private lateinit var btnShields: Button
    private lateinit var btnTess: Button
    private lateinit var btnBack: Button
    private lateinit var btnForward: Button
    private lateinit var btnHome: Button
    private lateinit var btnTabs: Button
    private lateinit var btnMenu: Button
    private lateinit var progressBar: ProgressBar
    private lateinit var suggestionsList: ListView
    private lateinit var findBar: LinearLayout
    private lateinit var findInput: EditText
    private lateinit var webContainer: FrameLayout

    private val tabs = mutableListOf<BrowserTab>()
    private val tabUrlsByView = ConcurrentHashMap<WebView, String>()
    private var activeIndex = -1
    private var sessionBlocked = 0
    private var fullscreenView: View? = null
    private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null
    private val aiExecutor = Executors.newSingleThreadExecutor()

    private var suggestionValues: List<Pair<String, String>> = emptyList() // (displayLabel, actionValueOrCopyTag)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        storage = BrowserStorage(this)

        urlInput = findViewById(R.id.url_input)
        btnShields = findViewById(R.id.btn_shields)
        btnTess = findViewById(R.id.btn_tess)
        btnBack = findViewById(R.id.btn_back)
        btnForward = findViewById(R.id.btn_forward)
        btnHome = findViewById(R.id.btn_home)
        btnTabs = findViewById(R.id.btn_tabs)
        btnMenu = findViewById(R.id.btn_menu)
        progressBar = findViewById(R.id.page_progress)
        suggestionsList = findViewById(R.id.omnibar_suggestions)
        findBar = findViewById(R.id.find_bar)
        findInput = findViewById(R.id.find_input)
        webContainer = findViewById(R.id.webview_container)

        setupToolbarActions()
        setupOmnibar()
        setupFindBar()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (fullscreenView != null) {
                    fullscreenCallback?.onCustomViewHidden()
                    return
                }
                if (suggestionsList.visibility == View.VISIBLE) {
                    suggestionsList.visibility = View.GONE
                    return
                }
                if (findBar.visibility == View.VISIBLE) {
                    closeFindBar()
                    return
                }
                val cur = activeTab()
                if (cur != null && cur.webView.canGoBack()) {
                    cur.webView.goBack()
                } else if (tabs.size > 1 && activeIndex >= 0) {
                    closeTab(activeIndex)
                } else {
                    finish()
                }
            }
        })

        val initialUrl = intent?.dataString
        openNewTab(initialUrl ?: "about:newtab", isIncognito = false)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val incoming = intent.dataString
        if (!incoming.isNullOrBlank()) {
            openNewTab(incoming, isIncognito = false)
        }
    }

    private fun activeTab(): BrowserTab? = tabs.getOrNull(activeIndex)

    private fun setupToolbarActions() {
        btnBack.setOnClickListener { activeTab()?.webView?.takeIf { it.canGoBack() }?.goBack() }
        btnForward.setOnClickListener { activeTab()?.webView?.takeIf { it.canGoForward() }?.goForward() }
        btnHome.setOnClickListener { loadInActiveTab("about:newtab") }
        btnTabs.setOnClickListener { showTabsDialog() }
        btnShields.setOnClickListener { showShieldsDialog() }
        btnTess.setOnClickListener { showTessDialog() }
        btnMenu.setOnClickListener { showMenuDialog() }
    }

    private fun setupOmnibar() {
        urlInput.setOnFocusChangeListener { _, hasFocus ->
            if (hasFocus) {
                refreshSuggestions(urlInput.text.toString())
            } else {
                urlInput.postDelayed({ suggestionsList.visibility = View.GONE }, 150)
            }
        }

        urlInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                if (urlInput.hasFocus()) refreshSuggestions(s?.toString().orEmpty())
            }
            override fun afterTextChanged(s: Editable?) {}
        })

        urlInput.setOnEditorActionListener { _, actionId, event ->
            if (actionId == EditorInfo.IME_ACTION_GO ||
                (event != null && event.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            ) {
                val raw = urlInput.text.toString().trim()
                suggestionsList.visibility = View.GONE
                urlInput.clearFocus()
                val instant = OmnibarEngine.evaluateInstant(raw)
                if (instant != null) {
                    copyToClipboard(instant.copyValue)
                    Toast.makeText(this, "Copied: ${instant.copyValue}", Toast.LENGTH_SHORT).show()
                } else {
                    loadInActiveTab(raw)
                }
                true
            } else false
        }

        suggestionsList.setOnItemClickListener { _, _, position, _ ->
            val item = suggestionValues.getOrNull(position) ?: return@setOnItemClickListener
            suggestionsList.visibility = View.GONE
            urlInput.clearFocus()
            if (item.second.startsWith("COPY:")) {
                val v = item.second.removePrefix("COPY:")
                copyToClipboard(v)
                Toast.makeText(this, "Copied: $v", Toast.LENGTH_SHORT).show()
            } else {
                loadInActiveTab(item.second)
            }
        }

        suggestionsList.setOnItemLongClickListener { _, _, position, _ ->
            val item = suggestionValues.getOrNull(position) ?: return@setOnItemLongClickListener false
            if (item.first.startsWith("↺ ")) {
                storage.deleteSearch(item.second)
                refreshSuggestions(urlInput.text.toString())
                Toast.makeText(this, "Removed cached search", Toast.LENGTH_SHORT).show()
                true
            } else false
        }
    }

    private fun refreshSuggestions(rawQuery: String) {
        val q = rawQuery.trim()
        val lower = q.lowercase()
        val list = mutableListOf<Pair<String, String>>()

        if (q.isNotEmpty() && !q.startsWith("http", true)) {
            OmnibarEngine.evaluateInstant(q)?.let {
                list.add("${it.label}" to "COPY:${it.copyValue}")
            }
            list.add("🔎 Search \"$q\"" to q)
        }

        val cached = storage.getSearchCache()
            .filter { lower.isEmpty() || it.query.lowercase().contains(lower) }
            .take(5)
        cached.forEach {
            list.add("↺ ${it.query} (${it.count}x)" to it.query)
        }

        storage.getBookmarks()
            .filter { lower.isEmpty() || it.title.lowercase().contains(lower) || it.url.lowercase().contains(lower) }
            .take(3)
            .forEach { list.add("★ ${it.title}" to it.url) }

        suggestionValues = list
        if (list.isEmpty()) {
            suggestionsList.visibility = View.GONE
        } else {
            suggestionsList.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, list.map { it.first })
            suggestionsList.visibility = View.VISIBLE
        }
    }

    private fun setupFindBar() {
        findViewById<Button>(R.id.btn_find_prev).setOnClickListener { activeTab()?.webView?.findNext(false) }
        findViewById<Button>(R.id.btn_find_next).setOnClickListener { activeTab()?.webView?.findNext(true) }
        findViewById<Button>(R.id.btn_find_close).setOnClickListener { closeFindBar() }
        findInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                activeTab()?.webView?.findAllAsync(s?.toString().orEmpty())
            }
            override fun afterTextChanged(s: Editable?) {}
        })
    }

    private fun closeFindBar() {
        findBar.visibility = View.GONE
        findInput.setText("")
        activeTab()?.webView?.clearMatches()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(isIncognito: Boolean): WebView {
        val wv = WebView(this)
        wv.layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = !isIncognito
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
            mediaPlaybackRequiresUserGesture = false
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            if (storage.desktopMode) {
                userAgentString = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
            }
        }

        if (isIncognito) {
            CookieManager.getInstance().setAcceptCookie(false)
            wv.settings.cacheMode = WebSettings.LOAD_NO_CACHE
        } else {
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(wv, false)
        }

        wv.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            try {
                val req = DownloadManager.Request(Uri.parse(url))
                    .setMimeType(mimetype)
                    .addRequestHeader("User-Agent", userAgent)
                    .setDescription("Downloading via POTATO Browser")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(
                        Environment.DIRECTORY_DOWNLOADS,
                        URLUtil.guessFileName(url, contentDisposition, mimetype)
                    )
                (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
                Toast.makeText(this, "Download started…", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(this, "Download failed: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }

        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val reqUrl = request?.url?.toString() ?: return null
                if (request.isForMainFrame) return null
                val curPage = if (view != null) (tabUrlsByView[view] ?: "") else ""
                val curDomain = PotatoShields.extractDomain(curPage)
                val activeShields = storage.shieldsEnabled && curDomain !in storage.getAllowlistedDomains()
                if (activeShields && PotatoShields.shouldBlockRequest(reqUrl, curPage)) {
                    runOnUiThread {
                        val t = tabs.firstOrNull { it.webView == wv }
                        if (t != null) {
                            t.pageBlockedCount++
                            val h = PotatoShields.extractDomain(reqUrl).ifBlank { "tracker" }
                            t.perSiteBlocks[h] = (t.perSiteBlocks[h] ?: 0) + 1
                        }
                        sessionBlocked++
                        storage.totalBlocked = storage.totalBlocked + 1
                        if (activeTab()?.webView == wv) updateToolbarUi()
                    }
                    return PotatoShields.emptyBlockedResponse()
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url?.toString() ?: return false
                if (!u.startsWith("http://") && !u.startsWith("https://")) {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)))
                        true
                    } catch (_: Exception) { true }
                }
                val curPage = tabs.firstOrNull { it.webView == wv }?.url ?: ""
                val curDomain = PotatoShields.extractDomain(curPage)
                if (storage.shieldsEnabled && curDomain !in storage.getAllowlistedDomains() && PotatoShields.isAdHost(PotatoShields.extractDomain(u))) {
                    return true
                }
                return false
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                val t = tabs.firstOrNull { it.webView == wv } ?: return
                if (!url.isNullOrBlank() && !url.startsWith("https://potato.internal")) {
                    t.url = url
                    tabUrlsByView[wv] = url
                    t.pageBlockedCount = 0
                    t.perSiteBlocks.clear()
                }
                if (activeTab() == t) updateToolbarUi()
                if (storage.shieldsEnabled) {
                    wv.evaluateJavascript(PotatoShields.COSMETIC_AND_YOUTUBE_JS, null)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                val t = tabs.firstOrNull { it.webView == wv } ?: return
                t.title = wv.title?.ifBlank { t.url } ?: t.url
                if (!url.isNullOrBlank() && !url.startsWith("https://potato.internal")) {
                    t.url = url
                    tabUrlsByView[wv] = url
                    if (!t.isIncognito) storage.recordHistory(t.title, url)
                }
                if (storage.shieldsEnabled) {
                    wv.evaluateJavascript(PotatoShields.COSMETIC_AND_YOUTUBE_JS, null)
                }
                if (activeTab() == t) updateToolbarUi()
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (activeTab()?.webView != wv) return
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                val t = tabs.firstOrNull { it.webView == wv } ?: return
                if (!title.isNullOrBlank() && t.url != "about:newtab") {
                    t.title = title
                    if (activeTab() == t) updateToolbarUi()
                }
            }

            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                val hit = view?.hitTestResult
                val targetUrl = hit?.extra
                val curPage = tabs.firstOrNull { it.webView == wv }?.url ?: ""
                val curDomain = PotatoShields.extractDomain(curPage)
                val shieldsUp = storage.shieldsEnabled && curDomain !in storage.getAllowlistedDomains()
                if (shieldsUp && (!isUserGesture || PotatoShields.isPopupAdUrl(targetUrl))) {
                    sessionBlocked++
                    storage.totalBlocked = storage.totalBlocked + 1
                    updateToolbarUi()
                    return false
                }
                if (!targetUrl.isNullOrBlank()) {
                    openNewTab(targetUrl, tabs.firstOrNull { it.webView == wv }?.isIncognito == true)
                }
                return false
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) return
                fullscreenView = view
                fullscreenCallback = callback
                webContainer.addView(view)
            }

            override fun onHideCustomView() {
                fullscreenView?.let { webContainer.removeView(it) }
                fullscreenView = null
                fullscreenCallback = null
            }
        }

        wv.addJavascriptInterface(object {
            @JavascriptInterface
            fun navigateFromHome(q: String) {
                runOnUiThread { loadInActiveTab(q) }
            }
        }, "PotatoMobile")

        return wv
    }

    private fun openNewTab(rawUrl: String, isIncognito: Boolean) {
        val wv = createConfiguredWebView(isIncognito)
        val tab = BrowserTab(System.currentTimeMillis() + tabs.size, wv, isIncognito)
        tabs.add(tab)
        switchToTab(tabs.lastIndex)
        loadInActiveTab(rawUrl)
    }

    private fun switchToTab(index: Int) {
        if (index !in tabs.indices) return
        activeIndex = index
        webContainer.removeAllViews()
        val tab = tabs[index]
        webContainer.addView(tab.webView)
        updateToolbarUi()
    }

    private fun closeTab(index: Int) {
        if (index !in tabs.indices) return
        val removed = tabs.removeAt(index)
        tabUrlsByView.remove(removed.webView)
        webContainer.removeView(removed.webView)
        removed.webView.destroy()
        if (tabs.isEmpty()) {
            openNewTab("about:newtab", isIncognito = false)
            return
        }
        activeIndex = index.coerceAtMost(tabs.lastIndex)
        switchToTab(activeIndex)
    }

    private fun loadInActiveTab(rawInput: String) {
        val tab = activeTab() ?: return
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty() || trimmed == "about:newtab") {
            tab.url = "about:newtab"
            tab.title = if (tab.isIncognito) "Private Tab" else "New Tab"
            tab.webView.loadDataWithBaseURL("https://potato.internal/", buildWashiNewTabHtml(tab.isIncognito), "text/html", "utf-8", null)
            updateToolbarUi()
            return
        }
        if (!tab.isIncognito && OmnibarEngine.isSearchQuery(trimmed)) {
            storage.recordSearch(trimmed)
        }
        val dest = PotatoShields.cleanNavigationUrl(
            OmnibarEngine.normalizeUrlOrSearch(trimmed, storage.searchEngine),
            storage.httpsOnly
        )
        tab.url = dest
        tabUrlsByView[tab.webView] = dest
        tab.webView.loadUrl(dest)
        updateToolbarUi()
    }

    private fun updateToolbarUi() {
        val tab = activeTab() ?: return
        btnBack.isEnabled = tab.webView.canGoBack()
        btnBack.alpha = if (btnBack.isEnabled) 1f else 0.35f
        btnForward.isEnabled = tab.webView.canGoForward()
        btnForward.alpha = if (btnForward.isEnabled) 1f else 0.35f
        btnTabs.text = if (tab.isIncognito) "🕵 [${tabs.size}]" else "[${tabs.size}]"

        val curDomain = PotatoShields.extractDomain(tab.url)
        val up = storage.shieldsEnabled && curDomain !in storage.getAllowlistedDomains()
        btnShields.text = if (up) "🛡 ${tab.pageBlockedCount}" else "🛡 OFF"

        if (!urlInput.hasFocus()) {
            urlInput.setText(if (tab.url == "about:newtab") "" else tab.url)
        }
    }

    private fun buildWashiNewTabHtml(isIncognito: Boolean): String {
        val recentHtml = storage.getSearchCache().take(5).joinToString("") { s ->
            val esc = s.query.replace("'", "\\'").replace("<", "&lt;")
            "<button class='chip' onclick=\"PotatoMobile.navigateFromHome('$esc')\">↺ $esc</button>"
        }
        val subtitle = if (isIncognito) "Private Incognito Session · No history cached" else "Washi Mobile Edition · Shields Blocked: ${storage.totalBlocked}"
        return """
            <!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>
              body{margin:0;padding:28px 18px;font-family:-apple-system,sans-serif;background:#F4EFE4;color:#1A1512;text-align:center;}
              @media(prefers-color-scheme:dark){body{background:#151210;color:#FAF4EC;}.card,.chip{background:#1F1B18;border-color:rgba(250,244,236,0.14);color:#FAF4EC;}}
              h1{font-size:28px;margin:16px 0 6px;letter-spacing:-0.02em;}
              .sub{font-size:13px;opacity:0.7;margin-bottom:22px;}
              .box{display:flex;gap:8px;max-width:440px;margin:0 auto 14px;}
              input{flex:1;padding:12px 14px;border-radius:14px;border:1px solid rgba(26,21,18,0.16);background:#FBF8F1;font-size:15px;}
              .go{background:#E04819;color:#fff;border:none;border-radius:14px;padding:0 16px;font-weight:700;}
              .chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:440px;margin:0 auto;}
              .chip{padding:7px 12px;border-radius:999px;border:1px solid rgba(26,21,18,0.14);background:#FBF8F1;font-size:12.5px;}
            </style></head><body>
              <h1>POTATO Browser</h1>
              <div class="sub">$subtitle</div>
              <div class="box">
                <input id="q" placeholder="Search, URL, !gh / !yt / math..." onkeydown="if(event.key==='Enter')PotatoMobile.navigateFromHome(this.value)">
                <button class="go" onclick="PotatoMobile.navigateFromHome(document.getElementById('q').value)">Go</button>
              </div>
              <div class="chips">$recentHtml</div>
              <div class="chips" style="margin-top:16px;">
                <button class="chip" onclick="PotatoMobile.navigateFromHome('https://github.com')">GitHub</button>
                <button class="chip" onclick="PotatoMobile.navigateFromHome('https://www.youtube.com')">YouTube</button>
                <button class="chip" onclick="PotatoMobile.navigateFromHome('https://news.ycombinator.com')">Hacker News</button>
                <button class="chip" onclick="PotatoMobile.navigateFromHome('https://search.brave.com')">Brave Search</button>
              </div>
            </body></html>
        """.trimIndent()
    }

    private fun showTabsDialog() {
        val labels = tabs.mapIndexed { i, t ->
            val mark = if (i == activeIndex) "● " else ""
            val priv = if (t.isIncognito) "[Private] " else ""
            "$mark$priv${t.title}"
        }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Open Tabs (${tabs.size})")
            .setItems(labels) { _, which -> switchToTab(which) }
            .setPositiveButton("+ New Tab") { _, _ -> openNewTab("about:newtab", false) }
            .setNeutralButton("+ Private Tab") { _, _ -> openNewTab("about:newtab", true) }
            .setNegativeButton("Close Active") { _, _ -> if (activeIndex >= 0) closeTab(activeIndex) }
            .show()
    }

    private fun showShieldsDialog() {
        val tab = activeTab() ?: return
        val domain = PotatoShields.extractDomain(tab.url).ifBlank { "internal" }
        val allowed = domain in storage.getAllowlistedDomains()
        val msg = buildString {
            appendLine("Site: $domain")
            appendLine("Blocked on this page: ${tab.pageBlockedCount}")
            appendLine("Session total: $sessionBlocked · All-time: ${storage.totalBlocked}")
            if (tab.perSiteBlocks.isNotEmpty()) {
                appendLine("\nTop blocked domains:")
                tab.perSiteBlocks.entries.sortedByDescending { it.value }.take(6).forEach {
                    appendLine("• ${it.key}: ${it.value}")
                }
            }
        }
        AlertDialog.Builder(this)
            .setTitle(if (storage.shieldsEnabled && !allowed) "Potato Shields: UP" else "Potato Shields: DOWN")
            .setMessage(msg)
            .setPositiveButton(if (allowed) "Enable for $domain" else "Pause for $domain") { _, _ ->
                if (domain != "internal") {
                    storage.toggleAllowlist(domain)
                    tab.webView.reload()
                }
            }
            .setNeutralButton(if (storage.shieldsEnabled) "Global Shields OFF" else "Global Shields ON") { _, _ ->
                storage.shieldsEnabled = !storage.shieldsEnabled
                tab.webView.reload()
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun showTessDialog() {
        val tab = activeTab() ?: return
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 20, 40, 10)
        }
        val promptBox = EditText(this).apply {
            hint = "Ask TESS about this page or anything..."
        }
        val outputView = TextView(this).apply {
            text = "Model: ${storage.selectedGroqModel}\nKeys configured: ${storage.getGroqKeys().size}\nTap Summarize or Send."
            setPadding(0, 20, 0, 12)
            setTextIsSelectable(true)
        }
        val scroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 520)
            addView(outputView)
        }
        layout.addView(promptBox)
        layout.addView(scroll)

        val dlg = AlertDialog.Builder(this)
            .setTitle("✦ TESS AI Copilot")
            .setView(layout)
            .setPositiveButton("Ask TESS", null)
            .setNeutralButton("Summarize Page", null)
            .setNegativeButton("Close", null)
            .create()

        dlg.setOnShowListener {
            fun runAi(question: String) {
                outputView.text = "Thinking with ${storage.selectedGroqModel}…"
                tab.webView.evaluateJavascript("(document.body ? document.body.innerText : '').slice(0, 9000)") { rawJson ->
                    val pageText = try {
                        if (rawJson.isNullOrBlank() || rawJson == "null") "" else JSONTokener(rawJson).nextValue().toString()
                    } catch (_: Exception) { "" }
                    val fullPrompt = "PAGE TITLE: ${tab.title}\nPAGE URL: ${tab.url}\n\nPAGE CONTENT:\n$pageText\n\nUSER QUESTION: $question"
                    aiExecutor.execute {
                        val res = TessAiClient.askGroq(
                            storage.getGroqKeys(),
                            storage.selectedGroqModel,
                            "You are TESS, a concise mobile browser AI assistant.",
                            fullPrompt
                        )
                        runOnUiThread {
                            outputView.text = res.getOrElse { "Error: ${it.message}" }
                        }
                    }
                }
            }
            dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val q = promptBox.text.toString().trim()
                if (q.isNotEmpty()) runAi(q)
            }
            dlg.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
                runAi("Summarize this webpage clearly in 4 crisp bullet points.")
            }
        }
        dlg.show()
    }

    private fun showMenuDialog() {
        val tab = activeTab() ?: return
        val isBookmarked = storage.getBookmarks().any { it.url == tab.url }
        val items = arrayOf(
            "↻ Reload Page",
            if (isBookmarked) "★ Remove Bookmark" else "☆ Bookmark Page",
            "📖 Reader Mode",
            "🔍 Find in Page",
            if (storage.desktopMode) "📱 Switch to Mobile Site" else "🖥 Request Desktop Site",
            "⭐ Bookmarks & History",
            "🔗 Share Page URL",
            "⚙ Settings & Multi-Groq Keys"
        )
        AlertDialog.Builder(this)
            .setTitle("POTATO Browser")
            .setItems(items) { _, which ->
                when (which) {
                    0 -> tab.webView.reload()
                    1 -> {
                        val added = storage.toggleBookmark(tab.title, tab.url)
                        Toast.makeText(this, if (added) "Bookmarked ✓" else "Bookmark removed", Toast.LENGTH_SHORT).show()
                    }
                    2 -> tab.webView.evaluateJavascript(PotatoShields.READER_MODE_JS, null)
                    3 -> {
                        findBar.visibility = View.VISIBLE
                        findInput.requestFocus()
                    }
                    4 -> {
                        storage.desktopMode = !storage.desktopMode
                        tab.webView.settings.userAgentString = if (storage.desktopMode) {
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
                        } else null
                        tab.webView.reload()
                    }
                    5 -> showLibraryDialog()
                    6 -> {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, tab.url)
                        }
                        startActivity(Intent.createChooser(send, "Share link"))
                    }
                    7 -> showSettingsDialog()
                }
            }
            .show()
    }

    private fun showLibraryDialog() {
        val bms = storage.getBookmarks()
        val hist = storage.getHistory().take(20)
        val combined = mutableListOf<Pair<String, String>>()
        bms.forEach { combined.add("★ ${it.title}" to it.url) }
        hist.forEach { combined.add("🕒 ${it.title}" to it.url) }
        if (combined.isEmpty()) {
            Toast.makeText(this, "No bookmarks or history yet", Toast.LENGTH_SHORT).show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Bookmarks & History")
            .setItems(combined.map { it.first }.toTypedArray()) { _, i -> loadInActiveTab(combined[i].second) }
            .setNegativeButton("Clear History") { _, _ ->
                storage.clearHistory()
                Toast.makeText(this, "History & Search Cache cleared", Toast.LENGTH_SHORT).show()
            }
            .setPositiveButton("Close", null)
            .show()
    }

    private fun showSettingsDialog() {
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 20, 40, 10)
        }
        val keyInput = EditText(this).apply {
            hint = "Add Groq API key(s) gsk_... (comma-separated)"
        }
        val keysStatus = TextView(this).apply {
            text = "Active Groq keys: ${storage.getGroqKeys().size} · Search: ${storage.searchEngine}"
            setPadding(0, 12, 0, 12)
        }
        val modelInput = EditText(this).apply {
            setText(storage.selectedGroqModel)
            hint = "Groq Model ID"
        }
        layout.addView(keyInput)
        layout.addView(keysStatus)
        layout.addView(modelInput)

        AlertDialog.Builder(this)
            .setTitle("POTATO Mobile Settings")
            .setView(layout)
            .setPositiveButton("Save") { _, _ ->
                val rawKeys = keyInput.text.toString().trim()
                if (rawKeys.isNotEmpty()) storage.addGroqKeys(rawKeys)
                val m = modelInput.text.toString().trim()
                if (m.isNotEmpty()) storage.selectedGroqModel = m
                Toast.makeText(this, "Saved (${storage.getGroqKeys().size} Groq keys)", Toast.LENGTH_SHORT).show()
            }
            .setNeutralButton("Search: Google/Brave/DDG") { _, _ ->
                storage.searchEngine = when (storage.searchEngine) {
                    "google" -> "brave"
                    "brave" -> "duckduckgo"
                    else -> "google"
                }
                Toast.makeText(this, "Search Engine: ${storage.searchEngine}", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("HTTPS: ${if (storage.httpsOnly) "ON" else "OFF"}") { _, _ ->
                storage.httpsOnly = !storage.httpsOnly
                Toast.makeText(this, "HTTPS-Only: ${storage.httpsOnly}", Toast.LENGTH_SHORT).show()
            }
            .show()
    }

    private fun copyToClipboard(text: String) {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("POTATO", text))
    }
}
