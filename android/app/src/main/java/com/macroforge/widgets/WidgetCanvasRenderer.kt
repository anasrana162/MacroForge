package com.macroforge.widgets

import android.app.WallpaperManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import com.macroforge.data.MacroDatabase
import com.macroforge.data.TriggerContext
import com.macroforge.engine.MagicTextEvaluator
import com.macroforge.system.BankingModeManager
import com.macroforge.system.WifiHelper
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

object WidgetCanvasRenderer {

    private val DOT_FONT: Map<Char, Array<String>> = mapOf(
        '0' to arrayOf("01110", "10001", "10011", "10101", "11001", "10001", "01110"),
        '1' to arrayOf("00100", "01100", "00100", "00100", "00100", "00100", "01110"),
        '2' to arrayOf("01110", "10001", "00001", "00110", "01000", "10000", "11111"),
        '3' to arrayOf("11110", "00001", "00001", "01110", "00001", "00001", "11110"),
        '4' to arrayOf("00010", "00110", "01010", "10010", "11111", "00010", "00010"),
        '5' to arrayOf("11111", "10000", "11110", "00001", "00001", "10001", "01110"),
        '6' to arrayOf("01110", "10000", "11110", "10001", "10001", "10001", "01110"),
        '7' to arrayOf("11111", "00001", "00010", "00100", "01000", "01000", "01000"),
        '8' to arrayOf("01110", "10001", "10001", "01110", "10001", "10001", "01110"),
        '9' to arrayOf("01110", "10001", "10001", "01111", "00001", "00010", "01100"),
        ':' to arrayOf("000", "000", "010", "000", "010", "000", "000")
    )

    fun parseColorSafe(hex: String, fallback: Int): Int {
        return runCatching { Color.parseColor(hex) }.getOrDefault(fallback)
    }

    fun resolveWallpaperAccentColor(context: Context): Int {
        // 1. Prefer live wallpaper dominant/secondary color (API 27+, no storage permission needed)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            val wpColor = runCatching {
                val wc = WallpaperManager.getInstance(context)
                    .getWallpaperColors(WallpaperManager.FLAG_SYSTEM)
                val candidates = listOfNotNull(wc?.primaryColor, wc?.secondaryColor, wc?.tertiaryColor)
                val best = candidates.firstOrNull { c ->
                    val argb = c.toArgb()
                    val hsv = FloatArray(3)
                    Color.colorToHSV(argb, hsv)
                    hsv[1] >= 0.25f && hsv[2] >= 0.25f
                } ?: candidates.firstOrNull()
                best?.toArgb()?.let { argb ->
                    val hsv = FloatArray(3)
                    Color.colorToHSV(argb, hsv)
                    // Ensure good readability on dark widgets without losing the wallpaper hue
                    if (hsv[2] < 0.58f) hsv[2] = 0.72f
                    Color.HSVToColor(hsv)
                }
            }.getOrNull()
            if (wpColor != null) return wpColor
        }
        // 2. Fallback to Android 12+ Material You dynamic system accent
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val monet = runCatching {
                context.getColor(android.R.color.system_accent1_400)
            }.getOrNull()
            if (monet != null) return monet
        }
        return Color.parseColor("#EF233C")
    }

    fun resolveWallpaperAccentHex(context: Context): String {
        val c = resolveWallpaperAccentColor(context)
        return String.format(Locale.US, "#%06X", 0xFFFFFF and c)
    }

    fun resolveWallpaperSurfaceColor(context: Context): Int {
        val accent = resolveWallpaperAccentColor(context)
        // Soft dark glass surface tinted with 16% of the user's wallpaper color
        val r = (12 + (Color.red(accent) - 12) * 0.16f).toInt().coerceIn(8, 56)
        val g = (12 + (Color.green(accent) - 12) * 0.16f).toInt().coerceIn(8, 56)
        val b = (16 + (Color.blue(accent) - 16) * 0.16f).toInt().coerceIn(10, 62)
        return Color.argb(235, r, g, b)
    }

    fun resolveAccentColor(
        context: Context,
        accentValue: String,
        fallback: Int = Color.parseColor("#EF233C")
    ): Int {
        if (accentValue.equals("wallpaper", ignoreCase = true)) {
            return resolveWallpaperAccentColor(context)
        }
        return parseColorSafe(accentValue, fallback)
    }

    fun isLightTheme(theme: String): Boolean = theme == "clean_light"

    fun renderCardBackground(
        context: Context,
        theme: String,
        accentHex: String,
        cornerRadius: Float = 44f,
        width: Int = 840,
        height: Int = 420,
        showBackdropPattern: Boolean = true
    ): Bitmap {
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        drawCardBackdrop(
            context, canvas, width.toFloat(), height.toFloat(),
            theme, accentHex, cornerRadius, showBackdropPattern
        )
        return bmp
    }

    fun renderClockOrStatusWidget(
        context: Context,
        design: JSONObject,
        width: Int = 840,
        height: Int = 420
    ): Bitmap {
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val w = width.toFloat()
        val h = height.toFloat()

        val theme = design.optString("theme", "nothing_dots")
        val accentHex = design.optString("accentColor", "#EF233C")
        val accent = resolveAccentColor(context, accentHex)
        val light = isLightTheme(theme)
        val fgColor = if (light) Color.parseColor("#0B0B0F") else Color.WHITE
        val subColor = if (light) Color.parseColor("#52525B") else Color.parseColor("#D4D4DC")
        val dimColor = if (light) Color.argb(50, 0, 0, 0) else Color.argb(82, 235, 235, 245)
        val cornerRadius = design.optDouble("cornerRadius", 44.0).toFloat().coerceIn(8f, 96f)
        val showBackdropPattern = design.optBoolean("showBackdropPattern", true)
        val showUnlitDots = design.optBoolean("showUnlitDots", true)

        drawCardBackdrop(context, canvas, w, h, theme, accentHex, cornerRadius, showBackdropPattern)

        val kind = design.optString("kind", "clock")
        val clockStyle = design.optString("clockStyle", "nothing_dot")
        val use24h = design.optBoolean("use24h", false)
        val showDate = design.optBoolean("showDate", true)
        val showBattery = design.optBoolean("showBattery", true)
        val showMode = design.optBoolean("showMode", true)
        val showWifi = design.optBoolean("showWifi", false)

        val db = MacroDatabase.getInstance(context)
        val currentMode = db.getCurrentMode()
        val bankingOn = BankingModeManager.isBankingModeActive(context)
        val batteryPct = readBatteryPercent(context)
        val wifiSsid = if (showWifi) WifiHelper.getCurrentSsid(context) else ""

        val cal = Calendar.getInstance()
        val now = Date()
        val hour24 = cal.get(Calendar.HOUR_OF_DAY)
        val hour12 = cal.get(Calendar.HOUR).let { if (it == 0) 12 else it }
        val minute = cal.get(Calendar.MINUTE)
        val amPm = if (hour24 >= 12) "PM" else "AM"
        val hhStr = String.format(Locale.US, "%02d", if (use24h) hour24 else hour12)
        val mmStr = String.format(Locale.US, "%02d", minute)
        val dateStr = SimpleDateFormat("EEE, MMM d", Locale.US).format(now).uppercase(Locale.US)
        val dayFullStr = SimpleDateFormat("EEEE", Locale.US).format(now).uppercase(Locale.US)

        val statusParts = mutableListOf<String>()
        if (showMode) statusParts.add(if (bankingOn) "BANKING" else currentMode.uppercase(Locale.US))
        if (showBattery && batteryPct >= 0) statusParts.add("$batteryPct%")
        if (showWifi && wifiSsid.isNotEmpty()) statusParts.add(wifiSsid)
        val statusLine = statusParts.joinToString("  •  ")

        if (kind == "status") {
            drawStatusCard(
                canvas, w, h, context, db, design,
                currentMode, bankingOn, batteryPct,
                fgColor, subColor, dimColor, accent, light
            )
            return bmp
        }

        when (clockStyle) {
            "oneplus_stack" -> WidgetClockStylesRenderer.drawOnePlusStackedClock(
                canvas, w, h, hhStr, mmStr, amPm, use24h, dayFullStr, dateStr, statusLine,
                showDate, fgColor, subColor, accent
            )
            "retro_flip" -> WidgetClockStylesRenderer.drawRetroFlipClock(
                canvas, w, h, hhStr, mmStr, amPm, use24h, dateStr, statusLine,
                showDate, fgColor, subColor, accent, light
            )
            "cyber_split" -> WidgetClockStylesRenderer.drawCyberSplitClock(
                canvas, w, h, hhStr, mmStr, amPm, use24h, dateStr, statusLine,
                batteryPct, showDate, showBattery, fgColor, subColor, accent
            )
            "editorial_serif" -> WidgetClockStylesRenderer.drawEditorialSerifClock(
                canvas, w, h, hhStr, mmStr, amPm, use24h, dayFullStr, dateStr, statusLine,
                showDate, fgColor, subColor, accent, light
            )
            "ring_chrono" -> WidgetClockStylesRenderer.drawChronoRingClock(
                canvas, w, h, cal, hhStr, mmStr, amPm, use24h, dayFullStr, dateStr, statusLine,
                batteryPct, showDate, showBattery, fgColor, subColor, dimColor, accent
            )
            "pixel_stacked" -> drawPixelStackedClock(
                canvas, w, h, hhStr, mmStr, amPm, use24h, dateStr, statusLine,
                showDate, fgColor, subColor, accent, light
            )
            "pixel_minimal" -> drawPixelMinimalClock(
                canvas, w, h, "$hhStr:$mmStr", amPm, use24h, dateStr, statusLine,
                showDate, fgColor, subColor, accent
            )
            "analog_minimal" -> drawAnalogMinimalClock(
                canvas, w, h, cal, dateStr, statusLine, showDate,
                fgColor, subColor, dimColor, accent, light
            )
            else -> drawNothingDotMatrixClock(
                canvas, w, h, "$hhStr:$mmStr", amPm, use24h, dateStr, statusLine,
                showDate, showUnlitDots, fgColor, subColor, dimColor, accent
            )
        }

        return bmp
    }

    private fun drawCardBackdrop(
        context: Context,
        canvas: Canvas,
        w: Float,
        h: Float,
        theme: String,
        accentHex: String,
        cornerRadius: Float,
        showBackdropPattern: Boolean
    ) {
        if (theme == "transparent") return

        val accent = resolveAccentColor(context, accentHex)
        val rect = RectF(2f, 2f, w - 2f, h - 2f)

        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = when (theme) {
                "wallpaper_tint" -> resolveWallpaperSurfaceColor(context)
                "dark_glass" -> Color.argb(185, 12, 12, 16)
                "clean_light" -> Color.parseColor("#F7F7FA")
                "nothing_dots" -> Color.parseColor("#09090B")
                "crimson_grid" -> Color.parseColor("#0B0B0E")
                else -> Color.parseColor("#111115") // obsidian
            }
        }
        canvas.save()
        val clipPath = android.graphics.Path().apply {
            addRoundRect(rect, cornerRadius, cornerRadius, android.graphics.Path.Direction.CW)
        }
        canvas.clipPath(clipPath)
        canvas.drawRect(rect, bgPaint)

        // Subtle ambient corner glow for flagship glass depth on dark themes
        if (theme != "clean_light") {
            val glowAlpha = when (theme) {
                "wallpaper_tint" -> 58
                "crimson_grid" -> 48
                "dark_glass" -> 38
                else -> 32
            }
            val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                shader = RadialGradient(
                    w * 0.14f, h * 0.12f, maxOf(w, h) * 0.62f,
                    Color.argb(glowAlpha, Color.red(accent), Color.green(accent), Color.blue(accent)),
                    Color.TRANSPARENT,
                    Shader.TileMode.CLAMP
                )
            }
            canvas.drawRect(rect, glowPaint)
        }

        // Subtle geometric patterns matching MacroForge's signature aesthetic (can be hidden by user)
        if (showBackdropPattern) {
            when (theme) {
                "nothing_dots" -> {
                    val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = Color.argb(72, 255, 255, 255)
                    }
                    var y = 16f
                    while (y < h) {
                        var x = 16f
                        while (x < w) {
                            canvas.drawCircle(x, y, 2.5f, dotPaint)
                            x += 26f
                        }
                        y += 26f
                    }
                }
                "crimson_grid", "wallpaper_tint" -> {
                    val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = Color.argb(18, 255, 255, 255)
                        strokeWidth = 1.25f
                    }
                    var x = 0f
                    while (x < w) {
                        canvas.drawLine(x, 0f, x, h, linePaint)
                        x += 40f
                    }
                    var y = 0f
                    while (y < h) {
                        canvas.drawLine(0f, y, w, y, linePaint)
                        y += 40f
                    }
                }
                "obsidian" -> {
                    val diagPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = Color.argb(14, 255, 255, 255)
                        strokeWidth = 2f
                    }
                    var x = -h
                    while (x < w + h) {
                        canvas.drawLine(x, 0f, x + h, h, diagPaint)
                        x += 34f
                    }
                }
            }
        }
        canvas.restore()

        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.2f
            color = when (theme) {
                "clean_light" -> Color.parseColor("#DCDCE4")
                "crimson_grid", "wallpaper_tint" -> Color.argb(
                    110,
                    Color.red(accent),
                    Color.green(accent),
                    Color.blue(accent)
                )
                else -> Color.argb(72, 255, 255, 255)
            }
        }
        canvas.drawRoundRect(rect, cornerRadius, cornerRadius, borderPaint)
    }

    private fun drawNothingDotMatrixClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        timeText: String,
        amPm: String,
        use24h: Boolean,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        showUnlitDots: Boolean,
        fgColor: Int,
        subColor: Int,
        dimColor: Int,
        accent: Int
    ) {
        // Compute dot-matrix dimensions for "HH:MM"
        val chars = timeText.toCharArray()
        val gapCols = 1
        var totalCols = 0
        for (i in chars.indices) {
            totalCols += (DOT_FONT[chars[i]]?.firstOrNull()?.length ?: 5)
            if (i < chars.lastIndex) totalCols += gapCols
        }
        val rows = 7
        val hasFooter = showDate || statusLine.isNotEmpty()
        val amPmReserve = if (use24h) 0f else w * 0.10f
        val availW = (w - amPmReserve) * 0.84f
        val availH = h * (if (hasFooter) 0.56f else 0.66f)
        val cell = min(availW / totalCols, availH / rows)
        val dotRadius = cell * 0.40f
        val matrixH = rows * cell
        val footerGap = if (hasFooter) (cell * 1.45f).coerceIn(18f, 38f) else 0f
        val footerH = if (hasFooter) min(w * 0.034f, h * 0.082f).coerceIn(15f, 28f) else 0f
        val totalContentH = matrixH + footerGap + footerH

        val blockW = totalCols * cell + (if (use24h) 0f else cell * 1.85f)
        val startX = (w - blockW) / 2f
        val startY = ((h - totalContentH) / 2f).coerceAtLeast(h * 0.10f)

        val litPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fgColor }
        val litGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(65, Color.red(fgColor), Color.green(fgColor), Color.blue(fgColor))
        }
        val accentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        val accentGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(95, Color.red(accent), Color.green(accent), Color.blue(accent))
        }
        val dimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = dimColor }

        var colCursor = 0
        for (ch in chars) {
            val glyph = DOT_FONT[ch] ?: continue
            val cols = glyph[0].length
            for (r in 0 until rows) {
                for (c in 0 until cols) {
                    val cx = startX + (colCursor + c + 0.5f) * cell
                    val cy = startY + (r + 0.5f) * cell
                    val isLit = glyph[r][c] == '1'
                    if (isLit && ch == ':') {
                        canvas.drawCircle(cx, cy, dotRadius * 1.32f, accentGlowPaint)
                        canvas.drawCircle(cx, cy, dotRadius, accentPaint)
                    } else if (isLit) {
                        canvas.drawCircle(cx, cy, dotRadius * 1.22f, litGlowPaint)
                        canvas.drawCircle(cx, cy, dotRadius, litPaint)
                    } else if (showUnlitDots) {
                        canvas.drawCircle(cx, cy, dotRadius * 0.92f, dimPaint)
                    }
                }
            }
            colCursor += cols + gapCols
        }

        if (!use24h) {
            val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = cell * 1.18f
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            }
            canvas.drawText(amPm, startX + totalCols * cell + cell * 0.45f, startY + matrixH - 2f, amPaint)
        }

        if (hasFooter) {
            val footerBaselineY = (startY + matrixH + footerGap + footerH * 0.78f).coerceAtMost(h * 0.91f)
            drawFooterMeta(canvas, w, h, dateStr, statusLine, showDate, subColor, accent, footerBaselineY)
        }
    }

    private fun drawPixelStackedClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        hhStr: String,
        mmStr: String,
        amPm: String,
        use24h: Boolean,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        fgColor: Int,
        subColor: Int,
        accent: Int,
        light: Boolean
    ) {
        // Left bold stacked pill (classic Pixel giant 2-line clock)
        val pillSize = min(h * 0.80f, w * 0.42f)
        val pillLeft = 42f
        val pillTop = (h - pillSize) / 2f
        val pillRect = RectF(pillLeft, pillTop, pillLeft + pillSize, pillTop + pillSize)
        val pillBg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (light) Color.argb(30, Color.red(accent), Color.green(accent), Color.blue(accent))
            else Color.argb(46, Color.red(accent), Color.green(accent), Color.blue(accent))
        }
        canvas.drawRoundRect(pillRect, pillSize * 0.28f, pillSize * 0.28f, pillBg)

        val hourPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = pillSize * 0.44f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val minPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accent
            textSize = pillSize * 0.44f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val cx = pillRect.centerX()
        canvas.drawText(hhStr, cx, pillTop + pillSize * 0.46f, hourPaint)
        canvas.drawText(mmStr, cx, pillTop + pillSize * 0.86f, minPaint)

        // Right side metadata column
        val rightX = pillRect.right + 40f
        var curY = h * 0.36f
        if (showDate) {
            val datePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = fgColor
                textSize = 40f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(dateStr, rightX, curY, datePaint)
            curY += 54f
        }
        if (!use24h) {
            val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = 28f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(amPm, rightX, curY, amPaint)
            curY += 46f
        }
        if (statusLine.isNotEmpty()) {
            val stPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = 27f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(statusLine, rightX, curY, stPaint)
        }
    }

    private fun drawPixelMinimalClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        timeText: String,
        amPm: String,
        use24h: Boolean,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        fgColor: Int,
        subColor: Int,
        accent: Int
    ) {
        val padX = 48f
        if (showDate) {
            val dPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = 30f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                letterSpacing = 0.08f
            }
            canvas.drawText(dateStr, padX, h * 0.24f, dPaint)
        }

        val timePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = h * 0.42f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val timeY = h * 0.68f
        canvas.drawText(timeText, padX, timeY, timePaint)

        if (!use24h) {
            val tw = timePaint.measureText(timeText)
            val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = 34f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(amPm, padX + tw + 16f, timeY - 12f, amPaint)
        }

        if (statusLine.isNotEmpty()) {
            val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
            canvas.drawCircle(padX + 8f, h * 0.85f - 8f, 7f, dotPaint)
            val sPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = 26f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(statusLine, padX + 28f, h * 0.85f, sPaint)
        }
    }

    private fun drawAnalogMinimalClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        cal: Calendar,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        fgColor: Int,
        subColor: Int,
        dimColor: Int,
        accent: Int,
        light: Boolean
    ) {
        val radius = min(h * 0.40f, w * 0.22f)
        val cx = radius + 60f
        val cy = h / 2f

        val dialBg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (light) Color.parseColor("#EAEAF0") else Color.parseColor("#18181F")
        }
        canvas.drawCircle(cx, cy, radius, dialBg)

        val dialRim = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 3f
            color = dimColor
        }
        canvas.drawCircle(cx, cy, radius, dialRim)

        // 12 hour tick marks
        for (i in 0 until 12) {
            val angle = Math.toRadians(i * 30.0 - 90.0)
            val isCardinal = i % 3 == 0
            val inner = radius * if (isCardinal) 0.78f else 0.86f
            val outer = radius * 0.93f
            val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (i == 0) accent else if (isCardinal) fgColor else subColor
                strokeWidth = if (isCardinal) 5f else 2.5f
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawLine(
                cx + (inner * cos(angle)).toFloat(),
                cy + (inner * sin(angle)).toFloat(),
                cx + (outer * cos(angle)).toFloat(),
                cy + (outer * sin(angle)).toFloat(),
                tickPaint
            )
        }

        val hr = cal.get(Calendar.HOUR)
        val min = cal.get(Calendar.MINUTE)
        val hrAngle = Math.toRadians(((hr + min / 60.0) * 30.0) - 90.0)
        val minAngle = Math.toRadians((min * 6.0) - 90.0)

        val hrPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            strokeWidth = 10f
            strokeCap = Paint.Cap.ROUND
        }
        canvas.drawLine(
            cx, cy,
            cx + (radius * 0.50f * cos(hrAngle)).toFloat(),
            cy + (radius * 0.50f * sin(hrAngle)).toFloat(),
            hrPaint
        )

        val minPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accent
            strokeWidth = 6f
            strokeCap = Paint.Cap.ROUND
        }
        canvas.drawLine(
            cx, cy,
            cx + (radius * 0.74f * cos(minAngle)).toFloat(),
            cy + (radius * 0.74f * sin(minAngle)).toFloat(),
            minPaint
        )

        val capPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        canvas.drawCircle(cx, cy, 9f, capPaint)

        // Right column date + digital readout + status
        val rightX = cx + radius + 48f
        val digital = String.format(
            Locale.US, "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY), min
        )
        val digPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = 62f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        canvas.drawText(digital, rightX, h * 0.44f, digPaint)

        if (showDate) {
            val dPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = 30f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(dateStr, rightX, h * 0.62f, dPaint)
        }
        if (statusLine.isNotEmpty()) {
            val sPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = 26f
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            }
            canvas.drawText(statusLine, rightX, h * 0.78f, sPaint)
        }
    }

    private fun drawStatusCard(
        canvas: Canvas,
        w: Float,
        h: Float,
        context: Context,
        db: MacroDatabase,
        design: JSONObject,
        currentMode: String,
        bankingOn: Boolean,
        batteryPct: Int,
        fgColor: Int,
        subColor: Int,
        dimColor: Int,
        accent: Int,
        light: Boolean
    ) {
        val padX = w * 0.05f
        val padY = h * 0.085f
        val title = design.optString("name", "SYSTEM TELEMETRY").uppercase(Locale.US)
        val template = design.optString(
            "magicTemplate",
            "Mode: [mode] • [battery]%\nWi-Fi: [wifi_ssid]\nStorage Free: [storage_free]"
        )
        val (freeGb, storageUsedFraction) = readStorageStats()
        val evaluated = MagicTextEvaluator.evaluate(
            template = template,
            context = context,
            db = db,
            macro = null,
            triggerContext = TriggerContext("widget.refresh"),
            systemOverrides = mapOf("storage_free" to freeGb)
        )

        val showHeaderFlag = design.optBoolean("showHeader", true)
        val showTitle = design.optBoolean("showTitle", true)
        val showMode = design.optBoolean("showMode", true)
        val showBatteryGauge = design.optBoolean("showBattery", true)
        val hasHeader = showHeaderFlag && (showTitle || showMode)

        val coreDot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }

        // 1. Optional Top HUD Header Row: glowing live dot + spaced title + right active mode capsule
        val headerH = if (hasHeader) (h * 0.16f).coerceIn(26f, 48f) else 0f
        if (hasHeader) {
            val headerCy = padY + headerH * 0.5f

            if (showTitle) {
                val dotR = (headerH * 0.17f).coerceIn(4f, 7f)
                val glowDot = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.argb(85, Color.red(accent), Color.green(accent), Color.blue(accent))
                }
                canvas.drawCircle(padX + dotR, headerCy, dotR * 1.9f, glowDot)
                canvas.drawCircle(padX + dotR, headerCy, dotR, coreDot)

                val headPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = fgColor
                    textSize = (headerH * 0.46f).coerceIn(13f, 22f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                    letterSpacing = 0.10f
                }
                val hfm = headPaint.fontMetrics
                canvas.drawText(title.take(24), padX + dotR * 3.6f, headerCy - (hfm.ascent + hfm.descent) / 2f, headPaint)
            }

            if (showMode) {
                val badgeText = if (bankingOn) "BANKING" else currentMode.uppercase(Locale.US)
                val badgeTxtPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = accent
                    textSize = (headerH * 0.40f).coerceIn(11f, 18f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                    letterSpacing = 0.08f
                    textAlign = Paint.Align.CENTER
                }
                val badgeW = (badgeTxtPaint.measureText(badgeText) + headerH * 0.9f).coerceAtMost(w * 0.34f)
                val badgeH = headerH * 0.80f
                val badgeRect = RectF(w - padX - badgeW, headerCy - badgeH / 2f, w - padX, headerCy + badgeH / 2f)
                val badgeBg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = Color.argb(if (light) 28 else 42, Color.red(accent), Color.green(accent), Color.blue(accent))
                }
                val badgeBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE
                    strokeWidth = 1.6f
                    color = Color.argb(120, Color.red(accent), Color.green(accent), Color.blue(accent))
                }
                canvas.drawRoundRect(badgeRect, badgeH / 2f, badgeH / 2f, badgeBg)
                canvas.drawRoundRect(badgeRect, badgeH / 2f, badgeH / 2f, badgeBorder)
                val bfm = badgeTxtPaint.fontMetrics
                canvas.drawText(badgeText, badgeRect.centerX(), badgeRect.centerY() - (bfm.ascent + bfm.descent) / 2f, badgeTxtPaint)
            }
        }

        // 2. Main Bento Body
        val bodyTop = if (hasHeader) padY + headerH + (h * 0.045f) else padY
        val bodyBottom = h - padY
        val bodyH = (bodyBottom - bodyTop).coerceAtLeast(48f)
        val showSideGauge = showBatteryGauge && w >= h * 1.28f && batteryPct >= 0
        val colGap = w * 0.032f
        val gaugeW = if (showSideGauge) (w - padX * 2f) * 0.31f else 0f
        val leftAreaW = if (showSideGauge) (w - padX * 2f - gaugeW - colGap) else (w - padX * 2f)

        val tileFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (light) Color.argb(18, 0, 0, 0) else Color.argb(26, 255, 255, 255)
        }
        val tileStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.5f
            color = if (light) Color.argb(30, 0, 0, 0) else Color.argb(36, 255, 255, 255)
        }

        // Parse lines into sleek bento metric tiles
        val rawLines = evaluated.split("\n").map { it.trim() }.filter { it.isNotEmpty() }.take(3)
        val displayLines = if (rawLines.isEmpty()) listOf("Status: Ready") else rawLines
        val rowGap = (bodyH * 0.06f).coerceIn(6f, 12f)
        val tileH = ((bodyH - rowGap * (displayLines.size - 1)) / displayLines.size).coerceAtLeast(24f)
        val tileR = (tileH * 0.26f).coerceIn(10f, 20f)

        displayLines.forEachIndexed { idx, line ->
            val top = bodyTop + idx * (tileH + rowGap)
            val rect = RectF(padX, top, padX + leftAreaW, top + tileH)
            canvas.drawRoundRect(rect, tileR, tileR, tileFill)
            canvas.drawRoundRect(rect, tileR, tileR, tileStroke)

            // Crisp left accent indicator pill inside each bento tile
            val barW = 4.5f
            val barPadV = tileH * 0.22f
            val barRect = RectF(rect.left + 10f, rect.top + barPadV, rect.left + 10f + barW, rect.bottom - barPadV)
            val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (idx == 0) accent else Color.argb(165, Color.red(accent), Color.green(accent), Color.blue(accent))
            }
            canvas.drawRoundRect(barRect, 3f, 3f, barPaint)

            val innerLeft = rect.left + 24f
            val innerRight = rect.right - 14f
            val maxTextW = (innerRight - innerLeft).coerceAtLeast(40f)
            val colonIdx = line.indexOf(':')
            val isStorageLine = line.contains("storage", ignoreCase = true) || line.contains("GB", ignoreCase = true)

            if (colonIdx in 1..20 && colonIdx < line.lastIndex) {
                val keyText = line.substring(0, colonIdx).trim().uppercase(Locale.US)
                val valText = line.substring(colonIdx + 1).trim()

                val kPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = subColor
                    textSize = (tileH * 0.23f).coerceIn(9.5f, 15f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                    letterSpacing = 0.08f
                }
                val vPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = fgColor
                    textSize = (tileH * (if (idx == 0) 0.40f else 0.36f)).coerceIn(13f, 26f)
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                }
                while (vPaint.measureText(valText) > maxTextW && vPaint.textSize > 11f) {
                    vPaint.textSize -= 1f
                }

                if (isStorageLine && storageUsedFraction >= 0f && tileH >= 44f) {
                    canvas.drawText(keyText, innerLeft, rect.top + tileH * 0.30f, kPaint)
                    canvas.drawText(valText, innerLeft, rect.top + tileH * 0.67f, vPaint)

                    // Mini horizontal storage bar along bottom of the storage tile
                    val progY = rect.bottom - tileH * 0.16f
                    val progH = (tileH * 0.085f).coerceIn(3.5f, 6f)
                    val trackR = RectF(innerLeft, progY, innerRight, progY + progH)
                    val fillR = RectF(innerLeft, progY, innerLeft + (innerRight - innerLeft) * storageUsedFraction.coerceIn(0.06f, 1f), progY + progH)
                    canvas.drawRoundRect(trackR, progH / 2f, progH / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = dimColor })
                    canvas.drawRoundRect(fillR, progH / 2f, progH / 2f, coreDot)
                } else {
                    canvas.drawText(keyText, innerLeft, rect.top + tileH * 0.34f, kPaint)
                    canvas.drawText(valText, innerLeft, rect.top + tileH * 0.78f, vPaint)
                }
            } else {
                val vPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = if (idx == 0) fgColor else subColor
                    textSize = (tileH * 0.40f).coerceIn(13f, 26f)
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                }
                while (vPaint.measureText(line) > maxTextW && vPaint.textSize > 11f) {
                    vPaint.textSize -= 1f
                }
                val fm = vPaint.fontMetrics
                canvas.drawText(line, innerLeft, rect.centerY() - (fm.ascent + fm.descent) / 2f, vPaint)
            }
        }

        // 3. Right Side Circular Battery / Power Gauge Bento Card
        if (showSideGauge) {
            val gRect = RectF(padX + leftAreaW + colGap, bodyTop, w - padX, bodyBottom)
            canvas.drawRoundRect(gRect, 20f, 20f, tileFill)
            canvas.drawRoundRect(gRect, 20f, 20f, tileStroke)

            val gcx = gRect.centerX()
            val gcy = gRect.centerY()
            val radius = (min(gRect.width(), gRect.height()) * 0.36f).coerceAtLeast(20f)
            val strokeW = (radius * 0.18f).coerceIn(6f, 13f)
            val oval = RectF(gcx - radius, gcy - radius, gcx + radius, gcy + radius)

            val trackP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW
                color = dimColor
            }
            val glowArcP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW * 1.55f
                strokeCap = Paint.Cap.ROUND
                color = Color.argb(65, Color.red(accent), Color.green(accent), Color.blue(accent))
            }
            val arcP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW
                strokeCap = Paint.Cap.ROUND
                color = accent
            }

            val sweep = ((batteryPct / 100f) * 360f).coerceIn(10f, 360f)
            canvas.drawCircle(gcx, gcy, radius, trackP)
            canvas.drawArc(oval, -90f, sweep, false, glowArcP)
            canvas.drawArc(oval, -90f, sweep, false, arcP)

            val pctPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = fgColor
                textSize = (radius * 0.52f).coerceIn(15f, 38f)
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            val pfm = pctPaint.fontMetrics
            canvas.drawText(
                "$batteryPct%",
                gcx,
                gcy - (pfm.ascent + pfm.descent) / 2f - radius * 0.08f,
                pctPaint
            )

            val pwrPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = (radius * 0.22f).coerceIn(9f, 14f)
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                letterSpacing = 0.12f
                textAlign = Paint.Align.CENTER
            }
            canvas.drawText("PWR", gcx, gcy + radius * 0.42f, pwrPaint)
        }
    }

    private fun drawFooterMeta(
        canvas: Canvas,
        w: Float,
        h: Float,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        subColor: Int,
        accent: Int,
        baselineY: Float = h * 0.85f
    ) {
        val parts = mutableListOf<String>()
        if (showDate) parts.add(dateStr)
        if (statusLine.isNotEmpty()) parts.add(statusLine)
        val combined = parts.joinToString("  •  ")
        if (combined.isEmpty()) return

        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = subColor
            textSize = min(w * 0.034f, h * 0.082f).coerceIn(15f, 28f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        while (paint.measureText(combined) > w * 0.84f && paint.textSize > 11f) {
            paint.textSize -= 1.5f
        }
        canvas.drawText(combined, w / 2f, baselineY, paint)

        val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        val textW = paint.measureText(combined)
        val dotR = (paint.textSize * 0.24f).coerceIn(3.5f, 6.5f)
        canvas.drawCircle(w / 2f - textW / 2f - dotR * 2.5f, baselineY - dotR * 1.25f, dotR, dotPaint)
    }

    fun renderSliderTileBg(
        width: Int,
        height: Int,
        percent: Int,
        accent: Int,
        light: Boolean,
        hasRightPill: Boolean = false
    ): Bitmap {
        val w = width.coerceAtLeast(160)
        val h = height.coerceAtLeast(64)
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val rect = RectF(1.5f, 1.5f, w - 1.5f, h - 1.5f)
        val radius = h * 0.34f

        // 1. Clean dark/light frosted pill card (no full-height fill colliding with label text)
        val cardPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (light) Color.argb(235, 236, 236, 244) else Color.argb(225, 22, 22, 28)
        }
        canvas.drawRoundRect(rect, radius, radius, cardPaint)

        // 2. Full-width sleek horizontal slider track cleanly positioned along the bottom row
        val padL = 20f
        val padR = 20f
        val trackH = (h * 0.13f).coerceIn(8f, 11f)
        val trackY = h - 18f
        val trackRect = RectF(padL, trackY - trackH / 2f, w - padR, trackY + trackH / 2f)
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (light) Color.argb(40, 0, 0, 0) else Color.argb(48, 255, 255, 255)
        }
        canvas.drawRoundRect(trackRect, trackH / 2f, trackH / 2f, trackPaint)

        // 3. Glowing proportional fill + crisp circular thumb knob
        val pct = percent.coerceIn(0, 100)
        val trackW = (trackRect.right - trackRect.left).coerceAtLeast(10f)
        val fillX = trackRect.left + trackW * (pct / 100f)
        if (pct > 0) {
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                shader = LinearGradient(
                    trackRect.left,
                    0f,
                    fillX.coerceAtLeast(trackRect.left + 1f),
                    0f,
                    Color.argb(185, Color.red(accent), Color.green(accent), Color.blue(accent)),
                    accent,
                    Shader.TileMode.CLAMP
                )
            }
            canvas.drawRoundRect(
                RectF(trackRect.left, trackRect.top, fillX.coerceAtLeast(trackRect.left + trackH), trackRect.bottom),
                trackH / 2f,
                trackH / 2f,
                fillPaint
            )
        }

        val thumbR = (trackH * 0.85f).coerceIn(6f, 9f)
        val thumbGlow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(95, Color.red(accent), Color.green(accent), Color.blue(accent))
        }
        val thumbCx = fillX.coerceIn(trackRect.left + thumbR, trackRect.right - thumbR)
        canvas.drawCircle(thumbCx, trackY, thumbR * 1.45f, thumbGlow)

        val thumbCore = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
        }
        canvas.drawCircle(thumbCx, trackY, thumbR, thumbCore)

        // 4. Crisp outer card border
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.8f
            color = if (light) Color.argb(38, 0, 0, 0) else Color.argb(52, 255, 255, 255)
        }
        canvas.drawRoundRect(rect, radius, radius, strokePaint)
        return bmp
    }

    private fun readBatteryPercent(context: Context): Int {
        return runCatching {
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                ?: return -1
            val lvl = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
            if (lvl < 0) -1 else (lvl * 100) / scale
        }.getOrDefault(-1)
    }

    private fun readStorageStats(): Pair<String, Float> {
        return runCatching {
            val stat = StatFs(Environment.getExternalStorageDirectory().path)
            val freeBytes = stat.availableBlocksLong * stat.blockSizeLong
            val totalBytes = (stat.blockCountLong * stat.blockSizeLong).coerceAtLeast(1L)
            val usedFrac = (1f - (freeBytes.toFloat() / totalBytes.toFloat())).coerceIn(0f, 1f)
            Pair(String.format(Locale.US, "%.1f GB", freeBytes / (1024.0 * 1024.0 * 1024.0)), usedFrac)
        }.getOrDefault(Pair("--", -1f))
    }
}
