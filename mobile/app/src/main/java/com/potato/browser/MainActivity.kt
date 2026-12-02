package com.potato.browser

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.*
import android.widget.*
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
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

data class SuggestionItem(
    val badge: String,
    val title: String,
    val subtitle: String,
    val actionValue: String,
    val removableQuery: String? = null
)

class MainActivity : AppCompatActivity() {

    private lateinit var storage: BrowserStorage
    private lateinit var topBar: LinearLayout
    private lateinit var bottomBar: LinearLayout
    private lateinit var urlInput: EditText
    private lateinit var ivSecurity: ImageView
    private lateinit var btnOmnibarAction: ImageButton
    private lateinit var btnShields: LinearLayout
    private lateinit var ivShield: ImageView
    private lateinit var txtShieldsCount: TextView
    private lateinit var btnTess: LinearLayout
    private lateinit var btnBack: ImageButton
    private lateinit var btnForward: ImageButton
    private lateinit var btnHome: ImageButton
    private lateinit var btnTabs: FrameLayout
    private lateinit var txtTabCount: TextView
    private lateinit var btnMenu: ImageButton
    private lateinit var progressBar: ProgressBar
    private lateinit var suggestionsCard: LinearLayout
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

    private var suggestionItems: List<SuggestionItem> = emptyList()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        storage = BrowserStorage(this)

        topBar = findViewById(R.id.top_bar)
        bottomBar = findViewById(R.id.bottom_bar)
        urlInput = findViewById(R.id.url_input)
        ivSecurity = findViewById(R.id.iv_security)
        btnOmnibarAction = findViewById(R.id.btn_omnibar_action)
        btnShields = findViewById(R.id.btn_shields)
        ivShield = findViewById(R.id.iv_shield)
        txtShieldsCount = findViewById(R.id.txt_shields_count)
        btnTess = findViewById(R.id.btn_tess)
        btnBack = findViewById(R.id.btn_back)
        btnForward = findViewById(R.id.btn_forward)
        btnHome = findViewById(R.id.btn_home)
        btnTabs = findViewById(R.id.btn_tabs)
        txtTabCount = findViewById(R.id.txt_tab_count)
        btnMenu = findViewById(R.id.btn_menu)
        progressBar = findViewById(R.id.page_progress)
        suggestionsCard = findViewById(R.id.suggestions_card)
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
                if (suggestionsCard.visibility == View.VISIBLE) {
                    suggestionsCard.visibility = View.GONE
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
        btnTabs.setOnClickListener {
            BrowserSheets.showTabsSheet(
                ctx = this,
                tabs = tabs,
                activeIndex = activeIndex,
                onSwitch = { switchToTab(it) },
                onClose = { closeTab(it) },
                onNewTab = { priv -> openNewTab("about:newtab", priv) }
            )
        }
        btnShields.setOnClickListener {
            val tab = activeTab() ?: return@setOnClickListener
            BrowserSheets.showShieldsSheet(this, storage, tab, sessionBlocked) {
                tab.webView.reload()
                updateToolbarUi()
            }
        }
        btnTess.setOnClickListener {
            val tab = activeTab() ?: return@setOnClickListener
            BrowserSheets.showTessSheet(this, storage, tab, aiExecutor)
        }
        btnMenu.setOnClickListener { openMenuSheet() }
        btnOmnibarAction.setOnClickListener {
            if (urlInput.hasFocus()) {
                urlInput.setText("")
            } else {
                activeTab()?.webView?.reload()
            }
        }
    }

    private fun setupOmnibar() {
        urlInput.setOnFocusChangeListener { _, hasFocus ->
            if (hasFocus) {
                val curUrl = activeTab()?.url.orEmpty()
                urlInput.setText(if (curUrl == "about:newtab") "" else curUrl)
                urlInput.selectAll()
                btnOmnibarAction.setImageResource(R.drawable.ic_close)
                refreshSuggestions(urlInput.text.toString())
            } else {
                btnOmnibarAction.setImageResource(R.drawable.ic_refresh)
                urlInput.postDelayed({
                    suggestionsCard.visibility = View.GONE
                    updateOmnibarDisplayText()
                }, 150)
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
                suggestionsCard.visibility = View.GONE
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
            val item = suggestionItems.getOrNull(position) ?: return@setOnItemClickListener
            suggestionsCard.visibility = View.GONE
            urlInput.clearFocus()
            if (item.actionValue.startsWith("COPY:")) {
                val v = item.actionValue.removePrefix("COPY:")
                copyToClipboard(v)
                Toast.makeText(this, "Copied: $v", Toast.LENGTH_SHORT).show()
            } else {
                loadInActiveTab(item.actionValue)
            }
        }
    }

    private fun refreshSuggestions(rawQuery: String) {
        val q = rawQuery.trim()
        val lower = q.lowercase()
        val list = mutableListOf<SuggestionItem>()

        if (q.isNotEmpty() && !q.startsWith("http", true)) {
            OmnibarEngine.evaluateInstant(q)?.let {
                list.add(SuggestionItem("⚡", it.label, "Tap to copy result", "COPY:${it.copyValue}"))
            }
            list.add(SuggestionItem("🔎", "Search \"$q\"", "Using ${storage.searchEngine.replaceFirstChar { ch -> ch.uppercase() }}", q))
        }

        storage.getSearchCache()
            .filter { lower.isEmpty() || it.query.lowercase().contains(lower) }
            .take(5)
            .forEach {
                list.add(SuggestionItem("↺", it.query, "Cached · used ${it.count}x", it.query, removableQuery = it.query))
            }

        storage.getBookmarks()
            .filter { lower.isEmpty() || it.title.lowercase().contains(lower) || it.url.lowercase().contains(lower) }
            .take(3)
            .forEach {
                list.add(SuggestionItem("★", it.title, PotatoShields.extractDomain(it.url), it.url))
            }

        suggestionItems = list
        if (list.isEmpty()) {
            suggestionsCard.visibility = View.GONE
            return
        }

        val adapter = object : ArrayAdapter<SuggestionItem>(this, R.layout.item_suggestion, list) {
            override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
                val view = convertView ?: LayoutInflater.from(context).inflate(R.layout.item_suggestion, parent, false)
                val item = getItem(position)!!
                view.findViewById<TextView>(R.id.txt_sugg_badge).text = item.badge
                view.findViewById<TextView>(R.id.txt_sugg_title).text = item.title
                view.findViewById<TextView>(R.id.txt_sugg_sub).text = item.subtitle
                val rm = view.findViewById<TextView>(R.id.btn_sugg_remove)
                if (item.removableQuery != null) {
                    rm.visibility = View.VISIBLE
                    rm.setOnClickListener {
                        storage.deleteSearch(item.removableQuery)
                        refreshSuggestions(urlInput.text.toString())
                    }
                } else {
                    rm.visibility = View.GONE
                    rm.setOnClickListener(null)
                }
                return view
            }
        }
        suggestionsList.adapter = adapter
        val lp = suggestionsList.layoutParams
        val maxH = (290 * resources.displayMetrics.density).toInt()
        lp.height = if (list.size >= 5) maxH else ViewGroup.LayoutParams.WRAP_CONTENT
        suggestionsList.layoutParams = lp
        suggestionsCard.visibility = View.VISIBLE
    }

    private fun setupFindBar() {
        findViewById<Button>(R.id.btn_find_prev).setOnClickListener { activeTab()?.webView?.findNext(false) }
        findViewById<Button>(R.id.btn_find_next).setOnClickListener { activeTab()?.webView?.findNext(true) }
        findViewById<ImageButton>(R.id.btn_find_close).setOnClickListener { closeFindBar() }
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
                if (t.url != "about:newtab") {
                    t.title = wv.title?.ifBlank { t.url } ?: t.url
                }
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

            @JavascriptInterface
            fun deleteCachedSearch(q: String) {
                runOnUiThread { storage.deleteSearch(q) }
            }

            @JavascriptInterface
            fun openTessWithPrompt(prompt: String) {
                runOnUiThread {
                    val tab = activeTab() ?: return@runOnUiThread
                    BrowserSheets.showTessSheet(this@MainActivity, storage, tab, aiExecutor, prompt)
                }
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
            tab.title = if (tab.isIncognito) "Private Vault" else "New Tab"
            tab.webView.loadDataWithBaseURL(
                "https://potato.internal/",
                HomeHtmlBuilder.buildNewTabHtml(storage, tab.isIncognito),
                "text/html",
                "utf-8",
                null
            )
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

    private fun updateOmnibarDisplayText() {
        val tab = activeTab() ?: return
        if (urlInput.hasFocus()) return
        if (tab.url == "about:newtab") {
            urlInput.setText("")
            urlInput.hint = if (tab.isIncognito) "Private Search, !bang, math..." else "Search, URL, !bang, math..."
        } else {
            val host = PotatoShields.extractDomain(tab.url)
            urlInput.setText(host.ifBlank { tab.url })
        }
    }

    private fun updateToolbarUi() {
        val tab = activeTab() ?: return
        btnBack.isEnabled = tab.webView.canGoBack()
        btnBack.alpha = if (btnBack.isEnabled) 1f else 0.30f
        btnForward.isEnabled = tab.webView.canGoForward()
        btnForward.alpha = if (btnForward.isEnabled) 1f else 0.30f
        txtTabCount.text = if (tab.isIncognito) "🕵" else "${tabs.size}"

        val curDomain = PotatoShields.extractDomain(tab.url)
        val up = storage.shieldsEnabled && curDomain !in storage.getAllowlistedDomains()
        txtShieldsCount.text = if (up) "${tab.pageBlockedCount}" else "OFF"

        val secColor = if (tab.url.startsWith("https://")) {
            ContextCompat.getColor(this, R.color.washi_shield)
        } else {
            ContextCompat.getColor(this, R.color.washi_muted)
        }
        ivSecurity.imageTintList = ColorStateList.valueOf(secColor)
        ivShield.imageTintList = ColorStateList.valueOf(
            ContextCompat.getColor(this, if (up) R.color.washi_shield else R.color.washi_accent)
        )

        val bg = ContextCompat.getColor(this, if (tab.isIncognito) R.color.private_bg else R.color.washi_bg)
        val surf = ContextCompat.getColor(this, if (tab.isIncognito) R.color.private_surface else R.color.washi_surface)
        val ink = ContextCompat.getColor(this, if (tab.isIncognito) R.color.private_ink else R.color.washi_ink)
        val muted = ContextCompat.getColor(this, if (tab.isIncognito) R.color.private_muted else R.color.washi_muted)

        topBar.setBackgroundColor(bg)
        bottomBar.setBackgroundColor(surf)
        window.statusBarColor = bg
        window.navigationBarColor = surf

        val inkTint = ColorStateList.valueOf(ink)
        btnBack.imageTintList = inkTint
        btnForward.imageTintList = inkTint
        btnHome.imageTintList = inkTint
        btnMenu.imageTintList = inkTint
        txtTabCount.setTextColor(ink)
        txtTabCount.background = android.graphics.drawable.GradientDrawable().apply {
            shape = android.graphics.drawable.GradientDrawable.RECTANGLE
            cornerRadius = 6f * resources.displayMetrics.density
            setColor(android.graphics.Color.TRANSPARENT)
            setStroke((1.8f * resources.displayMetrics.density).toInt(), ink)
        }

        findViewById<LinearLayout>(R.id.omnibar_pill).background = android.graphics.drawable.GradientDrawable().apply {
            shape = android.graphics.drawable.GradientDrawable.RECTANGLE
            cornerRadius = 24f * resources.displayMetrics.density
            setColor(surf)
            setStroke((1f * resources.displayMetrics.density).toInt(), ContextCompat.getColor(this@MainActivity, R.color.washi_border))
        }
        urlInput.setTextColor(ink)
        urlInput.setHintTextColor(muted)
        btnOmnibarAction.imageTintList = ColorStateList.valueOf(muted)

        updateOmnibarDisplayText()
    }

    private fun openMenuSheet() {
        val tab = activeTab() ?: return
        val actions = mapOf(
            "reload" to { tab.webView.reload() },
            "bookmark" to {
                val added = storage.toggleBookmark(tab.title, tab.url)
                Toast.makeText(this, if (added) "Bookmarked ★" else "Bookmark removed", Toast.LENGTH_SHORT).show()
            },
            "reader" to { tab.webView.evaluateJavascript(PotatoShields.READER_MODE_JS, null); Unit },
            "find" to {
                findBar.visibility = View.VISIBLE
                findInput.requestFocus()
                Unit
            },
            "desktop" to {
                storage.desktopMode = !storage.desktopMode
                tab.webView.settings.userAgentString = if (storage.desktopMode) {
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
                } else null
                tab.webView.reload()
            },
            "private" to { openNewTab("about:newtab", true) },
            "library" to { BrowserSheets.showLibrarySheet(this, storage) { loadInActiveTab(it) } },
            "share" to {
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, tab.url)
                }
                startActivity(Intent.createChooser(send, "Share link"))
            },
            "settings" to {
                BrowserSheets.showSettingsSheet(this, storage) {
                    if (tab.url == "about:newtab") loadInActiveTab("about:newtab")
                }
            }
        )
        BrowserSheets.showMenuSheet(this, storage, tab, actions)
    }

    private fun copyToClipboard(text: String) {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("POTATO", text))
    }
}
