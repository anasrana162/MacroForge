package com.macroforge.engine

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroDefinition
import com.macroforge.data.TriggerContext
import com.macroforge.services.GeofenceMonitor
import com.macroforge.system.WifiHelper
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

object MagicTextEvaluator {

    private val VAR_REGEX = Regex("\\[(l?v)=([^\\]]+)\\]")
    private val STOPWATCH_REGEX = Regex("\\[(stopwatch(?:_ms)?)=([^\\]]+)\\]")
    private val CALC_REGEX = Regex("\\[calc=([^\\[\\]]+)\\]")

    fun evaluate(
        template: String,
        context: Context?,
        db: MacroDatabase?,
        macro: MacroDefinition?,
        triggerContext: TriggerContext,
        localVars: Map<String, String> = emptyMap(),
        systemOverrides: Map<String, String> = emptyMap()
    ): String {
        if (!template.contains("[")) return template

        val cal = Calendar.getInstance()
        val now = Date()
        val batteryInfo = if (context != null) readBatteryInfo(context) else Pair(100, false)

        val tokens = mutableMapOf<String, String>(
            "hour" to String.format(Locale.US, "%02d", cal.get(Calendar.HOUR_OF_DAY)),
            "hour12" to String.format(Locale.US, "%02d", cal.get(Calendar.HOUR).let { if (it == 0) 12 else it }),
            "minute" to String.format(Locale.US, "%02d", cal.get(Calendar.MINUTE)),
            "second" to String.format(Locale.US, "%02d", cal.get(Calendar.SECOND)),
            "date" to SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now),
            "day_of_week" to SimpleDateFormat("EEEE", Locale.US).format(now),
            "battery" to batteryInfo.first.toString(),
            "is_charging" to batteryInfo.second.toString(),
            "device_model" to (Build.MODEL ?: "Android"),
            "macro_name" to (macro?.name ?: ""),
            "trigger_type" to triggerContext.triggerType,
            "mode" to (db?.getCurrentMode() ?: "Standard"),
            "wifi_ssid" to (if (context != null) WifiHelper.getCurrentSsid(context) else ""),
            "clipboard" to (if (context != null) readClipboard(context) else ""),
            "last_loc_lat" to (GeofenceMonitor.lastKnownLat?.let { String.format(Locale.US, "%.6f", it) } ?: ""),
            "last_loc_lng" to (GeofenceMonitor.lastKnownLng?.let { String.format(Locale.US, "%.6f", it) } ?: ""),
            "last_loc_latlong" to (
                if (GeofenceMonitor.lastKnownLat != null && GeofenceMonitor.lastKnownLng != null) {
                    String.format(Locale.US, "%.6f,%.6f", GeofenceMonitor.lastKnownLat, GeofenceMonitor.lastKnownLng)
                } else ""
            )
        )

        tokens.putAll(triggerContext.extras)
        tokens.putAll(systemOverrides)

        var result = template
        for ((key, value) in tokens) {
            result = result.replace("[$key]", value)
        }

        // Resolve [v=varName] and [lv=varName]
        result = VAR_REGEX.replace(result) { match ->
            val scope = match.groupValues[1]
            val varName = match.groupValues[2].trim()
            when (scope) {
                "lv" -> localVars[varName] ?: macro?.localVariables?.get(varName) ?: ""
                "v" -> db?.getVariable(varName)?.value ?: ""
                else -> match.value
            }
        }

        // Resolve [stopwatch=name] (seconds) and [stopwatch_ms=name] (milliseconds)
        if (result.contains("[stopwatch")) {
            val nowMs = System.currentTimeMillis()
            result = STOPWATCH_REGEX.replace(result) { match ->
                val kind = match.groupValues[1]
                val swName = match.groupValues[2].trim()
                val elapsedMs = db?.getStopwatch(swName)?.currentElapsedMs(nowMs) ?: 0L
                if (kind == "stopwatch_ms") elapsedMs.toString() else (elapsedMs / 1000L).toString()
            }
        }

        // Resolve [calc=...] arithmetic expressions (supports nested calc via up to 5 passes)
        var pass = 0
        while (result.contains("[calc=") && pass < 5) {
            val updated = CALC_REGEX.replace(result) { match ->
                val expr = match.groupValues[1]
                MathEvaluator.evaluate(expr) ?: match.value
            }
            if (updated == result) break
            result = updated
            pass++
        }

        return result
    }

    private fun readClipboard(context: Context): String {
        return runCatching {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString() ?: ""
        }.getOrDefault("")
    }

    private fun readBatteryInfo(context: Context): Pair<Int, Boolean> {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            ?: return Pair(-1, false)
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
        val pct = if (level >= 0) (level * 100) / scale else -1
        val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        return Pair(pct, charging)
    }
}
