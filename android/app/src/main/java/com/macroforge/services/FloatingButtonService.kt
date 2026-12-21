package com.macroforge.services

import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import com.macroforge.data.FloatingButtonConfig
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.system.MacroPermissionChecker
import kotlin.math.abs

/**
 * Draws draggable floating trigger buttons over any app using SYSTEM_ALERT_WINDOW.
 * Tap a button to run its linked macro immediately; drag to reposition anywhere on screen.
 */
class FloatingButtonService : Service() {

    private lateinit var windowManager: WindowManager
    private val activeViews = mutableMapOf<String, View>()

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        rebuildButtons()
        return START_STICKY
    }

    override fun onDestroy() {
        clearAllViews()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun clearAllViews() {
        activeViews.values.forEach { v -> runCatching { windowManager.removeView(v) } }
        activeViews.clear()
    }

    private fun rebuildButtons() {
        clearAllViews()
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }
        val db = MacroDatabase.getInstance(this)
        val enabled = db.getAllFloatingButtons().filter { it.enabled && it.macroId.isNotBlank() }
        if (enabled.isEmpty()) {
            stopSelf()
            return
        }
        for (btn in enabled) {
            attachFloatingButton(btn)
        }
    }

    private fun attachFloatingButton(btn: FloatingButtonConfig) {
        val density = resources.displayMetrics.density
        val sizePx = (52 * density).toInt()
        val parsedColor = runCatching { Color.parseColor(btn.color) }.getOrDefault(Color.parseColor("#EF233C"))

        val bg = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(parsedColor)
            setStroke((2 * density).toInt(), Color.parseColor("#FFFFFF"))
        }

        val view = TextView(this).apply {
            text = btn.label.take(4).uppercase()
            setTextColor(Color.WHITE)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = bg
            elevation = 8f * density
        }

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            sizePx,
            sizePx,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = btn.x
            y = btn.y
        }

        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        var moved = false

        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = params.x
                    startY = params.y
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).toInt()
                    val dy = (event.rawY - downRawY).toInt()
                    if (abs(dx) > 10 || abs(dy) > 10) moved = true
                    params.x = startX + dx
                    params.y = startY + dy
                    runCatching { windowManager.updateViewLayout(view, params) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (moved) {
                        MacroDatabase.getInstance(applicationContext)
                            .updateFloatingButtonPosition(btn.id, params.x, params.y)
                    } else {
                        val appCtx = applicationContext
                        val macro = MacroDatabase.getInstance(appCtx).getMacroById(btn.macroId)
                        if (macro != null &&
                            MacroPermissionChecker.findMissingRequirements(appCtx, macro).isNotEmpty()
                        ) {
                            MacroPermissionChecker.launchPermissionPrompt(appCtx, btn.macroId)
                        } else {
                            MacroEngine.testRunMacro(appCtx, btn.macroId)
                        }
                    }
                    true
                }
                else -> false
            }
        }

        runCatching {
            windowManager.addView(view, params)
            activeViews[btn.id] = view
        }
    }

    companion object {
        fun sync(context: Context) {
            if (!Settings.canDrawOverlays(context)) {
                context.stopService(Intent(context, FloatingButtonService::class.java))
                return
            }
            val db = MacroDatabase.getInstance(context)
            val hasAny = db.getAllFloatingButtons().any { it.enabled && it.macroId.isNotBlank() }
            if (hasAny) {
                context.startService(Intent(context, FloatingButtonService::class.java))
            } else {
                context.stopService(Intent(context, FloatingButtonService::class.java))
            }
        }
    }
}
