package com.macroforge.widgets

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import java.util.Calendar
import java.util.Locale
import kotlin.math.min

/**
 * Additional flagship clock designs (OnePlus Vertical Stack, Mechanical Flip,
 * Cyber Split, Editorial Serif, and Chrono Ring) rendered proportionally for any widget size.
 */
object WidgetClockStylesRenderer {

    fun drawOnePlusStackedClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        hhStr: String,
        mmStr: String,
        amPm: String,
        use24h: Boolean,
        dayFullStr: String,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        fgColor: Int,
        subColor: Int,
        accent: Int
    ) {
        val isWide = w > h * 1.38f
        val barW = (min(w, h) * 0.022f).coerceIn(4f, 8f)
        val digitSize = (if (isWide) min(h * 0.44f, w * 0.24f) else min(h * 0.37f, w * 0.34f))
            .coerceIn(34f, 150f)

        val boldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = digitSize
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            letterSpacing = -0.04f
        }
        val minPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = digitSize
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            letterSpacing = -0.04f
        }

        val lineGap = digitSize * 0.88f
        val blockH = digitSize * 0.78f + lineGap
        val topY = ((h - blockH) / 2f).coerceAtLeast(h * 0.12f)
        val hourBaseY = topY + digitSize * 0.78f
        val minBaseY = hourBaseY + lineGap

        val hhW = boldPaint.measureText(hhStr)
        val mmW = minPaint.measureText(mmStr)
        val digitsW = maxOf(hhW, mmW)

        val leftX = if (isWide) w * 0.09f else (w - digitsW) / 2f

        // Signature OnePlus vertical accent bar
        val barX = (leftX - barW * 3.2f).coerceAtLeast(w * 0.04f)
        val barRect = RectF(barX, topY + digitSize * 0.08f, barX + barW, minBaseY - digitSize * 0.04f)
        val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        canvas.drawRoundRect(barRect, barW / 2f, barW / 2f, barPaint)

        // Draw hours character-by-character so every '1' glows in OnePlus accent (if no '1', tint first digit slightly or keep crisp accent bar)
        val hasOneInHour = hhStr.contains('1')
        var curX = leftX
        for ((idx, ch) in hhStr.withIndex()) {
            val s = ch.toString()
            boldPaint.color = when {
                ch == '1' -> accent
                !hasOneInHour && idx == 0 -> accent
                else -> fgColor
            }
            canvas.drawText(s, curX, hourBaseY, boldPaint)
            curX += boldPaint.measureText(s)
        }

        // Draw minutes (also highlight '1' if user likes authentic OxygenOS feel, otherwise crisp fg)
        canvas.drawText(mmStr, leftX, minBaseY, minPaint)

        if (!use24h) {
            val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = (digitSize * 0.22f).coerceIn(13f, 26f)
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                letterSpacing = 0.08f
            }
            canvas.drawText(amPm, leftX + mmW + digitSize * 0.12f, minBaseY - 4f, amPaint)
        }

        if (isWide) {
            val rightX = (leftX + digitsW + w * 0.10f).coerceAtMost(w * 0.56f)
            val maxRightW = (w - rightX - w * 0.06f).coerceAtLeast(60f)
            var y = topY + digitSize * 0.36f

            if (showDate) {
                val dayPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = accent
                    textSize = (h * 0.10f).coerceIn(14f, 26f)
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                    letterSpacing = 0.12f
                }
                fitTextSize(dayPaint, dayFullStr, maxRightW, 11f)
                canvas.drawText(dayFullStr, rightX, y, dayPaint)
                y += dayPaint.textSize * 1.45f

                val datePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = fgColor
                    textSize = (h * 0.145f).coerceIn(18f, 36f)
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                }
                fitTextSize(datePaint, dateStr, maxRightW, 13f)
                canvas.drawText(dateStr, rightX, y, datePaint)
                y += datePaint.textSize * 1.40f
            }

            if (statusLine.isNotEmpty()) {
                val stPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = subColor
                    textSize = (h * 0.095f).coerceIn(13f, 24f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                }
                fitTextSize(stPaint, statusLine, maxRightW, 10f)
                canvas.drawText(statusLine, rightX, y, stPaint)
            }
        } else if (showDate || statusLine.isNotEmpty()) {
            val footerParts = listOfNotNull(
                if (showDate) dateStr else null,
                statusLine.takeIf { it.isNotEmpty() }
            ).joinToString(" • ")
            val fPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = (h * 0.075f).coerceIn(12f, 22f)
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            fitTextSize(fPaint, footerParts, w * 0.86f, 10f)
            canvas.drawText(footerParts, w / 2f, (minBaseY + h * 0.12f).coerceAtMost(h * 0.92f), fPaint)
        }
    }

    fun drawRetroFlipClock(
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
        val hasFooter = showDate || statusLine.isNotEmpty()
        val padX = w * 0.07f
        val gap = w * 0.04f
        val tileW = ((w - padX * 2f - gap) / 2f).coerceAtMost(h * 0.82f)
        val tileH = (if (hasFooter) h * 0.64f else h * 0.74f).coerceAtMost(tileW * 1.05f)
        val totalW = tileW * 2f + gap
        val startX = (w - totalW) / 2f
        val topY = if (hasFooter) (h - tileH - h * 0.14f) / 2f else (h - tileH) / 2f

        val cardColor = if (light) Color.parseColor("#E6E6EE") else Color.parseColor("#181820")
        val cardTopShade = if (light) Color.argb(18, 0, 0, 0) else Color.argb(26, 255, 255, 255)
        val borderColor = if (light) Color.parseColor("#CACAD6") else Color.argb(70, 255, 255, 255)
        val hingeColor = if (light) Color.parseColor("#C8C8D4") else Color.parseColor("#07070A")

        val radius = min(tileW, tileH) * 0.15f

        fun drawFlipCard(left: Float, digits: String, badge: String?, tintBorder: Boolean) {
            val rect = RectF(left, topY, left + tileW, topY + tileH)
            val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = cardColor }
            canvas.drawRoundRect(rect, radius, radius, bgPaint)

            // Subtle upper half sheen
            val topHalf = RectF(left, topY, left + tileW, topY + tileH / 2f)
            val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = cardTopShade }
            canvas.save()
            val clip = android.graphics.Path().apply {
                addRoundRect(rect, radius, radius, android.graphics.Path.Direction.CW)
            }
            canvas.clipPath(clip)
            canvas.drawRect(topHalf, sheenPaint)
            canvas.restore()

            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2f
                color = if (tintBorder) Color.argb(115, Color.red(accent), Color.green(accent), Color.blue(accent)) else borderColor
            }
            canvas.drawRoundRect(rect, radius, radius, strokePaint)

            val digPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = fgColor
                textSize = min(tileH * 0.66f, tileW * 0.58f)
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            val fm = digPaint.fontMetrics
            val textY = rect.centerY() - (fm.ascent + fm.descent) / 2f
            canvas.drawText(digits, rect.centerX(), textY, digPaint)

            // Mechanical split hinge line + side notches
            val hingePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = hingeColor
                strokeWidth = (tileH * 0.025f).coerceIn(2.5f, 5f)
            }
            canvas.drawLine(left + 2f, rect.centerY(), left + tileW - 2f, rect.centerY(), hingePaint)

            val notchW = (tileW * 0.035f).coerceIn(4f, 8f)
            val notchH = (tileH * 0.14f).coerceIn(10f, 20f)
            val notchPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
            canvas.drawRoundRect(
                RectF(left, rect.centerY() - notchH / 2f, left + notchW, rect.centerY() + notchH / 2f),
                3f, 3f, notchPaint
            )
            canvas.drawRoundRect(
                RectF(left + tileW - notchW, rect.centerY() - notchH / 2f, left + tileW, rect.centerY() + notchH / 2f),
                3f, 3f, notchPaint
            )

            if (!badge.isNullOrEmpty()) {
                val bPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = accent
                    textSize = (tileH * 0.125f).coerceIn(11f, 20f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                }
                canvas.drawText(badge, left + tileW * 0.08f, topY + tileH * 0.19f, bPaint)
            }
        }

        drawFlipCard(startX, hhStr, if (!use24h) amPm else null, tintBorder = false)
        drawFlipCard(startX + tileW + gap, mmStr, null, tintBorder = true)

        if (hasFooter) {
            val footerBaseline = (topY + tileH + h * 0.145f).coerceAtMost(h * 0.92f)
            drawCompactFooter(canvas, w, h, dateStr, statusLine, showDate, subColor, accent, footerBaseline)
        }
    }

    fun drawCyberSplitClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        hhStr: String,
        mmStr: String,
        amPm: String,
        use24h: Boolean,
        dateStr: String,
        statusLine: String,
        batteryPct: Int,
        showDate: Boolean,
        showBattery: Boolean,
        fgColor: Int,
        subColor: Int,
        accent: Int
    ) {
        val padX = w * 0.07f

        // Top HUD eyebrow
        val hudY = h * 0.19f
        val dotR = (h * 0.024f).coerceIn(3.5f, 6f)
        val accentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        canvas.drawCircle(padX + dotR, hudY - dotR * 1.1f, dotR, accentPaint)

        val hudLabel = if (showDate) "SYS // $dateStr" else "SYS // LIVE"
        val hudPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = subColor
            textSize = (h * 0.085f).coerceIn(12f, 22f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            letterSpacing = 0.08f
        }
        canvas.drawText(hudLabel, padX + dotR * 3.2f, hudY, hudPaint)

        if (!use24h) {
            val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = hudPaint.textSize
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textAlign = Paint.Align.RIGHT
            }
            canvas.drawText(amPm, w - padX, hudY, amPaint)
        }

        // Center split HH / MM with glowing diagonal slash
        val timeSize = min(h * 0.44f, w * 0.25f).coerceIn(34f, 148f)
        val hhPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = timeSize
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val mmPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(210, Color.red(fgColor), Color.green(fgColor), Color.blue(fgColor))
            textSize = timeSize
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }

        val slashW = timeSize * 0.26f
        val hhW = hhPaint.measureText(hhStr)
        val mmW = mmPaint.measureText(mmStr)
        val totalW = hhW + slashW + mmW
        val startX = (w - totalW) / 2f
        val fm = hhPaint.fontMetrics
        val centerY = h * 0.53f
        val baseY = centerY - (fm.ascent + fm.descent) / 2f

        canvas.drawText(hhStr, startX, baseY, hhPaint)

        // Glowing accent slash
        val sx1 = startX + hhW + slashW * 0.72f
        val sy1 = centerY - timeSize * 0.34f
        val sx2 = startX + hhW + slashW * 0.28f
        val sy2 = centerY + timeSize * 0.34f
        val glowSlash = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(85, Color.red(accent), Color.green(accent), Color.blue(accent))
            strokeWidth = (timeSize * 0.11f).coerceIn(6f, 14f)
            strokeCap = Paint.Cap.ROUND
        }
        val coreSlash = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accent
            strokeWidth = (timeSize * 0.055f).coerceIn(3.5f, 7f)
            strokeCap = Paint.Cap.ROUND
        }
        canvas.drawLine(sx1, sy1, sx2, sy2, glowSlash)
        canvas.drawLine(sx1, sy1, sx2, sy2, coreSlash)

        canvas.drawText(mmStr, startX + hhW + slashW, baseY, mmPaint)

        // Bottom segmented battery bar + status text
        val barTop = h * 0.78f
        val barH = (h * 0.042f).coerceIn(5f, 10f)
        if (showBattery && batteryPct >= 0) {
            val segs = 12
            val filled = ((batteryPct / 100f) * segs).toInt().coerceIn(1, segs)
            val segGap = 4f
            val totalBarW = (w - padX * 2f) * 0.44f
            val segW = (totalBarW - segGap * (segs - 1)) / segs
            val dimSeg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb(65, Color.red(subColor), Color.green(subColor), Color.blue(subColor))
            }
            for (i in 0 until segs) {
                val r = RectF(padX + i * (segW + segGap), barTop, padX + i * (segW + segGap) + segW, barTop + barH)
                canvas.drawRoundRect(r, 3f, 3f, if (i < filled) accentPaint else dimSeg)
            }
        }

        if (statusLine.isNotEmpty()) {
            val stPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = (h * 0.082f).coerceIn(11f, 20f)
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textAlign = if (showBattery && batteryPct >= 0) Paint.Align.RIGHT else Paint.Align.CENTER
            }
            val x = if (showBattery && batteryPct >= 0) w - padX else w / 2f
            canvas.drawText(statusLine, x, barTop + barH + 1f, stPaint)
        }
    }

    fun drawEditorialSerifClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        hhStr: String,
        mmStr: String,
        amPm: String,
        use24h: Boolean,
        dayFullStr: String,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        fgColor: Int,
        subColor: Int,
        accent: Int,
        light: Boolean
    ) {
        // Tracked uppercase day + date header
        if (showDate) {
            val headText = "$dayFullStr  •  $dateStr"
            val headPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = subColor
                textSize = (h * 0.082f).coerceIn(12f, 22f)
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                letterSpacing = 0.16f
                textAlign = Paint.Align.CENTER
            }
            fitTextSize(headPaint, headText, w * 0.86f, 10f)
            canvas.drawText(headText, w / 2f, h * 0.23f, headPaint)
        }

        // Giant editorial serif time with accent colon
        val timeSize = min(h * 0.45f, w * 0.24f).coerceIn(36f, 152f)
        val serifPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = timeSize
            typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
        }
        val colonPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accent
            textSize = timeSize * 0.94f
            typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD_ITALIC)
        }

        val hhW = serifPaint.measureText(hhStr)
        val colW = colonPaint.measureText(":")
        val mmW = serifPaint.measureText(mmStr)
        val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accent
            textSize = (timeSize * 0.20f).coerceIn(12f, 24f)
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            letterSpacing = 0.08f
        }
        val amW = if (use24h) 0f else amPaint.measureText(amPm) + timeSize * 0.10f
        val totalW = hhW + colW + mmW + amW
        val startX = (w - totalW) / 2f
        val fm = serifPaint.fontMetrics
        val centerY = if (showDate || statusLine.isNotEmpty()) h * 0.54f else h * 0.52f
        val baseY = centerY - (fm.ascent + fm.descent) / 2f

        canvas.drawText(hhStr, startX, baseY, serifPaint)
        canvas.drawText(":", startX + hhW, baseY - timeSize * 0.04f, colonPaint)
        canvas.drawText(mmStr, startX + hhW + colW, baseY, serifPaint)
        if (!use24h) {
            canvas.drawText(amPm, startX + hhW + colW + mmW + timeSize * 0.10f, baseY - timeSize * 0.08f, amPaint)
        }

        // Bottom minimal tinted capsule pill for status
        if (statusLine.isNotEmpty()) {
            val pillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (light) {
                    Color.argb(28, Color.red(accent), Color.green(accent), Color.blue(accent))
                } else {
                    Color.argb(40, Color.red(accent), Color.green(accent), Color.blue(accent))
                }
            }
            val txtPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = fgColor
                textSize = (h * 0.080f).coerceIn(11f, 20f)
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            fitTextSize(txtPaint, statusLine, w * 0.74f, 10f)
            val tw = txtPaint.measureText(statusLine)
            val pillH = txtPaint.textSize * 1.9f
            val pillW = (tw + pillH * 1.2f).coerceAtMost(w * 0.86f)
            val pillTop = (h * 0.84f - pillH / 2f).coerceAtMost(h - pillH - 8f)
            val pillRect = RectF((w - pillW) / 2f, pillTop, (w + pillW) / 2f, pillTop + pillH)
            canvas.drawRoundRect(pillRect, pillH / 2f, pillH / 2f, pillPaint)

            val pfm = txtPaint.fontMetrics
            val py = pillRect.centerY() - (pfm.ascent + pfm.descent) / 2f
            canvas.drawText(statusLine, w / 2f, py, txtPaint)
        }
    }

    fun drawChronoRingClock(
        canvas: Canvas,
        w: Float,
        h: Float,
        cal: Calendar,
        hhStr: String,
        mmStr: String,
        amPm: String,
        use24h: Boolean,
        dayFullStr: String,
        dateStr: String,
        statusLine: String,
        batteryPct: Int,
        showDate: Boolean,
        showBattery: Boolean,
        fgColor: Int,
        subColor: Int,
        dimColor: Int,
        accent: Int
    ) {
        val isWide = w > h * 1.38f
        val radius = if (isWide) min(h * 0.38f, w * 0.22f) else min(h * 0.34f, w * 0.34f)
        val cx = if (isWide) radius + w * 0.09f else w / 2f
        val cy = if (isWide) h / 2f else h * 0.46f

        val strokeW = (radius * 0.12f).coerceIn(6f, 14f)
        val oval = RectF(cx - radius, cy - radius, cx + radius, cy + radius)

        // Outer minute track
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeW
            color = dimColor
        }
        canvas.drawCircle(cx, cy, radius, trackPaint)

        // Sweeping minute progress arc
        val minute = cal.get(Calendar.MINUTE)
        val minSweep = ((minute / 60f) * 360f).coerceAtLeast(8f)
        val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeW
            strokeCap = Paint.Cap.ROUND
            color = accent
        }
        canvas.drawArc(oval, -90f, minSweep, false, arcPaint)

        // Optional inner subtle battery ring
        if (showBattery && batteryPct >= 0) {
            val innerR = radius - strokeW * 1.55f
            val innerOval = RectF(cx - innerR, cy - innerR, cx + innerR, cy + innerR)
            val innerTrack = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW * 0.42f
                color = Color.argb(45, Color.red(fgColor), Color.green(fgColor), Color.blue(fgColor))
            }
            val innerArc = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW * 0.42f
                strokeCap = Paint.Cap.ROUND
                color = fgColor
            }
            canvas.drawCircle(cx, cy, innerR, innerTrack)
            canvas.drawArc(innerOval, -90f, (batteryPct / 100f) * 360f, false, innerArc)
        }

        // Digital readout inside the ring
        val timeText = "$hhStr:$mmStr"
        val timePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fgColor
            textSize = (radius * 0.46f).coerceIn(18f, 58f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val fm = timePaint.fontMetrics
        val ty = cy - (fm.ascent + fm.descent) / 2f - (if (!use24h) radius * 0.08f else 0f)
        canvas.drawText(timeText, cx, ty, timePaint)

        if (!use24h) {
            val amPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent
                textSize = (radius * 0.21f).coerceIn(10f, 20f)
                typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            canvas.drawText(amPm, cx, cy + radius * 0.34f, amPaint)
        }

        if (isWide) {
            val rightX = cx + radius + w * 0.07f
            val maxW = (w - rightX - w * 0.06f).coerceAtLeast(60f)
            var y = h * 0.34f

            if (showDate) {
                val dayP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = accent
                    textSize = (h * 0.10f).coerceIn(13f, 24f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                    letterSpacing = 0.08f
                }
                fitTextSize(dayP, dayFullStr, maxW, 10f)
                canvas.drawText(dayFullStr, rightX, y, dayP)
                y += dayP.textSize * 1.45f

                val dateP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = fgColor
                    textSize = (h * 0.15f).coerceIn(17f, 34f)
                    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                }
                fitTextSize(dateP, dateStr, maxW, 12f)
                canvas.drawText(dateStr, rightX, y, dateP)
                y += dateP.textSize * 1.45f
            }

            if (statusLine.isNotEmpty()) {
                val stP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = subColor
                    textSize = (h * 0.095f).coerceIn(12f, 22f)
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                }
                fitTextSize(stP, statusLine, maxW, 10f)
                canvas.drawText(statusLine, rightX, y, stP)
            }
        } else if (showDate || statusLine.isNotEmpty()) {
            val footerBaseline = (cy + radius + h * 0.13f).coerceAtMost(h * 0.92f)
            drawCompactFooter(canvas, w, h, dateStr, statusLine, showDate, subColor, accent, footerBaseline)
        }
    }

    private fun drawCompactFooter(
        canvas: Canvas,
        w: Float,
        h: Float,
        dateStr: String,
        statusLine: String,
        showDate: Boolean,
        subColor: Int,
        accent: Int,
        baselineY: Float
    ) {
        val parts = mutableListOf<String>()
        if (showDate) parts.add(dateStr)
        if (statusLine.isNotEmpty()) parts.add(statusLine)
        val combined = parts.joinToString("  •  ")
        if (combined.isEmpty()) return

        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = subColor
            textSize = min(w * 0.034f, h * 0.082f).coerceIn(13f, 26f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        fitTextSize(paint, combined, w * 0.84f, 10f)
        canvas.drawText(combined, w / 2f, baselineY, paint)

        val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        val textW = paint.measureText(combined)
        val dotR = (paint.textSize * 0.24f).coerceIn(3f, 6f)
        canvas.drawCircle(w / 2f - textW / 2f - dotR * 2.4f, baselineY - dotR * 1.2f, dotR, dotPaint)
    }

    private fun fitTextSize(paint: Paint, text: String, maxWidth: Float, minSize: Float) {
        while (paint.measureText(text) > maxWidth && paint.textSize > minSize) {
            paint.textSize -= 1.5f
        }
    }
}
