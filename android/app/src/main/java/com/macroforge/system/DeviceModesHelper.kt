package com.macroforge.system

import android.app.AutomaticZenRule
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.service.notification.Condition
import android.service.notification.ZenPolicy
import com.macroforge.MainActivity
import com.macroforge.data.MacroDatabase
import com.macroforge.widgets.MacroWidgetUpdater
import org.json.JSONArray
import org.json.JSONObject

data class DeviceModeInfo(
    val id: String,
    val name: String,
    val source: String, // "SYSTEM" or "MACROFORGE"
    val enabled: Boolean,
    val active: Boolean
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("source", source)
        put("enabled", enabled)
        put("active", active)
    }
}

/**
 * Integrates with Android's official AutomaticZenRule / Modes API (Android 10-17).
 * Note: Android restricts apps from toggling ZenRules owned by other packages (like pkg=android),
 * so MacroForge creates & manages real Android System Modes under its own package that show up
 * natively in Pixel Settings -> Modes & Quick Settings, and toggles them ON/OFF via
 * NotificationManager.setAutomaticZenRuleState().
 */
object DeviceModesHelper {

    private val DEFAULT_MODES = listOf("Standard", "Office", "Home", "Night", "Driving")

    fun getAllModes(context: Context): List<DeviceModeInfo> {
        val db = MacroDatabase.getInstance(context)
        val currentMfMode = db.getCurrentMode()
        val result = linkedMapOf<String, DeviceModeInfo>()

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val isDndActive = nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL

        result["sys:dnd"] = DeviceModeInfo(
            id = "sys:dnd",
            name = "Do Not Disturb",
            source = "SYSTEM",
            enabled = true,
            active = isDndActive && currentMfMode.equals("Do Not Disturb", ignoreCase = true)
        )

        if (PermissionHelper.hasNotificationPolicyAccess(context)) {
            runCatching {
                nm.automaticZenRules.forEach { (ruleId, rule) ->
                    val ruleName = rule.name?.trim().orEmpty()
                    if (ruleName.isNotEmpty() && !result.values.any { it.name.equals(ruleName, ignoreCase = true) }) {
                        result["sys:$ruleId"] = DeviceModeInfo(
                            id = "sys:$ruleId",
                            name = ruleName,
                            source = "SYSTEM",
                            enabled = rule.isEnabled,
                            active = currentMfMode.equals(ruleName, ignoreCase = true)
                        )
                    }
                }
            }
        }

        val customSaved = db.getSetting("custom_modes", "")
            .split(",")
            .map { it.trim() }
            .filter { it.isNotEmpty() }

        val combinedMf = (DEFAULT_MODES + customSaved + listOf(currentMfMode)).distinctBy { it.lowercase() }
        for (name in combinedMf) {
            if (!result.values.any { it.name.equals(name, ignoreCase = true) }) {
                result["mf:$name"] = DeviceModeInfo(
                    id = "mf:$name",
                    name = name,
                    source = "MACROFORGE",
                    enabled = true,
                    active = currentMfMode.equals(name, ignoreCase = true)
                )
            }
        }

        return result.values.toList()
    }

    /**
     * Switches MacroForge mode AND activates/deactivates a real Android System Mode (AutomaticZenRule)
     * when DND Access is granted. Returns a human-readable status note for the execution log.
     */
    fun activateMode(context: Context, modeName: String): String {
        val clean = modeName.trim().ifEmpty { "Standard" }
        val db = MacroDatabase.getInstance(context)
        db.setCurrentMode(clean)

        // Remember custom modes
        val existingCustom = db.getSetting("custom_modes", "")
            .split(",")
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .toMutableList()
        if (DEFAULT_MODES.none { it.equals(clean, ignoreCase = true) } &&
            existingCustom.none { it.equals(clean, ignoreCase = true) }
        ) {
            existingCustom.add(clean)
            db.setSetting("custom_modes", existingCustom.joinToString(","))
        }

        if (!PermissionHelper.hasNotificationPolicyAccess(context)) {
            return "Set MacroForge mode to '$clean' (grant Do Not Disturb Access in Permissions to sync Android System Mode)"
        }

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

        // Turn off all MacroForge-owned Android Modes when returning to Standard
        if (clean.equals("Standard", ignoreCase = true) || clean.equals("Off", ignoreCase = true)) {
            deactivateAllManagedRules(nm)
            runCatching { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL) }
            runCatching { am.ringerMode = AudioManager.RINGER_MODE_NORMAL }
            return "Returned to Standard mode (Android Modes & DND turned OFF)"
        }

        if (clean.equals("Do Not Disturb", ignoreCase = true)) {
            deactivateAllManagedRules(nm)
            runCatching { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY) }
            return "Activated Android Do Not Disturb"
        }

        // For any named mode (Office, Home, Night, Driving, custom): ensure a real Android System Mode exists and activate it!
        return runCatching {
            val rules = nm.automaticZenRules
            var targetId: String? = null
            var targetConditionUri: Uri? = null

            // Deactivate other MacroForge-owned modes and locate target if already created
            for ((ruleId, rule) in rules) {
                if (rule.name.equals(clean, ignoreCase = true)) {
                    targetId = ruleId
                    targetConditionUri = rule.conditionId
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    runCatching {
                        nm.setAutomaticZenRuleState(
                            ruleId,
                            Condition(rule.conditionId, "Inactive", Condition.STATE_FALSE)
                        )
                    }
                }
            }

            if (targetId == null) {
                val slug = clean.lowercase().replace(Regex("[^a-z0-9]+"), "_").trim('_').ifEmpty { "mode" }
                val condUri = Uri.parse("condition://com.macroforge/mode/$slug")
                val configActivity = ComponentName(context, MainActivity::class.java)
                val zenRule = buildZenRule(clean, condUri, configActivity)
                targetId = nm.addAutomaticZenRule(zenRule)
                targetConditionUri = condUri
            }

            if (targetId != null && targetConditionUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                // Ensure the rule itself is enabled before activating its condition
                val currentRule = nm.getAutomaticZenRule(targetId)
                if (currentRule != null && !currentRule.isEnabled) {
                    currentRule.isEnabled = true
                    runCatching { nm.updateAutomaticZenRule(targetId, currentRule) }
                }
                // Clear any Android 15+ OVERRIDE_DEACTIVATE left by manual Quick Settings turn-off
                nm.setAutomaticZenRuleState(
                    targetId,
                    Condition(targetConditionUri, "Resetting", Condition.STATE_FALSE)
                )
                nm.setAutomaticZenRuleState(
                    targetId,
                    Condition(targetConditionUri, "Active via MacroForge", Condition.STATE_TRUE)
                )
                val officeNote = if (clean.equals("Office", ignoreCase = true)) {
                    applyOfficeAudioProfile(context, am)
                } else {
                    ""
                }
                "Activated Android System Mode '$clean'$officeNote"
            } else {
                nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
                val officeNote = if (clean.equals("Office", ignoreCase = true)) {
                    applyOfficeAudioProfile(context, am)
                } else {
                    ""
                }
                "Switched to '$clean' (fallback DND priority)$officeNote"
            }
        }.getOrElse { err ->
            val officeNote = if (clean.equals("Office", ignoreCase = true)) {
                applyOfficeAudioProfile(context, am)
            } else {
                ""
            }
            "Set MacroForge mode to '$clean'$officeNote (Android Mode sync error: ${err.message})"
        }
    }

    /**
     * Returns true when any Bluetooth handsfree, headset, earbuds, LE Audio, or car audio device
     * is currently connected as an audio output (requires zero extra runtime permissions).
     */
    fun isBluetoothAudioConnected(context: Context): Boolean {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val outputs = runCatching { am.getDevices(AudioManager.GET_DEVICES_OUTPUTS) }.getOrNull()
            ?: return false
        return outputs.any { dev ->
            when (dev.type) {
                AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
                AudioDeviceInfo.TYPE_HEARING_AID -> true
                else -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && (
                    dev.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                        dev.type == AudioDeviceInfo.TYPE_BLE_SPEAKER
                    )
            }
        }
    }

    /**
     * Office Mode audio profile:
     * - Sets Sound Mode to true Silent (using the AOSP ZenModeHelper workaround so it never sticks in Vibrate)
     * - Sets Media (Music) volume to 0 ONLY when no Bluetooth handsfree/headset is connected
     */
    private fun applyOfficeAudioProfile(context: Context, am: AudioManager): String {
        runCatching {
            if (am.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
                am.ringerMode = AudioManager.RINGER_MODE_NORMAL
            }
            am.ringerMode = AudioManager.RINGER_MODE_SILENT
        }
        val btConnected = isBluetoothAudioConnected(context)
        if (!btConnected) {
            runCatching { am.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0) }
        }
        if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
            runCatching { MacroWidgetUpdater.updateAllWidgets(context) }
        }
        return if (btConnected) {
            " • Silent (BT handsfree connected — Media kept)"
        } else {
            " • Silent + Media 0%"
        }
    }

    /**
     * Called when a Bluetooth audio device disconnects while already in Office Mode:
     * mutes phone speaker Media to 0 so audio never blasts at the office.
     */
    fun enforceOfficeMediaIfNoBluetooth(context: Context) {
        val db = MacroDatabase.getInstance(context)
        if (!db.getCurrentMode().equals("Office", ignoreCase = true)) return
        if (isBluetoothAudioConnected(context)) return
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        runCatching { am.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0) }
        if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
            runCatching { MacroWidgetUpdater.updateAllWidgets(context) }
        }
    }

    private fun buildZenRule(
        name: String,
        conditionUri: Uri,
        configActivity: ComponentName
    ): AutomaticZenRule {
        val policy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ZenPolicy.Builder()
                .allowAlarms(true)
                .allowMedia(true)
                .allowCalls(ZenPolicy.PEOPLE_TYPE_STARRED)
                .allowMessages(ZenPolicy.PEOPLE_TYPE_STARRED)
                .build()
        } else null

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            AutomaticZenRule.Builder(name, conditionUri)
                .setConfigurationActivity(configActivity)
                .setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
                .setZenPolicy(policy)
                .setEnabled(true)
                .setManualInvocationAllowed(true)
                .setTriggerDescription("Controlled automatically by MacroForge")
                .build()
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            AutomaticZenRule(
                name,
                null,
                configActivity,
                conditionUri,
                policy,
                NotificationManager.INTERRUPTION_FILTER_PRIORITY,
                true
            )
        } else {
            @Suppress("DEPRECATION")
            AutomaticZenRule(
                name,
                configActivity,
                conditionUri,
                NotificationManager.INTERRUPTION_FILTER_PRIORITY,
                true
            )
        }
    }

    private fun deactivateAllManagedRules(nm: NotificationManager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        runCatching {
            nm.automaticZenRules.forEach { (ruleId, rule) ->
                runCatching {
                    nm.setAutomaticZenRuleState(
                        ruleId,
                        Condition(rule.conditionId, "Inactive", Condition.STATE_FALSE)
                    )
                }
            }
        }
    }

    fun toJsonArray(modes: List<DeviceModeInfo>): JSONArray {
        return JSONArray().apply { modes.forEach { put(it.toJson()) } }
    }
}
