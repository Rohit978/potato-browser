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
import androidx.appcompat.widget.SwitchCompat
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
        val scroll = ScrollView(ctx).apply {
            isFillViewport = true
        }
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
                setTypeface(null, Typeface.BOLD)
                setTextColor(c(ctx, R.color.washi_ink))
            })
            if (!subtitle.isNullOrBlank()) {
                addView(TextView(ctx).apply {
                    text = subtitle
                    textSize = 12.5f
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
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 16, ctx = ctx)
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

    private fun switchRow(ctx: Context, label: String, sub: String, checked: Boolean, onChange: (Boolean) -> Unit): LinearLayout {
        return LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 16, ctx = ctx)
            setPadding(14.dp(ctx), 11.dp(ctx), 12.dp(ctx), 11.dp(ctx))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 8.dp(ctx)
            }
            val textCol = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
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
            }
            val sw = SwitchCompat(ctx).apply {
                isChecked = checked
                setOnCheckedChangeListener { _, isChecked -> onChange(isChecked) }
            }
            addView(textCol)
            addView(sw)
            setOnClickListener { sw.toggle() }
        }
    }

    fun showTabsSheet(
        ctx: Context,
        tabs: List<BrowserTab>,
        activeIndex: Int,
        onSwitch: (Int) -> Unit,
        onClose: (Int) -> Unit,
        onNewTab: (Boolean) -> Unit
    ) {
        val (dlg, root) = createSheet(ctx)
        root.addView(headerRow(ctx, "Open Tabs (${tabs.size})", "Tap a card to switch · ✕ closes tab"))

        tabs.forEachIndexed { idx, tab ->
            val isActive = idx == activeIndex
            val cardFill = if (tab.isIncognito) c(ctx, R.color.private_surface) else c(ctx, R.color.washi_surface_alt)
            val strokeCol = when {
                isActive && tab.isIncognito -> c(ctx, R.color.private_accent)
                isActive -> c(ctx, R.color.washi_accent)
                else -> c(ctx, R.color.washi_border)
            }
            val card = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = roundedBg(cardFill, 16, strokeCol, if (isActive) 2 else 1, ctx)
                setPadding(14.dp(ctx), 12.dp(ctx), 10.dp(ctx), 12.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 8.dp(ctx)
                }
                setOnClickListener {
                    dlg.dismiss()
                    onSwitch(idx)
                }
            }

            val badge = TextView(ctx).apply {
                text = if (tab.isIncognito) "🕵" else "${idx + 1}"
                textSize = 13f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                val badgeBg = if (tab.isIncognito) c(ctx, R.color.private_accent) else c(ctx, R.color.washi_accent_soft)
                val badgeInk = if (tab.isIncognito) Color.WHITE else c(ctx, R.color.washi_accent)
                background = roundedBg(badgeBg, 10, ctx = ctx)
                setTextColor(badgeInk)
                layoutParams = LinearLayout.LayoutParams(32.dp(ctx), 32.dp(ctx)).apply {
                    marginEnd = 12.dp(ctx)
                }
            }

            val info = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                val titleCol = if (tab.isIncognito) c(ctx, R.color.private_ink) else c(ctx, R.color.washi_ink)
                val mutedCol = if (tab.isIncognito) c(ctx, R.color.private_muted) else c(ctx, R.color.washi_muted)
                addView(TextView(ctx).apply {
                    text = tab.title.ifBlank { "New Tab" }
                    textSize = 14.5f
                    setTypeface(null, Typeface.BOLD)
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(titleCol)
                })
                addView(TextView(ctx).apply {
                    text = if (tab.url == "about:newtab") "Home" else tab.url.removePrefix("https://").removePrefix("http://")
                    textSize = 11.5f
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(mutedCol)
                })
            }

            val closeBtn = TextView(ctx).apply {
                text = "✕"
                textSize = 15f
                gravity = Gravity.CENTER
                setTextColor(if (tab.isIncognito) c(ctx, R.color.private_muted) else c(ctx, R.color.washi_muted))
                layoutParams = LinearLayout.LayoutParams(34.dp(ctx), 34.dp(ctx))
                setOnClickListener {
                    dlg.dismiss()
                    onClose(idx)
                }
            }

            card.addView(badge)
            card.addView(info)
            card.addView(closeBtn)
            root.addView(card)
        }

        val btnRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 6.dp(ctx)
            }
        }
        val bNew = pillButton(ctx, "+ New Tab", c(ctx, R.color.washi_accent), Color.WHITE) {
            dlg.dismiss(); onNewTab(false)
        }.apply {
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = 8.dp(ctx) }
        }
        val bPriv = pillButton(ctx, "🕵 Private Tab", c(ctx, R.color.private_surface), c(ctx, R.color.private_ink)) {
            dlg.dismiss(); onNewTab(true)
        }.apply {
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        btnRow.addView(bNew)
        btnRow.addView(bPriv)
        root.addView(btnRow)
        dlg.show()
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
                textSize = 26f
                setPadding(0, 0, 12.dp(ctx), 0)
            })
            addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                addView(TextView(ctx).apply {
                    text = if (shieldsUp) "Potato Shields are UP" else "Shields Paused"
                    textSize = 17f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(if (shieldsUp) c(ctx, R.color.washi_shield) else c(ctx, R.color.washi_accent))
                })
                addView(TextView(ctx).apply {
                    text = "Inspecting: $domain"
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
            val last = statCard(ctx, "${storage.totalBlocked}", "All-Time", c(ctx, R.color.washi_ink)).apply {
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            addView(last)
        }
        root.addView(stats)

        if (domain != "internal") {
            root.addView(switchRow(ctx, "Shields on $domain", "Block ads, trackers & popunders on this site", !allowlisted) {
                storage.toggleAllowlist(domain)
                dlg.dismiss()
                onReload()
            })
        }
        root.addView(switchRow(ctx, "Global Ad & YouTube Blocker", "Network + cosmetic + midroll skipper", storage.shieldsEnabled) { enabled ->
            storage.shieldsEnabled = enabled
            dlg.dismiss()
            onReload()
        })
        root.addView(switchRow(ctx, "HTTPS-Only Mode", "Upgrade insecure http:// links automatically", storage.httpsOnly) { enabled ->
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
                    text = "• $host ($count blocked)"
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
        initialPrompt: String = ""
    ) {
        val (dlg, root) = createSheet(ctx)

        val topRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(2.dp(ctx), 0, 2.dp(ctx), 10.dp(ctx))
            addView(TextView(ctx).apply {
                text = "✦ TESS AI Copilot"
                textSize = 19f
                setTypeface(null, Typeface.BOLD)
                setTextColor(c(ctx, R.color.washi_ink))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
        }

        val modelChip = TextView(ctx).apply {
            text = storage.selectedGroqModel.substringAfterLast("/")
            textSize = 11.5f
            setTypeface(null, Typeface.BOLD)
            setTextColor(c(ctx, R.color.washi_accent))
            background = roundedBg(c(ctx, R.color.washi_accent_soft), 14, ctx = ctx)
            setPadding(10.dp(ctx), 6.dp(ctx), 10.dp(ctx), 6.dp(ctx))
        }
        modelChip.setOnClickListener {
            val presets = arrayOf("openai/gpt-oss-120b", "llama-3.3-70b-versatile", "qwen/qwen3-32b", "llama-3.1-8b-instant")
            android.app.AlertDialog.Builder(ctx)
                .setTitle("Select Groq Model")
                .setItems(presets) { _, i ->
                    storage.selectedGroqModel = presets[i]
                    modelChip.text = presets[i].substringAfterLast("/")
                }
                .show()
        }
        topRow.addView(modelChip)
        root.addView(topRow)

        val chatScroll = ScrollView(ctx).apply {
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
            if (keyCount == 0) "No Groq keys saved yet. Open Menu -> Settings to paste your gsk_ key(s)!"
            else "Ready with $keyCount rotated Groq key(s). Ask anything or tap a quick action below.",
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
                    Toast.makeText(ctx, "Copied reply", Toast.LENGTH_SHORT).show()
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
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 20, ctx = ctx)
            setPadding(14.dp(ctx), 6.dp(ctx), 6.dp(ctx), 6.dp(ctx))
        }
        val input = EditText(ctx).apply {
            hint = "Ask TESS about this page..."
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
        if (initialPrompt.isNotBlank()) {
            sendQuestion(initialPrompt)
        }
    }

    fun showMenuSheet(
        ctx: Context,
        storage: BrowserStorage,
        tab: BrowserTab,
        actions: Map<String, () -> Unit>
    ) {
        val (dlg, root) = createSheet(ctx)
        val isBookmarked = storage.getBookmarks().any { it.url == tab.url }
        root.addView(headerRow(ctx, "POTATO Browser", tab.title.take(48)))

        val tiles = listOf(
            Triple("↻", "Reload", "reload"),
            Triple(if (isBookmarked) "★" else "☆", if (isBookmarked) "Saved" else "Bookmark", "bookmark"),
            Triple("📖", "Reader", "reader"),
            Triple("🔍", "Find", "find"),
            Triple("🖥", if (storage.desktopMode) "Mobile UA" else "Desktop UA", "desktop"),
            Triple("🕵", "Private Tab", "private"),
            Triple("⭐", "Library", "library"),
            Triple("🔗", "Share", "share")
        )

        for (rowIdx in 0..1) {
            val row = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 8.dp(ctx)
                }
            }
            for (colIdx in 0..3) {
                val (ico, lbl, key) = tiles[rowIdx * 4 + colIdx]
                val tile = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    background = roundedBg(c(ctx, R.color.washi_surface_alt), 16, ctx = ctx)
                    setPadding(6.dp(ctx), 12.dp(ctx), 6.dp(ctx), 10.dp(ctx))
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                        if (colIdx < 3) marginEnd = 8.dp(ctx)
                    }
                    addView(TextView(ctx).apply {
                        text = ico
                        textSize = 18f
                    })
                    addView(TextView(ctx).apply {
                        text = lbl
                        textSize = 11.5f
                        setTypeface(null, Typeface.BOLD)
                        maxLines = 1
                        setTextColor(c(ctx, R.color.washi_ink))
                        setPadding(0, 4.dp(ctx), 0, 0)
                    })
                    setOnClickListener {
                        dlg.dismiss()
                        actions[key]?.invoke()
                    }
                }
                row.addView(tile)
            }
            root.addView(row)
        }

        val settingsBar = pillButton(ctx, "⚙ Settings, Search Engine & Multi-Groq Keys", c(ctx, R.color.washi_accent_soft), c(ctx, R.color.washi_accent)) {
            dlg.dismiss()
            actions["settings"]?.invoke()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 4.dp(ctx)
            }
        }
        root.addView(settingsBar)
        dlg.show()
    }

    fun showLibrarySheet(ctx: Context, storage: BrowserStorage, onOpenUrl: (String) -> Unit) {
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
            Toast.makeText(ctx, "History & Search Cache cleared", Toast.LENGTH_SHORT).show()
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

    fun showSettingsSheet(ctx: Context, storage: BrowserStorage, onChanged: () -> Unit) {
        val (dlg, root) = createSheet(ctx)
        root.addView(headerRow(ctx, "POTATO Mobile Settings", "Search engine, privacy & Groq key vault"))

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

        root.addView(switchRow(ctx, "HTTPS-Only Mode", "Upgrade insecure connections automatically", storage.httpsOnly) {
            storage.httpsOnly = it; onChanged()
        })
        root.addView(switchRow(ctx, "Desktop Site Mode", "Request desktop layout globally", storage.desktopMode) {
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
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, ctx = ctx)
            setTextColor(c(ctx, R.color.washi_ink))
            setPadding(14.dp(ctx), 11.dp(ctx), 14.dp(ctx), 11.dp(ctx))
        }
        val keyInput = EditText(ctx).apply {
            hint = "Paste gsk_... key(s) comma-separated"
            textSize = 13.5f
            background = roundedBg(c(ctx, R.color.washi_surface_alt), 14, ctx = ctx)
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

        root.addView(pillButton(ctx, "Save Groq Settings", c(ctx, R.color.washi_accent), Color.WHITE) {
            val rawKeys = keyInput.text.toString().trim()
            if (rawKeys.isNotEmpty()) storage.addGroqKeys(rawKeys)
            val m = modelInput.text.toString().trim()
            if (m.isNotEmpty()) storage.selectedGroqModel = m
            Toast.makeText(ctx, "Saved (${storage.getGroqKeys().size} Groq keys)", Toast.LENGTH_SHORT).show()
            dlg.dismiss()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = 10.dp(ctx)
            }
        })
        dlg.show()
    }
}
