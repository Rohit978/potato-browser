package com.potato.browser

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

object TabGridController {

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
        tabs: List<BrowserTab>,
        activeIndex: Int,
        initialPrivateFilter: Boolean,
        hasRecentlyClosed: Boolean,
        onSelectTab: (Int) -> Unit,
        onCloseTab: (Int, Boolean) -> Unit,
        onNewTab: (Boolean) -> Unit,
        onCloseAllInGroup: (Boolean) -> Unit,
        onReopenClosed: () -> Unit,
        onDismiss: () -> Unit
    ) {
        var viewingPrivate = initialPrivateFilter

        fun render() {
            container.removeAllViews()
            val bg = c(ctx, if (viewingPrivate) R.color.private_bg else R.color.washi_bg)
            val surf = c(ctx, if (viewingPrivate) R.color.private_surface else R.color.washi_surface)
            val alt = c(ctx, if (viewingPrivate) R.color.private_surface else R.color.washi_surface_alt)
            val ink = c(ctx, if (viewingPrivate) R.color.private_ink else R.color.washi_ink)
            val muted = c(ctx, if (viewingPrivate) R.color.private_muted else R.color.washi_muted)
            val accent = c(ctx, if (viewingPrivate) R.color.private_accent else R.color.washi_accent)
            val border = c(ctx, R.color.washi_border)

            container.setBackgroundColor(bg)
            val root = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            }

            // Top Chrome/Edge Switcher Bar
            val topBar = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 10.dp(ctx))
                setBackgroundColor(bg)
            }

            val normalCount = tabs.count { !it.isIncognito }
            val privateCount = tabs.count { it.isIncognito }

            val segWrap = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                background = box(ctx, surf, 20, border, 1f)
                setPadding(4.dp(ctx), 4.dp(ctx), 4.dp(ctx), 4.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginEnd = 10.dp(ctx)
                }
            }

            fun segBtn(label: String, selected: Boolean, onTap: () -> Unit): TextView = TextView(ctx).apply {
                text = label
                textSize = 12.5f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                setTextColor(if (selected) Color.WHITE else ink)
                background = if (selected) box(ctx, accent, 16) else null
                setPadding(10.dp(ctx), 8.dp(ctx), 10.dp(ctx), 8.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                setOnClickListener { onTap() }
            }

            segWrap.addView(segBtn("Tabs ($normalCount)", !viewingPrivate) {
                if (viewingPrivate) { viewingPrivate = false; render() }
            })
            segWrap.addView(segBtn("🕵 Private ($privateCount)", viewingPrivate) {
                if (!viewingPrivate) { viewingPrivate = true; render() }
            })

            val doneBtn = TextView(ctx).apply {
                text = "Done"
                textSize = 13f
                setTypeface(null, Typeface.BOLD)
                setTextColor(ink)
                background = box(ctx, surf, 18, border, 1f)
                setPadding(14.dp(ctx), 9.dp(ctx), 14.dp(ctx), 9.dp(ctx))
                setOnClickListener { onDismiss() }
            }

            topBar.addView(segWrap)
            topBar.addView(doneBtn)
            root.addView(topBar)

            // 2-Column Tab Card Grid
            val filtered = tabs.mapIndexed { idx, t -> idx to t }.filter { it.second.isIncognito == viewingPrivate }
            val scroll = ScrollView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            }
            val gridCol = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(12.dp(ctx), 6.dp(ctx), 12.dp(ctx), 18.dp(ctx))
            }

            if (filtered.isEmpty()) {
                val emptyBox = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    setPadding(24.dp(ctx), 70.dp(ctx), 24.dp(ctx), 40.dp(ctx))
                    addView(TextView(ctx).apply {
                        text = if (viewingPrivate) "🕵" else "🗂"
                        textSize = 38f
                    })
                    addView(TextView(ctx).apply {
                        text = if (viewingPrivate) "No Private Tabs Open" else "No Open Tabs"
                        textSize = 18f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(ink)
                        setPadding(0, 10.dp(ctx), 0, 6.dp(ctx))
                    })
                    addView(TextView(ctx).apply {
                        text = if (viewingPrivate) "Private tabs never save history or search cache." else "Open a tab to browse."
                        textSize = 13f
                        gravity = Gravity.CENTER
                        setTextColor(muted)
                        setPadding(0, 0, 0, 18.dp(ctx))
                    })
                    addView(TextView(ctx).apply {
                        text = if (viewingPrivate) "+ Open Private Tab" else "+ New Tab"
                        textSize = 13.5f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(Color.WHITE)
                        background = box(ctx, accent, 20)
                        setPadding(20.dp(ctx), 11.dp(ctx), 20.dp(ctx), 11.dp(ctx))
                        setOnClickListener {
                            onDismiss()
                            onNewTab(viewingPrivate)
                        }
                    })
                }
                gridCol.addView(emptyBox)
            } else {
                var i = 0
                while (i < filtered.size) {
                    val row = LinearLayout(ctx).apply {
                        orientation = LinearLayout.HORIZONTAL
                        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                            bottomMargin = 12.dp(ctx)
                        }
                    }
                    for (col in 0..1) {
                        val pair = filtered.getOrNull(i + col)
                        if (pair == null) {
                            row.addView(View(ctx).apply {
                                layoutParams = LinearLayout.LayoutParams(0, 1, 1f).apply {
                                    if (col == 0) marginEnd = 10.dp(ctx)
                                }
                            })
                            continue
                        }
                        val (realIdx, tab) = pair
                        val isActive = realIdx == activeIndex
                        val card = LinearLayout(ctx).apply {
                            orientation = LinearLayout.VERTICAL
                            background = box(ctx, surf, 18, if (isActive) accent else border, if (isActive) 2.2f else 1f)
                            elevation = if (isActive) 6f else 2f
                            clipToOutline = true
                            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                                if (col == 0) marginEnd = 10.dp(ctx)
                            }
                            setOnClickListener {
                                onDismiss()
                                onSelectTab(realIdx)
                            }
                        }

                        // Card Header Row
                        val header = LinearLayout(ctx).apply {
                            orientation = LinearLayout.HORIZONTAL
                            gravity = Gravity.CENTER_VERTICAL
                            setPadding(10.dp(ctx), 8.dp(ctx), 6.dp(ctx), 6.dp(ctx))
                        }
                        val initial = if (tab.isIncognito) "🕵" else (tab.title.firstOrNull()?.uppercase() ?: "P")
                        header.addView(TextView(ctx).apply {
                            text = initial
                            textSize = 11f
                            setTypeface(null, Typeface.BOLD)
                            gravity = Gravity.CENTER
                            setTextColor(if (isActive) Color.WHITE else accent)
                            background = box(ctx, if (isActive) accent else alt, 7)
                            layoutParams = LinearLayout.LayoutParams(22.dp(ctx), 22.dp(ctx)).apply {
                                marginEnd = 7.dp(ctx)
                            }
                        })
                        header.addView(TextView(ctx).apply {
                            text = tab.title.ifBlank { "New Tab" }
                            textSize = 12.5f
                            setTypeface(null, Typeface.BOLD)
                            maxLines = 1
                            ellipsize = TextUtils.TruncateAt.END
                            setTextColor(ink)
                            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                        })
                        header.addView(TextView(ctx).apply {
                            text = "✕"
                            textSize = 13f
                            gravity = Gravity.CENTER
                            setTextColor(muted)
                            layoutParams = LinearLayout.LayoutParams(28.dp(ctx), 28.dp(ctx))
                            setOnClickListener {
                                onCloseTab(realIdx, viewingPrivate)
                            }
                        })
                        card.addView(header)

                        // Thumbnail Preview Area
                        val previewFrame = FrameLayout(ctx).apply {
                            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 152.dp(ctx)).apply {
                                setMargins(6.dp(ctx), 0, 6.dp(ctx), 6.dp(ctx))
                            }
                            background = box(ctx, bg, 12, border, 0.8f)
                            clipToOutline = true
                        }
                        val bmp = tab.thumbnail
                        if (bmp != null && !bmp.isRecycled && tab.url != "about:newtab") {
                            previewFrame.addView(ImageView(ctx).apply {
                                layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                                scaleType = ImageView.ScaleType.CENTER_CROP
                                setImageBitmap(bmp)
                            })
                        } else {
                            val mini = LinearLayout(ctx).apply {
                                orientation = LinearLayout.VERTICAL
                                gravity = Gravity.CENTER
                                setPadding(10.dp(ctx), 10.dp(ctx), 10.dp(ctx), 10.dp(ctx))
                                addView(TextView(ctx).apply {
                                    text = if (tab.isIncognito) "Private" else "POTATO"
                                    textSize = 14f
                                    typeface = Typeface.SERIF
                                    setTypeface(typeface, Typeface.BOLD)
                                    setTextColor(ink)
                                })
                                addView(TextView(ctx).apply {
                                    text = if (tab.url == "about:newtab") "Start Page" else PotatoShields.extractDomain(tab.url).ifBlank { tab.url }
                                    textSize = 10.5f
                                    maxLines = 1
                                    ellipsize = TextUtils.TruncateAt.END
                                    setTextColor(muted)
                                    setPadding(0, 4.dp(ctx), 0, 0)
                                })
                            }
                            previewFrame.addView(mini)
                        }
                        card.addView(previewFrame)

                        // Domain Footer
                        card.addView(TextView(ctx).apply {
                            text = if (tab.url == "about:newtab") "about:newtab" else PotatoShields.extractDomain(tab.url).ifBlank { tab.url }
                            textSize = 10.5f
                            maxLines = 1
                            ellipsize = TextUtils.TruncateAt.END
                            setTextColor(muted)
                            setPadding(10.dp(ctx), 0, 10.dp(ctx), 8.dp(ctx))
                        })

                        row.addView(card)
                    }
                    gridCol.addView(row)
                    i += 2
                }
            }
            scroll.addView(gridCol)
            root.addView(scroll)

            // Edge-Style Bottom Action Dock
            root.addView(View(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1.dp(ctx))
                setBackgroundColor(border)
            })
            val dock = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundColor(surf)
                setPadding(14.dp(ctx), 10.dp(ctx), 14.dp(ctx), 12.dp(ctx))
            }

            val closeAllBtn = TextView(ctx).apply {
                text = "Close All"
                textSize = 12.5f
                setTypeface(null, Typeface.BOLD)
                setTextColor(if (filtered.isEmpty()) muted else accent)
                setPadding(10.dp(ctx), 10.dp(ctx), 10.dp(ctx), 10.dp(ctx))
                isEnabled = filtered.isNotEmpty()
                setOnClickListener { onCloseAllInGroup(viewingPrivate) }
            }

            val newBtn = TextView(ctx).apply {
                text = if (viewingPrivate) "+ Private Tab" else "+ New Tab"
                textSize = 13.5f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = box(ctx, accent, 20)
                setPadding(18.dp(ctx), 11.dp(ctx), 18.dp(ctx), 11.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginStart = 10.dp(ctx)
                    marginEnd = 10.dp(ctx)
                }
                setOnClickListener {
                    onDismiss()
                    onNewTab(viewingPrivate)
                }
            }

            val reopenBtn = TextView(ctx).apply {
                text = "↺ Reopen"
                textSize = 12.5f
                setTypeface(null, Typeface.BOLD)
                setTextColor(if (hasRecentlyClosed) ink else muted)
                alpha = if (hasRecentlyClosed) 1f else 0.4f
                isEnabled = hasRecentlyClosed
                setPadding(10.dp(ctx), 10.dp(ctx), 10.dp(ctx), 10.dp(ctx))
                setOnClickListener {
                    onDismiss()
                    onReopenClosed()
                }
            }

            dock.addView(closeAllBtn)
            dock.addView(newBtn)
            dock.addView(reopenBtn)
            root.addView(dock)
            container.addView(root)
        }

        render()
        container.visibility = View.VISIBLE
    }
}
