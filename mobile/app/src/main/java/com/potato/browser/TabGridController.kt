package com.potato.browser

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.*
import com.potato.browser.WashiUi.color
import com.potato.browser.WashiUi.dp

object TabGridController {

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
        val wasVisible = container.visibility == View.VISIBLE

        fun render() {
            container.removeAllViews()
            val bg = color(ctx, if (viewingPrivate) R.color.private_bg else R.color.washi_bg)
            val surf = color(ctx, if (viewingPrivate) R.color.private_surface else R.color.washi_surface)
            val alt = color(ctx, if (viewingPrivate) R.color.private_surface else R.color.washi_surface_alt)
            val ink = color(ctx, if (viewingPrivate) R.color.private_ink else R.color.washi_ink)
            val muted = color(ctx, if (viewingPrivate) R.color.private_muted else R.color.washi_muted)
            val accent = color(ctx, if (viewingPrivate) R.color.private_accent else R.color.washi_accent)
            val border = color(ctx, R.color.washi_border)

            container.setBackgroundColor(bg)
            val root = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            }

            // Top Switcher Bar
            val topBar = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 10.dp(ctx))
            }

            val normalCount = tabs.count { !it.isIncognito }
            val privateCount = tabs.count { it.isIncognito }

            val segWrap = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                background = WashiUi.roundedBg(ctx, surf, 20, border, 1f)
                setPadding(4.dp(ctx), 4.dp(ctx), 4.dp(ctx), 4.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginEnd = 10.dp(ctx)
                }
            }

            fun segBtn(label: String, iconRes: Int?, selected: Boolean, onTap: () -> Unit): LinearLayout {
                return LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER
                    background = if (selected) WashiUi.roundedBg(ctx, accent, 16) else null
                    setPadding(10.dp(ctx), 8.dp(ctx), 10.dp(ctx), 8.dp(ctx))
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                    if (iconRes != null) {
                        addView(WashiUi.iconView(ctx, iconRes, 15, if (selected) Color.WHITE else ink).apply {
                            (layoutParams as LinearLayout.LayoutParams).marginEnd = 6.dp(ctx)
                        })
                    }
                    addView(TextView(ctx).apply {
                        text = label
                        textSize = 12.5f
                        setTypeface(null, Typeface.BOLD)
                        setTextColor(if (selected) Color.WHITE else ink)
                    })
                    setOnClickListener { onTap() }
                }
            }

            segWrap.addView(segBtn("Tabs ($normalCount)", null, !viewingPrivate) {
                if (viewingPrivate) { viewingPrivate = false; render() }
            })
            segWrap.addView(segBtn("Private ($privateCount)", R.drawable.ic_incognito, viewingPrivate) {
                if (!viewingPrivate) { viewingPrivate = true; render() }
            })

            val doneCard = WashiUi.card(ctx, surf, border, radiusDp = 18, strokeDp = 1f).apply {
                setOnClickListener { onDismiss() }
            }
            doneCard.addView(TextView(ctx).apply {
                text = "Done"
                textSize = 13f
                setTypeface(null, Typeface.BOLD)
                setTextColor(ink)
                setPadding(14.dp(ctx), 8.dp(ctx), 14.dp(ctx), 8.dp(ctx))
            })

            topBar.addView(segWrap)
            topBar.addView(doneCard)
            root.addView(topBar)

            // 2-Column MaterialCardView Tab Grid
            val filtered = tabs.mapIndexed { idx, t -> idx to t }.filter { it.second.isIncognito == viewingPrivate }
            val scroll = ScrollView(ctx).apply {
                overScrollMode = View.OVER_SCROLL_NEVER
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
                    setPadding(24.dp(ctx), 76.dp(ctx), 24.dp(ctx), 40.dp(ctx))
                    addView(WashiUi.iconBadge(
                        ctx,
                        if (viewingPrivate) R.drawable.ic_incognito else R.drawable.ic_globe,
                        boxSizeDp = 56,
                        iconSizeDp = 26,
                        bgColor = surf,
                        tintColor = accent,
                        radiusDp = 18
                    ))
                    addView(TextView(ctx).apply {
                        text = if (viewingPrivate) "Private Vault Empty" else "No Open Tabs"
                        textSize = 18f
                        typeface = Typeface.SERIF
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(ink)
                        setPadding(0, 14.dp(ctx), 0, 6.dp(ctx))
                    })
                    addView(TextView(ctx).apply {
                        text = if (viewingPrivate) "Pages opened in Private tabs leave zero local trace." else "Open a fresh tab to browse."
                        textSize = 13f
                        gravity = Gravity.CENTER
                        setTextColor(muted)
                        setPadding(0, 0, 0, 20.dp(ctx))
                    })
                    addView(WashiUi.pillButton(
                        ctx,
                        if (viewingPrivate) "Open Private Tab" else "New Tab",
                        accent,
                        Color.WHITE
                    ) {
                        onDismiss()
                        onNewTab(viewingPrivate)
                    })
                }
                gridCol.addView(emptyBox)
            } else {
                var i = 0
                while (i < filtered.size) {
                    val row = LinearLayout(ctx).apply {
                        orientation = LinearLayout.HORIZONTAL
                        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                            bottomMargin = 10.dp(ctx)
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
                        val mCard = WashiUi.card(
                            ctx,
                            fill = surf,
                            strokeColor = if (isActive) accent else border,
                            radiusDp = 18,
                            strokeDp = if (isActive) 2.2f else 1f,
                            elevationDp = if (isActive) 4f else 1f
                        ).apply {
                            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                                if (col == 0) marginEnd = 10.dp(ctx)
                            }
                            setOnClickListener {
                                onDismiss()
                                onSelectTab(realIdx)
                            }
                        }

                        val cardInner = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }

                        val header = LinearLayout(ctx).apply {
                            orientation = LinearLayout.HORIZONTAL
                            gravity = Gravity.CENTER_VERTICAL
                            setPadding(10.dp(ctx), 8.dp(ctx), 6.dp(ctx), 6.dp(ctx))
                        }
                        if (tab.isIncognito) {
                            header.addView(WashiUi.iconBadge(ctx, R.drawable.ic_incognito, 22, 13, if (isActive) accent else alt, if (isActive) Color.WHITE else accent, 7).apply {
                                (layoutParams as LinearLayout.LayoutParams).marginEnd = 7.dp(ctx)
                            })
                        } else {
                            header.addView(TextView(ctx).apply {
                                val ch = tab.title.firstOrNull { it.isLetterOrDigit() }?.uppercaseChar()?.toString() ?: "P"
                                text = ch
                                textSize = 10.5f
                                setTypeface(null, Typeface.BOLD)
                                gravity = Gravity.CENTER
                                setTextColor(if (isActive) Color.WHITE else accent)
                                background = WashiUi.roundedBg(ctx, if (isActive) accent else alt, 7)
                                layoutParams = LinearLayout.LayoutParams(22.dp(ctx), 22.dp(ctx)).apply {
                                    marginEnd = 7.dp(ctx)
                                }
                            })
                        }
                        header.addView(TextView(ctx).apply {
                            text = tab.title.ifBlank { "New Tab" }
                            textSize = 12f
                            setTypeface(null, Typeface.BOLD)
                            maxLines = 1
                            ellipsize = TextUtils.TruncateAt.END
                            setTextColor(ink)
                            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                        })
                        header.addView(ImageButton(ctx).apply {
                            setImageResource(R.drawable.ic_close)
                            imageTintList = ColorStateList.valueOf(muted)
                            setBackgroundResource(WashiUi.selectableRippleId(ctx))
                            setPadding(6.dp(ctx), 6.dp(ctx), 6.dp(ctx), 6.dp(ctx))
                            scaleType = ImageView.ScaleType.CENTER_INSIDE
                            layoutParams = LinearLayout.LayoutParams(28.dp(ctx), 28.dp(ctx))
                            setOnClickListener { onCloseTab(realIdx, viewingPrivate) }
                        })
                        cardInner.addView(header)

                        val previewFrame = FrameLayout(ctx).apply {
                            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 152.dp(ctx)).apply {
                                setMargins(6.dp(ctx), 0, 6.dp(ctx), 6.dp(ctx))
                            }
                            background = WashiUi.roundedBg(ctx, bg, 12, border, 0.8f)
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
                            previewFrame.addView(LinearLayout(ctx).apply {
                                orientation = LinearLayout.VERTICAL
                                gravity = Gravity.CENTER
                                setPadding(10.dp(ctx), 10.dp(ctx), 10.dp(ctx), 10.dp(ctx))
                                addView(TextView(ctx).apply {
                                    text = if (tab.isIncognito) "Private" else "POTATO"
                                    textSize = 13.5f
                                    typeface = Typeface.SERIF
                                    setTypeface(typeface, Typeface.BOLD)
                                    setTextColor(ink)
                                })
                                addView(TextView(ctx).apply {
                                    text = if (tab.url == "about:newtab") "Start Page" else PotatoShields.extractDomain(tab.url)
                                    textSize = 10f
                                    maxLines = 1
                                    ellipsize = TextUtils.TruncateAt.END
                                    setTextColor(muted)
                                    setPadding(0, 4.dp(ctx), 0, 0)
                                })
                            })
                        }
                        cardInner.addView(previewFrame)

                        cardInner.addView(TextView(ctx).apply {
                            text = if (tab.url == "about:newtab") "about:newtab" else PotatoShields.extractDomain(tab.url).ifBlank { tab.url }
                            textSize = 10.5f
                            maxLines = 1
                            ellipsize = TextUtils.TruncateAt.END
                            setTextColor(muted)
                            setPadding(10.dp(ctx), 0, 10.dp(ctx), 8.dp(ctx))
                        })

                        mCard.addView(cardInner)
                        row.addView(mCard)
                    }
                    gridCol.addView(row)
                    i += 2
                }
            }
            scroll.addView(gridCol)
            root.addView(scroll)

            root.addView(View(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1.dp(ctx))
                setBackgroundColor(border)
            })
            val dock = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundColor(surf)
                setPadding(14.dp(ctx), 10.dp(ctx), 14.dp(ctx), 14.dp(ctx))
            }

            dock.addView(TextView(ctx).apply {
                text = "Close All"
                textSize = 12.5f
                setTypeface(null, Typeface.BOLD)
                setTextColor(if (filtered.isEmpty()) muted else accent)
                setPadding(10.dp(ctx), 10.dp(ctx), 10.dp(ctx), 10.dp(ctx))
                isEnabled = filtered.isNotEmpty()
                setOnClickListener { onCloseAllInGroup(viewingPrivate) }
            })

            val newBtn = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                background = WashiUi.roundedBg(ctx, accent, 20)
                setPadding(16.dp(ctx), 11.dp(ctx), 16.dp(ctx), 11.dp(ctx))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginStart = 10.dp(ctx)
                    marginEnd = 10.dp(ctx)
                }
                addView(WashiUi.iconView(ctx, R.drawable.ic_plus, 16, Color.WHITE).apply {
                    (layoutParams as LinearLayout.LayoutParams).marginEnd = 6.dp(ctx)
                })
                addView(TextView(ctx).apply {
                    text = if (viewingPrivate) "Private Tab" else "New Tab"
                    textSize = 13.5f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(Color.WHITE)
                })
                setOnClickListener {
                    onDismiss()
                    onNewTab(viewingPrivate)
                }
            }
            dock.addView(newBtn)

            val reopenBtn = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                alpha = if (hasRecentlyClosed) 1f else 0.35f
                isEnabled = hasRecentlyClosed
                setPadding(8.dp(ctx), 10.dp(ctx), 8.dp(ctx), 10.dp(ctx))
                addView(WashiUi.iconView(ctx, R.drawable.ic_history, 16, ink).apply {
                    (layoutParams as LinearLayout.LayoutParams).marginEnd = 4.dp(ctx)
                })
                addView(TextView(ctx).apply {
                    text = "Reopen"
                    textSize = 12.5f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(ink)
                })
                setOnClickListener {
                    onDismiss()
                    onReopenClosed()
                }
            }
            dock.addView(reopenBtn)
            root.addView(dock)
            container.addView(root)
        }

        render()
        container.visibility = View.VISIBLE
        if (!wasVisible) {
            container.alpha = 0f
            container.scaleX = 0.96f
            container.scaleY = 0.96f
            container.animate()
                .alpha(1f)
                .scaleX(1f)
                .scaleY(1f)
                .setDuration(170L)
                .setInterpolator(DecelerateInterpolator())
                .start()
        }
    }
}
