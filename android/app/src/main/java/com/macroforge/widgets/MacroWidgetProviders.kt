package com.macroforge.widgets

import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.provider.AlarmClock
import android.provider.Settings
import android.widget.Toast
import com.macroforge.MainActivity
import com.macroforge.ShortcutActivity
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroVariable
import com.macroforge.engine.MacroEngine
import com.macroforge.services.MacroAccessibilityService
import com.macroforge.services.MacroForegroundService
import com.macroforge.system.BankingModeManager
import com.macroforge.system.DeviceModesHelper
import com.macroforge.system.MacroPermissionChecker
import com.macroforge.system.PermissionHelper

class MacroControlPanelWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, mgr: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            MacroWidgetUpdater.updateControlPanelWidget(context, mgr, id)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        MacroWidgetUpdater.onWidgetActiveOrResized(context, appWidgetId)
        MacroWidgetUpdater.updateControlPanelWidget(context, mgr, appWidgetId, newOptions)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        for (id in appWidgetIds) MacroWidgetUpdater.onWidgetDeletedByLauncher(context, id)
    }
}

class MacroClockWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, mgr: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            MacroWidgetUpdater.updateClockWidget(context, mgr, id)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        MacroWidgetUpdater.onWidgetActiveOrResized(context, appWidgetId)
        MacroWidgetUpdater.updateClockWidget(context, mgr, appWidgetId, newOptions)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        for (id in appWidgetIds) MacroWidgetUpdater.onWidgetDeletedByLauncher(context, id)
    }
}

class WidgetPinReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val designId = intent.getStringExtra(EXTRA_DESIGN_ID)?.trim().orEmpty()
        val appWidgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        )
        if (designId.isNotEmpty() && appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            MacroDatabase.getInstance(context).bindAppWidgetId(appWidgetId, designId)
            MacroWidgetUpdater.updateAllWidgets(context)
        }
    }

    companion object {
        const val ACTION_WIDGET_PINNED = "com.macroforge.WIDGET_PINNED"
        const val EXTRA_DESIGN_ID = "design_id"
    }
}

class WidgetActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val type = intent.getStringExtra("type")?.trim().orEmpty()
        val target = intent.getStringExtra("target")?.trim().orEmpty()
        val extra = intent.getStringExtra("extra")?.trim().orEmpty()

        when (type) {
            "macro" -> {
                if (target.isNotEmpty()) {
                    val appCtx = context.applicationContext
                    val macro = MacroDatabase.getInstance(appCtx).getMacroById(target)
                    if (macro != null) {
                        val missing = MacroPermissionChecker.findMissingRequirements(appCtx, macro)
                        if (missing.isNotEmpty()) {
                            MacroPermissionChecker.launchPermissionPrompt(appCtx, target)
                            return
                        }
                    }
                    if (!MacroForegroundService.isRunning) {
                        runCatching { MacroForegroundService.start(appCtx) }
                    }
                    MacroEngine.testRunMacro(appCtx, target)
                }
            }
            "folder", "file_manager" -> {
                val path = target.ifEmpty { "/storage/emulated/0" }
                val launch = Intent(context, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    putExtra(MainActivity.EXTRA_OPEN_FOLDER_PATH, path)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                context.startActivity(launch)
            }
            "settings" -> {
                ShortcutActivity.launchSettingsTarget(context, target, extra)
            }
            "mode" -> {
                val modeName = target.ifEmpty { "Standard" }
                DeviceModesHelper.activateMode(context.applicationContext, modeName)
                MacroForegroundService.refresh(context.applicationContext)
                MacroEngine.notifyMacrosChanged()
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "banking" -> {
                val active = BankingModeManager.isBankingModeActive(context.applicationContext)
                if (active) {
                    BankingModeManager.exitBankingMode(context.applicationContext, "Home Widget")
                } else {
                    BankingModeManager.enterBankingMode(context.applicationContext, "Home Widget")
                }
                MacroForegroundService.refresh(context.applicationContext)
                MacroEngine.notifyMacrosChanged()
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "var_toggle" -> {
                if (target.isNotEmpty()) {
                    val db = MacroDatabase.getInstance(context.applicationContext)
                    val cur = db.getVariable(target)?.value.equals("true", ignoreCase = true)
                    db.upsertVariable(MacroVariable(target, "BOOLEAN", (!cur).toString()))
                    MacroEngine.notifyMacrosChanged()
                    MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
                }
            }
            "var_inc" -> {
                if (target.isNotEmpty()) {
                    val db = MacroDatabase.getInstance(context.applicationContext)
                    val cur = db.getVariable(target)?.value?.toIntOrNull() ?: 0
                    db.upsertVariable(MacroVariable(target, "INTEGER", (cur + 1).toString()))
                    MacroEngine.notifyMacrosChanged()
                    MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
                }
            }
            "app" -> {
                if (target.isNotEmpty()) {
                    val launch = context.packageManager.getLaunchIntentForPackage(target)
                    if (launch != null) {
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(launch)
                    } else {
                        Toast.makeText(context, "App not installed", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            "system_screen" -> {
                val intents = when (target.lowercase()) {
                    "wifi" -> listOf(
                        Intent(Settings.ACTION_WIFI_SETTINGS),
                        Intent(Settings.ACTION_WIRELESS_SETTINGS)
                    )
                    "modes" -> listOf(
                        Intent("android.settings.ZEN_MODE_SETTINGS"),
                        Intent(Settings.ACTION_SOUND_SETTINGS)
                    )
                    "storage" -> listOf(
                        Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS),
                        Intent(Settings.ACTION_MEMORY_CARD_SETTINGS)
                    )
                    "battery" -> listOf(
                        Intent(Intent.ACTION_POWER_USAGE_SUMMARY),
                        Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS)
                    )
                    else -> listOf(Intent(context, MainActivity::class.java))
                }
                var launched = false
                for (candidate in intents) {
                    candidate.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (runCatching { context.startActivity(candidate); true }.getOrDefault(false)) {
                        launched = true
                        break
                    }
                }
                if (!launched) {
                    runCatching {
                        context.startActivity(
                            Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        )
                    }
                }
            }
            "clock_app" -> {
                val ok = runCatching {
                    context.startActivity(
                        Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                    true
                }.getOrDefault(false)
                if (!ok) {
                    context.startActivity(
                        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
            }
            "lock_screen" -> {
                val ok = MacroAccessibilityService.performSystemAction("lock_screen")
                if (!ok) {
                    Toast.makeText(
                        context,
                        "Enable MacroForge Accessibility to lock screen",
                        Toast.LENGTH_SHORT
                    ).show()
                    PermissionHelper.openPermissionSettings(context, "accessibility")
                }
            }
            "ringer_cycle" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val hasDnd = PermissionHelper.hasNotificationPolicyAccess(context)
                val nextMode = when (target.lowercase()) {
                    "normal" -> "normal"
                    "full" -> "full"
                    "vibrate" -> "vibrate"
                    "silent" -> "silent"
                    else -> when (am.ringerMode) {
                        AudioManager.RINGER_MODE_NORMAL -> "vibrate"
                        AudioManager.RINGER_MODE_VIBRATE -> if (hasDnd) "silent" else "normal"
                        else -> "normal"
                    }
                }
                when (nextMode) {
                    "normal" -> {
                        if (hasDnd) nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                        am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                        Toast.makeText(context, "Sound ON", Toast.LENGTH_SHORT).show()
                    }
                    "full" -> {
                        if (hasDnd) nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                        am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                        am.setStreamVolume(AudioManager.STREAM_RING, am.getStreamMaxVolume(AudioManager.STREAM_RING), 0)
                        am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, am.getStreamMaxVolume(AudioManager.STREAM_NOTIFICATION), 0)
                        Toast.makeText(context, "Full Volume (100%)", Toast.LENGTH_SHORT).show()
                    }
                    "vibrate" -> {
                        am.ringerMode = AudioManager.RINGER_MODE_VIBRATE
                        Toast.makeText(context, "Vibrate Mode", Toast.LENGTH_SHORT).show()
                    }
                    "silent" -> {
                        if (hasDnd) {
                            // AOSP ZenModeHelper workaround: stepping directly from VIBRATE -> SILENT
                            // keeps internal ringer mode stuck in VIBRATE (`!isVibrate ? SILENT : VIBRATE`).
                            // Stepping through NORMAL first clears isVibrate so internal mode becomes true SILENT!
                            if (am.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
                                am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                            }
                            am.ringerMode = AudioManager.RINGER_MODE_SILENT
                            Toast.makeText(context, "Silent Mode", Toast.LENGTH_SHORT).show()
                        } else {
                            Toast.makeText(context, "Grant DND access for Silent mode", Toast.LENGTH_SHORT).show()
                            PermissionHelper.openPermissionSettings(context, "dnd")
                        }
                    }
                }
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "system_volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val explicitPct = target.toIntOrNull()
                if (target.equals("slider", ignoreCase = true)) {
                    am.adjustStreamVolume(
                        AudioManager.STREAM_RING,
                        AudioManager.ADJUST_SAME,
                        AudioManager.FLAG_SHOW_UI
                    )
                } else {
                    val max = am.getStreamMaxVolume(AudioManager.STREAM_RING).coerceAtLeast(1)
                    val curPct = (am.getStreamVolume(AudioManager.STREAM_RING) * 100) / max
                    val nextPct = explicitPct?.coerceIn(0, 100) ?: when {
                        curPct < 30 -> 40
                        curPct < 65 -> 75
                        curPct < 95 -> 100
                        else -> 0
                    }
                    if (nextPct > 0 && am.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
                        runCatching { am.ringerMode = AudioManager.RINGER_MODE_NORMAL }
                    }
                    val targetVol = (max * nextPct) / 100
                    am.setStreamVolume(AudioManager.STREAM_RING, targetVol, AudioManager.FLAG_SHOW_UI)
                    val notifMax = am.getStreamMaxVolume(AudioManager.STREAM_NOTIFICATION).coerceAtLeast(1)
                    runCatching {
                        am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, (notifMax * nextPct) / 100, 0)
                    }
                }
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "music_volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val explicitPct = target.toIntOrNull()
                if (target.equals("slider", ignoreCase = true)) {
                    am.adjustStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        AudioManager.ADJUST_SAME,
                        AudioManager.FLAG_SHOW_UI
                    )
                } else {
                    val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                    val curPct = (am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100) / max
                    val nextPct = explicitPct?.coerceIn(0, 100) ?: when {
                        curPct < 20 -> 30
                        curPct < 55 -> 65
                        curPct < 90 -> 100
                        else -> 0
                    }
                    val targetVol = (max * nextPct) / 100
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, targetVol, AudioManager.FLAG_SHOW_UI)
                }
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "brightness" -> {
                if (!Settings.System.canWrite(context)) {
                    Toast.makeText(context, "Grant Modify System Settings for brightness", Toast.LENGTH_SHORT).show()
                    val perm = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS).apply {
                        data = Uri.parse("package:${context.packageName}")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(perm)
                    return
                }
                val resolver = context.contentResolver
                val explicitPct = target.toIntOrNull()
                val isAuto = Settings.System.getInt(
                    resolver,
                    Settings.System.SCREEN_BRIGHTNESS_MODE,
                    Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                ) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
                val curVal = Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, 128)
                val curPct = (curVal * 100) / 255

                if (explicitPct != null) {
                    val pct = explicitPct.coerceIn(5, 100)
                    Settings.System.putInt(
                        resolver,
                        Settings.System.SCREEN_BRIGHTNESS_MODE,
                        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                    )
                    Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, (pct * 255) / 100)
                } else if (target.equals("auto", ignoreCase = true)) {
                    val nextMode = if (isAuto) {
                        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                    } else {
                        Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
                    }
                    Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, nextMode)
                } else {
                    val overlay = Intent(context, BrightnessOverlayActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    }
                    context.startActivity(overlay)
                }
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            else -> {
                context.startActivity(
                    Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            }
        }
    }

    companion object {
        const val ACTION_TILE_CLICK = "com.macroforge.WIDGET_TILE_CLICK"
    }
}
