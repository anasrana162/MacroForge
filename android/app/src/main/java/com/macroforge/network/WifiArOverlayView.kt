package com.macroforge.network

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.util.AttributeSet
import android.view.View
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

data class ArSignalPin(
    val id: Int,
    val x: Float,
    val y: Float,
    val z: Float,
    val rssi: Int,
    val percent: Int,
    val speedMbps: Int,
    val timestamp: Long
)

/**
 * High-DPI, density-scaled AR HUD overlay rendered over the live Camera2 feed.
 * Clips 3D pins safely between the floating top/bottom HUD docks and renders a crisp
 * optical reticle, color-coded glowing signal orbs, strongest-spot compass cue,
 * vertical signal bar, and heading-up mini radar.
 */
class WifiArOverlayView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    private val density = resources.displayMetrics.density
    private fun dp(v: Float): Float = v * density

    var currentRssi: Int = -100
    var currentPercent: Int = 0
    var currentQuality: String = "Offline"
    var currentSpeedMbps: Int = 0
    var connected: Boolean = false

    // Safe vertical bounds (updated by WifiArActivity so pins never overlap top/bottom HUD)
    var safeTopPx: Float = dp(104f)
    var safeBottomPx: Float = dp(126f)

    // User estimated position in meters (East=X, Up=Y, North=Z)
    var userX: Float = 0f
    var userY: Float = 0f
    var userZ: Float = 0f

    // Camera orientation: azimuth (rad, 0=North, +East), pitch (rad, +up), roll (rad)
    var azimuthRad: Float = 0f
    var pitchRad: Float = 0f
    var rollRad: Float = 0f

    private val hFovRad = Math.toRadians(62.0).toFloat()
    val pins = mutableListOf<ArSignalPin>()

    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val trailPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val textBold = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
    }
    private val textMono = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#E4E4EC")
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        // Soft cinematic top & bottom edge scrims so floating HUD stays crisp over bright walls
        drawEdgeScrims(canvas, w, h)

        val focal = (w / 2f) / tan((hFovRad / 2f).toDouble()).toFloat()
        val cx = w / 2f
        val cy = (safeTopPx + (h - safeBottomPx)) * 0.48f

        // Camera basis vectors in world space (East=+X, Up=+Y, North=+Z)
        val sinAz = sin(azimuthRad)
        val cosAz = cos(azimuthRad)
        val sinPi = sin(pitchRad)
        val cosPi = cos(pitchRad)

        val fwdX = sinAz * cosPi
        val fwdY = sinPi
        val fwdZ = cosAz * cosPi

        val rightX = cosAz
        val rightY = 0f
        val rightZ = -sinAz

        val upX = rightY * fwdZ - rightZ * fwdY
        val upY = rightZ * fwdX - rightX * fwdZ
        val upZ = rightX * fwdY - rightY * fwdX

        data class Projected(val pin: ArSignalPin, val sx: Float, val sy: Float, val depth: Float)
        val projectedList = mutableListOf<Projected>()

        for (pin in pins) {
            val dx = pin.x - userX
            val dy = pin.y - userY
            val dz = pin.z - userZ

            val camZ = dx * fwdX + dy * fwdY + dz * fwdZ
            if (camZ < 0.40f) continue

            val camX = dx * rightX + dy * rightY + dz * rightZ
            val camY = dx * upX + dy * upY + dz * upZ

            val sx = cx + (camX / camZ) * focal
            val sy = cy - (camY / camZ) * focal
            if (sx < -dp(60f) || sx > w + dp(60f) || sy < -dp(60f) || sy > h + dp(60f)) continue
            projectedList.add(Projected(pin, sx, sy, camZ))
        }

        // Clip 3D pins & connecting trails strictly inside the safe camera viewport
        canvas.save()
        canvas.clipRect(0f, safeTopPx, w, h - safeBottomPx)

        // 1. Glowing path connectors
        val byId = projectedList.associateBy { it.pin.id }
        trailPaint.strokeWidth = dp(2.2f)
        for (i in 1 until pins.size) {
            val prev = byId[pins[i - 1].id] ?: continue
            val curr = byId[pins[i].id] ?: continue
            val col = signalColor(curr.pin.rssi)
            trailPaint.color = Color.argb(135, Color.red(col), Color.green(col), Color.blue(col))
            canvas.drawLine(prev.sx, prev.sy, curr.sx, curr.sy, trailPaint)
        }

        // 2. Floating 3D AR signal orbs (sorted back-to-front)
        for (proj in projectedList.sortedByDescending { it.depth }) {
            val col = signalColor(proj.pin.rssi)
            val radius = (dp(56f) / proj.depth.coerceIn(1.3f, 6.5f)).coerceIn(dp(20f), dp(34f))

            // Soft radial glow aura
            val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                shader = RadialGradient(
                    proj.sx, proj.sy, radius * 1.75f,
                    Color.argb(125, Color.red(col), Color.green(col), Color.blue(col)),
                    Color.TRANSPARENT,
                    Shader.TileMode.CLAMP
                )
            }
            canvas.drawCircle(proj.sx, proj.sy, radius * 1.75f, glowPaint)

            // Frosted dark glass core
            fillPaint.color = Color.argb(205, 11, 11, 16)
            canvas.drawCircle(proj.sx, proj.sy, radius, fillPaint)

            // Crisp glowing border ring
            strokePaint.color = col
            strokePaint.strokeWidth = dp(2.4f)
            canvas.drawCircle(proj.sx, proj.sy, radius, strokePaint)

            // Centered dBm number + compact unit (guaranteed to stay inside orb)
            textBold.textSize = radius * 0.62f
            textBold.color = Color.WHITE
            val fm = textBold.fontMetrics
            val numY = proj.sy - (fm.ascent + fm.descent) / 2f - radius * 0.16f
            canvas.drawText("${proj.pin.rssi}", proj.sx, numY, textBold)

            textMono.textSize = radius * 0.28f
            textMono.color = col
            canvas.drawText("dBm", proj.sx, proj.sy + radius * 0.56f, textMono)
        }

        canvas.restore()

        // 3. Center Precision Optical Reticle + Detached Quality Pill
        drawCenterReticle(canvas, cx, cy)

        // 4. Right-Side Sleek Signal Heat Bar
        drawSignalHeatBar(canvas, w, h)

        // 5. Strongest Spot Compass Cue
        drawBestSpotArrow(canvas, cx, cy)

        // 6. Bottom-Left Heading-Up Mini Floorplan Radar (cleanly above bottom dock!)
        drawMiniRadar(canvas, h)
    }

    private fun drawEdgeScrims(canvas: Canvas, w: Float, h: Float) {
        val topScrim = Paint().apply {
            shader = LinearGradient(
                0f, 0f, 0f, safeTopPx + dp(28f),
                Color.argb(190, 5, 5, 8),
                Color.TRANSPARENT,
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, 0f, w, safeTopPx + dp(28f), topScrim)

        val botScrim = Paint().apply {
            shader = LinearGradient(
                0f, h - safeBottomPx - dp(36f), 0f, h,
                Color.TRANSPARENT,
                Color.argb(210, 5, 5, 8),
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, h - safeBottomPx - dp(36f), w, h, botScrim)
    }

    private fun drawCenterReticle(canvas: Canvas, cx: Float, cy: Float) {
        val col = if (connected) signalColor(currentRssi) else Color.parseColor("#7C7C88")
        val r = dp(42f)

        // Subtle outer optical ring + dark translucent center
        fillPaint.color = Color.argb(135, 9, 9, 13)
        canvas.drawCircle(cx, cy, r, fillPaint)

        strokePaint.color = Color.argb(65, 255, 255, 255)
        strokePaint.strokeWidth = dp(2.2f)
        canvas.drawCircle(cx, cy, r, strokePaint)

        // Active sweeping signal strength arc
        val sweep = if (connected) (currentPercent / 100f) * 360f else 0f
        strokePaint.color = col
        strokePaint.strokeWidth = dp(3.5f)
        strokePaint.strokeCap = Paint.Cap.ROUND
        canvas.drawArc(RectF(cx - r, cy - r, cx + r, cy + r), -90f, sweep, false, strokePaint)

        // Precision corner viewfinder brackets
        val bDist = r + dp(12f)
        val bLen = dp(10f)
        val bPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(180, 255, 255, 255)
            strokeWidth = dp(1.8f)
            strokeCap = Paint.Cap.ROUND
            style = Paint.Style.STROKE
        }
        val corners = listOf(-1f to -1f, 1f to -1f, -1f to 1f, 1f to 1f)
        for ((sx, sy) in corners) {
            val bx = cx + sx * bDist
            val by = cy + sy * bDist
            canvas.drawLine(bx, by, bx - sx * bLen, by, bPaint)
            canvas.drawLine(bx, by, bx, by - sy * bLen, bPaint)
        }

        // Crisp centered dBm readout inside reticle
        textBold.textSize = dp(24f)
        textBold.color = Color.WHITE
        val fm = textBold.fontMetrics
        val numY = cy - (fm.ascent + fm.descent) / 2f - dp(5f)
        canvas.drawText(if (connected) "$currentRssi" else "--", cx, numY, textBold)

        textMono.textSize = dp(10f)
        textMono.color = col
        canvas.drawText("dBm", cx, cy + dp(19f), textMono)

        // Detached frosted quality pill below reticle (never overflows circle!)
        val pillText = if (connected) "${currentQuality.uppercase()} • $currentPercent%" else "OFFLINE"
        val pPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = col
            textSize = dp(10.5f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            letterSpacing = 0.08f
            textAlign = Paint.Align.CENTER
        }
        val tw = pPaint.measureText(pillText)
        val pillH = dp(24f)
        val pillTop = cy + r + dp(18f)
        val pillRect = RectF(cx - tw / 2f - dp(14f), pillTop, cx + tw / 2f + dp(14f), pillTop + pillH)
        fillPaint.color = Color.argb(185, 10, 10, 14)
        canvas.drawRoundRect(pillRect, pillH / 2f, pillH / 2f, fillPaint)
        strokePaint.color = Color.argb(140, Color.red(col), Color.green(col), Color.blue(col))
        strokePaint.strokeWidth = dp(1.2f)
        canvas.drawRoundRect(pillRect, pillH / 2f, pillH / 2f, strokePaint)
        val pfm = pPaint.fontMetrics
        canvas.drawText(pillText, cx, pillRect.centerY() - (pfm.ascent + pfm.descent) / 2f, pPaint)
    }

    private fun drawSignalHeatBar(canvas: Canvas, w: Float, h: Float) {
        val barW = dp(8f)
        val barH = min(h * 0.28f, dp(190f))
        val left = w - dp(22f)
        val top = (safeTopPx + (h - safeBottomPx) - barH) / 2f
        val rect = RectF(left, top, left + barW, top + barH)

        fillPaint.color = Color.argb(150, 10, 10, 15)
        canvas.drawRoundRect(rect, barW / 2f, barW / 2f, fillPaint)

        val fillH = if (connected) (currentPercent / 100f) * barH else 0f
        if (fillH > dp(4f)) {
            fillPaint.color = signalColor(currentRssi)
            canvas.drawRoundRect(
                RectF(left, top + barH - fillH, left + barW, top + barH),
                barW / 2f, barW / 2f, fillPaint
            )
        }

        strokePaint.color = Color.argb(90, 255, 255, 255)
        strokePaint.strokeWidth = dp(1f)
        canvas.drawRoundRect(rect, barW / 2f, barW / 2f, strokePaint)
    }

    private fun drawBestSpotArrow(canvas: Canvas, cx: Float, cy: Float) {
        if (pins.size < 2) return
        val best = pins.maxByOrNull { it.rssi } ?: return
        val dx = best.x - userX
        val dz = best.z - userZ
        if (sqrt(dx * dx + dz * dz) < 0.8f) return

        val bearing = atan2(dx, dz)
        var rel = bearing - azimuthRad
        while (rel > PI) rel -= (2.0 * PI).toFloat()
        while (rel < -PI) rel += (2.0 * PI).toFloat()
        if (abs(rel) < Math.toRadians(22.0)) return

        val label = if (rel > 0) "STRONGEST ${best.rssi} dBm  →" else "←  STRONGEST ${best.rssi} dBm"
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#22C55E")
            textSize = dp(11f)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val tw = p.measureText(label)
        val pillH = dp(28f)
        val top = cy + dp(94f)
        val rect = RectF(cx - tw / 2f - dp(14f), top, cx + tw / 2f + dp(14f), top + pillH)
        fillPaint.color = Color.argb(200, 9, 9, 13)
        canvas.drawRoundRect(rect, pillH / 2f, pillH / 2f, fillPaint)
        strokePaint.color = Color.parseColor("#22C55E")
        strokePaint.strokeWidth = dp(1.4f)
        canvas.drawRoundRect(rect, pillH / 2f, pillH / 2f, strokePaint)
        val fm = p.fontMetrics
        canvas.drawText(label, cx, rect.centerY() - (fm.ascent + fm.descent) / 2f, p)
    }

    private fun drawMiniRadar(canvas: Canvas, h: Float) {
        val radius = dp(44f)
        val rcx = dp(18f) + radius
        val rcy = h - safeBottomPx - dp(26f) - radius

        fillPaint.color = Color.argb(185, 10, 10, 15)
        canvas.drawCircle(rcx, rcy, radius, fillPaint)

        strokePaint.color = Color.argb(45, 255, 255, 255)
        strokePaint.strokeWidth = dp(1f)
        canvas.drawCircle(rcx, rcy, radius * 0.52f, strokePaint)

        strokePaint.color = Color.argb(120, 255, 255, 255)
        strokePaint.strokeWidth = dp(1.5f)
        canvas.drawCircle(rcx, rcy, radius, strokePaint)

        // Heading-up camera FOV cone
        val conePath = Path().apply {
            moveTo(rcx, rcy)
            val halfFov = hFovRad / 2f
            val rCone = radius * 0.90f
            lineTo(rcx - sin(halfFov) * rCone, rcy - cos(halfFov) * rCone)
            lineTo(rcx + sin(halfFov) * rCone, rcy - cos(halfFov) * rCone)
            close()
        }
        fillPaint.color = Color.argb(48, 239, 35, 60)
        canvas.drawPath(conePath, fillPaint)

        val scalePxPerMeter = radius / 8.5f
        val sinAz = sin(azimuthRad)
        val cosAz = cos(azimuthRad)
        for (pin in pins) {
            val dx = pin.x - userX
            val dz = pin.z - userZ
            val localRight = dx * cosAz - dz * sinAz
            val localFwd = dx * sinAz + dz * cosAz
            val px = rcx + localRight * scalePxPerMeter
            val py = rcy - localFwd * scalePxPerMeter
            if (sqrt((px - rcx) * (px - rcx) + (py - rcy) * (py - rcy)) <= radius - dp(5f)) {
                fillPaint.color = signalColor(pin.rssi)
                canvas.drawCircle(px, py, dp(3.5f), fillPaint)
            }
        }

        // User dot
        fillPaint.color = Color.WHITE
        canvas.drawCircle(rcx, rcy, dp(3.2f), fillPaint)

        // Clean label pill tucked below radar
        textMono.textSize = dp(9.5f)
        textMono.color = Color.argb(210, 255, 255, 255)
        canvas.drawText("MAP • ${pins.size}", rcx, rcy + radius + dp(14f), textMono)
    }

    companion object {
        fun signalColor(rssi: Int): Int = when {
            rssi >= -55 -> Color.parseColor("#22C55E") // Excellent - Emerald
            rssi >= -67 -> Color.parseColor("#06B6D4") // Good - Cyan
            rssi >= -77 -> Color.parseColor("#F59E0B") // Fair - Amber
            else -> Color.parseColor("#EF233C")        // Weak - Crimson
        }
    }
}
