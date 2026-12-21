package com.macroforge.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.RemoteViews
import com.macroforge.MainActivity
import com.macroforge.R
import com.macroforge.data.MacroDatabase
import com.macroforge.system.BankingModeManager
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt
import kotlin.math.sqrt

object MacroWidgetUpdater {

    private val CLOCK_BTN_IDS = intArrayOf(
        R.id.cbtn_0, R.id.cbtn_1, R.id.cbtn_2, R.id.cbtn_3
    )

    fun hasAnyPinnedWidgets(context: Context): Boolean {
        val mgr = AppWidgetManager.getInstance(context)
        val panels = mgr.getAppWidgetIds(ComponentName(context, MacroControlPanelWidgetProvider::class.java))
        val clocks = mgr.getAppWidgetIds(ComponentName(context, MacroClockWidgetProvider::class.java))
        return panels.isNotEmpty() || clocks.isNotEmpty()
    }

    fun updateAllWidgets(context: Context) {
        val mgr = AppWidgetManager.getInstance(context)
        val panelIds = mgr.getAppWidgetIds(ComponentName(context, MacroControlPanelWidgetProvider::class.java))
        for (id in panelIds) {
            updateControlPanelWidget(context, mgr, id)
        }
        val clockIds = mgr.getAppWidgetIds(ComponentName(context, MacroClockWidgetProvider::class.java))
        for (id in clockIds) {
            updateClockWidget(context, mgr, id)
        }
    }

    /**
     * Ensures a real saved design exists in SQLite for this appWidgetId so tapping Edit or
     * opening Android's Configure shortcut opens this exact widget inside Widget Studio.
     */
    fun ensureDesignForAppWidget(context: Context, appWidgetId: Int): String {
        val db = MacroDatabase.getInstance(context)
        unDismissWidgetId(db, appWidgetId)
        val mgr = AppWidgetManager.getInstance(context)
        val info = mgr.getAppWidgetInfo(appWidgetId)
        val isPanel = info?.provider?.className == MacroControlPanelWidgetProvider::class.java.name
        val design = resolveOrCreateDesign(context, db, appWidgetId, isPanel)
        val designId = design.optString("id")

        // If another active placed widget shares this exact designId, clone into an independent
        // copy for this appWidgetId so editing one widget never overwrites another!
        val dismissed = getDismissedWidgetIds(db)
        val otherLiveIds = (
            mgr.getAppWidgetIds(ComponentName(context, MacroControlPanelWidgetProvider::class.java)).toList() +
                mgr.getAppWidgetIds(ComponentName(context, MacroClockWidgetProvider::class.java)).toList()
            ).filter { it != appWidgetId && !dismissed.contains(it) }
        val bindings = db.getAllWidgetBindings()
        val sharedWithAnother = otherLiveIds.any { bindings[it] == designId }
        if (sharedWithAnother) {
            val copy = JSONObject(design.toString()).apply {
                remove("id")
                put("name", "${design.optString("name", "Widget")} #$appWidgetId")
            }
            val saved = db.upsertWidgetDesign(copy)
            val newId = saved.optString("id")
            db.bindAppWidgetId(appWidgetId, newId)
            return newId
        }
        return designId
    }

    fun updateControlPanelWidget(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        optionsOverride: Bundle? = null
    ) {
        updateWidgetUnified(context, mgr, appWidgetId, defaultIsPanel = true, optionsOverride = optionsOverride)
    }

    fun updateClockWidget(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        optionsOverride: Bundle? = null
    ) {
        updateWidgetUnified(context, mgr, appWidgetId, defaultIsPanel = false, optionsOverride = optionsOverride)
    }

    private fun updateWidgetUnified(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        defaultIsPanel: Boolean,
        optionsOverride: Bundle? = null
    ) {
        val db = MacroDatabase.getInstance(context)
        val design = resolveOrCreateDesign(context, db, appWidgetId, isPanel = defaultIsPanel)
        val kind = design.optString("kind", if (defaultIsPanel) "control_panel" else "clock")
        if (kind == "control_panel") {
            renderControlPanelWidget(context, mgr, db, appWidgetId, design, optionsOverride)
        } else {
            renderClockOrStatusWidget(context, mgr, db, appWidgetId, design, optionsOverride)
        }
    }

    private fun renderControlPanelWidget(
        context: Context,
        mgr: AppWidgetManager,
        db: MacroDatabase,
        appWidgetId: Int,
        design: JSONObject,
        optionsOverride: Bundle? = null
    ) {
        val designId = design.optString("id", "")

        val opts = optionsOverride ?: mgr.getAppWidgetOptions(appWidgetId)
        val (minWdp, minHdp) = resolveWidgetDpSize(context, opts, defaultW = 300, defaultH = 140)
        val (bmpW, bmpH) = computeBitmapSize(minWdp, minHdp)

        val theme = design.optString("theme", "crimson_grid")
        val accentHex = design.optString("accentColor", "#EF233C")
        val accent = WidgetCanvasRenderer.resolveAccentColor(context, accentHex)
        val light = WidgetCanvasRenderer.isLightTheme(theme)
        val showHeader = design.optBoolean("showHeader", true)
        val showTitle = design.optBoolean("showTitle", true)
        val showMode = design.optBoolean("showMode", true)
        val showEditButton = design.optBoolean("showEditButton", true)
        val showTileLabels = design.optBoolean("showTileLabels", true)
        val showTileSubLabels = design.optBoolean("showTileSubLabels", true)
        val headerVisible = showHeader && (showTitle || showMode || showEditButton)
        val showBackdropPattern = design.optBoolean("showBackdropPattern", true)
        val cornerRadius = design.optDouble("cornerRadius", 40.0).toFloat()

        val views = RemoteViews(context.packageName, R.layout.widget_control_panel)
        val bgBmp = WidgetCanvasRenderer.renderCardBackground(
            context, theme, accentHex, cornerRadius, bmpW, bmpH, showBackdropPattern
        )
        views.setImageViewBitmap(R.id.widget_bg, bgBmp)

        val currentMode = db.getCurrentMode()
        val bankingOn = BankingModeManager.isBankingModeActive(context)

        val editIntent = Intent(context, com.macroforge.WidgetConfigureActivity::class.java).apply {
            action = "com.macroforge.EDIT_WIDGET_$appWidgetId"
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val editPi = PendingIntent.getActivity(
            context,
            ("edit_$appWidgetId").hashCode(),
            editIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        if (headerVisible) {
            views.setViewVisibility(R.id.widget_header, View.VISIBLE)
            views.setViewVisibility(R.id.widget_header_dot, if (showTitle) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_title, if (showTitle) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_status, if (showMode) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_edit_btn, if (showEditButton) View.VISIBLE else View.GONE)

            views.setInt(R.id.widget_header_dot, "setColorFilter", accent)
            views.setTextViewText(R.id.widget_title, design.optString("name", "CONTROL PANEL").uppercase())
            views.setTextColor(R.id.widget_title, if (light) Color.parseColor("#0B0B0F") else Color.WHITE)
            views.setTextViewText(
                R.id.widget_status,
                if (bankingOn) "BANKING" else currentMode.uppercase()
            )
            views.setTextColor(R.id.widget_status, accent)
            views.setTextColor(R.id.widget_edit_btn, if (light) Color.parseColor("#3F3F46") else Color.parseColor("#D4D4DC"))
            views.setOnClickPendingIntent(R.id.widget_edit_btn, editPi)
            views.setOnClickPendingIntent(R.id.widget_title, editPi)
            val modeOpenTile = JSONObject().apply {
                put("type", "system_screen")
                put("target", "modes")
            }
            views.setOnClickPendingIntent(
                R.id.widget_status,
                buildTilePendingIntent(context, appWidgetId * 67 + 61, modeOpenTile)
            )
        } else {
            views.setViewVisibility(R.id.widget_header, View.GONE)
        }

        // Dynamic column count based on user setting (0 = Auto by real widget width!)
        val configuredCols = design.optInt("columns", 0)
        val colsPerRow = if (configuredCols in 2..5) {
            configuredCols
        } else {
            when {
                minWdp < 185 -> 2
                minWdp < 270 -> 3
                minWdp < 380 -> 4
                else -> 5
            }
        }

        // Dynamic max rows based on widget height when autoFitRows is enabled
        val autoFitRows = design.optBoolean("autoFitRows", true)
        val headerH = if (headerVisible) 28 else 0
        val usableH = (minHdp - headerH - 16).coerceAtLeast(48)
        val maxRows = if (autoFitRows) {
            (usableH / 56).coerceIn(1, 6)
        } else {
            6
        }

        val tiles = design.optJSONArray("tiles") ?: JSONArray()
        val tileList = mutableListOf<JSONObject>()
        for (i in 0 until tiles.length().coerceAtMost(20)) {
            tiles.optJSONObject(i)?.let { tileList.add(it) }
        }

        // Pack tiles into rows respecting per-tile span (1 = normal, 2 = wide, 4 = full row)
        val rows = mutableListOf<List<Pair<Int, JSONObject>>>()
        var currentRow = mutableListOf<Pair<Int, JSONObject>>()
        var usedSpan = 0

        for ((idx, tile) in tileList.withIndex()) {
            val rawSpan = tile.optInt("span", 1)
            val span = if (rawSpan >= 4) colsPerRow else rawSpan.coerceIn(1, colsPerRow)
            if (usedSpan + span > colsPerRow && currentRow.isNotEmpty()) {
                rows.add(currentRow)
                currentRow = mutableListOf()
                usedSpan = 0
            }
            currentRow.add(Pair(idx, tile))
            usedSpan += span
            if (usedSpan >= colsPerRow) {
                rows.add(currentRow)
                currentRow = mutableListOf()
                usedSpan = 0
            }
        }
        if (currentRow.isNotEmpty()) {
            rows.add(currentRow)
        }

        val visibleRows = rows.take(maxRows)
        views.removeAllViews(R.id.widget_rows_container)

        for (rowItems in visibleRows) {
            val rowRv = RemoteViews(context.packageName, R.layout.widget_panel_row)
            for ((tileIdx, tile) in rowItems) {
                val rawSpan = tile.optInt("span", 1)
                val label = tile.optString("label", "Tile ${tileIdx + 1}")
                val type = tile.optString("type", "macro")
                val target = tile.optString("target", "")
                val isBrightnessSlider = type == "brightness"

                if (isBrightnessSlider) {
                    val isFull = rawSpan >= 2 || rowItems.size == 1
                    val sliderLayout = if (isFull) {
                        R.layout.widget_panel_tile_slider_full
                    } else {
                        R.layout.widget_panel_tile_slider_2x
                    }
                    val tileRv = RemoteViews(context.packageName, sliderLayout)
                    val pct = resolveLiveSliderPercent(context, "brightness")
                    val sliderBmp = WidgetCanvasRenderer.renderSliderTileBg(
                        width = if (isFull) 440 else 240,
                        height = 96,
                        percent = pct,
                        accent = accent,
                        light = light,
                        hasRightPill = isFull
                    )
                    tileRv.setImageViewBitmap(R.id.slider_bg, sliderBmp)
                    tileRv.setImageViewResource(R.id.tile_icon, resolveTileIconRes(context, type))
                    val fgColor = if (light) Color.parseColor("#0B0B0F") else Color.WHITE
                    val subColor = if (light) Color.parseColor("#52525E") else Color.parseColor("#D4D4DC")
                    tileRv.setInt(R.id.tile_icon, "setColorFilter", accent)
                    tileRv.setTextViewText(R.id.tile_label, label)
                    tileRv.setTextColor(R.id.tile_label, fgColor)
                    tileRv.setViewVisibility(R.id.tile_label, if (showTileLabels) View.VISIBLE else View.GONE)
                    // Always show live brightness percentage (never duplicate "Auto" next to the AUTO pill)
                    tileRv.setTextViewText(R.id.tile_tag, "$pct%")
                    tileRv.setTextColor(R.id.tile_tag, subColor)
                    tileRv.setViewVisibility(R.id.tile_tag, if (showTileSubLabels) View.VISIBLE else View.GONE)

                    // Wire 10 direct on-widget tap segments along the bottom slider track (ZERO popup!)
                    val segIds = intArrayOf(
                        R.id.slider_seg_0,
                        R.id.slider_seg_1,
                        R.id.slider_seg_2,
                        R.id.slider_seg_3,
                        R.id.slider_seg_4,
                        R.id.slider_seg_5,
                        R.id.slider_seg_6,
                        R.id.slider_seg_7,
                        R.id.slider_seg_8,
                        R.id.slider_seg_9
                    )
                    val levels = intArrayOf(5, 15, 25, 35, 45, 55, 65, 75, 85, 100)
                    for (s in segIds.indices) {
                        val segTile = JSONObject(tile.toString()).apply {
                            put("target", levels[s].toString())
                        }
                        tileRv.setOnClickPendingIntent(
                            segIds[s],
                            buildTilePendingIntent(context, appWidgetId * 313 + tileIdx * 17 + s, segTile)
                        )
                    }

                    if (isFull) {
                        val isAuto = isAutoBrightnessEnabled(context)
                        tileRv.setViewVisibility(R.id.slider_auto_pill, View.VISIBLE)
                        tileRv.setTextViewText(R.id.slider_auto_pill, "AUTO")
                        if (isAuto) {
                            tileRv.setInt(R.id.slider_auto_pill, "setBackgroundResource", R.drawable.widget_tile_active)
                            tileRv.setTextColor(R.id.slider_auto_pill, Color.WHITE)
                        } else {
                            tileRv.setInt(
                                R.id.slider_auto_pill,
                                "setBackgroundResource",
                                if (light) R.drawable.widget_icon_badge_light else R.drawable.widget_icon_badge_dark
                            )
                            tileRv.setTextColor(R.id.slider_auto_pill, subColor)
                        }
                        val autoTile = JSONObject(tile.toString()).apply { put("target", "auto") }
                        tileRv.setOnClickPendingIntent(
                            R.id.slider_auto_pill,
                            buildTilePendingIntent(context, appWidgetId * 313 + tileIdx * 17 + 15, autoTile)
                        )
                    }

                    rowRv.addView(R.id.row_root, tileRv)
                    continue
                }

                val layoutRes = when {
                    rawSpan >= 4 -> R.layout.widget_panel_tile_full
                    rawSpan == 2 || colsPerRow <= 2 -> R.layout.widget_panel_tile_2x
                    else -> R.layout.widget_panel_tile_1x
                }
                val tileRv = RemoteViews(context.packageName, layoutRes)

                val isActive = isTileLiveActive(context, db, currentMode, bankingOn, type, target)
                val tagText = if (isActive && type != "ringer_cycle") {
                    "Active"
                } else {
                    resolveTileBadge(context, db, type, target)
                }
                val onAccentFg = if (isLightColor(accent)) Color.parseColor("#0B0B0F") else Color.WHITE
                val onAccentSub = if (isLightColor(accent)) Color.parseColor("#3F3F46") else Color.parseColor("#E6FFFFFF")

                tileRv.setImageViewResource(R.id.tile_icon, resolveTileIconRes(context, type))
                tileRv.setTextViewText(R.id.tile_tag, tagText)
                tileRv.setViewVisibility(
                    R.id.tile_tag,
                    if (layoutRes == R.layout.widget_panel_tile_1x || !showTileSubLabels) View.GONE else View.VISIBLE
                )
                tileRv.setTextViewText(R.id.tile_label, label)
                tileRv.setViewVisibility(
                    R.id.tile_label,
                    if (showTileLabels) View.VISIBLE else View.GONE
                )

                if (isActive) {
                    tileRv.setImageViewResource(R.id.tile_bg, R.drawable.widget_tile_surface_solid)
                    tileRv.setInt(R.id.tile_bg, "setColorFilter", accent)
                    tileRv.setInt(R.id.tile_icon_badge, "setBackgroundResource", R.drawable.widget_icon_badge_active)
                    tileRv.setInt(R.id.tile_icon, "setColorFilter", onAccentFg)
                    tileRv.setTextColor(R.id.tile_label, onAccentFg)
                    tileRv.setTextColor(R.id.tile_tag, onAccentSub)
                } else {
                    tileRv.setImageViewResource(
                        R.id.tile_bg,
                        if (light) R.drawable.widget_tile_surface_light else R.drawable.widget_tile_surface_dark
                    )
                    tileRv.setInt(R.id.tile_bg, "setColorFilter", 0)
                    tileRv.setInt(
                        R.id.tile_icon_badge,
                        "setBackgroundResource",
                        if (light) R.drawable.widget_icon_badge_light else R.drawable.widget_icon_badge_dark
                    )
                    tileRv.setInt(R.id.tile_icon, "setColorFilter", accent)
                    tileRv.setTextColor(
                        R.id.tile_label,
                        if (light) Color.parseColor("#0B0B0F") else Color.WHITE
                    )
                    tileRv.setTextColor(
                        R.id.tile_tag,
                        if (light) Color.parseColor("#646470") else Color.parseColor("#9E9EAA")
                    )
                }
                tileRv.setOnClickPendingIntent(
                    R.id.tile_root,
                    buildTilePendingIntent(context, appWidgetId * 67 + tileIdx, tile)
                )
                rowRv.addView(R.id.row_root, tileRv)
            }
            views.addView(R.id.widget_rows_container, rowRv)
        }

        mgr.updateAppWidget(appWidgetId, views)
    }

    private fun renderClockOrStatusWidget(
        context: Context,
        mgr: AppWidgetManager,
        db: MacroDatabase,
        appWidgetId: Int,
        design: JSONObject,
        optionsOverride: Bundle? = null
    ) {

        val opts = optionsOverride ?: mgr.getAppWidgetOptions(appWidgetId)
        val (minWdp, minHdp) = resolveWidgetDpSize(context, opts, defaultW = 260, defaultH = 150)

        val theme = design.optString("theme", "nothing_dots")
        val light = WidgetCanvasRenderer.isLightTheme(theme)
        val tiles = design.optJSONArray("tiles") ?: JSONArray()
        val tileCount = tiles.length().coerceAtMost(4)
        val effectiveHdp = if (tileCount > 0) (minHdp - 42).coerceAtLeast(70) else minHdp
        val (bmpW, bmpH) = computeBitmapSize(minWdp, effectiveHdp)

        val isTelemetry = design.optString("kind", "clock") == "status"
        val views = RemoteViews(
            context.packageName,
            if (isTelemetry) R.layout.widget_telemetry else R.layout.widget_clock
        )
        val clockBmp = WidgetCanvasRenderer.renderClockOrStatusWidget(
            context, design, width = bmpW, height = bmpH
        )
        views.setImageViewBitmap(R.id.clock_canvas, clockBmp)

        if (isTelemetry) {
            val showHeaderFlag = design.optBoolean("showHeader", true)
            val showTitle = design.optBoolean("showTitle", true)
            val showMode = design.optBoolean("showMode", true)
            val showBatteryGauge = design.optBoolean("showBattery", true)
            val hasHeader = showHeaderFlag && (showTitle || showMode)
            val showSideGauge = showBatteryGauge && bmpW >= bmpH * 1.28f

            views.setViewVisibility(R.id.telemetry_header_zone, if (hasHeader) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.telemetry_mode_hit, if (showMode) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.telemetry_battery_hit, if (showSideGauge) View.VISIBLE else View.GONE)

            val editIntent = Intent(context, com.macroforge.WidgetConfigureActivity::class.java).apply {
                action = "com.macroforge.EDIT_WIDGET_$appWidgetId"
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val editPi = PendingIntent.getActivity(
                context,
                ("edit_tel_$appWidgetId").hashCode(),
                editIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.telemetry_title_hit, editPi)

            views.setOnClickPendingIntent(
                R.id.telemetry_mode_hit,
                buildTilePendingIntent(
                    context,
                    appWidgetId * 71 + 81,
                    JSONObject().apply { put("type", "system_screen"); put("target", "modes") }
                )
            )
            views.setOnClickPendingIntent(
                R.id.telemetry_battery_hit,
                buildTilePendingIntent(
                    context,
                    appWidgetId * 71 + 82,
                    JSONObject().apply { put("type", "system_screen"); put("target", "battery") }
                )
            )

            val template = design.optString(
                "magicTemplate",
                "Mode: [mode] • [battery]%\nWi-Fi: [wifi_ssid]\nStorage Free: [storage_free]"
            )
            val lines = template.split("\n").map { it.trim() }.filter { it.isNotEmpty() }.take(3)
            val rowIds = intArrayOf(R.id.telemetry_row_0, R.id.telemetry_row_1, R.id.telemetry_row_2)
            for (idx in rowIds.indices) {
                if (idx >= lines.size) {
                    views.setViewVisibility(rowIds[idx], View.GONE)
                    continue
                }
                views.setViewVisibility(rowIds[idx], View.VISIBLE)
                val lineLower = lines[idx].lowercase()
                val targetScreen = when {
                    lineLower.contains("wifi") || lineLower.contains("wi-fi") || lineLower.contains("ssid") || lineLower.contains("network") -> "wifi"
                    lineLower.contains("storage") || lineLower.contains("free") || lineLower.contains("gb") || lineLower.contains("disk") -> "storage"
                    lineLower.contains("mode") || lineLower.contains("dnd") || lineLower.contains("office") || lineLower.contains("banking") -> "modes"
                    lineLower.contains("battery") || lineLower.contains("pwr") || lineLower.contains("charge") -> "battery"
                    else -> "open_app"
                }
                views.setOnClickPendingIntent(
                    rowIds[idx],
                    buildTilePendingIntent(
                        context,
                        appWidgetId * 71 + 85 + idx,
                        JSONObject().apply {
                            put("type", if (targetScreen == "open_app") "open_app" else "system_screen")
                            put("target", targetScreen)
                        }
                    )
                )
            }
        } else {
            val tapTile = JSONObject().apply {
                put("type", design.optString("tapActionType", "clock_app"))
                put("target", design.optString("tapActionTarget", ""))
                put("extra", design.optString("tapActionExtra", ""))
            }
            views.setOnClickPendingIntent(
                R.id.clock_canvas,
                buildTilePendingIntent(context, appWidgetId * 71 + 99, tapTile)
            )
        }

        val currentMode = db.getCurrentMode()
        val bankingOn = BankingModeManager.isBankingModeActive(context)

        if (tileCount > 0) {
            views.setViewVisibility(R.id.clock_actions_row, View.VISIBLE)
            for (i in 0 until 4) {
                if (i >= tileCount) {
                    views.setViewVisibility(CLOCK_BTN_IDS[i], View.GONE)
                    continue
                }
                val tile = tiles.optJSONObject(i) ?: continue
                views.setViewVisibility(CLOCK_BTN_IDS[i], View.VISIBLE)
                val label = tile.optString("label", "Action")
                val type = tile.optString("type", "macro")
                val target = tile.optString("target", "")
                val isActive = isTileLiveActive(context, db, currentMode, bankingOn, type, target)

                views.setTextViewText(CLOCK_BTN_IDS[i], label)
                val bgRes = when {
                    isActive -> R.drawable.widget_tile_active
                    light -> R.drawable.widget_tile_light
                    else -> R.drawable.widget_tile_dark
                }
                views.setInt(CLOCK_BTN_IDS[i], "setBackgroundResource", bgRes)
                views.setTextColor(
                    CLOCK_BTN_IDS[i],
                    if (isActive) Color.WHITE else if (light) Color.parseColor("#0B0B0F") else Color.WHITE
                )
                views.setOnClickPendingIntent(
                    CLOCK_BTN_IDS[i],
                    buildTilePendingIntent(context, appWidgetId * 71 + i, tile)
                )
            }
        } else {
            views.setViewVisibility(R.id.clock_actions_row, View.GONE)
        }

        mgr.updateAppWidget(appWidgetId, views)
    }

    fun requestPinWidget(context: Context, designId: String): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        val mgr = AppWidgetManager.getInstance(context)
        if (!mgr.isRequestPinAppWidgetSupported) return false

        val db = MacroDatabase.getInstance(context)
        val design = db.getWidgetDesignById(designId) ?: return false
        val kind = design.optString("kind", "control_panel")
        val providerClass = if (kind == "control_panel") {
            MacroControlPanelWidgetProvider::class.java
        } else {
            MacroClockWidgetProvider::class.java
        }
        val provider = ComponentName(context, providerClass)

        val callbackIntent = Intent(context, WidgetPinReceiver::class.java).apply {
            action = WidgetPinReceiver.ACTION_WIDGET_PINNED
            putExtra(WidgetPinReceiver.EXTRA_DESIGN_ID, designId)
        }
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val successCallback = PendingIntent.getBroadcast(
            context,
            designId.hashCode(),
            callbackIntent,
            flags
        )
        // Also remember most recently pinned design so onUpdate binds it immediately even before callback fires
        db.setSetting("last_pinned_design_$kind", designId)
        return mgr.requestPinAppWidget(provider, null, successCallback)
    }

    fun getDefaultLauncherPackage(context: Context): String {
        return runCatching {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolved = context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
            resolved?.activityInfo?.packageName ?: ""
        }.getOrDefault("")
    }

    private fun getDismissedWidgetIds(db: MacroDatabase): MutableSet<Int> {
        val raw = db.getSetting("dismissed_widget_ids", "")
        if (raw.isBlank()) return mutableSetOf()
        return raw.split(",").mapNotNull { it.trim().toIntOrNull() }.toMutableSet()
    }

    private fun saveDismissedWidgetIds(db: MacroDatabase, ids: Set<Int>) {
        db.setSetting("dismissed_widget_ids", ids.joinToString(","))
    }

    private fun unDismissWidgetId(db: MacroDatabase, appWidgetId: Int) {
        val dismissed = getDismissedWidgetIds(db)
        if (dismissed.remove(appWidgetId)) {
            saveDismissedWidgetIds(db, dismissed)
        }
    }

    fun onWidgetActiveOrResized(context: Context, appWidgetId: Int) {
        unDismissWidgetId(MacroDatabase.getInstance(context), appWidgetId)
    }

    fun onWidgetDeletedByLauncher(context: Context, appWidgetId: Int) {
        val db = MacroDatabase.getInstance(context)
        db.unbindAppWidgetId(appWidgetId)
        unDismissWidgetId(db, appWidgetId)
    }

    fun removePlacedWidget(context: Context, appWidgetId: Int): Boolean {
        val db = MacroDatabase.getInstance(context)
        db.unbindAppWidgetId(appWidgetId)
        val dismissed = getDismissedWidgetIds(db)
        dismissed.add(appWidgetId)
        saveDismissedWidgetIds(db, dismissed)
        return true
    }

    fun getPlacedWidgets(context: Context): JSONArray {
        val mgr = AppWidgetManager.getInstance(context)
        val db = MacroDatabase.getInstance(context)
        val dismissed = getDismissedWidgetIds(db)
        val panelIds = mgr.getAppWidgetIds(ComponentName(context, MacroControlPanelWidgetProvider::class.java))
        val clockIds = mgr.getAppWidgetIds(ComponentName(context, MacroClockWidgetProvider::class.java))

        // Prune dismissed IDs that the launcher has already garbage-collected
        val liveSet = (panelIds.toList() + clockIds.toList()).toSet()
        if (dismissed.retainAll(liveSet)) {
            saveDismissedWidgetIds(db, dismissed)
        }

        val arr = JSONArray()
        val allVisibleEntries = mutableListOf<Triple<Int, String, String>>()

        fun collect(ids: IntArray, providerKind: String) {
            for (id in ids) {
                if (dismissed.contains(id)) continue
                val designId = db.getDesignIdForAppWidget(id) ?: ""
                allVisibleEntries.add(Triple(id, providerKind, designId))
            }
        }
        collect(panelIds, "control_panel")
        collect(clockIds, "clock")

        val designUseCounts = allVisibleEntries
            .map { it.third }
            .filter { it.isNotEmpty() }
            .groupingBy { it }
            .eachCount()

        for ((id, providerKind, designId) in allVisibleEntries) {
            val design = if (designId.isNotEmpty()) db.getWidgetDesignById(designId) else null
            val opts = mgr.getAppWidgetOptions(id)
            val (wDp, hDp) = resolveWidgetDpSize(context, opts, 260, 140)
            arr.put(JSONObject().apply {
                put("appWidgetId", id)
                put("providerKind", providerKind)
                put("designId", designId)
                put("designKind", design?.optString("kind") ?: providerKind)
                put("designName", design?.optString("name") ?: if (providerKind == "control_panel") "Control Panel" else "Clock Widget")
                put("isSharedDesign", designId.isNotEmpty() && (designUseCounts[designId] ?: 0) > 1)
                put("widthDp", wDp)
                put("heightDp", hDp)
            })
        }
        return arr
    }

    fun assignDesignToAppWidget(context: Context, appWidgetId: Int, designId: String): Boolean {
        val db = MacroDatabase.getInstance(context)
        if (db.getWidgetDesignById(designId) == null) return false
        unDismissWidgetId(db, appWidgetId)
        db.bindAppWidgetId(appWidgetId, designId)
        updateAllWidgets(context)
        return true
    }

    private fun resolveWidgetDpSize(
        context: Context,
        opts: Bundle,
        defaultW: Int,
        defaultH: Int
    ): Pair<Int, Int> {
        val isLandscape = context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        val minW = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
        val maxW = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)
        val minH = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
        val maxH = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)

        // Android AppWidget convention (used by Nova Launcher & Pixel Launcher):
        // Portrait uses (minWidth, maxHeight); Landscape uses (maxWidth, minHeight).
        val w = if (isLandscape) (if (maxW > 0) maxW else minW) else (if (minW > 0) minW else maxW)
        val h = if (isLandscape) (if (minH > 0) minH else maxH) else (if (maxH > 0) maxH else minH)
        return Pair(
            (if (w > 0) w else defaultW).coerceIn(110, 600),
            (if (h > 0) h else defaultH).coerceIn(56, 600)
        )
    }

    private fun computeBitmapSize(widthDp: Int, heightDp: Int): Pair<Int, Int> {
        // Keep total bitmap pixels <= 210,000 (~840 KB ARGB_8888) so Nova Launcher & Binder IPC never reject updates
        val ratio = widthDp.toFloat() / heightDp.coerceAtLeast(40).toFloat()
        val maxPixels = 210_000f
        val idealW = sqrt(maxPixels * ratio).roundToInt().coerceIn(260, 680)
        val idealH = (idealW / ratio).roundToInt().coerceIn(160, 680)
        return Pair(idealW, idealH)
    }

    private fun resolveOrCreateDesign(
        context: Context,
        db: MacroDatabase,
        appWidgetId: Int,
        isPanel: Boolean
    ): JSONObject {
        val boundId = db.getDesignIdForAppWidget(appWidgetId)
        if (!boundId.isNullOrBlank()) {
            db.getWidgetDesignById(boundId)?.let { return it }
        }

        // Gather design IDs already bound to OTHER live (non-dismissed) placed widgets so a newly
        // added widget NEVER steals or shares an already-placed widget's design!
        val mgr = AppWidgetManager.getInstance(context)
        val dismissed = getDismissedWidgetIds(db)
        val liveIds = (
            mgr.getAppWidgetIds(ComponentName(context, MacroControlPanelWidgetProvider::class.java)).toList() +
                mgr.getAppWidgetIds(ComponentName(context, MacroClockWidgetProvider::class.java)).toList()
            ).filter { it != appWidgetId && !dismissed.contains(it) }.toSet()
        val bindings = db.getAllWidgetBindings()
        val usedDesignIds = liveIds.mapNotNull { bindings[it] }.toSet()

        val kindKey = if (isPanel) "last_pinned_design_control_panel" else "last_pinned_design_clock"
        val recentPinId = db.getSetting(kindKey, "")
        if (recentPinId.isNotBlank() && !usedDesignIds.contains(recentPinId)) {
            db.getWidgetDesignById(recentPinId)?.let { design ->
                db.setSetting(kindKey, "") // consume once so future widgets don't reuse it
                db.bindAppWidgetId(appWidgetId, recentPinId)
                return design
            }
        }
        val recentStatusId = if (!isPanel) db.getSetting("last_pinned_design_status", "") else ""
        if (recentStatusId.isNotBlank() && !usedDesignIds.contains(recentStatusId)) {
            db.getWidgetDesignById(recentStatusId)?.let { design ->
                db.setSetting("last_pinned_design_status", "")
                db.bindAppWidgetId(appWidgetId, recentStatusId)
                return design
            }
        }

        // Prefer an UNUSED saved design of matching kind; never bind to one already active on Home Screen
        val all = db.getAllWidgetDesigns()
        val unusedMatch = if (isPanel) {
            all.firstOrNull {
                it.optString("kind") == "control_panel" && !usedDesignIds.contains(it.optString("id"))
            }
        } else {
            all.firstOrNull {
                it.optString("kind") != "control_panel" && !usedDesignIds.contains(it.optString("id"))
            }
        }
        if (unusedMatch != null) {
            db.bindAppWidgetId(appWidgetId, unusedMatch.optString("id"))
            return unusedMatch
        }

        // Every existing design is already in use — create a brand-new independent design for this slot!
        val sameKindCount = all.count {
            if (isPanel) it.optString("kind") == "control_panel" else it.optString("kind") != "control_panel"
        }
        val fresh = if (isPanel) defaultControlPanelDesign() else defaultClockDesign()
        if (sameKindCount > 0) {
            val baseName = fresh.optString("name", if (isPanel) "Control Panel" else "Nothing Dot Clock")
            fresh.put("name", "$baseName ${sameKindCount + 1}")
        }
        val created = db.upsertWidgetDesign(fresh)
        db.bindAppWidgetId(appWidgetId, created.optString("id"))
        return created
    }

    private fun isTileLiveActive(
        context: Context,
        db: MacroDatabase,
        currentMode: String,
        bankingOn: Boolean,
        type: String,
        target: String
    ): Boolean {
        return when (type) {
            "mode" -> currentMode.equals(target, ignoreCase = true)
            "banking" -> bankingOn
            "var_toggle" -> db.getVariable(target)?.value.equals("true", ignoreCase = true)
            "ringer_cycle" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                when (target.lowercase()) {
                    "vibrate" -> am.ringerMode == AudioManager.RINGER_MODE_VIBRATE
                    "silent" -> am.ringerMode == AudioManager.RINGER_MODE_SILENT
                    else -> am.ringerMode == AudioManager.RINGER_MODE_NORMAL
                }
            }
            else -> false
        }
    }

    private fun isLightColor(color: Int): Boolean {
        val luminance = (0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)) / 255.0
        return luminance > 0.72
    }

    private fun isAutoBrightnessEnabled(context: Context): Boolean {
        return Settings.System.getInt(
            context.contentResolver,
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        ) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
    }

    private fun resolveLiveSliderPercent(context: Context, type: String): Int {
        return when (type) {
            "system_volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val max = am.getStreamMaxVolume(AudioManager.STREAM_RING).coerceAtLeast(1)
                ((am.getStreamVolume(AudioManager.STREAM_RING) * 100) / max).coerceIn(0, 100)
            }
            "music_volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                ((am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100) / max).coerceIn(0, 100)
            }
            "brightness" -> {
                val cur = Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 128)
                ((cur * 100) / 255).coerceIn(0, 100)
            }
            else -> 0
        }
    }

    private fun resolveTileIconRes(context: Context, type: String): Int {
        return when (type) {
            "mode" -> R.drawable.ic_wt_mode
            "folder" -> R.drawable.ic_wt_folder
            "file_manager" -> R.drawable.ic_wt_files
            "settings" -> R.drawable.ic_wt_settings
            "banking" -> R.drawable.ic_wt_shield
            "var_toggle" -> R.drawable.ic_wt_toggle
            "var_inc" -> R.drawable.ic_wt_plus
            "app" -> R.drawable.ic_wt_app
            "lock_screen" -> R.drawable.ic_wt_lock
            "ringer_cycle" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                when (am.ringerMode) {
                    AudioManager.RINGER_MODE_VIBRATE -> R.drawable.ic_wt_vibrate
                    AudioManager.RINGER_MODE_SILENT -> R.drawable.ic_wt_bell_off
                    else -> R.drawable.ic_wt_bell
                }
            }
            "system_volume" -> {
                if (resolveLiveSliderPercent(context, "system_volume") <= 0) {
                    R.drawable.ic_wt_volume_mute
                } else {
                    R.drawable.ic_wt_volume
                }
            }
            "music_volume" -> {
                if (resolveLiveSliderPercent(context, "music_volume") <= 0) {
                    R.drawable.ic_wt_volume_mute
                } else {
                    R.drawable.ic_wt_music
                }
            }
            "brightness" -> R.drawable.ic_wt_sun
            else -> R.drawable.ic_wt_bolt
        }
    }

    private fun resolveTileBadge(context: Context, db: MacroDatabase, type: String, target: String): String {
        return when (type) {
            "macro" -> "Macro"
            "folder" -> "Folder"
            "file_manager" -> "Files"
            "settings" -> "Settings"
            "mode" -> "Mode"
            "banking" -> "Safe"
            "var_toggle" -> {
                val on = db.getVariable(target)?.value.equals("true", ignoreCase = true)
                if (on) "ON" else "OFF"
            }
            "var_inc" -> db.getVariable(target)?.value?.ifBlank { "0" } ?: "0"
            "app" -> "App"
            "lock_screen" -> "Lock"
            "ringer_cycle" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                when (am.ringerMode) {
                    AudioManager.RINGER_MODE_SILENT -> "Silent"
                    AudioManager.RINGER_MODE_VIBRATE -> "Vibrate"
                    else -> "Sound"
                }
            }
            "system_volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val max = am.getStreamMaxVolume(AudioManager.STREAM_RING).coerceAtLeast(1)
                val pct = (am.getStreamVolume(AudioManager.STREAM_RING) * 100) / max
                if (pct <= 0) "Mute" else "$pct%"
            }
            "music_volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                val pct = (am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100) / max
                if (pct <= 0) "Mute" else "$pct%"
            }
            "brightness" -> {
                val resolver = context.contentResolver
                val isAuto = Settings.System.getInt(
                    resolver,
                    Settings.System.SCREEN_BRIGHTNESS_MODE,
                    Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                ) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
                if (isAuto) {
                    "Auto"
                } else {
                    val cur = Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, 128)
                    "${((cur * 100) / 255).coerceIn(1, 100)}%"
                }
            }
            else -> "Action"
        }
    }

    private fun buildTilePendingIntent(
        context: Context,
        requestCode: Int,
        tile: JSONObject
    ): PendingIntent {
        val type = tile.optString("type", "macro").trim()
        val target = tile.optString("target", "").trim()
        val extra = tile.optString("extra", "").trim()

        // Use PendingIntent.getActivity -> ShortcutActivity for tiles that may launch
        // apps/Settings or show a permission prompt dialog so Android 14-17 Background
        // Activity Launch (BAL) restrictions never silently block them.
        val needsActivityTrampoline = when (type) {
            "macro",
            "lock_screen",
            "ringer_cycle",
            "banking",
            "folder",
            "file_manager",
            "settings",
            "app",
            "system_screen",
            "clock_app",
            "open_app" -> true
            "brightness" -> !Settings.System.canWrite(context)
            else -> false
        }

        if (needsActivityTrampoline) {
            val actIntent = Intent(context, com.macroforge.ShortcutActivity::class.java).apply {
                action = "com.macroforge.WIDGET_ACT_${type}_${requestCode}"
                if (type == "macro") {
                    putExtra(com.macroforge.ShortcutActivity.EXTRA_MACRO_ID, target)
                    putExtra(
                        com.macroforge.ShortcutActivity.EXTRA_MACRO_MODE,
                        com.macroforge.ShortcutActivity.MODE_RUN
                    )
                } else {
                    putExtra(com.macroforge.ShortcutActivity.EXTRA_WIDGET_TILE_TYPE, type)
                    putExtra(com.macroforge.ShortcutActivity.EXTRA_WIDGET_TILE_TARGET, target)
                    putExtra(com.macroforge.ShortcutActivity.EXTRA_WIDGET_TILE_EXTRA, extra)
                }
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                        Intent.FLAG_ACTIVITY_NO_ANIMATION
                )
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                actIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val intent = Intent(context, WidgetActionReceiver::class.java).apply {
            action = WidgetActionReceiver.ACTION_TILE_CLICK
            putExtra("type", type)
            putExtra("target", target)
            putExtra("extra", extra)
            putExtra("label", tile.optString("label", ""))
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun defaultControlPanelDesign(): JSONObject {
        val tiles = JSONArray().apply {
            put(JSONObject().apply {
                put("id", "d1"); put("label", "Office Mode"); put("type", "mode"); put("target", "Office"); put("span", 1)
            })
            put(JSONObject().apply {
                put("id", "d2"); put("label", "Standard"); put("type", "mode"); put("target", "Standard"); put("span", 1)
            })
            put(JSONObject().apply {
                put("id", "d3"); put("label", "Files"); put("type", "file_manager"); put("target", "/storage/emulated/0"); put("span", 1)
            })
            put(JSONObject().apply {
                put("id", "d4"); put("label", "Dev Options"); put("type", "settings")
                put("target", "android.settings.APPLICATION_DEVELOPMENT_SETTINGS"); put("span", 1)
            })
            put(JSONObject().apply {
                put("id", "d5"); put("label", "Nav Bar"); put("type", "settings")
                put("target", "com.android.settings.NAVIGATION_MODE_SETTINGS")
                put("extra", "com.android.settings/.Settings\$NavigationModeSettingsActivity"); put("span", 2)
            })
            put(JSONObject().apply {
                put("id", "d6"); put("label", "Banking Mode"); put("type", "banking"); put("target", ""); put("span", 2)
            })
        }
        return JSONObject().apply {
            put("name", "Control Panel")
            put("kind", "control_panel")
            put("theme", "crimson_grid")
            put("accentColor", "#EF233C")
            put("showHeader", true)
            put("columns", 0)
            put("autoFitRows", true)
            put("tiles", tiles)
        }
    }

    private fun defaultClockDesign(): JSONObject {
        return JSONObject().apply {
            put("name", "Nothing Dot Clock")
            put("kind", "clock")
            put("clockStyle", "nothing_dot")
            put("theme", "nothing_dots")
            put("accentColor", "#EF233C")
            put("use24h", false)
            put("showDate", true)
            put("showBattery", true)
            put("showMode", true)
            put("tapActionType", "clock_app")
            put("tiles", JSONArray())
        }
    }
}
