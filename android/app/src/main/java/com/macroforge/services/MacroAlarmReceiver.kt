package com.macroforge.services

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.macroforge.engine.MacroEngine

class MacroAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val triggerId = intent.getStringExtra("triggerId")
        val triggerType = intent.getStringExtra("triggerType") ?: "trigger.time_of_day"

        MacroEngine.dispatchTrigger(context, triggerType) { node ->
            triggerId == null || node.id == triggerId
        }

        // Schedule next occurrence
        MacroEngine.rescheduleTimeTriggers(context)
    }
}
