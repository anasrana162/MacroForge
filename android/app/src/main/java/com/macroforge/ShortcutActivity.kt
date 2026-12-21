package com.macroforge

import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Bundle
import android.provider.AlarmClock
import android.provider.Settings
import android.widget.Toast
import com.macroforge.data.LogEntry
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.services.MacroAccessibilityService
import com.macroforge.services.MacroForegroundService
import com.macroforge.system.BankingModeManager
import com.macroforge.system.MacroPermissionChecker
import com.macroforge.system.PermissionHelper
import com.macroforge.widgets.MacroWidgetUpdater

/**
 * Transparent no-UI trampoline activity invoked by pinned Android Home Screen Shortcuts
 * and Home Screen Widget tiles (via PendingIntent.getActivity so Android 14–17 BAL
 * never blocks Settings launches or permission prompts).
 */
class ShortcutActivity : Activity() {

    private var activeDialog: AlertDialog? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // 1) Direct Home Widget tile action (Lock Screen, Sound Mode, Brightness, Deep Links, etc.)
        val widgetTileType = intent?.getStringExtra(EXTRA_WIDGET_TILE_TYPE)?.trim().orEmpty()
        if (widgetTileType.isNotEmpty()) {
            val handledWithDialog = handleWidgetTileAction(
                type = widgetTileType,
                target = intent?.getStringExtra(EXTRA_WIDGET_TILE_TARGET)?.trim().orEmpty(),
                extra = intent?.getStringExtra(EXTRA_WIDGET_TILE_EXTRA)?.trim().orEmpty()
            )
            if (!handledWithDialog) {
                finishSilently()
            }
            return
        }

        // 2) Hidden/Buried Android Settings shortcut
        val settingsAction = intent?.getStringExtra(EXTRA_SETTINGS_ACTION)?.trim().orEmpty()
        val settingsComponent = intent?.getStringExtra(EXTRA_SETTINGS_COMPONENT)?.trim().orEmpty()
        if (settingsAction.isNotEmpty() || settingsComponent.isNotEmpty()) {
            val opened = launchSettingsTarget(this, settingsAction, settingsComponent)
            if (!opened) {
                Toast.makeText(
                    this,
                    "Unable to open that Settings screen on this device",
                    Toast.LENGTH_SHORT
                ).show()
            }
            finishSilently()
            return
        }

        // 3) Pinned Macro shortcut or Macro Widget tile
        val macroId = intent?.getStringExtra(EXTRA_MACRO_ID)
        val macroMode = intent?.getStringExtra(EXTRA_MACRO_MODE)?.lowercase() ?: MODE_RUN
        if (!macroId.isNullOrBlank()) {
            if (macroMode == MODE_OPEN) {
                val openIntent = Intent(this, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    putExtra(MainActivity.EXTRA_OPEN_MACRO_ID, macroId)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                startActivity(openIntent)
                finishSilently()
                return
            }

            val db = MacroDatabase.getInstance(applicationContext)
            val macro = db.getMacroById(macroId)
            if (macro == null) {
                Toast.makeText(applicationContext, "Macro no longer exists", Toast.LENGTH_SHORT).show()
                finishSilently()
                return
            }

            val missing = MacroPermissionChecker.findMissingRequirements(applicationContext, macro)
            if (missing.isNotEmpty()) {
                val names = missing.joinToString(", ") { it.title }
                val logEntry = db.insertLog(
                    LogEntry(
                        level = "WARN",
                        category = "SYSTEM",
                        macroId = macro.id,
                        macroName = macro.name,
                        message = "Paused '${macro.name}' — missing: $names"
                    )
                )
                MacroEngine.emitLog(logEntry)
                showMissingPermissionsDialog(macro.name, missing)
                return
            }

            if (!MacroForegroundService.isRunning) {
                runCatching { MacroForegroundService.start(applicationContext) }
            }
            val ok = MacroEngine.testRunMacro(applicationContext, macroId)
            if (ok && macro.name.isNotBlank()) {
                Toast.makeText(applicationContext, "Running ${macro.name}", Toast.LENGTH_SHORT).show()
            }
        }
        finishSilently()
    }

    override fun onDestroy() {
        runCatching { activeDialog?.dismiss() }
        activeDialog = null
        super.onDestroy()
    }

    /**
     * Handles widget tile clicks that may launch Settings/Apps or require a permission prompt.
     * Returns true if a permission dialog was shown (activity stays alive until user dismisses).
     */
    private fun handleWidgetTileAction(
        type: String,
        target: String,
        extra: String
    ): Boolean {
        val appCtx = applicationContext
        when (type) {
            "lock_screen" -> {
                if (!MacroAccessibilityService.isConnected()) {
                    showMissingPermissionsDialog(
                        "Lock Screen",
                        listOf(MacroPermissionChecker.accessibilityRequirement(appCtx, forLockScreen = true))
                    )
                    return true
                }
                val ok = MacroAccessibilityService.performSystemAction("lock_screen")
                if (!ok) {
                    showMissingPermissionsDialog(
                        "Lock Screen",
                        listOf(MacroPermissionChecker.accessibilityRequirement(appCtx, forLockScreen = true))
                    )
                    return true
                }
                return false
            }

            "ringer_cycle" -> {
                val am = appCtx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val nm = appCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val hasDnd = PermissionHelper.hasNotificationPolicyAccess(appCtx)
                val nextMode = when (target.lowercase()) {
                    "normal" -> "normal"
                    "full" -> "full"
                    "vibrate" -> "vibrate"
                    "silent" -> "silent"
                    else -> when (am.ringerMode) {
                        AudioManager.RINGER_MODE_NORMAL -> "vibrate"
                        AudioManager.RINGER_MODE_VIBRATE -> "silent"
                        else -> "normal"
                    }
                }
                if (nextMode == "silent" && !hasDnd) {
                    showMissingPermissionsDialog(
                        "Sound Mode (Silent)",
                        listOf(MacroPermissionChecker.dndRequirement()),
                        neutralLabel = "Switch to Sound",
                        onNeutral = {
                            am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                            Toast.makeText(appCtx, "Sound ON", Toast.LENGTH_SHORT).show()
                            MacroWidgetUpdater.updateAllWidgets(appCtx)
                        }
                    )
                    return true
                }
                when (nextMode) {
                    "normal" -> {
                        if (hasDnd) nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                        am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                        Toast.makeText(appCtx, "Sound ON", Toast.LENGTH_SHORT).show()
                    }
                    "full" -> {
                        if (hasDnd) nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                        am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                        am.setStreamVolume(AudioManager.STREAM_RING, am.getStreamMaxVolume(AudioManager.STREAM_RING), 0)
                        am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, am.getStreamMaxVolume(AudioManager.STREAM_NOTIFICATION), 0)
                        Toast.makeText(appCtx, "Full Volume (100%)", Toast.LENGTH_SHORT).show()
                    }
                    "vibrate" -> {
                        am.ringerMode = AudioManager.RINGER_MODE_VIBRATE
                        Toast.makeText(appCtx, "Vibrate Mode", Toast.LENGTH_SHORT).show()
                    }
                    "silent" -> {
                        // AOSP ZenModeHelper workaround: VIBRATE -> SILENT directly stays internal VIBRATE
                        if (am.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
                            am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                        }
                        am.ringerMode = AudioManager.RINGER_MODE_SILENT
                        Toast.makeText(appCtx, "Silent Mode", Toast.LENGTH_SHORT).show()
                    }
                }
                MacroWidgetUpdater.updateAllWidgets(appCtx)
                return false
            }

            "brightness" -> {
                if (!Settings.System.canWrite(appCtx)) {
                    showMissingPermissionsDialog(
                        "Brightness Control",
                        listOf(MacroPermissionChecker.writeSettingsRequirement())
                    )
                    return true
                }
                val resolver = appCtx.contentResolver
                val explicitPct = target.toIntOrNull()
                if (explicitPct != null) {
                    val pct = explicitPct.coerceIn(5, 100)
                    Settings.System.putInt(
                        resolver,
                        Settings.System.SCREEN_BRIGHTNESS_MODE,
                        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                    )
                    Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, (pct * 255) / 100)
                } else if (target.equals("auto", ignoreCase = true)) {
                    val isAuto = Settings.System.getInt(
                        resolver,
                        Settings.System.SCREEN_BRIGHTNESS_MODE,
                        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                    ) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
                    val nextMode = if (isAuto) {
                        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                    } else {
                        Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
                    }
                    Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, nextMode)
                }
                MacroWidgetUpdater.updateAllWidgets(appCtx)
                return false
            }

            "folder", "file_manager" -> {
                val path = target.ifEmpty { "/storage/emulated/0" }
                val launch = Intent(this, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    putExtra(MainActivity.EXTRA_OPEN_FOLDER_PATH, path)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                startActivity(launch)
                return false
            }

            "settings" -> {
                launchSettingsTarget(this, target, extra)
                return false
            }

            "app" -> {
                if (target.isNotEmpty()) {
                    val launch = packageManager.getLaunchIntentForPackage(target)
                    if (launch != null) {
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(launch)
                    } else {
                        Toast.makeText(appCtx, "App not installed", Toast.LENGTH_SHORT).show()
                    }
                }
                return false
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
                    else -> listOf(Intent(this, MainActivity::class.java))
                }
                var launched = false
                for (candidate in intents) {
                    candidate.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (runCatching { startActivity(candidate); true }.getOrDefault(false)) {
                        launched = true
                        break
                    }
                }
                if (!launched) {
                    runCatching {
                        startActivity(
                            Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        )
                    }
                }
                return false
            }

            "clock_app" -> {
                val ok = runCatching {
                    startActivity(
                        Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                    true
                }.getOrDefault(false)
                if (!ok) {
                    startActivity(
                        Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
                return false
            }

            "open_app" -> {
                startActivity(
                    Intent(this, MainActivity::class.java).addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    )
                )
                return false
            }

            "banking" -> {
                val active = BankingModeManager.isBankingModeActive(appCtx)
                if (active) {
                    val restored = BankingModeManager.exitBankingMode(appCtx, "Home Widget")
                    Toast.makeText(
                        appCtx,
                        if (restored) "Banking Mode OFF — Accessibility restored" else "Banking Mode OFF",
                        Toast.LENGTH_SHORT
                    ).show()
                } else {
                    BankingModeManager.enterBankingMode(appCtx, "Home Widget")
                    Toast.makeText(appCtx, "Banking Mode ON — Accessibility paused", Toast.LENGTH_SHORT).show()
                }
                MacroForegroundService.refresh(appCtx)
                MacroEngine.notifyMacrosChanged()
                MacroWidgetUpdater.updateAllWidgets(appCtx)
                return false
            }
        }
        return false
    }

    private fun showMissingPermissionsDialog(
        actionTitle: String,
        missing: List<MacroPermissionChecker.MissingRequirement>,
        neutralLabel: String? = null,
        onNeutral: (() -> Unit)? = null
    ) {
        val primary = missing.first()
        val body = buildString {
            append("\"$actionTitle\" needs the following enabled before it can run:\n\n")
            missing.forEachIndexed { index, req ->
                if (index > 0) append("\n\n")
                append("• ${req.title}\n${req.reason}")
            }
        }

        val builder = AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("Permission Required")
            .setMessage(body)
            .setPositiveButton(primary.buttonLabel) { _, _ ->
                handlePermissionAction(primary)
                finishSilently()
            }
            .setNegativeButton("Cancel") { _, _ ->
                finishSilently()
            }
            .setOnCancelListener {
                finishSilently()
            }

        if (!neutralLabel.isNullOrBlank() && onNeutral != null) {
            builder.setNeutralButton(neutralLabel) { _, _ ->
                onNeutral()
                finishSilently()
            }
        }

        val dialog = builder.create()
        dialog.setCanceledOnTouchOutside(true)
        activeDialog = dialog
        dialog.show()
    }

    private fun handlePermissionAction(req: MacroPermissionChecker.MissingRequirement) {
        when {
            req.isAdbOnly -> {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                cm?.setPrimaryClip(
                    ClipData.newPlainText(
                        "MacroForge ADB Grant",
                        MacroPermissionChecker.ADB_SECURE_SETTINGS_CMD
                    )
                )
                Toast.makeText(
                    applicationContext,
                    "ADB command copied to clipboard",
                    Toast.LENGTH_LONG
                ).show()
            }

            req.permissionKey == "alpineLinux" -> {
                val openIntent = Intent(this, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                startActivity(openIntent)
            }

            req.permissionKey == "accessibility" -> {
                if (BankingModeManager.isBankingModeActive(applicationContext)) {
                    val restored = BankingModeManager.exitBankingMode(
                        applicationContext,
                        "Permission prompt",
                        openSettingsIfManualNeeded = false
                    )
                    MacroForegroundService.refresh(applicationContext)
                    MacroEngine.notifyMacrosChanged()
                    runCatching { MacroWidgetUpdater.updateAllWidgets(applicationContext) }
                    if (restored) {
                        Toast.makeText(
                            applicationContext,
                            "Banking Mode OFF — Accessibility restored. Tap again.",
                            Toast.LENGTH_LONG
                        ).show()
                        return
                    }
                }
                Toast.makeText(
                    applicationContext,
                    "Enable MacroForge in Accessibility Settings, then tap again",
                    Toast.LENGTH_LONG
                ).show()
                PermissionHelper.openPermissionSettings(applicationContext, "accessibility")
            }

            else -> {
                Toast.makeText(
                    applicationContext,
                    "Enable ${req.title} for MacroForge, then tap again",
                    Toast.LENGTH_LONG
                ).show()
                PermissionHelper.openPermissionSettings(applicationContext, req.permissionKey)
            }
        }
    }

    private fun finishSilently() {
        finishAndRemoveTask()
        overridePendingTransition(0, 0)
    }

    companion object {
        const val EXTRA_MACRO_ID = "macro_id"
        const val EXTRA_MACRO_MODE = "macro_mode"
        const val MODE_RUN = "run"
        const val MODE_OPEN = "open"
        const val EXTRA_SETTINGS_ACTION = "settings_action"
        const val EXTRA_SETTINGS_COMPONENT = "settings_component"
        const val EXTRA_WIDGET_TILE_TYPE = "widget_tile_type"
        const val EXTRA_WIDGET_TILE_TARGET = "widget_tile_target"
        const val EXTRA_WIDGET_TILE_EXTRA = "widget_tile_extra"

        fun launchSettingsTarget(
            context: Context,
            action: String,
            component: String
        ): Boolean {
            val cleanAction = action.trim()
            val cleanComp = component.trim()

            // Try explicit component first when provided, then fall back to action
            if (cleanComp.isNotEmpty()) {
                val cn = ComponentName.unflattenFromString(cleanComp)
                if (cn != null) {
                    val compIntent = Intent().apply {
                        if (cleanAction.isNotEmpty()) this.action = cleanAction
                        setComponent(cn)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    val ok = runCatching {
                        context.startActivity(compIntent)
                        true
                    }.getOrDefault(false)
                    if (ok) return true
                }
            }

            if (cleanAction.isNotEmpty()) {
                val actIntent = Intent(cleanAction).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                val ok = runCatching {
                    context.startActivity(actIntent)
                    true
                }.getOrDefault(false)
                if (ok) return true
            }

            // Final graceful fallback to main Settings if nothing matched
            return runCatching {
                context.startActivity(
                    Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                false
            }.getOrDefault(false)
        }
    }
}
