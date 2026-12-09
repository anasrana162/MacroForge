package com.macroforge

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import com.macroforge.engine.MacroEngine
import com.macroforge.services.MacroForegroundService

/**
 * Transparent no-UI trampoline activity invoked by pinned Android Home Screen Shortcuts.
 * Supports:
 * 1) Triggering a MacroForge macro silently (EXTRA_MACRO_ID)
 * 2) Opening a hidden/buried Android Settings screen directly (EXTRA_SETTINGS_ACTION / EXTRA_SETTINGS_COMPONENT)
 */
class ShortcutActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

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
            finish()
            return
        }

        val macroId = intent?.getStringExtra(EXTRA_MACRO_ID)
        if (!macroId.isNullOrBlank()) {
            if (!MacroForegroundService.isRunning) {
                runCatching { MacroForegroundService.start(applicationContext) }
            }
            MacroEngine.testRunMacro(applicationContext, macroId)
        }
        finish()
    }

    companion object {
        const val EXTRA_MACRO_ID = "macro_id"
        const val EXTRA_SETTINGS_ACTION = "settings_action"
        const val EXTRA_SETTINGS_COMPONENT = "settings_component"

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
