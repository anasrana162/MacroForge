package com.macroforge.system

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.widget.Toast
import androidx.core.app.NotificationCompat
import com.macroforge.R
import com.macroforge.data.LogEntry
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.services.MacroAccessibilityService
import com.macroforge.widgets.MacroWidgetUpdater

/**
 * Handles Banking Mode legitimately:
 * - Pauses MacroForge's own AccessibilityService via disableSelf() (no root/Shizuku needed)
 * - Posts a quick notification so the user can jump straight to Accessibility Settings to re-enable
 * - If the user granted WRITE_SECURE_SETTINGS via one-time ADB, automatically
 *   re-enables MacroForge's AccessibilityService when leaving Banking Mode or closing a protected app,
 *   verifies the write persisted, and falls back to Accessibility Settings if Android blocks it.
 */
object BankingModeManager {

    private const val CHANNEL_ID = "macroforge_banking_mode"
    private const val NOTIFICATION_ID = 9002

    fun isBankingModeActive(context: Context): Boolean {
        val db = MacroDatabase.getInstance(context)
        return db.getSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "false") == "true"
    }

    fun enterBankingMode(context: Context, reason: String = "Manual toggle"): Boolean {
        val appCtx = context.applicationContext
        val db = MacroDatabase.getInstance(appCtx)
        val alreadyActive = isBankingModeActive(appCtx)
        val prevRemembered = db.getSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, "false") == "true"
        val a11yCurrentlyOn = PermissionHelper.isAccessibilityServiceEnabled(appCtx) ||
            MacroAccessibilityService.isConnected()

        // Never overwrite "true" -> "false" if enterBankingMode is triggered twice while already active
        val shouldRememberRestore = a11yCurrentlyOn || (alreadyActive && prevRemembered)

        db.setSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "true")
        db.setSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, shouldRememberRestore.toString())

        if (a11yCurrentlyOn) {
            // Prefer native disableSelf() on the active service instance (requires zero privileged perms)
            val disabledSelf = MacroAccessibilityService.requestDisableSelf()
            if (!disabledSelf && PermissionHelper.hasWriteSecureSettings(appCtx)) {
                setAccessibilityEnabledViaSecureSettings(appCtx, enable = false)
            }
        }

        val entry = db.insertLog(
            LogEntry(
                category = "SYSTEM",
                message = "Banking Mode ON ($reason). Accessibility paused (willRestore=$shouldRememberRestore)."
            )
        )
        MacroEngine.emitLog(entry)
        showBankingModeNotification(appCtx, shouldRememberRestore)
        return true
    }

    /**
     * Exits Banking Mode and restores Accessibility if it was active before Banking Mode.
     * Returns true if Accessibility is now enabled (or did not need restoring),
     * or false if the user still needs to toggle it on manually in Accessibility Settings.
     */
    fun exitBankingMode(
        context: Context,
        reason: String = "Manual toggle",
        openSettingsIfManualNeeded: Boolean = true
    ): Boolean {
        val appCtx = context.applicationContext
        val db = MacroDatabase.getInstance(appCtx)
        val wasActive = isBankingModeActive(appCtx)
        val rememberedRestore = db.getSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, "false") == "true"
        val hasSecure = PermissionHelper.hasWriteSecureSettings(appCtx)
        val a11yCurrentlyOn = PermissionHelper.isAccessibilityServiceEnabled(appCtx) &&
            MacroAccessibilityService.isConnected()

        db.setSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "false")
        db.setSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, "false")
        cancelBankingModeNotification(appCtx)

        // Restore if it was enabled before Banking Mode, OR if WRITE_SECURE_SETTINGS is granted
        // and Accessibility is currently off when explicitly turning Banking Mode OFF.
        val shouldRestore = !a11yCurrentlyOn && (rememberedRestore || (wasActive && hasSecure))

        var autoRestored = false
        var restoreError: String? = null
        if (shouldRestore) {
            if (hasSecure) {
                val res = setAccessibilityEnabledViaSecureSettings(appCtx, enable = true)
                autoRestored = res.first
                restoreError = res.second
            }
            if (!autoRestored && openSettingsIfManualNeeded) {
                Handler(Looper.getMainLooper()).post {
                    Toast.makeText(
                        appCtx,
                        "Banking Mode OFF — tap MacroForge to re-enable Accessibility",
                        Toast.LENGTH_LONG
                    ).show()
                }
                PermissionHelper.openPermissionSettings(appCtx, "accessibility")
            }
        }

        val detail = when {
            !shouldRestore -> "Banking Mode OFF ($reason)."
            autoRestored -> "Banking Mode OFF ($reason). Accessibility auto-restored."
            restoreError != null -> "Banking Mode OFF ($reason). Auto-restore blocked ($restoreError) — opened Accessibility Settings."
            else -> "Banking Mode OFF ($reason). Opened Accessibility Settings to re-enable."
        }
        val entry = db.insertLog(
            LogEntry(
                level = if (shouldRestore && !autoRestored) "WARN" else "INFO",
                category = "SYSTEM",
                message = detail
            )
        )
        MacroEngine.emitLog(entry)
        return !shouldRestore || autoRestored
    }

    /**
     * Called when MacroAccessibilityService reconnects (e.g. user toggled it back ON in Android Settings).
     * Clears stale Banking Mode state and notification automatically.
     */
    fun onAccessibilityReconnected(context: Context) {
        val appCtx = context.applicationContext
        if (!isBankingModeActive(appCtx)) return
        val db = MacroDatabase.getInstance(appCtx)
        db.setSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "false")
        db.setSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, "false")
        cancelBankingModeNotification(appCtx)
        val entry = db.insertLog(
            LogEntry(
                category = "SYSTEM",
                message = "Accessibility re-enabled — Banking Mode cleared automatically."
            )
        )
        MacroEngine.emitLog(entry)
        MacroEngine.notifyMacrosChanged()
        runCatching {
            if (MacroWidgetUpdater.hasAnyPinnedWidgets(appCtx)) {
                MacroWidgetUpdater.updateAllWidgets(appCtx)
            }
        }
    }

    fun onForegroundAppChanged(context: Context, currentPackage: String) {
        val db = MacroDatabase.getInstance(context)
        val protectedApps = db.getProtectedBankingApps()
        if (protectedApps.isEmpty()) return

        val isProtected = protectedApps.contains(currentPackage)
        val currentlyInBanking = isBankingModeActive(context)

        if (isProtected && !currentlyInBanking) {
            if (PermissionHelper.isAccessibilityServiceEnabled(context) || MacroAccessibilityService.isConnected()) {
                enterBankingMode(context, "Protected app opened: $currentPackage")
            }
        } else if (!isProtected && currentlyInBanking) {
            // Auto-restore only if WRITE_SECURE_SETTINGS was granted; otherwise keep notification for manual tap
            if (PermissionHelper.hasWriteSecureSettings(context)) {
                exitBankingMode(context, "Left protected app", openSettingsIfManualNeeded = false)
            }
        }
    }

    private fun setAccessibilityEnabledViaSecureSettings(
        context: Context,
        enable: Boolean
    ): Pair<Boolean, String?> {
        return try {
            val resolver = context.contentResolver
            val serviceId = ComponentName(context, MacroAccessibilityService::class.java).flattenToString()
            val shortId = "${context.packageName}/.services.MacroAccessibilityService"
            val rawCurrent = Settings.Secure.getString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
            val current = if (rawCurrent.isNullOrBlank() || rawCurrent.equals("null", ignoreCase = true)) {
                ""
            } else {
                rawCurrent
            }
            val services = current.split(":")
                .map { it.trim() }
                .filter { it.isNotEmpty() && !it.equals("null", ignoreCase = true) }
                .toMutableList()

            // Remove any existing short/full copies of our service before re-adding cleanly
            services.removeAll {
                it.equals(serviceId, ignoreCase = true) || it.equals(shortId, ignoreCase = true)
            }

            if (enable) {
                services.add(serviceId)
            }

            val joined = services.joinToString(":")
            val wroteList = Settings.Secure.putString(
                resolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                joined
            )
            val wroteFlag = Settings.Secure.putInt(
                resolver,
                Settings.Secure.ACCESSIBILITY_ENABLED,
                if (services.isNotEmpty()) 1 else 0
            )
            if (!wroteList || !wroteFlag) {
                return Pair(false, "Settings.Secure.put returned false")
            }

            // Verify persisted value actually reflects our requested state
            val verify = Settings.Secure.getString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
            val present = verify.split(":").any {
                it.equals(serviceId, ignoreCase = true) || it.equals(shortId, ignoreCase = true)
            }
            if (enable && !present) {
                Pair(false, "Service not present after write")
            } else {
                Pair(true, null)
            }
        } catch (e: Exception) {
            Pair(false, e.message ?: e.javaClass.simpleName)
        }
    }

    private fun showBankingModeNotification(context: Context, wasA11yEnabled: Boolean) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Banking Mode",
                NotificationManager.IMPORTANCE_LOW
            )
            nm.createNotificationChannel(ch)
        }

        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pi = PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val text = if (wasA11yEnabled) {
            if (PermissionHelper.hasWriteSecureSettings(context)) {
                "Accessibility paused for banking. Will auto-restore when turned off."
            } else {
                "Accessibility paused for banking. Tap here to re-enable when finished."
            }
        } else {
            "Banking Mode active (Accessibility is off)."
        }

        val notif = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_macroforge)
            .setContentTitle("MacroForge Banking Mode Active")
            .setContentText(text)
            .setOngoing(true)
            .setContentIntent(pi)
            .build()

        nm.notify(NOTIFICATION_ID, notif)
    }

    private fun cancelBankingModeNotification(context: Context) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(NOTIFICATION_ID)
    }
}
