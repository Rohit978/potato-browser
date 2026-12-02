package com.potato.browser

import android.animation.ArgbEvaluator
import android.animation.ValueAnimator
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.annotation.ColorRes
import androidx.annotation.DrawableRes
import androidx.core.content.ContextCompat
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.card.MaterialCardView

object WashiUi {

    fun Int.dp(ctx: Context): Int = (this * ctx.resources.displayMetrics.density).toInt()
    fun Float.dpF(ctx: Context): Float = this * ctx.resources.displayMetrics.density
    fun color(ctx: Context, @ColorRes res: Int): Int = ContextCompat.getColor(ctx, res)

    fun selectableRippleId(ctx: Context): Int {
        val out = TypedValue()
        ctx.theme.resolveAttribute(android.R.attr.selectableItemBackground, out, true)
        return out.resourceId
    }

    fun roundedBg(
        ctx: Context,
        fill: Int,
        radiusDp: Int,
        strokeColor: Int = 0,
        strokeDp: Float = 0f
    ): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = radiusDp.toFloat().dpF(ctx)
        setColor(fill)
        if (strokeColor != 0 && strokeDp > 0f) {
            setStroke(strokeDp.dpF(ctx).toInt(), strokeColor)
        }
    }

    fun card(
        ctx: Context,
        fill: Int = color(ctx, R.color.washi_surface_alt),
        strokeColor: Int = color(ctx, R.color.washi_border),
        radiusDp: Int = 16,
        strokeDp: Float = 1f,
        elevationDp: Float = 0f,
        clickable: Boolean = true
    ): MaterialCardView = MaterialCardView(ctx).apply {
        radius = radiusDp.toFloat().dpF(ctx)
        setCardBackgroundColor(fill)
        setStrokeColor(ColorStateList.valueOf(strokeColor))
        strokeWidth = strokeDp.dpF(ctx).toInt()
        cardElevation = elevationDp.dpF(ctx)
        isClickable = clickable
        isFocusable = clickable
        if (clickable) {
            setRippleColorResource(R.color.washi_accent_soft)
        }
    }

    fun iconView(
        ctx: Context,
        @DrawableRes iconRes: Int,
        sizeDp: Int = 20,
        tintColor: Int = color(ctx, R.color.washi_ink)
    ): ImageView = ImageView(ctx).apply {
        val px = sizeDp.dp(ctx)
        layoutParams = LinearLayout.LayoutParams(px, px)
        setImageResource(iconRes)
        imageTintList = ColorStateList.valueOf(tintColor)
        scaleType = ImageView.ScaleType.FIT_CENTER
    }

    fun iconBadge(
        ctx: Context,
        @DrawableRes iconRes: Int,
        boxSizeDp: Int = 36,
        iconSizeDp: Int = 18,
        bgColor: Int = color(ctx, R.color.washi_accent_soft),
        tintColor: Int = color(ctx, R.color.washi_accent),
        radiusDp: Int = 11
    ): FrameLayout = FrameLayout(ctx).apply {
        val bx = boxSizeDp.dp(ctx)
        layoutParams = LinearLayout.LayoutParams(bx, bx)
        background = roundedBg(ctx, bgColor, radiusDp)
        addView(ImageView(ctx).apply {
            val ix = iconSizeDp.dp(ctx)
            layoutParams = FrameLayout.LayoutParams(ix, ix).apply { gravity = Gravity.CENTER }
            setImageResource(iconRes)
            imageTintList = ColorStateList.valueOf(tintColor)
            scaleType = ImageView.ScaleType.FIT_CENTER
        })
    }

    fun createSheet(ctx: Context): Pair<BottomSheetDialog, LinearLayout> {
        val dlg = BottomSheetDialog(ctx, R.style.Theme_PotatoBottomSheet)
        val scroll = ScrollView(ctx).apply {
            isFillViewport = true
            overScrollMode = View.OVER_SCROLL_NEVER
        }
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18.dp(ctx), 10.dp(ctx), 18.dp(ctx), 26.dp(ctx))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                setColor(color(ctx, R.color.washi_surface))
                val r = 24f.dpF(ctx)
                cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
            }
        }
        val handle = View(ctx).apply {
            layoutParams = LinearLayout.LayoutParams(36.dp(ctx), 4.dp(ctx)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                bottomMargin = 14.dp(ctx)
            }
            background = roundedBg(ctx, color(ctx, R.color.washi_border), 4)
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

    fun sheetHeader(ctx: Context, title: String, subtitle: String? = null): LinearLayout =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(2.dp(ctx), 0, 2.dp(ctx), 12.dp(ctx))
            addView(TextView(ctx).apply {
                text = title
                textSize = 19f
                typeface = Typeface.SERIF
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(color(ctx, R.color.washi_ink))
            })
            if (!subtitle.isNullOrBlank()) {
                addView(TextView(ctx).apply {
                    text = subtitle
                    textSize = 12f
                    setTextColor(color(ctx, R.color.washi_muted))
                    setPadding(0, 2.dp(ctx), 0, 0)
                })
            }
        }

    fun sectionLabel(ctx: Context, title: String): TextView = TextView(ctx).apply {
        text = title
        textSize = 11f
        letterSpacing = 0.08f
        setTypeface(null, Typeface.BOLD)
        setTextColor(color(ctx, R.color.washi_muted))
        setPadding(4.dp(ctx), 12.dp(ctx), 4.dp(ctx), 6.dp(ctx))
    }

    fun pillButton(
        ctx: Context,
        label: String,
        fill: Int,
        ink: Int,
        onClick: () -> Unit
    ): TextView = TextView(ctx).apply {
        text = label
        textSize = 13f
        setTypeface(null, Typeface.BOLD)
        setTextColor(ink)
        gravity = Gravity.CENTER
        background = roundedBg(ctx, fill, 16)
        setPadding(16.dp(ctx), 11.dp(ctx), 16.dp(ctx), 11.dp(ctx))
        setOnClickListener { onClick() }
    }

    fun statCard(ctx: Context, value: String, label: String, accentColor: Int): MaterialCardView {
        val cView = card(ctx, clickable = false)
        cView.layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginEnd = 8.dp(ctx)
        }
        val inner = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(8.dp(ctx), 12.dp(ctx), 8.dp(ctx), 12.dp(ctx))
            addView(TextView(ctx).apply {
                text = value
                textSize = 18f
                setTypeface(null, Typeface.BOLD)
                setTextColor(accentColor)
            })
            addView(TextView(ctx).apply {
                text = label
                textSize = 11f
                setTextColor(color(ctx, R.color.washi_muted))
            })
        }
        cView.addView(inner)
        return cView
    }

    fun animatedSwitchCard(
        ctx: Context,
        title: String,
        subtitle: String,
        initial: Boolean,
        activeColor: Int = color(ctx, R.color.washi_accent),
        onChange: (Boolean) -> Unit
    ): MaterialCardView {
        var state = initial
        val mCard = card(ctx)
        mCard.layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = 8.dp(ctx)
        }
        val row = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(14.dp(ctx), 12.dp(ctx), 14.dp(ctx), 12.dp(ctx))
        }
        row.addView(LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = 12.dp(ctx)
            }
            addView(TextView(ctx).apply {
                text = title
                textSize = 14f
                setTypeface(null, Typeface.BOLD)
                setTextColor(color(ctx, R.color.washi_ink))
            })
            addView(TextView(ctx).apply {
                text = subtitle
                textSize = 11.5f
                setTextColor(color(ctx, R.color.washi_muted))
            })
        })

        val offTrack = color(ctx, R.color.washi_bg)
        val offThumb = color(ctx, R.color.washi_muted)
        val travel = 20f.dpF(ctx)
        val track = FrameLayout(ctx).apply {
            layoutParams = LinearLayout.LayoutParams(46.dp(ctx), 26.dp(ctx))
            setPadding(3.dp(ctx), 3.dp(ctx), 3.dp(ctx), 3.dp(ctx))
            background = roundedBg(ctx, if (state) activeColor else offTrack, 13, color(ctx, R.color.washi_border), if (state) 0f else 1f)
        }
        val thumb = View(ctx).apply {
            layoutParams = FrameLayout.LayoutParams(20.dp(ctx), 20.dp(ctx)).apply {
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
            }
            translationX = if (state) travel else 0f
            background = roundedBg(ctx, if (state) android.graphics.Color.WHITE else offThumb, 10)
        }
        track.addView(thumb)
        row.addView(track)
        mCard.addView(row)

        mCard.setOnClickListener {
            val next = !state
            state = next
            val fromX = thumb.translationX
            val toX = if (next) travel else 0f
            val fromColor = if (next) offTrack else activeColor
            val toColor = if (next) activeColor else offTrack
            val eval = ArgbEvaluator()
            ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 170L
                interpolator = DecelerateInterpolator()
                addUpdateListener { anim ->
                    val f = anim.animatedFraction
                    thumb.translationX = fromX + (toX - fromX) * f
                    val cNow = eval.evaluate(f, fromColor, toColor) as Int
                    track.background = roundedBg(ctx, cNow, 13, color(ctx, R.color.washi_border), if (next) 0f else f)
                }
                start()
            }
            thumb.background = roundedBg(ctx, if (next) android.graphics.Color.WHITE else offThumb, 10)
            onChange(next)
        }
        return mCard
    }
}
