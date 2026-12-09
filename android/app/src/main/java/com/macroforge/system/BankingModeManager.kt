package com.macroforge.system

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import com.macroforge.R
import com.macroforge.data.LogEntry
import com.macroforge.data.MacroDatabase
import com.macroforge.services.MacroAccessibilityService

/**
 * Handles Banking Mode legitimately:
 * - Pauses MacroForge's own AccessibilityService via disableSelf() (no root/Shizuku needed)
 * - Posts a quick notification so the user can jump straight to Accessibility Settings to re-enable
 * - If the user optionally granted WRITE_SECURE_SETTINGS via one-time ADB, automatically
 *   re-enables MacroForge's AccessibilityService when leaving Banking Mode or closing a protected app.
 */
object BankingModeManager {

    private const val CHANNEL_ID = "macroforge_banking_mode"
    private const val NOTIFICATION_ID = 9002

    fun isBankingModeActive(context: Context): Boolean {
        val db = MacroDatabase.getInstance(context)
        return db.getSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "false") == "true"
    }

    fun enterBankingMode(context: Context, reason: String = "Manual toggle"): Boolean {
        val db = MacroDatabase.getInstance(context)
        val wasA11yEnabled = PermissionHelper.isAccessibilityServiceEnabled(context)
        db.setSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "true")
        db.setSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, wasA11yEnabled.toString())

        if (wasA11yEnabled) {
            // Prefer native disableSelf() on the active service instance (requires zero privileged perms)
            val disabledSelf = MacroAccessibilityService.requestDisableSelf()
            if (!disabledSelf && PermissionHelper.hasWriteSecureSettings(context)) {
                setAccessibilityEnabledViaSecureSettings(context, enable = false)
            }
        }

        db.insertLog(
            LogEntry(
                category = "SYSTEM",
                message = "Banking Mode ON ($reason). Accessibility paused."
            )
        )
        showBankingModeNotification(context, wasA11yEnabled)
        return true
    }

    fun exitBankingMode(context: Context, reason: String = "Manual toggle"): Boolean {
        val db = MacroDatabase.getInstance(context)
        val shouldRestore = db.getSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, "false") == "true"
        db.setSetting(MacroDatabase.KEY_BANKING_MODE_ACTIVE, "false")
        db.setSetting(MacroDatabase.KEY_A11Y_WAS_ENABLED_BEFORE_BANKING, "false")
        cancelBankingModeNotification(context)

        var autoRestored = false
        if (shouldRestore) {
            if (PermissionHelper.hasWriteSecureSettings(context)) {
                autoRestored = setAccessibilityEnabledViaSecureSettings(context, enable = true)
            } else {
                // Without WRITE_SECURE_SETTINGS, open Accessibility Settings so the user can toggle back in 1 tap
                PermissionHelper.openPermissionSettings(context, "accessibility")
            }
        }

        db.insertLog(
            LogEntry(
                category = "SYSTEM",
                message = if (autoRestored) {
                    "Banking Mode OFF ($reason). Accessibility auto-restored."
                } else {
                    "Banking Mode OFF ($reason)."
                }
            )
        )
        return true
    }

    fun onForegroundAppChanged(context: Context, currentPackage: String) {
        val db = MacroDatabase.getInstance(context)
        val protectedApps = db.getProtectedBankingApps()
        if (protectedApps.isEmpty()) return

        val isProtected = protectedApps.contains(currentPackage)
        val currentlyInBanking = isBankingModeActive(context)

        if (isProtected && !currentlyInBanking) {
            if (PermissionHelper.isAccessibilityServiceEnabled(context)) {
                enterBankingMode(context, "Protected app opened: $currentPackage")
            }
        } else if (!isProtected && currentlyInBanking) {
            // Auto-restore only if WRITE_SECURE_SETTINGS was granted; otherwise keep notification for manual tap
            if (PermissionHelper.hasWriteSecureSettings(context)) {
                exitBankingMode(context, "Left protected app")
            }
        }
    }

    private fun setAccessibilityEnabledViaSecureSettings(context: Context, enable: Boolean): Boolean {
        return runCatching {
            val resolver = context.contentResolver
            val serviceId = ComponentName(context, MacroAccessibilityService::class.java).flattenToString()
            val current = Settings.Secure.getString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
            val services = current.split(":").filter { it.isNotBlank() }.toMutableSet()

            if (enable) {
                services.add(serviceId)
            } else {
                services.removeAll {
                    it.equals(serviceId, ignoreCase = true) ||
                        it.equals("${context.packageName}/.services.MacroAccessibilityService", ignoreCase = true)
                }
            }

            Settings.Secure.putString(
                resolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                services.joinToString(":")
            )
            Settings.Secure.putInt(
                resolver,
                Settings.Secure.ACCESSIBILITY_ENABLED,
                if (services.isNotEmpty()) 1 else 0
            )
            true
        }.getOrDefault(false)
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
                "Accessibility paused for banking. Will auto-restore when done."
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
