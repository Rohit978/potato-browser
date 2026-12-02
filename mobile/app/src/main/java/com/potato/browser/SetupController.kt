package com.potato.browser

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.*
import com.potato.browser.WashiUi.color
import com.potato.browser.WashiUi.dp

object SetupController {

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
        val wasVisible = container.visibility == View.VISIBLE

        fun render() {
            container.removeAllViews()
            val bg = color(ctx, R.color.washi_bg)
            val surf = color(ctx, R.color.washi_surface)
            val alt = color(ctx, R.color.washi_surface_alt)
            val ink = color(ctx, R.color.washi_ink)
            val muted = color(ctx, R.color.washi_muted)
            val accent = color(ctx, R.color.washi_accent)
            val shield = color(ctx, R.color.washi_shield)
            val shieldSoft = color(ctx, R.color.washi_shield_soft)
            val border = color(ctx, R.color.washi_border)

            container.setBackgroundColor(bg)
            val outer = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            }

            val scroll = ScrollView(ctx).apply {
                overScrollMode = View.OVER_SCROLL_NEVER
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            }
            val body = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(20.dp(ctx), 18.dp(ctx), 20.dp(ctx), 26.dp(ctx))
            }

            // Header + Skip button
            val topBar = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 14.dp(ctx)
                }
            }
            topBar.addView(WashiUi.iconBadge(ctx, R.drawable.ic_sparkle, 28, 14, color(ctx, R.color.washi_accent_soft), accent, 9).apply {
                (layoutParams as LinearLayout.LayoutParams).marginEnd = 10.dp(ctx)
            })
            topBar.addView(TextView(ctx).apply {
                text = "POTATO Setup"
                textSize = 13.5f
                setTypeface(null, Typeface.BOLD)
                setTextColor(muted)
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
            topBar.addView(TextView(ctx).apply {
                text = if (storage.setupCompleted) "Close" else "Skip"
                textSize = 13f
                setTypeface(null, Typeface.BOLD)
                setTextColor(muted)
                setPadding(10.dp(ctx), 6.dp(ctx), 4.dp(ctx), 6.dp(ctx))
                setOnClickListener {
                    storage.setupCompleted = true
                    onFinish()
                }
            })
            body.addView(topBar)

            body.addView(TextView(ctx).apply {
                text = "Make it yours."
                textSize = 28f
                typeface = Typeface.SERIF
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(ink)
            })
            body.addView(TextView(ctx).apply {
                text = "Grant core permissions and tailor your Washi layout, address bar, and reading style."
                textSize = 13.5f
                setTextColor(muted)
                setPadding(0, 4.dp(ctx), 0, 14.dp(ctx))
            })

            fun permissionCard(iconRes: Int, title: String, sub: String, granted: Boolean, onTap: () -> Unit) {
                val mCard = WashiUi.card(ctx, surf, border, 18, 1f).apply {
                    layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        bottomMargin = 8.dp(ctx)
                    }
                    setOnClickListener { onTap() }
                }
                val row = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding(14.dp(ctx), 13.dp(ctx), 12.dp(ctx), 13.dp(ctx))
                }
                row.addView(WashiUi.iconBadge(ctx, iconRes, 38, 18, if (granted) shieldSoft else alt, if (granted) shield else ink, 12).apply {
                    (layoutParams as LinearLayout.LayoutParams).marginEnd = 12.dp(ctx)
                })
                row.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                        marginEnd = 10.dp(ctx)
                    }
                    addView(TextView(ctx).apply {
                        text = title
                        textSize = 14f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(ink)
                    })
                    addView(TextView(ctx).apply {
                        text = sub
                        textSize = 11.5f
                        setTextColor(muted)
                    })
                })
                val badge = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER
                    background = WashiUi.roundedBg(ctx, if (granted) shieldSoft else accent, 14)
                    setPadding(11.dp(ctx), 7.dp(ctx), 11.dp(ctx), 7.dp(ctx))
                    if (granted) {
                        addView(WashiUi.iconView(ctx, R.drawable.ic_check, 14, shield).apply {
                            (layoutParams as LinearLayout.LayoutParams).marginEnd = 4.dp(ctx)
                        })
                    }
                    addView(TextView(ctx).apply {
                        text = if (granted) "Active" else "Allow"
                        textSize = 12f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(if (granted) shield else Color.WHITE)
                    })
                }
                row.addView(badge)
                mCard.addView(row)
                body.addView(mCard)
            }

            fun <T> segmentedCard(title: String, options: List<Pair<T, String>>, current: T, onPick: (T) -> Unit) {
                val mCard = WashiUi.card(ctx, surf, border, 18, 1f, clickable = false).apply {
                    layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        bottomMargin = 8.dp(ctx)
                    }
                }
                val col = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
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
                    background = WashiUi.roundedBg(ctx, alt, 14)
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
                        background = if (sel) WashiUi.roundedBg(ctx, accent, 11) else null
                        setPadding(6.dp(ctx), 8.dp(ctx), 6.dp(ctx), 8.dp(ctx))
                        layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                        setOnClickListener {
                            onPick(value)
                            render()
                        }
                    })
                }
                col.addView(row)
                mCard.addView(col)
                body.addView(mCard)
            }

            body.addView(WashiUi.sectionLabel(ctx, "PERMISSIONS"))
            permissionCard(
                R.drawable.ic_globe,
                "Default Browser App",
                "Handle web links across Android",
                isDefaultBrowser()
            ) { onRequestDefaultBrowser() }

            permissionCard(
                R.drawable.ic_bell,
                "Notifications",
                "Downloads and site alerts",
                isNotificationGranted()
            ) { onRequestNotifications() }

            body.addView(WashiUi.sectionLabel(ctx, "EXPERIENCE & LAYOUT"))
            segmentedCard(
                "Washi Theme",
                listOf("system" to "Auto", "light" to "Paper", "dark" to "Ink Night"),
                storage.themeMode
            ) { mode ->
                storage.themeMode = mode
                onApplyTheme(mode)
            }

            segmentedCard(
                "Address Bar Placement",
                listOf(false to "Top Classic", true to "Bottom One-Handed"),
                storage.bottomOmnibar
            ) { bottom -> storage.bottomOmnibar = bottom }

            segmentedCard(
                "Search Engine",
                listOf("google" to "Google", "brave" to "Brave", "duckduckgo" to "DuckDuckGo"),
                storage.searchEngine
            ) { eng -> storage.searchEngine = eng }

            segmentedCard(
                "Page Text Scale",
                listOf(90 to "90%", 100 to "100%", 115 to "115%", 130 to "130%"),
                storage.textZoom
            ) { zoom -> storage.textZoom = zoom }

            segmentedCard(
                "Ad Shields & HTTPS",
                listOf(true to "Protected", false to "Standard"),
                storage.shieldsEnabled
            ) { on ->
                storage.shieldsEnabled = on
                storage.httpsOnly = on
            }

            val nameCard = WashiUi.card(ctx, surf, border, 18, 1f, clickable = false)
            val nameInner = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
                addView(TextView(ctx).apply {
                    text = "Start Page Heading"
                    textSize = 13.5f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(ink)
                    setPadding(0, 0, 0, 6.dp(ctx))
                })
            }
            val titleInput = EditText(ctx).apply {
                setText(storage.customHomeTitle)
                hint = "e.g. POTATO or your workspace name"
                textSize = 14f
                background = WashiUi.roundedBg(ctx, alt, 12)
                setTextColor(ink)
                setHintTextColor(muted)
                setPadding(12.dp(ctx), 10.dp(ctx), 12.dp(ctx), 10.dp(ctx))
            }
            nameInner.addView(titleInput)
            nameCard.addView(nameInner)
            body.addView(nameCard)

            scroll.addView(body)
            outer.addView(scroll)

            outer.addView(View(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1.dp(ctx))
                setBackgroundColor(border)
            })
            val footer = LinearLayout(ctx).apply {
                setBackgroundColor(surf)
                setPadding(20.dp(ctx), 12.dp(ctx), 20.dp(ctx), 16.dp(ctx))
            }
            footer.addView(WashiUi.pillButton(ctx, "Save & Start Browsing", accent, Color.WHITE) {
                storage.customHomeTitle = titleInput.text.toString()
                storage.setupCompleted = true
                onFinish()
            }.apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            })
            outer.addView(footer)
            container.addView(outer)
        }

        render()
        container.visibility = View.VISIBLE
        if (!wasVisible) {
            container.alpha = 0f
            container.translationY = 24f
            container.animate()
                .alpha(1f)
                .translationY(0f)
                .setDuration(190L)
                .setInterpolator(DecelerateInterpolator())
                .start()
        }
    }
}
