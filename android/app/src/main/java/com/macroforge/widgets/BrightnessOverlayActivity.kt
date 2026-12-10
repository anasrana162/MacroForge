package com.macroforge.widgets

import android.app.Activity
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import kotlin.math.roundToInt

/**
 * Lightweight translucent floating Brightness Slider popup launched directly over the home screen
 * when tapping a Brightness widget tile — provides true 0-100% smooth finger sliding while
 * staying on the user's wallpaper and immediately syncing all home-screen widgets.
 */
class BrightnessOverlayActivity : Activity() {

    private lateinit var pctText: TextView
    private lateinit var autoBtn: TextView
    private lateinit var seekBar: SeekBar
    private var accentColor: Int = Color.parseColor("#EF233C")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (!Settings.System.canWrite(this)) {
            Toast.makeText(this, "Grant Modify System Settings for brightness", Toast.LENGTH_SHORT).show()
            val perm = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(perm)
            finish()
            return
        }

        accentColor = intent.getIntExtra(EXTRA_ACCENT_COLOR, Color.parseColor("#EF233C"))

        window.apply {
            setBackgroundDrawableResource(android.R.color.transparent)
            clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.argb(105, 0, 0, 0))
            setOnClickListener { finish() }
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = GradientDrawable().apply {
                setColor(Color.argb(242, 16, 16, 22))
                cornerRadius = dp(24).toFloat()
                setStroke(dp(1), Color.argb(95, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor)))
            }
            isClickable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            ).apply {
                marginStart = dp(24)
                marginEnd = dp(24)
            }
        }

        // Header row: Brightness + Live % + AUTO pill
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val titleText = TextView(this).apply {
            text = "BRIGHTNESS"
            setTextColor(Color.parseColor("#A1A1AA"))
            textSize = 11f
            letterSpacing = 0.12f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        header.addView(titleText)

        pctText = TextView(this).apply {
            setTextColor(Color.WHITE)
            textSize = 17f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            setPadding(0, 0, dp(10), 0)
        }
        header.addView(pctText)

        autoBtn = TextView(this).apply {
            text = "AUTO"
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            setPadding(dp(12), dp(6), dp(12), dp(6))
            setOnClickListener { toggleAuto() }
        }
        header.addView(autoBtn)
        card.addView(header)

        // Smooth 0..100 SeekBar
        seekBar = SeekBar(this).apply {
            max = 100
            progressTintList = ColorStateList.valueOf(accentColor)
            thumbTintList = ColorStateList.valueOf(Color.WHITE)
            progressBackgroundTintList = ColorStateList.valueOf(Color.parseColor("#343440"))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(16)
                bottomMargin = dp(10)
            }
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(sb: SeekBar?, progress: Int, fromUser: Boolean) {
                    if (!fromUser) return
                    applyManualBrightness(progress)
                }

                override fun onStartTrackingTouch(sb: SeekBar?) = Unit

                override fun onStopTrackingTouch(sb: SeekBar?) {
                    MacroWidgetUpdater.updateAllWidgets(applicationContext)
                }
            })
        }
        card.addView(seekBar)

        // Quick preset chips row
        val presetsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(4)
            }
        }
        for (lvl in intArrayOf(10, 35, 65, 100)) {
            val chip = TextView(this).apply {
                text = "$lvl%"
                setTextColor(Color.parseColor("#E4E4EC"))
                textSize = 11.5f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                gravity = Gravity.CENTER
                setPadding(0, dp(8), 0, dp(8))
                background = GradientDrawable().apply {
                    setColor(Color.argb(210, 30, 30, 38))
                    cornerRadius = dp(12).toFloat()
                    setStroke(dp(1), Color.argb(40, 255, 255, 255))
                }
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginEnd = if (lvl == 100) 0 else dp(8)
                }
                setOnClickListener {
                    seekBar.progress = lvl
                    applyManualBrightness(lvl)
                    MacroWidgetUpdater.updateAllWidgets(applicationContext)
                }
            }
            presetsRow.addView(chip)
        }
        card.addView(presetsRow)

        root.addView(card)
        setContentView(root)
        syncUiFromSystem()
    }

    private fun isAutoEnabled(): Boolean {
        return Settings.System.getInt(
            contentResolver,
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        ) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
    }

    private fun currentBrightnessPct(): Int {
        val raw = Settings.System.getInt(contentResolver, Settings.System.SCREEN_BRIGHTNESS, 128)
        return ((raw * 100f) / 255f).roundToInt().coerceIn(0, 100)
    }

    private fun syncUiFromSystem() {
        val pct = currentBrightnessPct()
        val auto = isAutoEnabled()
        seekBar.progress = pct
        pctText.text = "$pct%"
        updateAutoButtonVisual(auto)
    }

    private fun applyManualBrightness(pct: Int) {
        val clamped = pct.coerceIn(0, 100)
        val raw = ((clamped * 255f) / 100f).roundToInt().coerceIn(1, 255)
        Settings.System.putInt(
            contentResolver,
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        )
        Settings.System.putInt(contentResolver, Settings.System.SCREEN_BRIGHTNESS, raw)
        pctText.text = "$clamped%"
        updateAutoButtonVisual(false)
        // Also update this overlay window's brightness immediately so the user feels instant feedback
        val lp = window.attributes
        lp.screenBrightness = (clamped / 100f).coerceIn(0.01f, 1f)
        window.attributes = lp
    }

    private fun toggleAuto() {
        val nextAuto = !isAutoEnabled()
        Settings.System.putInt(
            contentResolver,
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            if (nextAuto) Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC else Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        )
        val lp = window.attributes
        lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        window.attributes = lp
        updateAutoButtonVisual(nextAuto)
        pctText.text = "${currentBrightnessPct()}%"
        MacroWidgetUpdater.updateAllWidgets(applicationContext)
    }

    private fun updateAutoButtonVisual(isAuto: Boolean) {
        autoBtn.setTextColor(if (isAuto) Color.WHITE else Color.parseColor("#B4B4C0"))
        autoBtn.background = GradientDrawable().apply {
            setColor(if (isAuto) accentColor else Color.argb(210, 32, 32, 42))
            cornerRadius = dp(99).toFloat()
            if (!isAuto) setStroke(dp(1), Color.argb(55, 255, 255, 255))
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (event.action == MotionEvent.ACTION_OUTSIDE) {
            finish()
            return true
        }
        return super.onTouchEvent(event)
    }

    override fun onPause() {
        super.onPause()
        MacroWidgetUpdater.updateAllWidgets(applicationContext)
        finish()
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).roundToInt()

    companion object {
        const val EXTRA_ACCENT_COLOR = "accent_color"
    }
}
