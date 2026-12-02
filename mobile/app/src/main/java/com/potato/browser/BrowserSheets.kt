package com.potato.browser

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.core.content.ContextCompat
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import org.json.JSONTokener
import java.util.concurrent.ExecutorService

object BrowserSheets {

    private fun Int.dp(ctx: Context): Int = (this * ctx.resources.displayMetrics.density).toInt()

    private fun c(ctx: Context, res: Int): Int = ContextCompat.getColor(ctx, res)

    private fun roundedBg(fill: Int, radiusDp: Int, strokeColor: Int = 0, strokeDp: Int = 0, ctx: Context): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusDp.dp(ctx).toFloat()
            setColor(fill)
            if (strokeColor != 0 && strokeDp > 0) setStroke(strokeDp.dp(ctx), strokeColor)
        }

    private fun createSheet(ctx: Context): Pair<BottomSheetDialog, LinearLayout> {
        val dlg = BottomSheetDialog(ctx, R.style.Theme_PotatoBottomSheet)
        val scroll = ScrollView(ctx).apply { isFillViewport = true }
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18.dp(ctx), 10.dp(ctx), 18.dp(ctx), 24.dp(ctx))
            background = roundedBg(c(ctx, R.color.washi_surface), 24, ctx = ctx).apply {
                cornerRadii = floatArrayOf(24.dp(ctx).toFloat(), 24.dp(ctx).toFloat(), 24.dp(ctx).toFloat(), 24.dp(ctx).toFloat(), 0f, 0f, 0f, 0f)
            }
        }
        val handle = View(ctx).apply {
            layoutParams = LinearLayout.LayoutParams(38.dp(ctx), 4.dp(ctx)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                bottomMargin = 14.dp(ctx)
            }
            background = roundedBg(c(ctx, R.color.washi_border), 4, ctx = ctx)
        }
        root.addView(handle)
        scroll.addView(root)
        dlg.setContentView(scroll)
        dlg.setOnShowListener {
            dlg.behavior.state = BottomSheetBehavior.STATE_EXPANDED
            dlg.behavior.skipCollapsed = true
        }
        return dlg to root
    }

    private fun headerRow(ctx: Context, title: String, subtitle: String? = null): LinearLayout {
        return LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(2.dp(ctx), 0, 2.dp(ctx), 12.dp(ctx))
            addView(TextView(ctx).apply {
                text = title
                textSize = 19f
                typeface = Typeface.SERIF
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(c(ctx, R.color.washi_ink))
            })
            if (!subtitle.isNullOrBlank()) {
                addView(TextView(ctx).apply {
                    text = subtitle
                    textSize = 12f
                    setTextColor(c(ctx, R.color.washi_muted))
                    setPadding(0, 2.dp(ctx), 0, 0)
                })
            }
        }
    }

    private fun pillButton(ctx: Context, label: String, fill: Int, ink: Int, onClick: () -> Unit): TextView {
        return TextView(ctx).apply {
            text = label
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(ink)
            gravity = Gravity.CENTER
            background = roundedBg(fill, 16, ctx = ctx)
            setPadding(16.dp(ctx), 11.dp(ctx), 16.dp(ctx), 11.dp(ctx))
            setOnClickListener { onClick() }
        }
    }

    private fun statCard(ctx: Context, value: String, label: String, accentColor: Int): LinearLayout {
        return LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 16, c(ctx, R.color.washi_border), 1, ctx)
            setPadding(8.dp(ctx), 12.dp(ctx), 8.dp(ctx), 12.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = 8.dp(ctx)
            }
            addView(TextView(ctx).apply {
                text = value
                textSize = 18f
                setTypeface(null, Typeface.BOLD)
                setTextColor(accentColor)
            })
            addView(TextView(ctx).apply {
                text = label
                textSize = 11f
                setTextColor(c(ctx, R.color.washi_muted))
            })
        }
    }

    /** Custom Washi Paper toggle pill replacing standard Android OS SwitchCompat. */
    private fun washiSwitchRow(
        ctx: Context,
        label: String,
        sub: String,
        initial: Boolean,
        activeColor: Int = c(ctx, R.color.washi_accent),
        onChange: (Boolean) -> Unit
    ): LinearLayout {
        var state = initial
        return LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 16, c(ctx, R.color.washi_border), 1, ctx)
            setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 8.dp(ctx)
            }
            addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginEnd = 10.dp(ctx)
                }
                addView(TextView(ctx).apply {
                    text = label
                    textSize = 14f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(c(ctx, R.color.washi_ink))
                })
                addView(TextView(ctx).apply {
                    text = sub
                    textSize = 11.5f
                    setTextColor(c(ctx, R.color.washi_muted))
                })
            })

            val track = FrameLayout(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(46.dp(ctx), 26.dp(ctx))
                setPadding(3.dp(ctx), 3.dp(ctx), 3.dp(ctx), 3.dp(ctx))
            }
            val thumb = View(ctx).apply {
                background = roundedBg(Color.WHITE, 10, ctx = ctx)
            }
            track.addView(thumb)

            fun syncVisual() {
                track.background = roundedBg(
                    if (state) activeColor else c(ctx, R.color.washi_bg),
                    13,
                    if (state) 0 else c(ctx, R.color.washi_border),
                    if (state) 0 else 1,
                    ctx
                )
                thumb.layoutParams = FrameLayout.LayoutParams(20.dp(ctx), 20.dp(ctx)).apply {
                    gravity = if (state) Gravity.END or Gravity.CENTER_VERTICAL else Gravity.START or Gravity.CENTER_VERTICAL
                }
                thumb.background = roundedBg(if (state) Color.WHITE else c(ctx, R.color.washi_muted), 10, ctx = ctx)
            }
            syncVisual()
            addView(track)

            setOnClickListener {
                state = !state
                syncVisual()
                onChange(state)
            }
        }
    }

    fun showShieldsSheet(
        ctx: Context,
        storage: BrowserStorage,
        tab: BrowserTab,
        sessionBlocked: Int,
        onReload: () -> Unit
    ) {
        val (dlg, root) = createSheet(ctx)
        val domain = PotatoShields.extractDomain(tab.url).ifBlank { "internal" }
        val allowlisted = domain in storage.getAllowlistedDomains()
        val shieldsUp = storage.shieldsEnabled && !allowlisted

        val hero = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundedBg(
                if (shieldsUp) c(ctx, R.color.washi_shield_soft) else c(ctx, R.color.washi_accent_soft),
                18,
                ctx = ctx
            )
            setPadding(16.dp(ctx), 14.dp(ctx), 16.dp(ctx), 14.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 12.dp(ctx)
            }
            addView(TextView(ctx).apply {
                text = if (shieldsUp) "🛡" else "⚠"
                textSize = 24f
                setPadding(0, 0, 12.dp(ctx), 0)
            })
            addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                addView(TextView(ctx).apply {
                    text = if (shieldsUp) "Potato Shields Active" else "Shields Paused"
                    textSize = 17f
                    typeface = Typeface.SERIF
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(if (shieldsUp) c(ctx, R.color.washi_shield) else c(ctx, R.color.washi_accent))
                })
                addView(TextView(ctx).apply {
                    text = if (tab.url.startsWith("https://")) "Encrypted HTTPS · $domain" else "Site: $domain"
                    textSize = 12f
                    setTextColor(c(ctx, R.color.washi_muted))
                })
            })
        }
        root.addView(hero)

        val stats = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 6.dp(ctx)
            }
            addView(statCard(ctx, "${tab.pageBlockedCount}", "This Page", c(ctx, R.color.washi_shield)))
            addView(statCard(ctx, "$sessionBlocked", "Session", c(ctx, R.color.washi_accent)))
            addView(statCard(ctx, "${storage.totalBlocked}", "All-Time", c(ctx, R.color.washi_ink)).apply {
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }
        root.addView(stats)

        if (domain != "internal") {
            root.addView(washiSwitchRow(ctx, "Shields on $domain", "Block ads, trackers & popunders here", !allowlisted, c(ctx, R.color.washi_shield)) {
                storage.toggleAllowlist(domain)
                dlg.dismiss()
                onReload()
            })
        }
        root.addView(washiSwitchRow(ctx, "Global Ad & YouTube Blocker", "Network filter, cosmetic CSS & skipper", storage.shieldsEnabled, c(ctx, R.color.washi_shield)) { enabled ->
            storage.shieldsEnabled = enabled
            dlg.dismiss()
            onReload()
        })
        root.addView(washiSwitchRow(ctx, "HTTPS-Only Mode", "Upgrade insecure http:// links automatically", storage.httpsOnly) { enabled ->
            storage.httpsOnly = enabled
        })

        if (tab.perSiteBlocks.isNotEmpty()) {
            root.addView(TextView(ctx).apply {
                text = "BLOCKED ON THIS PAGE"
                textSize = 11f
                setTypeface(null, Typeface.BOLD)
                setTextColor(c(ctx, R.color.washi_muted))
                setPadding(4.dp(ctx), 14.dp(ctx), 4.dp(ctx), 6.dp(ctx))
            })
            tab.perSiteBlocks.entries.sortedByDescending { it.value }.take(6).forEach { (host, count) ->
                root.addView(TextView(ctx).apply {
                    text = "• $host ($count)"
                    textSize = 12.5f
                    setTextColor(c(ctx, R.color.washi_ink))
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
        aiExecutor: ExecutorService,
        onNotice: (String) -> Unit
    ) {
        val (dlg, root) = createSheet(ctx)

        val topRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(2.dp(ctx), 0, 2.dp(ctx), 8.dp(ctx))
            addView(TextView(ctx).apply {
                text = "✦ TESS AI"
                textSize = 19f
                typeface = Typeface.SERIF
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(c(ctx, R.color.washi_ink))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }

        val modelPickerPanel = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = roundedBg(c(ctx, R.color.washi_bg), 14, c(ctx, R.color.washi_border), 1, ctx)
            setPadding(10.dp(ctx), 8.dp(ctx), 10.dp(ctx), 8.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 8.dp(ctx)
            }
        }

        val modelChip = TextView(ctx).apply {
            text = "${storage.selectedGroqModel.substringAfterLast("/")} ▾"
            textSize = 11.5f
            setTypeface(null, Typeface.BOLD)
            setTextColor(c(ctx, R.color.washi_accent))
            background = roundedBg(c(ctx, R.color.washi_accent_soft), 14, ctx = ctx)
            setPadding(10.dp(ctx), 6.dp(ctx), 10.dp(ctx), 6.dp(ctx))
            setOnClickListener {
                modelPickerPanel.visibility = if (modelPickerPanel.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            }
        }
        topRow.addView(modelChip)
        root.addView(topRow)

        val presets = listOf("openai/gpt-oss-120b", "llama-3.3-70b-versatile", "qwen/qwen3-32b", "llama-3.1-8b-instant")
        presets.forEach { modelId ->
            modelPickerPanel.addView(TextView(ctx).apply {
                text = modelId
                textSize = 12.5f
                setTypeface(null, if (storage.selectedGroqModel == modelId) Typeface.BOLD else Typeface.NORMAL)
                setTextColor(if (storage.selectedGroqModel == modelId) c(ctx, R.color.washi_accent) else c(ctx, R.color.washi_ink))
                setPadding(6.dp(ctx), 7.dp(ctx), 6.dp(ctx), 7.dp(ctx))
                setOnClickListener {
                    storage.selectedGroqModel = modelId
                    modelChip.text = "${modelId.substringAfterLast("/")} ▾"
                    modelPickerPanel.visibility = View.GONE
                }
            })
        }
        root.addView(modelPickerPanel)

        val chatScroll = ScrollView(ctx).apply {
            isNestedScrollingEnabled = true
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 240.dp(ctx)).apply {
                bottomMargin = 10.dp(ctx)
            }
            background = roundedBg(c(ctx, R.color.washi_bg), 18, c(ctx, R.color.washi_border), 1, ctx)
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
                setTextColor(if (isUser) Color.WHITE else c(ctx, R.color.washi_ink))
                background = roundedBg(
                    if (isUser) c(ctx, R.color.washi_accent) else c(ctx, R.color.washi_surface_alt),
                    16,
                    ctx = ctx
                )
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
            if (keyCount == 0) "No Groq keys saved yet. Open Menu -> Settings to paste your gsk_ key(s)."
            else "Ready with $keyCount Groq key(s). Ask about this page or tap Summarize below.",
            isUser = false
        )

        fun sendQuestion(question: String) {
            if (question.isBlank()) return
            appendBubble(question, isUser = true)
            val replyBubble = appendBubble("Thinking with ${storage.selectedGroqModel.substringAfterLast("/")}…", isUser = false)
            tab.webView.evaluateJavascript("(document.body ? document.body.innerText : '').slice(0, 9000)") { rawJson ->
                val pageText = try {
                    if (rawJson.isNullOrBlank() || rawJson == "null") "" else JSONTokener(rawJson).nextValue().toString()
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
                        replyBubble.text = res.getOrElse { "Error: ${it.message}" }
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
            "✦ Summarize Page" to "Summarize this webpage clearly in 4 crisp bullet points.",
            "📌 Key Takeaways" to "Extract the 5 most important facts or takeaways from this page.",
            "💡 Explain Simply" to "Explain what this page is about in simple everyday language.",
            "📋 Copy Last" to "__COPY__"
        ).forEach { (label, prompt) ->
            val chip = pillButton(ctx, label, c(ctx, R.color.washi_surface_alt), c(ctx, R.color.washi_ink)) {
                if (prompt == "__COPY__") {
                    val last = (chatCol.getChildAt(chatCol.childCount - 1) as? TextView)?.text?.toString().orEmpty()
                    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("TESS", last))
                    onNotice("Copied reply")
                } else {
                    sendQuestion(prompt)
                }
            }.apply {
                textSize = 12f
                setPadding(12.dp(ctx), 7.dp(ctx), 12.dp(ctx), 7.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = 8.dp(ctx)
                }
            }
            chipRow.addView(chip)
        }
        chipScroll.addView(chipRow)
        root.addView(chipScroll)

        val composer = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 20, c(ctx, R.color.washi_border), 1, ctx)
            setPadding(14.dp(ctx), 6.dp(ctx), 6.dp(ctx), 6.dp(ctx))
        }
        val input = EditText(ctx).apply {
            hint = "Ask about this page..."
            background = null
            textSize = 14f
            setTextColor(c(ctx, R.color.washi_ink))
            setHintTextColor(c(ctx, R.color.washi_muted))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val sendBtn = pillButton(ctx, "Send", c(ctx, R.color.washi_accent), Color.WHITE) {
            val q = input.text.toString().trim()
            if (q.isNotEmpty()) {
                input.setText("")
                sendQuestion(q)
            }
        }
        composer.addView(input)
        composer.addView(sendBtn)
        root.addView(composer)
        dlg.show()
    }

    /** Mobile Chrome + Edge inspired Washi Paper Menu Sheet. */
    fun showMenuSheet(
        ctx: Context,
        storage: BrowserStorage,
        tab: BrowserTab,
        hasRecentlyClosed: Boolean,
        onZoomChange: (Int) -> Unit,
        actions: Map<String, () -> Unit>
    ) {
        val (dlg, root) = createSheet(ctx)
        val isBookmarked = storage.getBookmarks().any { it.url == tab.url }

        // Chrome/Edge Top Horizontal Icon Action Bar
        val topStrip = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 12.dp(ctx)
            }
        }
        val quickItems = listOf(
            Triple("▶", "Forward", "forward"),
            Triple(if (isBookmarked) "★" else "☆", "Bookmark", "bookmark"),
            Triple("↻", "Reload", "reload"),
            Triple("🖥", if (storage.desktopMode) "Mobile" else "Desktop", "desktop"),
            Triple("🔗", "Share", "share")
        )
        quickItems.forEachIndexed { idx, (ico, lbl, key) ->
            val enabled = if (key == "forward") tab.webView.canGoForward() else true
            val cell = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                alpha = if (enabled) 1f else 0.35f
                isEnabled = enabled
                background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, c(ctx, R.color.washi_border), 1, ctx)
                setPadding(4.dp(ctx), 10.dp(ctx), 4.dp(ctx), 8.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (idx < quickItems.lastIndex) marginEnd = 6.dp(ctx)
                }
                addView(TextView(ctx).apply { text = ico; textSize = 16f })
                addView(TextView(ctx).apply {
                    text = lbl
                    textSize = 10.5f
                    setTypeface(null, Typeface.BOLD)
                    maxLines = 1
                    setTextColor(c(ctx, R.color.washi_ink))
                    setPadding(0, 3.dp(ctx), 0, 0)
                })
                setOnClickListener {
                    dlg.dismiss()
                    actions[key]?.invoke()
                }
            }
            topStrip.addView(cell)
        }
        root.addView(topStrip)

        // Chrome-style Text Zoom Stepper Row
        val zoomRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, c(ctx, R.color.washi_border), 1, ctx)
            setPadding(14.dp(ctx), 8.dp(ctx), 10.dp(ctx), 8.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 10.dp(ctx)
            }
            addView(TextView(ctx).apply {
                text = "Aa  Page Text Size"
                textSize = 13.5f
                setTypeface(null, Typeface.BOLD)
                setTextColor(c(ctx, R.color.washi_ink))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }
        val zoomPct = TextView(ctx).apply {
            text = "${storage.textZoom}%"
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(c(ctx, R.color.washi_accent))
            setPadding(10.dp(ctx), 0, 10.dp(ctx), 0)
        }
        fun zoomBtn(lbl: String, delta: Int) = TextView(ctx).apply {
            text = lbl
            textSize = 15f
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
            setTextColor(c(ctx, R.color.washi_ink))
            background = roundedBg(c(ctx, R.color.washi_surface), 10, c(ctx, R.color.washi_border), 1, ctx)
            layoutParams = LinearLayout.LayoutParams(34.dp(ctx), 30.dp(ctx))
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
        root.addView(zoomRow)

        // Chrome/Edge Clean Vertical List Rows
        val menuRows = mutableListOf(
            Triple("＋", "New Tab", "newtab"),
            Triple("🕵", "New Private Tab", "private")
        )
        if (hasRecentlyClosed) {
            menuRows.add(Triple("↺", "Reopen Closed Tab", "reopen"))
        }
        menuRows.addAll(listOf(
            Triple("📖", "Reader Mode", "reader"),
            Triple("🔍", "Find in Page", "find"),
            Triple("⭐", "Bookmarks & History", "library"),
            Triple("🎨", "Setup & Personalize", "setup"),
            Triple("⚙", "Settings & Groq Keys", "settings")
        ))

        menuRows.forEach { (ico, title, key) ->
            val row = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, ctx = ctx)
                setPadding(14.dp(ctx), 11.dp(ctx), 14.dp(ctx), 11.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 6.dp(ctx)
                }
                addView(TextView(ctx).apply {
                    text = ico
                    textSize = 15f
                    gravity = Gravity.CENTER
                    layoutParams = LinearLayout.LayoutParams(24.dp(ctx), ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        marginEnd = 12.dp(ctx)
                    }
                })
                addView(TextView(ctx).apply {
                    text = title
                    textSize = 14f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(c(ctx, R.color.washi_ink))
                })
                setOnClickListener {
                    dlg.dismiss()
                    actions[key]?.invoke()
                }
            }
            root.addView(row)
        }

        dlg.show()
    }

    fun showLibrarySheet(ctx: Context, storage: BrowserStorage, onNotice: (String) -> Unit, onOpenUrl: (String) -> Unit) {
        val (dlg, root) = createSheet(ctx)
        root.addView(headerRow(ctx, "Library", "Bookmarks, History & Cached Searches"))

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
        listOf("★ Bookmarks", "🕒 History", "↺ Searches").forEachIndexed { idx, label ->
            val btn = pillButton(ctx, label, c(ctx, R.color.washi_surface_alt), c(ctx, R.color.washi_ink)) {
                activeTab = idx
                renderList()
            }.apply {
                textSize = 12f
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
                b.background = roundedBg(if (active) c(ctx, R.color.washi_accent) else c(ctx, R.color.washi_surface_alt), 14, ctx = ctx)
                b.setTextColor(if (active) Color.WHITE else c(ctx, R.color.washi_ink))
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

        root.addView(pillButton(ctx, "Clear History & Search Cache", c(ctx, R.color.washi_accent_soft), c(ctx, R.color.washi_accent)) {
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
        setTextColor(c(ctx, R.color.washi_muted))
        setPadding(4.dp(ctx), 12.dp(ctx), 4.dp(ctx), 12.dp(ctx))
    }

    private fun libRow(ctx: Context, title: String, sub: String, onOpen: () -> Unit, onDelete: (() -> Unit)?): LinearLayout {
        return LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, ctx = ctx)
            setPadding(12.dp(ctx), 10.dp(ctx), 10.dp(ctx), 10.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 6.dp(ctx)
            }
            addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                addView(TextView(ctx).apply {
                    text = title
                    textSize = 13.5f
                    setTypeface(null, Typeface.BOLD)
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(c(ctx, R.color.washi_ink))
                })
                addView(TextView(ctx).apply {
                    text = sub
                    textSize = 11.5f
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(c(ctx, R.color.washi_muted))
                })
                setOnClickListener { onOpen() }
            })
            if (onDelete != null) {
                addView(TextView(ctx).apply {
                    text = "✕"
                    textSize = 14f
                    gravity = Gravity.CENTER
                    setTextColor(c(ctx, R.color.washi_muted))
                    layoutParams = LinearLayout.LayoutParams(30.dp(ctx), 30.dp(ctx))
                    setOnClickListener { onDelete() }
                })
            }
        }
    }

    fun showSettingsSheet(ctx: Context, storage: BrowserStorage, onNotice: (String) -> Unit, onChanged: () -> Unit) {
        val (dlg, root) = createSheet(ctx)
        root.addView(headerRow(ctx, "Settings", "Search engine, privacy & Groq key vault"))

        root.addView(TextView(ctx).apply {
            text = "DEFAULT SEARCH ENGINE"
            textSize = 11f
            setTypeface(null, Typeface.BOLD)
            setTextColor(c(ctx, R.color.washi_muted))
            setPadding(2.dp(ctx), 4.dp(ctx), 2.dp(ctx), 6.dp(ctx))
        })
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
                b.background = roundedBg(if (act) c(ctx, R.color.washi_accent) else c(ctx, R.color.washi_surface_alt), 14, ctx = ctx)
                b.setTextColor(if (act) Color.WHITE else c(ctx, R.color.washi_ink))
            }
        }
        engMap.forEachIndexed { idx, (id, lbl) ->
            val b = pillButton(ctx, lbl, c(ctx, R.color.washi_surface_alt), c(ctx, R.color.washi_ink)) {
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

        root.addView(washiSwitchRow(ctx, "HTTPS-Only Mode", "Upgrade insecure connections automatically", storage.httpsOnly) {
            storage.httpsOnly = it; onChanged()
        })
        root.addView(washiSwitchRow(ctx, "Desktop Site Mode", "Request desktop layout globally", storage.desktopMode) {
            storage.desktopMode = it; onChanged()
        })

        root.addView(TextView(ctx).apply {
            text = "GROQ MODEL & MULTI-KEY VAULT"
            textSize = 11f
            setTypeface(null, Typeface.BOLD)
            setTextColor(c(ctx, R.color.washi_muted))
            setPadding(2.dp(ctx), 14.dp(ctx), 2.dp(ctx), 6.dp(ctx))
        })

        val modelInput = EditText(ctx).apply {
            setText(storage.selectedGroqModel)
            hint = "Groq Model ID"
            textSize = 13.5f
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, c(ctx, R.color.washi_border), 1, ctx)
            setTextColor(c(ctx, R.color.washi_ink))
            setPadding(14.dp(ctx), 11.dp(ctx), 14.dp(ctx), 11.dp(ctx))
        }
        val keyInput = EditText(ctx).apply {
            hint = "Paste gsk_... key(s) comma-separated"
            textSize = 13.5f
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, c(ctx, R.color.washi_border), 1, ctx)
            setTextColor(c(ctx, R.color.washi_ink))
            setHintTextColor(c(ctx, R.color.washi_muted))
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

        root.addView(pillButton(ctx, "Save Settings", c(ctx, R.color.washi_accent), Color.WHITE) {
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
