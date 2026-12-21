package com.macroforge.bridge

import android.Manifest
import android.content.Intent
import androidx.core.app.ActivityCompat
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.macroforge.R
import com.macroforge.ShortcutActivity
import com.macroforge.data.FloatingButtonConfig
import com.macroforge.data.GeofenceZone
import com.macroforge.data.LogEntry
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroDefinition
import com.macroforge.data.MacroVariable
import com.macroforge.engine.MacroEngine
import com.macroforge.services.FloatingButtonService
import com.macroforge.services.GeofenceMonitor
import com.macroforge.services.MacroForegroundService
import com.macroforge.system.BankingModeManager
import com.macroforge.system.DeviceModesHelper
import com.macroforge.system.MacroPermissionChecker
import com.macroforge.system.PermissionHelper
import com.macroforge.system.WifiHelper
import com.macroforge.widgets.MacroWidgetUpdater
import org.json.JSONArray
import org.json.JSONObject

class MacroEngineModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var listenerCount = 0

    private val logListener: (LogEntry) -> Unit = { entry ->
        if (listenerCount > 0 && reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MacroForgeLog", entry.toJson().toString())
        }
    }

    private val macroChangeListener: () -> Unit = {
        if (listenerCount > 0 && reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MacroForgeMacrosChanged", "")
        }
    }

    private val macroOpenListener: (String) -> Unit = { macroId ->
        if (listenerCount > 0 && reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MacroForgeOpenMacro", macroId)
        }
    }

    override fun getName(): String = "MacroEngineModule"

    override fun initialize() {
        super.initialize()
        MacroEngine.addLogListener(logListener)
        MacroEngine.addMacroChangeListener(macroChangeListener)
        com.macroforge.MainActivity.addMacroOpenListener(macroOpenListener)
    }

    override fun invalidate() {
        MacroEngine.removeLogListener(logListener)
        MacroEngine.removeMacroChangeListener(macroChangeListener)
        com.macroforge.MainActivity.removeMacroOpenListener(macroOpenListener)
        super.invalidate()
    }

    @ReactMethod
    fun addListener(eventName: String) {
        listenerCount++
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        listenerCount = (listenerCount - count).coerceAtLeast(0)
    }

    // --- Engine State ---

    @ReactMethod
    fun getEngineStatus(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val enabled = db.isEngineEnabled()
            // Auto-heal: if engine is enabled in DB but Android killed the service, restart it
            if (enabled && !MacroForegroundService.isRunning) {
                runCatching { MacroForegroundService.start(reactContext) }
            }
            val obj = JSONObject().apply {
                put("engineEnabled", enabled)
                put("serviceRunning", MacroForegroundService.isRunning)
                put("currentMode", db.getCurrentMode())
                put("bankingModeActive", BankingModeManager.isBankingModeActive(reactContext))
                put("locationServicesEnabled", PermissionHelper.isLocationServicesEnabled(reactContext))
                put("activeMacroCount", db.getEnabledMacros().size)
                put("totalMacroCount", db.getAllMacros().size)
            }
            promise.resolve(obj.toString())
        } catch (e: Exception) {
            promise.reject("ENGINE_STATUS_ERR", e)
        }
    }

    @ReactMethod
    fun setEngineEnabled(enabled: Boolean, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            db.setEngineEnabled(enabled)
            if (enabled) {
                MacroForegroundService.start(reactContext)
            } else {
                MacroForegroundService.stop(reactContext)
            }
            MacroEngine.rescheduleTimeTriggers(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ENGINE_TOGGLE_ERR", e)
        }
    }

    @ReactMethod
    fun setCurrentMode(mode: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val prev = db.getCurrentMode()
            val next = mode.trim().ifEmpty { "Standard" }
            DeviceModesHelper.activateMode(reactContext, next)
            MacroForegroundService.refresh(reactContext)
            if (!prev.equals(next, ignoreCase = true)) {
                MacroEngine.dispatchTrigger(
                    reactContext,
                    "trigger.mode_changed",
                    extras = mapOf("mode" to next, "prev_mode" to prev)
                ) { trig ->
                    val filter = trig.getString("mode").trim()
                    filter.isEmpty() || filter.equals(next, ignoreCase = true)
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("MODE_ERR", e)
        }
    }

    @ReactMethod
    fun getDeviceModes(promise: Promise) {
        try {
            val modes = DeviceModesHelper.getAllModes(reactContext)
            promise.resolve(DeviceModesHelper.toJsonArray(modes).toString())
        } catch (e: Exception) {
            promise.reject("MODES_LIST_ERR", e)
        }
    }

    // --- Macros CRUD ---

    @ReactMethod
    fun getAllMacros(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val arr = JSONArray().apply { db.getAllMacros().forEach { put(it.toJson()) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_MACROS_ERR", e)
        }
    }

    @ReactMethod
    fun saveMacro(macroJson: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val parsed = MacroDefinition.fromJson(JSONObject(macroJson))
            val saved = db.upsertMacro(parsed)
            MacroEngine.rescheduleTimeTriggers(reactContext)
            MacroForegroundService.refresh(reactContext)
            MacroEngine.notifyMacrosChanged()
            promise.resolve(saved.toJson().toString())
        } catch (e: Exception) {
            promise.reject("SAVE_MACRO_ERR", e)
        }
    }

    @ReactMethod
    fun setMacroEnabled(macroId: String, enabled: Boolean, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val ok = db.setMacroEnabled(macroId, enabled)
            MacroEngine.rescheduleTimeTriggers(reactContext)
            MacroForegroundService.refresh(reactContext)
            MacroEngine.notifyMacrosChanged()
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("TOGGLE_MACRO_ERR", e)
        }
    }

    @ReactMethod
    fun deleteMacro(macroId: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val ok = db.deleteMacro(macroId)
            MacroEngine.rescheduleTimeTriggers(reactContext)
            MacroForegroundService.refresh(reactContext)
            MacroEngine.notifyMacrosChanged()
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("DELETE_MACRO_ERR", e)
        }
    }

    @ReactMethod
    fun testRunMacro(macroId: String, triggerId: String?, promise: Promise) {
        try {
            val macro = MacroDatabase.getInstance(reactContext).getMacroById(macroId)
            if (macro != null) {
                val missing = MacroPermissionChecker.findMissingRequirements(
                    reactContext,
                    macro,
                    triggerId ?: ""
                )
                if (missing.isNotEmpty()) {
                    MacroPermissionChecker.launchPermissionPrompt(reactContext, macroId)
                    promise.resolve(false)
                    return
                }
            }
            val ok = MacroEngine.testRunMacro(reactContext, macroId, triggerId ?: "")
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("TEST_RUN_ERR", e)
        }
    }

    @ReactMethod
    fun pinMacroShortcut(macroId: String, mode: String, promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                promise.resolve(false)
                return
            }
            val db = MacroDatabase.getInstance(reactContext)
            val macro = db.getMacroById(macroId)
            if (macro == null) {
                promise.resolve(false)
                return
            }
            val sm = reactContext.getSystemService(ShortcutManager::class.java)
            if (sm == null || !sm.isRequestPinShortcutSupported) {
                promise.resolve(false)
                return
            }
            val isOpenMode = mode.equals("open", ignoreCase = true)
            val launchIntent = if (isOpenMode) {
                Intent(reactContext, com.macroforge.MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    putExtra(com.macroforge.MainActivity.EXTRA_OPEN_MACRO_ID, macro.id)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
            } else {
                Intent(reactContext, ShortcutActivity::class.java).apply {
                    action = "com.macroforge.RUN_MACRO_${macro.id}"
                    putExtra(ShortcutActivity.EXTRA_MACRO_ID, macro.id)
                    putExtra(ShortcutActivity.EXTRA_MACRO_MODE, "run")
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                            Intent.FLAG_ACTIVITY_NO_ANIMATION
                    )
                }
            }
            val shortcutId = if (isOpenMode) "macro_open_${macro.id}" else "macro_run_${macro.id}"
            val shortcut = ShortcutInfo.Builder(reactContext, shortcutId)
                .setShortLabel(macro.name.take(25))
                .setLongLabel(macro.name)
                .setIcon(Icon.createWithResource(reactContext, R.mipmap.ic_launcher))
                .setIntent(launchIntent)
                .build()
            val ok = sm.requestPinShortcut(shortcut, null)
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("PIN_SHORTCUT_ERR", e)
        }
    }

    @ReactMethod
    fun consumePendingOpenMacroId(promise: Promise) {
        promise.resolve(com.macroforge.MainActivity.consumePendingOpenMacroId() ?: "")
    }

    // --- Variables CRUD ---

    @ReactMethod
    fun getAllVariables(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val arr = JSONArray().apply { db.getAllVariables().forEach { put(it.toJson()) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_VARS_ERR", e)
        }
    }

    @ReactMethod
    fun saveVariable(name: String, type: String, value: String, promise: Promise) {
        try {
            val clean = name.trim()
            val db = MacroDatabase.getInstance(reactContext)
            db.upsertVariable(MacroVariable(name = clean, type = type.uppercase(), value = value))
            runCatching { MacroWidgetUpdater.updateAllWidgets(reactContext) }
            if (clean.isNotEmpty()) {
                MacroEngine.dispatchTrigger(
                    reactContext,
                    "trigger.variable_changed",
                    extras = mapOf("var_name" to clean, "var_value" to value)
                ) { trig ->
                    val filter = trig.getString("variableName").trim()
                    filter.isEmpty() || filter.equals(clean, ignoreCase = true)
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SAVE_VAR_ERR", e)
        }
    }

    @ReactMethod
    fun deleteVariable(name: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            promise.resolve(db.deleteVariable(name))
        } catch (e: Exception) {
            promise.reject("DELETE_VAR_ERR", e)
        }
    }

    // --- Stopwatches CRUD ---

    @ReactMethod
    fun getAllStopwatches(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val now = System.currentTimeMillis()
            val arr = JSONArray().apply { db.getAllStopwatches().forEach { put(it.toJson(now)) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_STOPWATCHES_ERR", e)
        }
    }

    @ReactMethod
    fun applyStopwatchAction(name: String, action: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val sw = db.applyStopwatchAction(name, action)
            promise.resolve(sw.toJson().toString())
        } catch (e: Exception) {
            promise.reject("STOPWATCH_ACTION_ERR", e)
        }
    }

    @ReactMethod
    fun deleteStopwatch(name: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            promise.resolve(db.deleteStopwatch(name))
        } catch (e: Exception) {
            promise.reject("DELETE_STOPWATCH_ERR", e)
        }
    }

    // --- Logs ---

    @ReactMethod
    fun getLogs(limit: Int, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val arr = JSONArray().apply { db.getLogs(limit.coerceIn(10, 1000)).forEach { put(it.toJson()) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_LOGS_ERR", e)
        }
    }

    @ReactMethod
    fun clearLogs(promise: Promise) {
        try {
            MacroDatabase.getInstance(reactContext).clearLogs()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLEAR_LOGS_ERR", e)
        }
    }

    // --- Permissions & Banking Mode ---

    @ReactMethod
    fun getPermissionStatuses(promise: Promise) {
        try {
            val statuses = PermissionHelper.getStatusMap(reactContext)
            val map = Arguments.createMap()
            statuses.forEach { (k, v) -> map.putBoolean(k, v) }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("PERM_STATUS_ERR", e)
        }
    }

    @ReactMethod
    fun openPermissionSettings(key: String, promise: Promise) {
        try {
            val activity = reactApplicationContext.currentActivity
            if (activity != null) {
                when (key) {
                    "location" -> if (!PermissionHelper.hasFineLocation(reactContext)) {
                        ActivityCompat.requestPermissions(
                            activity,
                            arrayOf(
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                            ),
                            4101
                        )
                        promise.resolve(true)
                        return
                    }
                    "backgroundLocation" -> if (
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                        PermissionHelper.hasFineLocation(reactContext) &&
                        !PermissionHelper.hasBackgroundLocation(reactContext)
                    ) {
                        ActivityCompat.requestPermissions(
                            activity,
                            arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION),
                            4102
                        )
                        promise.resolve(true)
                        return
                    }
                    "bluetooth" -> if (
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                        !PermissionHelper.hasBluetoothConnect(reactContext)
                    ) {
                        ActivityCompat.requestPermissions(
                            activity,
                            arrayOf(Manifest.permission.BLUETOOTH_CONNECT),
                            4103
                        )
                        promise.resolve(true)
                        return
                    }
                    "notifications" -> if (
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                        !PermissionHelper.hasPostNotifications(reactContext)
                    ) {
                        ActivityCompat.requestPermissions(
                            activity,
                            arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                            4104
                        )
                        promise.resolve(true)
                        return
                    }
                    "microphone" -> if (!PermissionHelper.hasRecordAudio(reactContext)) {
                        ActivityCompat.requestPermissions(
                            activity,
                            arrayOf(Manifest.permission.RECORD_AUDIO),
                            4105
                        )
                        promise.resolve(true)
                        return
                    }
                }
            }
            promise.resolve(PermissionHelper.openPermissionSettings(reactContext, key))
        } catch (e: Exception) {
            promise.reject("OPEN_PERM_ERR", e)
        }
    }

    @ReactMethod
    fun getProtectedBankingApps(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val arr = JSONArray().apply { db.getProtectedBankingApps().forEach { put(it) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_BANK_APPS_ERR", e)
        }
    }

    @ReactMethod
    fun setProtectedBankingApps(packages: ReadableArray, promise: Promise) {
        try {
            val list = mutableListOf<String>()
            for (i in 0 until packages.size()) {
                packages.getString(i)?.let { if (it.isNotBlank()) list.add(it) }
            }
            MacroDatabase.getInstance(reactContext).setProtectedBankingApps(list)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SET_BANK_APPS_ERR", e)
        }
    }

    @ReactMethod
    fun setBankingMode(active: Boolean, promise: Promise) {
        try {
            if (active) {
                BankingModeManager.enterBankingMode(reactContext, "App toggle")
            } else {
                BankingModeManager.exitBankingMode(reactContext, "App toggle")
            }
            MacroForegroundService.refresh(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("BANKING_MODE_ERR", e)
        }
    }

    // --- Installed Apps Picker & Backup ---

    @ReactMethod
    fun getInstalledApps(promise: Promise) {
        try {
            val pm = reactContext.packageManager
            val apps = pm.getInstalledApplications(PackageManager.GET_META_DATA)
                .filter { pm.getLaunchIntentForPackage(it.packageName) != null }
                .map { app ->
                    val label = pm.getApplicationLabel(app)?.toString() ?: app.packageName
                    val isSystem = (app.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                    Triple(label, app.packageName, isSystem)
                }
                .sortedBy { it.first.lowercase() }

            val arr = JSONArray()
            for ((label, pkg, isSystem) in apps) {
                arr.put(
                    JSONObject().apply {
                        put("label", label)
                        put("packageName", pkg)
                        put("isSystem", isSystem)
                    }
                )
            }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("INSTALLED_APPS_ERR", e)
        }
    }

    @ReactMethod
    fun exportBackupJson(promise: Promise) {
        try {
            promise.resolve(MacroDatabase.getInstance(reactContext).exportBackupJson())
        } catch (e: Exception) {
            promise.reject("EXPORT_ERR", e)
        }
    }

    @ReactMethod
    fun importBackupJson(json: String, promise: Promise) {
        try {
            val count = MacroDatabase.getInstance(reactContext).importBackupJson(json)
            MacroEngine.rescheduleTimeTriggers(reactContext)
            MacroForegroundService.refresh(reactContext)
            MacroEngine.notifyMacrosChanged()
            promise.resolve(count)
        } catch (e: Exception) {
            promise.reject("IMPORT_ERR", e)
        }
    }

    // --- Wi-Fi Networks, Floating Buttons & Quick Tiles ---

    @ReactMethod
    fun getAvailableWifiNetworks(promise: Promise) {
        try {
            val list = WifiHelper.getAvailableNetworks(reactContext)
            val arr = JSONArray()
            for ((ssid, connected) in list) {
                arr.put(
                    JSONObject().apply {
                        put("ssid", ssid)
                        put("connected", connected)
                    }
                )
            }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("WIFI_LIST_ERR", e)
        }
    }

    @ReactMethod
    fun getFloatingButtons(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val arr = JSONArray().apply { db.getAllFloatingButtons().forEach { put(it.toJson()) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_FAB_ERR", e)
        }
    }

    @ReactMethod
    fun saveFloatingButton(btnJson: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val btn = FloatingButtonConfig.fromJson(JSONObject(btnJson))
            db.upsertFloatingButton(btn)
            FloatingButtonService.sync(reactContext)
            promise.resolve(btn.toJson().toString())
        } catch (e: Exception) {
            promise.reject("SAVE_FAB_ERR", e)
        }
    }

    @ReactMethod
    fun deleteFloatingButton(id: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val ok = db.deleteFloatingButton(id)
            FloatingButtonService.sync(reactContext)
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("DEL_FAB_ERR", e)
        }
    }

    @ReactMethod
    fun getQuickTiles(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val obj = JSONObject().apply {
                put("tile1", db.getQuickTileMacroId(1))
                put("tile2", db.getQuickTileMacroId(2))
            }
            promise.resolve(obj.toString())
        } catch (e: Exception) {
            promise.reject("GET_TILES_ERR", e)
        }
    }

    @ReactMethod
    fun setQuickTile(slot: Int, macroId: String, promise: Promise) {
        try {
            MacroDatabase.getInstance(reactContext).setQuickTileMacroId(slot, macroId)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SET_TILE_ERR", e)
        }
    }

    // --- Geofences & Location ---

    @ReactMethod
    fun getAllGeofences(promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val arr = JSONArray().apply { db.getAllGeofences().forEach { put(it.toJson()) } }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("GET_GEO_ERR", e)
        }
    }

    @ReactMethod
    fun saveGeofence(zoneJson: String, promise: Promise) {
        try {
            val db = MacroDatabase.getInstance(reactContext)
            val zone = GeofenceZone.fromJson(JSONObject(zoneJson))
            db.upsertGeofence(zone)
            MacroForegroundService.refresh(reactContext)
            promise.resolve(zone.toJson().toString())
        } catch (e: Exception) {
            promise.reject("SAVE_GEO_ERR", e)
        }
    }

    @ReactMethod
    fun deleteGeofence(id: String, promise: Promise) {
        try {
            val ok = MacroDatabase.getInstance(reactContext).deleteGeofence(id)
            MacroForegroundService.refresh(reactContext)
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("DEL_GEO_ERR", e)
        }
    }

    @ReactMethod
    fun getCurrentLocation(promise: Promise) {
        try {
            val loc = GeofenceMonitor.getLastKnownLocation(reactContext)
            if (loc == null) {
                promise.resolve("")
            } else {
                val obj = JSONObject().apply {
                    put("latitude", loc.latitude)
                    put("longitude", loc.longitude)
                    put("accuracy", loc.accuracy.toDouble())
                }
                promise.resolve(obj.toString())
            }
        } catch (e: Exception) {
            promise.reject("LOC_ERR", e)
        }
    }
}
