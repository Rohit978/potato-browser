package com.potato.browser

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.core.content.ContextCompat

object SetupController {

    private fun Int.dp(ctx: Context): Int = (this * ctx.resources.displayMetrics.density).toInt()
    private fun c(ctx: Context, res: Int): Int = ContextCompat.getColor(ctx, res)

    private fun box(ctx: Context, fill: Int, r: Int, stroke: Int = 0, strokeDp: Float = 0f): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = r.dp(ctx).toFloat()
            setColor(fill)
            if (stroke != 0 && strokeDp > 0f) setStroke((strokeDp * ctx.resources.displayMetrics.density).toInt(), stroke)
        }

    fun show(
        ctx: Context,
        container: FrameLayout,
        storage: BrowserStorage,
        isDefaultBrowser: () -> Boolean,
        isNotificationGranted: () -> Boolean,
        onRequestDefaultBrowser: () -> Unit,
        onRequestNotifications: () -> Unit,
        onApplyTheme: (String) -> Unit,
        onFinish: () -> Unit
    ) {
        fun render() {
            container.removeAllViews()
            val bg = c(ctx, R.color.washi_bg)
            val surf = c(ctx, R.color.washi_surface)
            val alt = c(ctx, R.color.washi_surface_alt)
            val ink = c(ctx, R.color.washi_ink)
            val muted = c(ctx, R.color.washi_muted)
            val accent = c(ctx, R.color.washi_accent)
            val shield = c(ctx, R.color.washi_shield)
            val shieldSoft = c(ctx, R.color.washi_shield_soft)
            val border = c(ctx, R.color.washi_border)

            container.setBackgroundColor(bg)
            val outer = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            }

            val scroll = ScrollView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            }
            val body = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(20.dp(ctx), 18.dp(ctx), 20.dp(ctx), 24.dp(ctx))
            }

            // Header + Skip button
            val topBar = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 14.dp(ctx)
                }
            }
            val dot = View(ctx).apply {
                background = box(ctx, accent, 5)
                layoutParams = LinearLayout.LayoutParams(10.dp(ctx), 10.dp(ctx)).apply { marginEnd = 8.dp(ctx) }
            }
            val brand = TextView(ctx).apply {
                text = "POTATO Setup"
                textSize = 14f
                setTypeface(null, Typeface.BOLD)
                setTextColor(muted)
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            val skipBtn = TextView(ctx).apply {
                text = if (storage.setupCompleted) "Close" else "Skip"
                textSize = 13f
                setTypeface(null, Typeface.BOLD)
                setTextColor(muted)
                setPadding(10.dp(ctx), 6.dp(ctx), 4.dp(ctx), 6.dp(ctx))
                setOnClickListener {
                    storage.setupCompleted = true
                    onFinish()
                }
            }
            topBar.addView(dot)
            topBar.addView(brand)
            topBar.addView(skipBtn)
            body.addView(topBar)

            body.addView(TextView(ctx).apply {
                text = "Make it yours."
                textSize = 28f
                typeface = Typeface.SERIF
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(ink)
            })
            body.addView(TextView(ctx).apply {
                text = "Grant core browser permissions and customize your Washi reading & browsing experience."
                textSize = 13.5f
                setTextColor(muted)
                setPadding(0, 4.dp(ctx), 0, 18.dp(ctx))
            })

            fun sectionLabel(title: String) {
                body.addView(TextView(ctx).apply {
                    text = title
                    textSize = 11f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(muted)
                    setPadding(2.dp(ctx), 12.dp(ctx), 2.dp(ctx), 8.dp(ctx))
                })
            }

            fun permissionCard(title: String, sub: String, granted: Boolean, onTap: () -> Unit) {
                val card = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    background = box(ctx, surf, 18, border, 1f)
                    setPadding(14.dp(ctx), 13.dp(ctx), 12.dp(ctx), 13.dp(ctx))
                    layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        bottomMargin = 8.dp(ctx)
                    }
                }
                card.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                        marginEnd = 10.dp(ctx)
                    }
                    addView(TextView(ctx).apply {
                        text = title
                        textSize = 14.5f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(ink)
                    })
                    addView(TextView(ctx).apply {
                        text = sub
                        textSize = 11.5f
                        setTextColor(muted)
                    })
                })
                card.addView(TextView(ctx).apply {
                    text = if (granted) "✓ Active" else "Allow"
                    textSize = 12f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(if (granted) shield else Color.WHITE)
                    background = box(ctx, if (granted) shieldSoft else accent, 14)
                    setPadding(12.dp(ctx), 7.dp(ctx), 12.dp(ctx), 7.dp(ctx))
                    setOnClickListener { onTap() }
                })
                body.addView(card)
            }

            fun <T> segmentedCard(title: String, options: List<Pair<T, String>>, current: T, onPick: (T) -> Unit) {
                val card = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    background = box(ctx, surf, 18, border, 1f)
                    setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
                    layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        bottomMargin = 8.dp(ctx)
                    }
                    addView(TextView(ctx).apply {
                        text = title
                        textSize = 13.5f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(ink)
                        setPadding(0, 0, 0, 8.dp(ctx))
                    })
                }
                val row = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    background = box(ctx, alt, 14)
                    setPadding(3.dp(ctx), 3.dp(ctx), 3.dp(ctx), 3.dp(ctx))
                }
                options.forEach { (value, label) ->
                    val sel = value == current
                    row.addView(TextView(ctx).apply {
                        text = label
                        textSize = 12f
                        setTypeface(null, Typeface.BOLD)
                        gravity = Gravity.CENTER
                        setTextColor(if (sel) Color.WHITE else ink)
                        background = if (sel) box(ctx, accent, 11) else null
                        setPadding(6.dp(ctx), 8.dp(ctx), 6.dp(ctx), 8.dp(ctx))
                        layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                        setOnClickListener {
                            onPick(value)
                            render()
                        }
                    })
                }
                card.addView(row)
                body.addView(card)
            }

            // Section 1: Permissions
            sectionLabel("PERMISSIONS")
            permissionCard(
                "Default Browser App",
                "Open links from messages & apps in POTATO",
                isDefaultBrowser()
            ) { onRequestDefaultBrowser() }

            permissionCard(
                "Browser Notifications",
                "Get download completion & browser alerts",
                isNotificationGranted()
            ) { onRequestNotifications() }

            // Section 2: Personalization
            sectionLabel("CUSTOMIZE YOUR EXPERIENCE")
            segmentedCard(
                "Washi Appearance",
                listOf("system" to "Auto", "light" to "Paper", "dark" to "Ink Night"),
                storage.themeMode
            ) { mode ->
                storage.themeMode = mode
                onApplyTheme(mode)
            }

            segmentedCard(
                "Address Bar Position",
                listOf(false to "Top Classic", true to "Bottom Thumb"),
                storage.bottomOmnibar
            ) { bottom -> storage.bottomOmnibar = bottom }

            segmentedCard(
                "Default Search Engine",
                listOf("google" to "Google", "brave" to "Brave", "duckduckgo" to "DuckDuckGo"),
                storage.searchEngine
            ) { eng -> storage.searchEngine = eng }

            segmentedCard(
                "Reading Text Size",
                listOf(90 to "90%", 100 to "100%", 115 to "115%", 130 to "130%"),
                storage.textZoom
            ) { zoom -> storage.textZoom = zoom }

            segmentedCard(
                "Ad Shields & HTTPS",
                listOf(true to "Protected ON", false to "Standard"),
                storage.shieldsEnabled
            ) { on ->
                storage.shieldsEnabled = on
                storage.httpsOnly = on
            }

            // Start Page Name
            val nameCard = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                background = box(ctx, surf, 18, border, 1f)
                setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
                addView(TextView(ctx).apply {
                    text = "Start Page Title"
                    textSize = 13.5f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(ink)
                    setPadding(0, 0, 0, 6.dp(ctx))
                })
            }
            val titleInput = EditText(ctx).apply {
                setText(storage.customHomeTitle)
                hint = "e.g. POTATO or your name"
                textSize = 14f
                background = box(ctx, alt, 12)
                setTextColor(ink)
                setHintTextColor(muted)
                setPadding(12.dp(ctx), 10.dp(ctx), 12.dp(ctx), 10.dp(ctx))
            }
            nameCard.addView(titleInput)
            body.addView(nameCard)

            scroll.addView(body)
            outer.addView(scroll)

            // Bottom Sticky Start Browsing Button
            outer.addView(View(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1.dp(ctx))
                setBackgroundColor(border)
            })
            val footer = LinearLayout(ctx).apply {
                background = GradientDrawable().apply { setColor(surf) }
                setPadding(20.dp(ctx), 12.dp(ctx), 20.dp(ctx), 16.dp(ctx))
            }
            val startBtn = TextView(ctx).apply {
                text = "Save & Start Browsing →"
                textSize = 15f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = box(ctx, accent, 20)
                setPadding(18.dp(ctx), 14.dp(ctx), 18.dp(ctx), 14.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                setOnClickListener {
                    storage.customHomeTitle = titleInput.text.toString()
                    storage.setupCompleted = true
                    onFinish()
                }
            }
            footer.addView(startBtn)
            outer.addView(footer)
            container.addView(outer)
        }

        render()
        container.visibility = View.VISIBLE
    }
}
