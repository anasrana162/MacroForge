package com.macroforge.engine

import android.app.NotificationManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.PowerManager
import android.provider.Settings
import com.macroforge.data.ComponentNode
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroDefinition
import com.macroforge.services.GeofenceMonitor
import com.macroforge.system.PermissionHelper
import com.macroforge.system.WifiHelper
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

object ConstraintEvaluator {

    fun evaluateAll(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        localVars: Map<String, String> = emptyMap()
    ): Boolean {
        val active = macro.constraints.filter { it.enabled }
        if (active.isEmpty()) return true

        val isOr = macro.constraintLogic.equals("OR", ignoreCase = true)
        return if (isOr) {
            active.any { evaluateSingle(context, db, macro, it, localVars) }
        } else {
            active.all { evaluateSingle(context, db, macro, it, localVars) }
        }
    }

    fun evaluateSingle(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        node: ComponentNode,
        localVars: Map<String, String>
    ): Boolean {
        return when (node.type) {
            "constraint.charging_state" -> {
                val expectedCharging = node.getBoolean("isCharging", true)
                isDeviceCharging(context) == expectedCharging
            }
            "constraint.battery_level" -> {
                val pct = getBatteryPercent(context)
                val target = node.getInt("level", 20)
                val op = node.getString("operator", "<=")
                compareNumbers(pct.toDouble(), target.toDouble(), op)
            }
            "constraint.time_range" -> {
                val startHour = node.getInt("startHour", 22)
                val startMinute = node.getInt("startMinute", 0)
                val endHour = node.getInt("endHour", 7)
                val endMinute = node.getInt("endMinute", 0)
                val cal = Calendar.getInstance()
                val nowMins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
                isMinutesInRange(nowMins, startHour * 60 + startMinute, endHour * 60 + endMinute)
            }
            "constraint.screen_state" -> {
                val expectedOn = node.getBoolean("screenOn", true)
                val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                pm.isInteractive == expectedOn
            }
            "constraint.wifi_connected" -> {
                val expectedConnected = node.getBoolean("connected", true)
                isWifiConnected(context) == expectedConnected
            }
            "constraint.dnd_state" -> {
                val expectedActive = node.getBoolean("active", true)
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val isDnd = nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
                isDnd == expectedActive
            }
            "constraint.variable_compare" -> {
                val varName = node.getString("variableName")
                val expected = node.getString("value")
                val op = node.getString("operator", "==")
                val actual = localVars[varName] ?: db.getVariable(varName)?.value ?: ""
                compareStringsOrNumbers(actual, expected, op)
            }
            "constraint.mode" -> {
                val targetMode = node.getString("mode", "Standard")
                val invert = node.getBoolean("invert", false)
                val matches = db.getCurrentMode().equals(targetMode, ignoreCase = true)
                if (invert) !matches else matches
            }
            "constraint.stopwatch_compare" -> {
                val swName = node.getString("stopwatchName").trim()
                val targetSecs = node.getDouble("seconds", 60.0)
                val op = node.getString("operator", ">=")
                val elapsedSecs = (db.getStopwatch(swName)?.currentElapsedMs() ?: 0L) / 1000.0
                compareNumbers(elapsedSecs, targetSecs, op)
            }
            "constraint.wifi_ssid" -> {
                val ssidFilter = node.getString("ssid", "")
                val invert = node.getBoolean("invert", false)
                val actual = WifiHelper.getCurrentSsid(context)
                val matched = isWifiConnected(context) && WifiHelper.matchesSsidFilter(actual, ssidFilter)
                if (invert) !matched else matched
            }
            "constraint.bluetooth_state" -> {
                val expectedOn = node.getBoolean("enabled", true)
                val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
                val isOn = bm.adapter?.isEnabled == true
                isOn == expectedOn
            }
            "constraint.day_of_week" -> {
                val allowedRaw = node.getString("days", "Mon,Tue,Wed,Thu,Fri")
                val allowed = allowedRaw.split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }
                if (allowed.isEmpty()) true
                else {
                    val todayShort = SimpleDateFormat("EEE", Locale.US).format(Date()).lowercase()
                    val todayFull = SimpleDateFormat("EEEE", Locale.US).format(Date()).lowercase()
                    allowed.any { it == todayShort || it == todayFull }
                }
            }
            "constraint.power_saver" -> {
                val expected = node.getBoolean("active", true)
                val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                pm.isPowerSaveMode == expected
            }
            "constraint.airplane_mode" -> {
                val expected = node.getBoolean("active", true)
                val isOn = Settings.Global.getInt(
                    context.contentResolver,
                    Settings.Global.AIRPLANE_MODE_ON,
                    0
                ) == 1
                isOn == expected
            }
            "constraint.foreground_app" -> {
                if (!PermissionHelper.hasUsageStatsPermission(context)) return false
                val targets = buildSet {
                    addAll(node.getStringList("packageNames"))
                    val single = node.getString("packageName").trim()
                    if (single.isNotEmpty()) add(single)
                }
                val invert = node.getBoolean("invert", false)
                val currentPkg = queryCurrentApp(context) ?: ""
                val matched = targets.isNotEmpty() && currentPkg in targets
                if (invert) !matched else matched
            }
            "constraint.geofence" -> {
                val zoneId = node.getString("geofenceId").trim()
                val expectedInside = node.getString("state", "inside") == "inside"
                val zone = db.getGeofenceById(zoneId) ?: return false
                val loc = GeofenceMonitor.getLastKnownLocation(context) ?: return false
                val dist = GeofenceMonitor.distanceMeters(
                    loc.latitude,
                    loc.longitude,
                    zone.latitude,
                    zone.longitude
                )
                val isInside = dist <= zone.radiusMeters
                isInside == expectedInside
            }
            else -> true
        }
    }

    /**
     * Evaluates an inline condition configured on If / Else If / Loop While actions.
     */
    fun evaluateInlineCondition(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        node: ComponentNode,
        localVars: Map<String, String>,
        firedTriggerId: String = ""
    ): Boolean {
        val condType = node.getString("conditionType", "variable_compare")
        if (condType == "trigger_fired" || condType == "constraint.trigger_fired") {
            val expectedId = node.getString("triggerId", "").trim()
            val matched = expectedId.isEmpty() || firedTriggerId == expectedId
            val negate = node.getBoolean("negate", false)
            return if (negate) !matched else matched
        }
        val normalizedType = if (condType.startsWith("constraint.")) condType else "constraint.$condType"
        val synth = ComponentNode(id = node.id, type = normalizedType, enabled = true, config = node.config)
        val raw = evaluateSingle(context, db, macro, synth, localVars)
        val negate = node.getBoolean("negate", false)
        return if (negate) !raw else raw
    }

    fun isMinutesInRange(nowMins: Int, startMins: Int, endMins: Int): Boolean {
        return if (startMins <= endMins) {
            nowMins in startMins..endMins
        } else {
            // Overnight range (e.g., 22:00 to 07:00)
            nowMins >= startMins || nowMins <= endMins
        }
    }

    fun compareNumbers(a: Double, b: Double, op: String): Boolean = when (op) {
        "<" -> a < b
        "<=" -> a <= b
        "==" -> a == b
        "!=" -> a != b
        ">=" -> a >= b
        ">" -> a > b
        else -> false
    }

    fun compareStringsOrNumbers(actual: String, expected: String, op: String): Boolean {
        val aNum = actual.toDoubleOrNull()
        val bNum = expected.toDoubleOrNull()
        if (aNum != null && bNum != null && op in listOf("<", "<=", ">=", ">", "==", "!=")) {
            return compareNumbers(aNum, bNum, op)
        }
        return when (op) {
            "==" -> actual.equals(expected, ignoreCase = true)
            "!=" -> !actual.equals(expected, ignoreCase = true)
            "contains" -> actual.contains(expected, ignoreCase = true)
            else -> false
        }
    }

    private fun isDeviceCharging(context: Context): Boolean {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return false
        val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        return status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
    }

    private fun getBatteryPercent(context: Context): Int {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return -1
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
        return if (level >= 0) (level * 100) / scale else -1
    }

    private fun isWifiConnected(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
    }

    private fun queryCurrentApp(context: Context): String? {
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val end = System.currentTimeMillis()
        val events = usm.queryEvents(end - 15_000L, end)
        val ev = UsageEvents.Event()
        var latest: String? = null
        while (events.hasNextEvent()) {
            events.getNextEvent(ev)
            @Suppress("DEPRECATION")
            if (ev.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                ev.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            ) {
                if (ev.packageName != null && ev.packageName != "com.android.systemui") {
                    latest = ev.packageName
                }
            }
        }
        return latest
    }
}
