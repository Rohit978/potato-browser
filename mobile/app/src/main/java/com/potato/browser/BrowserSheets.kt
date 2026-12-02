package com.potato.browser

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import com.potato.browser.WashiUi.color
import com.potato.browser.WashiUi.dp

object BrowserSheets {

    fun showShieldsSheet(
        ctx: Context,
        storage: BrowserStorage,
        tab: BrowserTab,
        sessionBlocked: Int,
        onReload: () -> Unit
    ) {
        val (dlg, root) = WashiUi.createSheet(ctx)
        val domain = PotatoShields.extractDomain(tab.url).ifBlank { "internal" }
        val allowlisted = domain in storage.getAllowlistedDomains()
        val shieldsUp = storage.shieldsEnabled && !allowlisted
        val shieldCol = color(ctx, R.color.washi_shield)
        val accentCol = color(ctx, R.color.washi_accent)

        val hero = WashiUi.card(
            ctx,
            fill = if (shieldsUp) color(ctx, R.color.washi_shield_soft) else color(ctx, R.color.washi_accent_soft),
            strokeColor = 0,
            radiusDp = 18,
            strokeDp = 0f,
            clickable = false
        ).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 12.dp(ctx)
            }
        }
        val heroRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(14.dp(ctx), 14.dp(ctx), 14.dp(ctx), 14.dp(ctx))
            addView(WashiUi.iconBadge(ctx, R.drawable.ic_shield, 40, 20, color(ctx, R.color.washi_surface), if (shieldsUp) shieldCol else accentCol, 13).apply {
                (layoutParams as LinearLayout.LayoutParams).marginEnd = 12.dp(ctx)
            })
            addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                addView(TextView(ctx).apply {
                    text = if (shieldsUp) "Shields Active" else "Shields Paused"
                    textSize = 17f
                    typeface = Typeface.SERIF
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(if (shieldsUp) shieldCol else accentCol)
                })
                addView(TextView(ctx).apply {
                    text = if (tab.url.startsWith("https://")) "Encrypted HTTPS · $domain" else "Site: $domain"
                    textSize = 12f
                    setTextColor(color(ctx, R.color.washi_muted))
                })
            })
        }
        hero.addView(heroRow)
        root.addView(hero)

        val stats = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 6.dp(ctx)
            }
            addView(WashiUi.statCard(ctx, "${tab.pageBlockedCount}", "This Page", shieldCol))
            addView(WashiUi.statCard(ctx, "$sessionBlocked", "Session", accentCol))
            addView(WashiUi.statCard(ctx, "${storage.totalBlocked}", "All-Time", color(ctx, R.color.washi_ink)).apply {
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }
        root.addView(stats)

        if (domain != "internal") {
            root.addView(WashiUi.animatedSwitchCard(ctx, "Shields on $domain", "Block ads, trackers & popunders here", !allowlisted, shieldCol) {
                storage.toggleAllowlist(domain)
                dlg.dismiss()
                onReload()
            })
        }
        root.addView(WashiUi.animatedSwitchCard(ctx, "Global Ad & YouTube Blocker", "Network rules, cosmetic hiding & skipper", storage.shieldsEnabled, shieldCol) { enabled ->
            storage.shieldsEnabled = enabled
            dlg.dismiss()
            onReload()
        })
        root.addView(WashiUi.animatedSwitchCard(ctx, "HTTPS-Only Mode", "Upgrade insecure http:// connections", storage.httpsOnly) { enabled ->
            storage.httpsOnly = enabled
        })

        if (tab.perSiteBlocks.isNotEmpty()) {
            root.addView(WashiUi.sectionLabel(ctx, "BLOCKED ON THIS PAGE"))
            tab.perSiteBlocks.entries.sortedByDescending { it.value }.take(6).forEach { (host, count) ->
                root.addView(TextView(ctx).apply {
                    text = "• $host ($count)"
                    textSize = 12.5f
                    setTextColor(color(ctx, R.color.washi_ink))
                    setPadding(6.dp(ctx), 3.dp(ctx), 6.dp(ctx), 3.dp(ctx))
                })
            }
        }
        dlg.show()
    }

    fun showTessSheet(
        ctx: Context,
        storage: BrowserStorage,
        tab: BrowserTab,
        aiExecutor: java.util.concurrent.ExecutorService,
        onNotice: (String) -> Unit
    ) {
        val (dlg, root) = WashiUi.createSheet(ctx)
        val accent = color(ctx, R.color.washi_accent)
        val ink = color(ctx, R.color.washi_ink)

        val topRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(2.dp(ctx), 0, 2.dp(ctx), 10.dp(ctx))
            addView(WashiUi.iconBadge(ctx, R.drawable.ic_sparkle, 30, 15, color(ctx, R.color.washi_accent_soft), accent, 9).apply {
                (layoutParams as LinearLayout.LayoutParams).marginEnd = 10.dp(ctx)
            })
            addView(TextView(ctx).apply {
                text = "TESS Assistant"
                textSize = 18.5f
                typeface = Typeface.SERIF
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(ink)
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }

        val modelPanel = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = WashiUi.roundedBg(ctx, color(ctx, R.color.washi_bg), 14, color(ctx, R.color.washi_border), 1f)
            setPadding(10.dp(ctx), 8.dp(ctx), 10.dp(ctx), 8.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 8.dp(ctx)
            }
        }

        val modelChip = TextView(ctx).apply {
            text = "${storage.selectedGroqModel.substringAfterLast("/")} ▾"
            textSize = 11.5f
            setTypeface(null, Typeface.BOLD)
            setTextColor(accent)
            background = WashiUi.roundedBg(ctx, color(ctx, R.color.washi_accent_soft), 14)
            setPadding(10.dp(ctx), 6.dp(ctx), 10.dp(ctx), 6.dp(ctx))
            setOnClickListener {
                modelPanel.visibility = if (modelPanel.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            }
        }
        topRow.addView(modelChip)
        root.addView(topRow)

        listOf("openai/gpt-oss-120b", "llama-3.3-70b-versatile", "qwen/qwen3-32b", "llama-3.1-8b-instant").forEach { m ->
            modelPanel.addView(TextView(ctx).apply {
                text = m
                textSize = 12.5f
                setTypeface(null, if (storage.selectedGroqModel == m) Typeface.BOLD else Typeface.NORMAL)
                setTextColor(if (storage.selectedGroqModel == m) accent else ink)
                setPadding(6.dp(ctx), 7.dp(ctx), 6.dp(ctx), 7.dp(ctx))
                setOnClickListener {
                    storage.selectedGroqModel = m
                    modelChip.text = "${m.substringAfterLast("/")} ▾"
                    modelPanel.visibility = View.GONE
                }
            })
        }
        root.addView(modelPanel)

        val chatScroll = ScrollView(ctx).apply {
            isNestedScrollingEnabled = true
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 240.dp(ctx)).apply {
                bottomMargin = 10.dp(ctx)
            }
            background = WashiUi.roundedBg(ctx, color(ctx, R.color.washi_bg), 18, color(ctx, R.color.washi_border), 1f)
            setPadding(12.dp(ctx), 12.dp(ctx), 12.dp(ctx), 12.dp(ctx))
        }
        val chatCol = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
        chatScroll.addView(chatCol)
        root.addView(chatScroll)

        fun appendBubble(text: String, isUser: Boolean): TextView {
            val tv = TextView(ctx).apply {
                this.text = text
                textSize = 13.5f
                setTextIsSelectable(true)
                setTextColor(if (isUser) Color.WHITE else ink)
                background = WashiUi.roundedBg(ctx, if (isUser) accent else color(ctx, R.color.washi_surface_alt), 16)
                setPadding(12.dp(ctx), 9.dp(ctx), 12.dp(ctx), 9.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    gravity = if (isUser) Gravity.END else Gravity.START
                    bottomMargin = 8.dp(ctx)
                }
            }
            chatCol.addView(tv)
            chatScroll.post { chatScroll.fullScroll(View.FOCUS_DOWN) }
            return tv
        }

        val keyCount = storage.getGroqKeys().size
        appendBubble(
            if (keyCount == 0) "No Groq keys saved yet. Open Menu -> Settings to add your gsk_ key(s)."
            else "Ready with $keyCount Groq key(s). Ask about this page or summarize below.",
            isUser = false
        )

        fun sendQuestion(question: String) {
            if (question.isBlank()) return
            appendBubble(question, isUser = true)
            val reply = appendBubble("Thinking…", isUser = false)
            tab.webView.evaluateJavascript("(document.body ? document.body.innerText : '').slice(0, 9000)") { rawJson ->
                val pageText = try {
                    if (rawJson.isNullOrBlank() || rawJson == "null") "" else org.json.JSONTokener(rawJson).nextValue().toString()
                } catch (_: Exception) { "" }
                val fullPrompt = "PAGE TITLE: ${tab.title}\nPAGE URL: ${tab.url}\n\nPAGE CONTENT:\n$pageText\n\nUSER QUESTION: $question"
                aiExecutor.execute {
                    val res = TessAiClient.askGroq(
                        storage.getGroqKeys(),
                        storage.selectedGroqModel,
                        "You are TESS, a crisp, helpful mobile browser AI assistant.",
                        fullPrompt
                    )
                    (ctx as? MainActivity)?.runOnUiThread {
                        reply.text = res.getOrElse { "Error: ${it.message}" }
                        chatScroll.post { chatScroll.fullScroll(View.FOCUS_DOWN) }
                    }
                }
            }
        }

        val chipScroll = HorizontalScrollView(ctx).apply {
            isHorizontalScrollBarEnabled = false
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 10.dp(ctx)
            }
        }
        val chipRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        listOf(
            "Summarize Page" to "Summarize this webpage clearly in 4 crisp bullet points.",
            "Key Takeaways" to "Extract the 5 most important takeaways from this page.",
            "Explain Simply" to "Explain what this page is about in simple everyday language.",
            "Copy Last" to "__COPY__"
        ).forEach { (label, prompt) ->
            chipRow.addView(WashiUi.pillButton(ctx, label, color(ctx, R.color.washi_surface_alt), ink) {
                if (prompt == "__COPY__") {
                    val last = (chatCol.getChildAt(chatCol.childCount - 1) as? TextView)?.text?.toString().orEmpty()
                    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("TESS", last))
                    onNotice("Copied reply")
                } else sendQuestion(prompt)
            }.apply {
                textSize = 12f
                setPadding(12.dp(ctx), 7.dp(ctx), 12.dp(ctx), 7.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = 8.dp(ctx)
                }
            })
        }
        chipScroll.addView(chipRow)
        root.addView(chipScroll)

        val composer = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = WashiUi.roundedBg(ctx, color(ctx, R.color.washi_surface_alt), 20, color(ctx, R.color.washi_border), 1f)
            setPadding(14.dp(ctx), 6.dp(ctx), 6.dp(ctx), 6.dp(ctx))
        }
        val input = EditText(ctx).apply {
            hint = "Ask about this page..."
            background = null
            textSize = 14f
            setTextColor(ink)
            setHintTextColor(color(ctx, R.color.washi_muted))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val sendBtn = WashiUi.pillButton(ctx, "Send", accent, Color.WHITE) {
            val q = input.text.toString().trim()
            if (q.isNotEmpty()) { input.setText(""); sendQuestion(q) }
        }
        composer.addView(input)
        composer.addView(sendBtn)
        root.addView(composer)
        dlg.show()
    }

    /** Long-Press Link Context Sheet (Mobile Chrome & Edge style). */
    fun showLinkContextSheet(
        ctx: Context,
        url: String,
        onNewTab: (Boolean) -> Unit,
        onCopy: () -> Unit,
        onShare: () -> Unit
    ) {
        val (dlg, root) = WashiUi.createSheet(ctx)
        root.addView(WashiUi.sheetHeader(ctx, PotatoShields.extractDomain(url).ifBlank { "Link Actions" }, url.take(72)))

        val items = listOf(
            Triple(R.drawable.ic_plus, "Open in New Tab", { onNewTab(false) }),
            Triple(R.drawable.ic_incognito, "Open in Private Tab", { onNewTab(true) }),
            Triple(R.drawable.ic_check, "Copy Link Address", onCopy),
            Triple(R.drawable.ic_share, "Share Link", onShare)
        )
        items.forEach { (iconRes, title, act) ->
            val mCard = WashiUi.card(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 6.dp(ctx)
                }
                setOnClickListener { dlg.dismiss(); act() }
            }
            val row = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
                addView(WashiUi.iconView(ctx, iconRes, 18, color(ctx, R.color.washi_ink)).apply {
                    (layoutParams as LinearLayout.LayoutParams).marginEnd = 14.dp(ctx)
                })
                addView(TextView(ctx).apply {
                    text = title
                    textSize = 14f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(color(ctx, R.color.washi_ink))
                })
            }
            mCard.addView(row)
            root.addView(mCard)
        }
        dlg.show()
    }

    /** Mobile Chrome + Edge inspired Washi Paper Menu Sheet (Vector Icons only). */
    fun showMenuSheet(
        ctx: Context,
        storage: BrowserStorage,
        tab: BrowserTab,
        hasRecentlyClosed: Boolean,
        onZoomChange: (Int) -> Unit,
        actions: Map<String, () -> Unit>
    ) {
        val (dlg, root) = WashiUi.createSheet(ctx)
        val ink = color(ctx, R.color.washi_ink)
        val accent = color(ctx, R.color.washi_accent)
        val isBookmarked = storage.getBookmarks().any { it.url == tab.url }

        // Top 5 Quick Action Tiles
        val topStrip = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 10.dp(ctx)
            }
        }
        val quickItems = listOf(
            Triple(R.drawable.ic_forward, "Forward", "forward"),
            Triple(if (isBookmarked) R.drawable.ic_bookmark_filled else R.drawable.ic_bookmark, if (isBookmarked) "Saved" else "Bookmark", "bookmark"),
            Triple(R.drawable.ic_refresh, "Reload", "reload"),
            Triple(R.drawable.ic_desktop, if (storage.desktopMode) "Mobile" else "Desktop", "desktop"),
            Triple(R.drawable.ic_share, "Share", "share")
        )
        quickItems.forEachIndexed { idx, (iconRes, lbl, key) ->
            val enabled = if (key == "forward") tab.webView.canGoForward() else true
            val cell = WashiUi.card(ctx, clickable = enabled).apply {
                alpha = if (enabled) 1f else 0.35f
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (idx < quickItems.lastIndex) marginEnd = 6.dp(ctx)
                }
                if (enabled) setOnClickListener { dlg.dismiss(); actions[key]?.invoke() }
            }
            val activeTint = if (key == "bookmark" && isBookmarked || key == "desktop" && storage.desktopMode) accent else ink
            cell.addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(4.dp(ctx), 11.dp(ctx), 4.dp(ctx), 9.dp(ctx))
                addView(WashiUi.iconView(ctx, iconRes, 19, activeTint))
                addView(TextView(ctx).apply {
                    text = lbl
                    textSize = 10.5f
                    setTypeface(null, Typeface.BOLD)
                    maxLines = 1
                    setTextColor(ink)
                    setPadding(0, 5.dp(ctx), 0, 0)
                })
            })
            topStrip.addView(cell)
        }
        root.addView(topStrip)

        // Chrome Text Zoom Stepper Card
        val zoomCard = WashiUi.card(ctx, clickable = false).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 10.dp(ctx)
            }
        }
        val zoomRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(14.dp(ctx), 9.dp(ctx), 10.dp(ctx), 9.dp(ctx))
            addView(WashiUi.iconView(ctx, R.drawable.ic_tune, 18, ink).apply {
                (layoutParams as LinearLayout.LayoutParams).marginEnd = 12.dp(ctx)
            })
            addView(TextView(ctx).apply {
                text = "Page Text Size"
                textSize = 13.5f
                setTypeface(null, Typeface.BOLD)
                setTextColor(ink)
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }
        val zoomPct = TextView(ctx).apply {
            text = "${storage.textZoom}%"
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(accent)
            setPadding(10.dp(ctx), 0, 10.dp(ctx), 0)
        }
        fun zoomBtn(lbl: String, delta: Int) = WashiUi.card(ctx, color(ctx, R.color.washi_surface), radiusDp = 10).apply {
            layoutParams = LinearLayout.LayoutParams(34.dp(ctx), 30.dp(ctx))
            addView(TextView(ctx).apply {
                layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                text = lbl
                textSize = 15f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                setTextColor(ink)
            })
            setOnClickListener {
                val next = (storage.textZoom + delta).coerceIn(75, 160)
                storage.textZoom = next
                zoomPct.text = "$next%"
                onZoomChange(next)
            }
        }
        zoomRow.addView(zoomBtn("−", -10))
        zoomRow.addView(zoomPct)
        zoomRow.addView(zoomBtn("+", 10))
        zoomCard.addView(zoomRow)
        root.addView(zoomCard)

        val menuRows = mutableListOf(
            Triple(R.drawable.ic_plus, "New Tab", "newtab"),
            Triple(R.drawable.ic_incognito, "New Private Tab", "private")
        )
        if (hasRecentlyClosed) {
            menuRows.add(Triple(R.drawable.ic_history, "Reopen Closed Tab", "reopen"))
        }
        menuRows.addAll(listOf(
            Triple(R.drawable.ic_reader, "Reader Mode", "reader"),
            Triple(R.drawable.ic_find, "Find in Page", "find"),
            Triple(R.drawable.ic_bookmark, "Bookmarks & History", "library"),
            Triple(R.drawable.ic_sparkle, "Setup & Personalize", "setup"),
            Triple(R.drawable.ic_settings, "Settings & Groq Keys", "settings")
        ))

        menuRows.forEach { (iconRes, title, key) ->
            val mCard = WashiUi.card(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 6.dp(ctx)
                }
                setOnClickListener { dlg.dismiss(); actions[key]?.invoke() }
            }
            val row = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(14.dp(ctx), 11.dp(ctx), 14.dp(ctx), 11.dp(ctx))
                addView(WashiUi.iconView(ctx, iconRes, 18, ink).apply {
                    (layoutParams as LinearLayout.LayoutParams).marginEnd = 14.dp(ctx)
                })
                addView(TextView(ctx).apply {
                    text = title
                    textSize = 14f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(ink)
                })
            }
            mCard.addView(row)
            root.addView(mCard)
        }
        dlg.show()
    }

    fun showLibrarySheet(ctx: Context, storage: BrowserStorage, onNotice: (String) -> Unit, onOpenUrl: (String) -> Unit) {
        val (dlg, root) = WashiUi.createSheet(ctx)
        root.addView(WashiUi.sheetHeader(ctx, "Library", "Bookmarks, History & Cached Searches"))

        val listCol = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
        var activeTab = 0

        lateinit var renderList: () -> Unit
        val tabBtns = mutableListOf<TextView>()

        val seg = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 12.dp(ctx)
            }
        }
        listOf("Bookmarks", "History", "Searches").forEachIndexed { idx, label ->
            val btn = WashiUi.pillButton(ctx, label, color(ctx, R.color.washi_surface_alt), color(ctx, R.color.washi_ink)) {
                activeTab = idx
                renderList()
            }.apply {
                textSize = 12.5f
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (idx < 2) marginEnd = 6.dp(ctx)
                }
            }
            tabBtns.add(btn)
            seg.addView(btn)
        }
        root.addView(seg)
        root.addView(listCol)

        renderList = {
            tabBtns.forEachIndexed { idx, b ->
                val active = idx == activeTab
                b.background = WashiUi.roundedBg(ctx, if (active) color(ctx, R.color.washi_accent) else color(ctx, R.color.washi_surface_alt), 14)
                b.setTextColor(if (active) Color.WHITE else color(ctx, R.color.washi_ink))
            }
            listCol.removeAllViews()
            when (activeTab) {
                0 -> {
                    val bms = storage.getBookmarks()
                    if (bms.isEmpty()) listCol.addView(emptyMsg(ctx, "No bookmarks saved yet."))
                    bms.take(25).forEach { bm ->
                        listCol.addView(libRow(ctx, bm.title, bm.url, { dlg.dismiss(); onOpenUrl(bm.url) }, {
                            storage.toggleBookmark(bm.title, bm.url); renderList()
                        }))
                    }
                }
                1 -> {
                    val hist = storage.getHistory()
                    if (hist.isEmpty()) listCol.addView(emptyMsg(ctx, "History is empty."))
                    hist.take(30).forEach { h ->
                        listCol.addView(libRow(ctx, h.title, h.url, { dlg.dismiss(); onOpenUrl(h.url) }, null))
                    }
                }
                else -> {
                    val sc = storage.getSearchCache()
                    if (sc.isEmpty()) listCol.addView(emptyMsg(ctx, "No cached searches yet."))
                    sc.take(30).forEach { s ->
                        listCol.addView(libRow(ctx, s.query, "Searched ${s.count}x", { dlg.dismiss(); onOpenUrl(s.query) }, {
                            storage.deleteSearch(s.query); renderList()
                        }))
                    }
                }
            }
        }
        renderList()

        root.addView(WashiUi.pillButton(ctx, "Clear History & Search Cache", color(ctx, R.color.washi_accent_soft), color(ctx, R.color.washi_accent)) {
            storage.clearHistory()
            onNotice("History & Search Cache cleared")
            renderList()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 10.dp(ctx)
            }
        })
        dlg.show()
    }

    private fun emptyMsg(ctx: Context, msg: String): TextView = TextView(ctx).apply {
        text = msg
        textSize = 13f
        setTextColor(color(ctx, R.color.washi_muted))
        setPadding(4.dp(ctx), 12.dp(ctx), 4.dp(ctx), 12.dp(ctx))
    }

    private fun libRow(ctx: Context, title: String, sub: String, onOpen: () -> Unit, onDelete: (() -> Unit)?): View {
        val mCard = WashiUi.card(ctx).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 6.dp(ctx)
            }
            setOnClickListener { onOpen() }
        }
        val row = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(12.dp(ctx), 10.dp(ctx), 8.dp(ctx), 10.dp(ctx))
            addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                addView(TextView(ctx).apply {
                    text = title
                    textSize = 13.5f
                    setTypeface(null, Typeface.BOLD)
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(color(ctx, R.color.washi_ink))
                })
                addView(TextView(ctx).apply {
                    text = sub
                    textSize = 11.5f
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(color(ctx, R.color.washi_muted))
                })
            })
            if (onDelete != null) {
                addView(ImageButton(ctx).apply {
                    setImageResource(R.drawable.ic_close)
                    imageTintList = android.content.res.ColorStateList.valueOf(color(ctx, R.color.washi_muted))
                    setBackgroundResource(WashiUi.selectableRippleId(ctx))
                    setPadding(6.dp(ctx), 6.dp(ctx), 6.dp(ctx), 6.dp(ctx))
                    scaleType = ImageView.ScaleType.CENTER_INSIDE
                    layoutParams = LinearLayout.LayoutParams(30.dp(ctx), 30.dp(ctx))
                    setOnClickListener { onDelete() }
                })
            }
        }
        mCard.addView(row)
        return mCard
    }

    fun showSettingsSheet(ctx: Context, storage: BrowserStorage, onNotice: (String) -> Unit, onChanged: () -> Unit) {
        val (dlg, root) = WashiUi.createSheet(ctx)
        root.addView(WashiUi.sheetHeader(ctx, "Settings", "Search engine, privacy & Groq key vault"))
        root.addView(WashiUi.sectionLabel(ctx, "DEFAULT SEARCH ENGINE"))

        val engRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 6.dp(ctx)
            }
        }
        val engMap = listOf("google" to "Google", "brave" to "Brave", "duckduckgo" to "DuckDuckGo")
        val engBtns = mutableListOf<Pair<String, TextView>>()
        fun styleEng() {
            engBtns.forEach { (id, b) ->
                val act = storage.searchEngine == id
                b.background = WashiUi.roundedBg(ctx, if (act) color(ctx, R.color.washi_accent) else color(ctx, R.color.washi_surface_alt), 14)
                b.setTextColor(if (act) Color.WHITE else color(ctx, R.color.washi_ink))
            }
        }
        engMap.forEachIndexed { idx, (id, lbl) ->
            val b = WashiUi.pillButton(ctx, lbl, color(ctx, R.color.washi_surface_alt), color(ctx, R.color.washi_ink)) {
                storage.searchEngine = id
                styleEng()
                onChanged()
            }.apply {
                textSize = 12.5f
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (idx < 2) marginEnd = 6.dp(ctx)
                }
            }
            engBtns.add(id to b)
            engRow.addView(b)
        }
        styleEng()
        root.addView(engRow)

        root.addView(WashiUi.animatedSwitchCard(ctx, "HTTPS-Only Mode", "Upgrade insecure connections automatically", storage.httpsOnly) {
            storage.httpsOnly = it; onChanged()
        })
        root.addView(WashiUi.animatedSwitchCard(ctx, "Desktop Site Mode", "Request desktop layout globally", storage.desktopMode) {
            storage.desktopMode = it; onChanged()
        })
        root.addView(WashiUi.animatedSwitchCard(ctx, "Browser Notifications", "Download & alert notifications", storage.notificationsEnabled) {
            storage.notificationsEnabled = it
        })

        root.addView(WashiUi.sectionLabel(ctx, "GROQ MODEL & MULTI-KEY VAULT"))
        val modelInput = EditText(ctx).apply {
            setText(storage.selectedGroqModel)
            hint = "Groq Model ID"
            textSize = 13.5f
            background = WashiUi.roundedBg(ctx, color(ctx, R.color.washi_surface_alt), 14, color(ctx, R.color.washi_border), 1f)
            setTextColor(color(ctx, R.color.washi_ink))
            setPadding(14.dp(ctx), 11.dp(ctx), 14.dp(ctx), 11.dp(ctx))
        }
        val keyInput = EditText(ctx).apply {
            hint = "Paste gsk_... key(s) comma-separated"
            textSize = 13.5f
            background = WashiUi.roundedBg(ctx, color(ctx, R.color.washi_surface_alt), 14, color(ctx, R.color.washi_border), 1f)
            setTextColor(color(ctx, R.color.washi_ink))
            setHintTextColor(color(ctx, R.color.washi_muted))
            setPadding(14.dp(ctx), 11.dp(ctx), 14.dp(ctx), 11.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 8.dp(ctx)
            }
        }
        val keysBox = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 8.dp(ctx)
            }
        }
        fun renderKeys() {
            keysBox.removeAllViews()
            storage.getGroqKeys().forEachIndexed { idx, k ->
                val masked = if (k.length > 10) "${k.take(6)}••••${k.takeLast(4)}" else "Key #${idx + 1}"
                keysBox.addView(libRow(ctx, "Key #${idx + 1} · $masked", "Rotated automatically on 429/401", {}, {
                    storage.removeGroqKey(k); renderKeys()
                }))
            }
        }
        renderKeys()

        root.addView(modelInput)
        root.addView(keyInput)
        root.addView(keysBox)

        root.addView(WashiUi.pillButton(ctx, "Save Settings", color(ctx, R.color.washi_accent), Color.WHITE) {
            val rawKeys = keyInput.text.toString().trim()
            if (rawKeys.isNotEmpty()) storage.addGroqKeys(rawKeys)
            val m = modelInput.text.toString().trim()
            if (m.isNotEmpty()) storage.selectedGroqModel = m
            onNotice("Saved (${storage.getGroqKeys().size} Groq keys)")
            dlg.dismiss()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 10.dp(ctx)
            }
        })
        dlg.show()
    }
}
