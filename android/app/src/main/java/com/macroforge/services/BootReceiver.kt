package com.macroforge.services

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val db = MacroDatabase.getInstance(context)
            if (db.isEngineEnabled()) {
                MacroForegroundService.start(context)
                MacroEngine.rescheduleTimeTriggers(context)
                if (action == Intent.ACTION_BOOT_COMPLETED) {
                    MacroEngine.dispatchTrigger(context, "trigger.device_boot") { true }
                }
            }
        }
    }
}
