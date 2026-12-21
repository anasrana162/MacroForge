package com.macroforge.system

import android.content.Context
import android.content.Intent
import android.provider.Settings
import com.macroforge.ShortcutActivity
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroDefinition
import com.macroforge.linux.AlpineLinuxManager
import com.macroforge.services.MacroAccessibilityService

/**
 * Inspects a macro (and any nested action blocks / triggered macros) to detect
 * missing Android permissions or disabled system services before execution so
 * shortcuts, widgets, and manual runs never fail silently.
 */
object MacroPermissionChecker {

    data class MissingRequirement(
        val permissionKey: String,
        val title: String,
        val reason: String,
        val buttonLabel: String,
        val isAdbOnly: Boolean = false
    )

    const val ADB_SECURE_SETTINGS_CMD =
        "adb shell pm grant com.macroforge android.permission.WRITE_SECURE_SETTINGS"

    fun accessibilityRequirement(
        context: Context,
        forLockScreen: Boolean = false
    ): MissingRequirement {
        val bankingPaused = BankingModeManager.isBankingModeActive(context)
        val reason = when {
            bankingPaused ->
                "Accessibility Service is paused while Banking Mode is active. Enable MacroForge in Accessibility Settings to continue."
            forLockScreen ->
                "Required to lock the screen. Turn on MacroForge in Accessibility Settings."
            else ->
                "Required for system and UI automation actions. Turn on MacroForge in Accessibility Settings."
        }
        return MissingRequirement(
            permissionKey = "accessibility",
            title = "Accessibility Service",
            reason = reason,
            buttonLabel = "Enable Accessibility"
        )
    }

    fun dndRequirement(): MissingRequirement = MissingRequirement(
        permissionKey = "dndAccess",
        title = "Do Not Disturb Access",
        reason = "Required to switch your phone to Silent or Do Not Disturb mode.",
        buttonLabel = "Allow DND Access"
    )

    fun writeSettingsRequirement(): MissingRequirement = MissingRequirement(
        permissionKey = "writeSettings",
        title = "Modify System Settings",
        reason = "Required to change screen brightness, timeout, or auto-rotate.",
        buttonLabel = "Allow Modify Settings"
    )

    fun findMissingRequirements(
        context: Context,
        macro: MacroDefinition,
        triggerId: String = ""
    ): List<MissingRequirement> {
        val db = MacroDatabase.getInstance(context)
        val collected = LinkedHashMap<String, MissingRequirement>()
        val visited = HashSet<String>()
        collectMissing(context, db, macro, triggerId.trim(), collected, visited)
        return collected.values.toList()
    }

    fun launchPermissionPrompt(context: Context, macroId: String) {
        val intent = Intent(context, ShortcutActivity::class.java).apply {
            action = "com.macroforge.PROMPT_MACRO_PERMS_$macroId"
            putExtra(ShortcutActivity.EXTRA_MACRO_ID, macroId)
            putExtra(ShortcutActivity.EXTRA_MACRO_MODE, ShortcutActivity.MODE_RUN)
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                    Intent.FLAG_ACTIVITY_NO_ANIMATION
            )
        }
        runCatching { context.startActivity(intent) }
    }

    private fun collectMissing(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        triggerId: String,
        out: LinkedHashMap<String, MissingRequirement>,
        visited: HashSet<String>
    ) {
        if (!visited.add(macro.id)) return

        for (action in macro.actions) {
            if (!action.enabled) continue
            val boundTriggerId = action.getString("onlyForTriggerId", "").trim()
            if (triggerId.isNotEmpty() && boundTriggerId.isNotEmpty() && boundTriggerId != triggerId) {
                continue
            }

            when (action.type) {
                "action.lock_screen",
                "action.global_action",
                "action.ui_click_text",
                "action.ui_click_coords",
                "action.ui_swipe",
                "action.ui_set_text",
                "action.ui_read_screen" -> {
                    if (!MacroAccessibilityService.isConnected()) {
                        val bankingPaused = BankingModeManager.isBankingModeActive(context)
                        val reason = if (bankingPaused) {
                            "Accessibility Service is paused while Banking Mode is active. Enable MacroForge in Accessibility Settings to run this macro."
                        } else if (action.type == "action.lock_screen") {
                            "Required to lock the screen. Turn on MacroForge in Accessibility Settings."
                        } else {
                            "Required for system and UI automation actions. Turn on MacroForge in Accessibility Settings."
                        }
                        out.putIfAbsent(
                            "accessibility",
                            MissingRequirement(
                                permissionKey = "accessibility",
                                title = "Accessibility Service",
                                reason = reason,
                                buttonLabel = "Enable Accessibility"
                            )
                        )
                    }
                }

                "action.set_ringer_mode" -> {
                    val mode = action.getString("mode", "vibrate").lowercase()
                    val needsDnd = mode in setOf("silent", "dnd_priority", "dnd_none", "cycle")
                    if (needsDnd && !PermissionHelper.hasNotificationPolicyAccess(context)) {
                        out.putIfAbsent(
                            "dndAccess",
                            MissingRequirement(
                                permissionKey = "dndAccess",
                                title = "Do Not Disturb Access",
                                reason = "Required to switch between Sound, Vibrate, Silent, or Do Not Disturb.",
                                buttonLabel = "Allow DND Access"
                            )
                        )
                    }
                }

                "action.set_brightness",
                "action.screen_timeout",
                "action.auto_rotate" -> {
                    if (!Settings.System.canWrite(context)) {
                        out.putIfAbsent(
                            "writeSettings",
                            MissingRequirement(
                                permissionKey = "writeSettings",
                                title = "Modify System Settings",
                                reason = "Required to change screen brightness, timeout, or auto-rotate.",
                                buttonLabel = "Allow Modify Settings"
                            )
                        )
                    }
                }

                "action.system_setting" -> {
                    val table = action.getString("table", "global").lowercase()
                    if (table == "system") {
                        if (!Settings.System.canWrite(context)) {
                            out.putIfAbsent(
                                "writeSettings",
                                MissingRequirement(
                                    permissionKey = "writeSettings",
                                    title = "Modify System Settings",
                                    reason = "Required to modify Android System settings.",
                                    buttonLabel = "Allow Modify Settings"
                                )
                            )
                        }
                    } else if (!PermissionHelper.hasWriteSecureSettings(context)) {
                        out.putIfAbsent(
                            "writeSecureSettings",
                            MissingRequirement(
                                permissionKey = "writeSecureSettings",
                                title = "Write Secure Settings (ADB)",
                                reason = "Requires one-time ADB grant:\n$ADB_SECURE_SETTINGS_CMD",
                                buttonLabel = "Copy ADB Command",
                                isAdbOnly = true
                            )
                        )
                    }
                }

                "action.developer_options",
                "action.usb_debugging" -> {
                    if (!PermissionHelper.hasWriteSecureSettings(context)) {
                        out.putIfAbsent(
                            "writeSecureSettings",
                            MissingRequirement(
                                permissionKey = "writeSecureSettings",
                                title = "Write Secure Settings (ADB)",
                                reason = "Required to toggle Developer Options / USB Debugging. Grant once via ADB:\n$ADB_SECURE_SETTINGS_CMD",
                                buttonLabel = "Copy ADB Command",
                                isAdbOnly = true
                            )
                        )
                    }
                }

                "action.clear_notifications" -> {
                    if (!PermissionHelper.isNotificationListenerEnabled(context)) {
                        out.putIfAbsent(
                            "notificationListener",
                            MissingRequirement(
                                permissionKey = "notificationListener",
                                title = "Notification Access",
                                reason = "Required to read and dismiss notifications.",
                                buttonLabel = "Allow Notification Access"
                            )
                        )
                    }
                }

                "action.get_location" -> {
                    if (!PermissionHelper.hasFineLocation(context)) {
                        out.putIfAbsent(
                            "location",
                            MissingRequirement(
                                permissionKey = "location",
                                title = "Location Permission",
                                reason = "Required to read your device's current GPS location.",
                                buttonLabel = "Open App Permissions"
                            )
                        )
                    }
                }

                "action.record_audio" -> {
                    val op = action.getString("operation", "start").lowercase()
                    if (op != "stop" && !PermissionHelper.hasRecordAudio(context)) {
                        out.putIfAbsent(
                            "microphone",
                            MissingRequirement(
                                permissionKey = "microphone",
                                title = "Microphone Permission",
                                reason = "Required to record audio.",
                                buttonLabel = "Open App Permissions"
                            )
                        )
                    }
                }

                "action.show_notification" -> {
                    if (!PermissionHelper.hasPostNotifications(context)) {
                        out.putIfAbsent(
                            "notifications",
                            MissingRequirement(
                                permissionKey = "notifications",
                                title = "Notification Permission",
                                reason = "Required to display macro notifications on Android 13+.",
                                buttonLabel = "Allow Notifications"
                            )
                        )
                    }
                }

                "action.run_linux_command" -> {
                    if (!AlpineLinuxManager.isInstalled(context)) {
                        out.putIfAbsent(
                            "alpineLinux",
                            MissingRequirement(
                                permissionKey = "alpineLinux",
                                title = "Alpine Linux Environment",
                                reason = "Alpine Linux is not downloaded yet. Open MacroForge → Linux Terminal to install it first.",
                                buttonLabel = "Open MacroForge"
                            )
                        )
                    }
                }

                "action.trigger_macro" -> {
                    val targetId = action.getString("targetMacroId").trim()
                    if (targetId.isNotEmpty()) {
                        db.getMacroById(targetId)?.let {
                            collectMissing(context, db, it, "", out, visited)
                        }
                    }
                }

                "action.run_action_block" -> {
                    val blockId = action.getString("actionBlockId").trim()
                    if (blockId.isNotEmpty()) {
                        db.getMacroById(blockId)?.let {
                            collectMissing(context, db, it, "", out, visited)
                        }
                    }
                }
            }
        }
    }
}
