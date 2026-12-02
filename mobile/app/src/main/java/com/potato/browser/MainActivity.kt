package com.potato.browser

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.role.RoleManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.provider.Settings
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.view.inputmethod.EditorInfo
import android.webkit.*
import android.widget.*
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.DrawableRes
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class BrowserTab(
    val id: Long,
    val webView: WebView,
    val isIncognito: Boolean,
    var title: String = "New Tab",
    var url: String = "about:newtab",
    val perSiteBlocks: MutableMap<String, Int> = mutableMapOf(),
    var pageBlockedCount: Int = 0,
    var thumbnail: Bitmap? = null
)

data class SuggestionItem(
    @DrawableRes val iconRes: Int,
    val title: String,
    val subtitle: String,
    val actionValue: String,
    val removableQuery: String? = null
)

class MainActivity : AppCompatActivity() {

    private lateinit var storage: BrowserStorage
    private lateinit var rootLayout: FrameLayout
    private lateinit var mainBrowserLayout: LinearLayout
    private lateinit var topBar: LinearLayout
    private lateinit var bottomBar: LinearLayout
    private lateinit var bottomDivider: View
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
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webContainer: FrameLayout
    private lateinit var tabSwitcherOverlay: FrameLayout
    private lateinit var setupOverlay: FrameLayout
    private lateinit var washiBanner: LinearLayout
    private lateinit var txtBannerMsg: TextView
    private lateinit var btnBannerAction: TextView

    private val tabs = mutableListOf<BrowserTab>()
    private val recentlyClosedTabs = ArrayDeque<Pair<String, Boolean>>()
    private val tabUrlsByView = ConcurrentHashMap<WebView, String>()
    private var activeIndex = -1
    private var sessionBlocked = 0
    private var fullscreenView: View? = null
    private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private val aiExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var hideBannerRunnable: Runnable? = null

    private var suggestionItems: List<SuggestionItem> = emptyList()

    private val notificationPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                storage.notificationsEnabled = true
                sendBrowserNotification("POTATO Browser", "Notifications are active for downloads and browser alerts.")
                showWashiBanner("Notifications allowed")
            } else {
                showWashiBanner("Notification permission declined")
            }
            if (setupOverlay.visibility == View.VISIBLE) openSetupPage()
        }

    private val defaultBrowserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            if (setupOverlay.visibility == View.VISIBLE) openSetupPage()
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
            val cb = fileUploadCallback
            fileUploadCallback = null
            if (cb != null) {
                cb.onReceiveValue(if (uris.isNullOrEmpty()) null else uris.toTypedArray())
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        storage = BrowserStorage(this)
        applyThemeMode(storage.themeMode)
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_main)
        createNotificationChannel()

        rootLayout = findViewById(R.id.root_layout)
        mainBrowserLayout = findViewById(R.id.main_browser_layout)
        topBar = findViewById(R.id.top_bar)
        bottomBar = findViewById(R.id.bottom_bar)
        bottomDivider = findViewById(R.id.bottom_divider)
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
        swipeRefresh = findViewById(R.id.swipe_refresh)
        webContainer = findViewById(R.id.webview_container)
        tabSwitcherOverlay = findViewById(R.id.tab_switcher_overlay)
        setupOverlay = findViewById(R.id.setup_overlay)
        washiBanner = findViewById(R.id.washi_banner)
        txtBannerMsg = findViewById(R.id.txt_banner_msg)
        btnBannerAction = findViewById(R.id.btn_banner_action)

        setupWindowInsets()
        setupSwipeRefresh()
        setupToolbarActions()
        setupOmnibar()
        setupFindBar()
        applyOmnibarPosition()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (fullscreenView != null) {
                    fullscreenCallback?.onCustomViewHidden()
                    return
                }
                if (setupOverlay.visibility == View.VISIBLE && storage.setupCompleted) {
                    setupOverlay.visibility = View.GONE
                    return
                }
                if (tabSwitcherOverlay.visibility == View.VISIBLE) {
                    tabSwitcherOverlay.visibility = View.GONE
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
        if (!storage.setupCompleted && initialUrl.isNullOrBlank()) {
            openSetupPage()
        }
    }

    override fun onResume() {
        super.onResume()
        if (setupOverlay.visibility == View.VISIBLE) {
            openSetupPage()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val incoming = intent.dataString
        if (!incoming.isNullOrBlank()) {
            setupOverlay.visibility = View.GONE
            openNewTab(incoming, isIncognito = false)
        }
    }

    private fun setupWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { v, windowInsets ->
            val bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            val bottomPad = maxOf(bars.bottom, ime.bottom)
            v.setPadding(bars.left, bars.top, bars.right, bottomPad)
            windowInsets
        }
    }

    private fun setupSwipeRefresh() {
        swipeRefresh.setColorSchemeColors(ContextCompat.getColor(this, R.color.washi_accent))
        swipeRefresh.setProgressBackgroundColorSchemeColor(ContextCompat.getColor(this, R.color.washi_surface))
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            val cur = activeTab()
            cur == null || cur.url == "about:newtab" || cur.webView.scrollY > 0
        }
        swipeRefresh.setOnRefreshListener {
            val cur = activeTab()
            if (cur != null && cur.url != "about:newtab") {
                cur.webView.reload()
            } else {
                swipeRefresh.isRefreshing = false
            }
        }
    }

    private fun applyThemeMode(mode: String) {
        val flag = when (mode) {
            "light" -> AppCompatDelegate.MODE_NIGHT_NO
            "dark" -> AppCompatDelegate.MODE_NIGHT_YES
            else -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
        }
        AppCompatDelegate.setDefaultNightMode(flag)
    }

    private fun applyOmnibarPosition() {
        val contentStack = findViewById<View>(R.id.content_stack)
        mainBrowserLayout.removeAllViews()
        if (storage.bottomOmnibar) {
            mainBrowserLayout.addView(findBar)
            mainBrowserLayout.addView(contentStack)
            mainBrowserLayout.addView(progressBar)
            mainBrowserLayout.addView(bottomDivider)
            mainBrowserLayout.addView(topBar)
            mainBrowserLayout.addView(bottomBar)
        } else {
            mainBrowserLayout.addView(topBar)
            mainBrowserLayout.addView(progressBar)
            mainBrowserLayout.addView(findBar)
            mainBrowserLayout.addView(contentStack)
            mainBrowserLayout.addView(bottomDivider)
            mainBrowserLayout.addView(bottomBar)
        }
        (suggestionsCard.layoutParams as? FrameLayout.LayoutParams)?.let {
            it.gravity = if (storage.bottomOmnibar) Gravity.BOTTOM else Gravity.TOP
            suggestionsCard.layoutParams = it
        }
        (washiBanner.layoutParams as? FrameLayout.LayoutParams)?.let {
            val dp = resources.displayMetrics.density
            it.bottomMargin = ((if (storage.bottomOmnibar) 124 else 68) * dp).toInt()
            washiBanner.layoutParams = it
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                "potato_alerts",
                "POTATO Browser Notifications",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Downloads and browser alerts from POTATO Browser"
            }
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(ch)
        }
    }

    private fun isNotificationGranted(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else true
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!isNotificationGranted()) {
                notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            } else {
                sendBrowserNotification("POTATO Browser", "Browser notifications are enabled")
                showWashiBanner("Notifications already enabled")
            }
        } else {
            sendBrowserNotification("POTATO Browser", "Browser notifications are enabled")
            showWashiBanner("Notifications enabled")
        }
    }

    private fun isDefaultBrowser(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_BROWSER) == true
        } else {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))
            packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName == packageName
        }
    }

    private fun requestDefaultBrowser() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val rm = getSystemService(RoleManager::class.java)
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_BROWSER) && !rm.isRoleHeld(RoleManager.ROLE_BROWSER)) {
                    defaultBrowserLauncher.launch(rm.createRequestRoleIntent(RoleManager.ROLE_BROWSER))
                    return
                }
            }
            defaultBrowserLauncher.launch(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
        } catch (_: Exception) {
            showWashiBanner("Open Android Settings -> Default Apps -> Browser")
        }
    }

    private fun sendBrowserNotification(title: String, message: String) {
        if (!storage.notificationsEnabled || !isNotificationGranted()) return
        try {
            val tapIntent = Intent(this, MainActivity::class.java)
            val pi = PendingIntent.getActivity(this, 0, tapIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val notif = NotificationCompat.Builder(this, "potato_alerts")
                .setSmallIcon(R.drawable.ic_sparkle)
                .setContentTitle(title)
                .setContentText(message)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build()
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
                .notify((System.currentTimeMillis() % 100000).toInt(), notif)
        } catch (_: Exception) {}
    }

    private fun openSetupPage() {
        SetupController.show(
            ctx = this,
            container = setupOverlay,
            storage = storage,
            isDefaultBrowser = { isDefaultBrowser() },
            isNotificationGranted = { isNotificationGranted() },
            onRequestDefaultBrowser = { requestDefaultBrowser() },
            onRequestNotifications = { requestNotificationPermission() },
            onApplyTheme = { mode -> applyThemeMode(mode) },
            onFinish = {
                setupOverlay.visibility = View.GONE
                applyOmnibarPosition()
                tabs.forEach { it.webView.settings.textZoom = storage.textZoom }
                activeTab()?.let {
                    if (it.url == "about:newtab") loadInActiveTab("about:newtab")
                }
                showWashiBanner("Preferences saved")
            }
        )
    }

    private fun activeTab(): BrowserTab? = tabs.getOrNull(activeIndex)

    private fun showWashiBanner(message: String, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
        hideBannerRunnable?.let { mainHandler.removeCallbacks(it) }
        txtBannerMsg.text = message
        if (!actionLabel.isNullOrBlank() && onAction != null) {
            btnBannerAction.text = actionLabel
            btnBannerAction.visibility = View.VISIBLE
            btnBannerAction.setOnClickListener {
                washiBanner.visibility = View.GONE
                onAction()
            }
        } else {
            btnBannerAction.visibility = View.GONE
            btnBannerAction.setOnClickListener(null)
        }
        washiBanner.visibility = View.VISIBLE
        washiBanner.alpha = 0f
        washiBanner.translationY = 24f
        washiBanner.animate()
            .alpha(1f)
            .translationY(0f)
            .setDuration(180L)
            .setInterpolator(DecelerateInterpolator())
            .start()
        val r = Runnable {
            washiBanner.animate().alpha(0f).translationY(16f).setDuration(140L).withEndAction {
                washiBanner.visibility = View.GONE
            }.start()
        }
        hideBannerRunnable = r
        mainHandler.postDelayed(r, 3200L)
    }

    private fun setupToolbarActions() {
        btnBack.setOnClickListener { activeTab()?.webView?.takeIf { it.canGoBack() }?.goBack() }
        btnForward.setOnClickListener { activeTab()?.webView?.takeIf { it.canGoForward() }?.goForward() }
        btnHome.setOnClickListener { loadInActiveTab("about:newtab") }
        btnTabs.setOnClickListener { openFullTabSwitcher(activeTab()?.isIncognito == true) }
        val openShields = View.OnClickListener {
            val tab = activeTab() ?: return@OnClickListener
            BrowserSheets.showShieldsSheet(this, storage, tab, sessionBlocked) {
                tab.webView.reload()
                updateToolbarUi()
            }
        }
        btnShields.setOnClickListener(openShields)
        ivSecurity.setOnClickListener(openShields)
        btnTess.setOnClickListener {
            val tab = activeTab() ?: return@setOnClickListener
            BrowserSheets.showTessSheet(this, storage, tab, aiExecutor) { msg ->
                showWashiBanner(msg)
            }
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

    private fun captureTabThumbnail(tab: BrowserTab?) {
        if (tab == null || tab.url == "about:newtab") return
        val wv = tab.webView
        if (wv.width <= 0 || wv.height <= 0) return
        try {
            val w = (wv.width / 2).coerceAtLeast(1)
            val h = (wv.height / 2).coerceAtLeast(1)
            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.RGB_565)
            val canvas = Canvas(bmp)
            canvas.scale(0.5f, 0.5f)
            wv.draw(canvas)
            tab.thumbnail = bmp
        } catch (_: Exception) {}
    }

    private fun openFullTabSwitcher(viewingPrivate: Boolean) {
        captureTabThumbnail(activeTab())
        TabGridController.show(
            ctx = this,
            container = tabSwitcherOverlay,
            tabs = tabs,
            activeIndex = activeIndex,
            initialPrivateFilter = viewingPrivate,
            hasRecentlyClosed = recentlyClosedTabs.isNotEmpty(),
            onSelectTab = { idx -> switchToTab(idx) },
            onCloseTab = { idx, wasPrivateView ->
                val closedTitle = tabs.getOrNull(idx)?.title ?: "Tab"
                closeTab(idx)
                openFullTabSwitcher(wasPrivateView)
                showWashiBanner("Closed \"$closedTitle\"", "UNDO") {
                    reopenLastClosedTab()
                }
            },
            onNewTab = { priv -> openNewTab("about:newtab", priv) },
            onCloseAllInGroup = { privGroup ->
                val toRemove = tabs.withIndex().filter { it.value.isIncognito == privGroup }.map { it.index }.sortedDescending()
                toRemove.forEach { idx ->
                    val removed = tabs.removeAt(idx)
                    if (!removed.isIncognito && removed.url != "about:newtab") {
                        recentlyClosedTabs.addFirst(removed.url to removed.isIncognito)
                    }
                    tabUrlsByView.remove(removed.webView)
                    webContainer.removeView(removed.webView)
                    removed.webView.destroy()
                }
                if (tabs.isEmpty()) {
                    tabSwitcherOverlay.visibility = View.GONE
                    openNewTab("about:newtab", isIncognito = false)
                } else {
                    activeIndex = activeIndex.coerceIn(0, tabs.lastIndex)
                    switchToTab(activeIndex)
                    openFullTabSwitcher(privGroup)
                }
                showWashiBanner(if (privGroup) "Private tabs closed" else "Tabs closed")
            },
            onReopenClosed = { reopenLastClosedTab() },
            onDismiss = { tabSwitcherOverlay.visibility = View.GONE }
        )
    }

    private fun reopenLastClosedTab() {
        val last = recentlyClosedTabs.removeFirstOrNull() ?: return
        tabSwitcherOverlay.visibility = View.GONE
        openNewTab(last.first, last.second)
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
                    showWashiBanner("Copied: ${instant.copyValue}")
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
                showWashiBanner("Copied: $v")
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
                list.add(SuggestionItem(R.drawable.ic_sparkle, it.label, "Tap to copy result", "COPY:${it.copyValue}"))
            }
            list.add(SuggestionItem(R.drawable.ic_find, "Search \"$q\"", "Using ${storage.searchEngine.replaceFirstChar { ch -> ch.uppercase() }}", q))
        }

        storage.getSearchCache()
            .filter { lower.isEmpty() || it.query.lowercase().contains(lower) }
            .take(5)
            .forEach {
                list.add(SuggestionItem(R.drawable.ic_history, it.query, "Recent · ${it.count}x", it.query, removableQuery = it.query))
            }

        storage.getBookmarks()
            .filter { lower.isEmpty() || it.title.lowercase().contains(lower) || it.url.lowercase().contains(lower) }
            .take(3)
            .forEach {
                list.add(SuggestionItem(R.drawable.ic_bookmark_filled, it.title, PotatoShields.extractDomain(it.url), it.url))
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
                view.findViewById<ImageView>(R.id.iv_sugg_icon).setImageResource(item.iconRes)
                view.findViewById<TextView>(R.id.txt_sugg_title).text = item.title
                view.findViewById<TextView>(R.id.txt_sugg_sub).text = item.subtitle
                val rm = view.findViewById<ImageButton>(R.id.btn_sugg_remove)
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

    private fun buildOfflineErrorHtml(failedUrl: String, reason: String): String {
        val safeUrl = TextUtils.htmlEncode(failedUrl)
        val safeReason = TextUtils.htmlEncode(reason)
        return """
            <!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>
              body{margin:0;min-height:80vh;padding:28px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;font-family:-apple-system,sans-serif;background:#F5EFE4;color:#181310;}
              @media(prefers-color-scheme:dark){body{background:#12100E;color:#FAF4EC;}}
              h2{font-family:Georgia,serif;margin:0 0 8px;font-size:22px;}
              p{opacity:0.65;font-size:13px;max-width:320px;word-break:break-word;margin:0 0 22px;}
              button{background:#E04819;color:#fff;border:none;border-radius:999px;padding:11px 22px;font-size:13.5px;font-weight:700;}
            </style></head><body>
              <h2>Unable to reach page</h2>
              <p>$safeUrl<br>$safeReason</p>
              <button onclick="PotatoMobile.reloadCurrent()">Try Again</button>
            </body></html>
        """.trimIndent()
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
            textZoom = storage.textZoom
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

        // Long-press Link Context Sheet (Mobile Chrome/Edge behavior)
        wv.setOnLongClickListener {
            val hit = wv.hitTestResult
            val extra = hit.extra
            if (!extra.isNullOrBlank() && (extra.startsWith("http://") || extra.startsWith("https://")) &&
                (hit.type == WebView.HitTestResult.SRC_ANCHOR_TYPE || hit.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE)
            ) {
                BrowserSheets.showLinkContextSheet(
                    ctx = this,
                    url = extra,
                    onNewTab = { priv -> openNewTab(extra, priv) },
                    onCopy = {
                        copyToClipboard(extra)
                        showWashiBanner("Link copied")
                    },
                    onShare = {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, extra)
                        }
                        startActivity(Intent.createChooser(send, "Share link"))
                    }
                )
                true
            } else false
        }

        wv.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            try {
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
                val req = DownloadManager.Request(Uri.parse(url))
                    .setMimeType(mimetype)
                    .addRequestHeader("User-Agent", userAgent)
                    .setDescription("Downloading via POTATO Browser")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
                showWashiBanner("Downloading $fileName")
                sendBrowserNotification("Downloading", fileName)
            } catch (e: Exception) {
                showWashiBanner("Download failed: ${e.message}")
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
                swipeRefresh.isRefreshing = false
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
                captureTabThumbnail(t)
            }

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                if (request?.isForMainFrame == true) {
                    swipeRefresh.isRefreshing = false
                    val failedUrl = request.url?.toString().orEmpty()
                    val desc = error?.description?.toString().orEmpty()
                    wv.loadDataWithBaseURL(
                        "https://potato.internal/error",
                        buildOfflineErrorHtml(failedUrl, desc),
                        "text/html",
                        "utf-8",
                        null
                    )
                }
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

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                return try {
                    val mimes = fileChooserParams?.acceptTypes?.filter { it.isNotBlank() }?.toTypedArray()
                    fileChooserLauncher.launch(if (mimes.isNullOrEmpty()) arrayOf("*/*") else mimes)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (origin == null || callback == null) return
                val host = PotatoShields.extractDomain(origin)
                showWashiBanner("${host.ifBlank { origin }} wants location", "ALLOW") {
                    callback.invoke(origin, true, false)
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val host = PotatoShields.extractDomain(request.origin?.toString())
                runOnUiThread {
                    showWashiBanner("${host.ifBlank { "Site" }} requested media permission", "ALLOW") {
                        request.grant(request.resources)
                    }
                }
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
            fun reloadCurrent() {
                runOnUiThread {
                    val cur = activeTab() ?: return@runOnUiThread
                    if (cur.url.startsWith("http")) cur.webView.loadUrl(cur.url) else loadInActiveTab("about:newtab")
                }
            }
        }, "PotatoMobile")

        return wv
    }

    private fun openNewTab(rawUrl: String, isIncognito: Boolean) {
        captureTabThumbnail(activeTab())
        val wv = createConfiguredWebView(isIncognito)
        val tab = BrowserTab(System.currentTimeMillis() + tabs.size, wv, isIncognito)
        tabs.add(tab)
        switchToTab(tabs.lastIndex)
        loadInActiveTab(rawUrl)
    }

    private fun switchToTab(index: Int) {
        if (index !in tabs.indices) return
        if (activeIndex in tabs.indices && activeIndex != index) {
            captureTabThumbnail(tabs[activeIndex])
        }
        activeIndex = index
        webContainer.removeAllViews()
        val tab = tabs[index]
        webContainer.addView(tab.webView)
        swipeRefresh.isRefreshing = false
        updateToolbarUi()
    }

    private fun closeTab(index: Int) {
        if (index !in tabs.indices) return
        val removed = tabs.removeAt(index)
        if (!removed.isIncognito && removed.url != "about:newtab") {
            recentlyClosedTabs.addFirst(removed.url to removed.isIncognito)
            while (recentlyClosedTabs.size > 15) recentlyClosedTabs.removeLast()
        }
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
            tab.thumbnail = null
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
        txtTabCount.text = if (tab.isIncognito) "P" else "${tabs.size}"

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
        txtTabCount.background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = 6f * resources.displayMetrics.density
            setColor(Color.TRANSPARENT)
            setStroke((1.8f * resources.displayMetrics.density).toInt(), ink)
        }

        findViewById<LinearLayout>(R.id.omnibar_pill).background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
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
            "forward" to { tab.webView.takeIf { it.canGoForward() }?.goForward(); Unit },
            "reload" to { tab.webView.reload() },
            "bookmark" to {
                val added = storage.toggleBookmark(tab.title, tab.url)
                showWashiBanner(if (added) "Bookmark saved" else "Bookmark removed")
            },
            "newtab" to { openNewTab("about:newtab", false) },
            "private" to { openNewTab("about:newtab", true) },
            "reopen" to { reopenLastClosedTab() },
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
            "library" to {
                BrowserSheets.showLibrarySheet(this, storage, { showWashiBanner(it) }) { loadInActiveTab(it) }
            },
            "setup" to { openSetupPage() },
            "share" to {
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, tab.url)
                }
                startActivity(Intent.createChooser(send, "Share link"))
            },
            "settings" to {
                BrowserSheets.showSettingsSheet(this, storage, { showWashiBanner(it) }) {
                    if (tab.url == "about:newtab") loadInActiveTab("about:newtab")
                }
            }
        )
        BrowserSheets.showMenuSheet(
            ctx = this,
            storage = storage,
            tab = tab,
            hasRecentlyClosed = recentlyClosedTabs.isNotEmpty(),
            onZoomChange = { zoom -> tabs.forEach { it.webView.settings.textZoom = zoom } },
            actions = actions
        )
    }

    private fun copyToClipboard(text: String) {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("POTATO", text))
    }
}
