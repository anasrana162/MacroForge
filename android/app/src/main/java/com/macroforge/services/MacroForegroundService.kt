package com.macroforge.services

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationCompat
import com.macroforge.MainActivity
import com.macroforge.R
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.system.BankingModeManager
import com.macroforge.system.DeviceModesHelper
import com.macroforge.system.PermissionHelper
import com.macroforge.system.WifiHelper
import com.macroforge.widgets.MacroWidgetUpdater
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class MacroForegroundService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var usageMonitorJob: Job? = null
    private var lastBatteryPercent: Int = -1
    private var lastConnectedSsid: String = ""
    private var wifiConnected: Boolean = false
    private var activeWifiNetwork: Network? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private lateinit var sensorMonitor: SensorTriggerMonitor
    private lateinit var webhookServer: LocalWebhookServer
    private lateinit var geofenceMonitor: GeofenceMonitor

    private val systemReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.action) {
                Intent.ACTION_POWER_CONNECTED -> {
                    MacroEngine.dispatchTrigger(context, "trigger.power_connected") { node ->
                        node.getString("state", "connected") == "connected"
                    }
                }
                Intent.ACTION_POWER_DISCONNECTED -> {
                    MacroEngine.dispatchTrigger(context, "trigger.power_connected") { node ->
                        node.getString("state", "connected") == "disconnected"
                    }
                }
                Intent.ACTION_BATTERY_CHANGED -> {
                    val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
                    if (level < 0) return
                    val pct = (level * 100) / scale
                    val prev = lastBatteryPercent
                    lastBatteryPercent = pct
                    if (prev != -1 && prev != pct) {
                        MacroEngine.dispatchTrigger(
                            context,
                            "trigger.battery_level",
                            extras = mapOf("battery" to pct.toString())
                        ) { node ->
                            val target = node.getInt("level", 20)
                            val direction = node.getString("direction", "drops_below")
                            when (direction) {
                                "drops_below" -> prev >= target && pct < target
                                "rises_above" -> prev <= target && pct > target
                                "equals" -> pct == target
                                else -> false
                            }
                        }
                    }
                }
                Intent.ACTION_SCREEN_ON -> {
                    MacroEngine.dispatchTrigger(context, "trigger.screen_state") { node ->
                        node.getString("state", "on") == "on"
                    }
                    if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
                        runCatching { MacroWidgetUpdater.updateAllWidgets(context) }
                    }
                }
                Intent.ACTION_TIME_TICK -> {
                    if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
                        runCatching { MacroWidgetUpdater.updateAllWidgets(context) }
                    }
                }
                Intent.ACTION_SCREEN_OFF -> {
                    clearForegroundPackage()
                    MacroEngine.dispatchTrigger(context, "trigger.screen_state") { node ->
                        node.getString("state", "on") == "off"
                    }
                }
                Intent.ACTION_USER_PRESENT -> {
                    MacroEngine.dispatchTrigger(context, "trigger.screen_state") { node ->
                        node.getString("state", "unlocked") == "unlocked"
                    }
                }
                Intent.ACTION_HEADSET_PLUG -> {
                    val state = intent.getIntExtra("state", -1)
                    if (state == 0 || state == 1) {
                        val expected = if (state == 1) "connected" else "disconnected"
                        MacroEngine.dispatchTrigger(context, "trigger.headphones") { node ->
                            node.getString("state", "connected") == expected
                        }
                    }
                }
                Intent.ACTION_AIRPLANE_MODE_CHANGED -> {
                    val isOn = Settings.Global.getInt(
                        context.contentResolver,
                        Settings.Global.AIRPLANE_MODE_ON,
                        0
                    ) == 1
                    val expected = if (isOn) "on" else "off"
                    MacroEngine.dispatchTrigger(context, "trigger.airplane_mode") { node ->
                        node.getString("state", "on") == expected
                    }
                }
                PowerManager.ACTION_POWER_SAVE_MODE_CHANGED -> {
                    val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                    val expected = if (pm.isPowerSaveMode) "on" else "off"
                    MacroEngine.dispatchTrigger(context, "trigger.power_saver") { node ->
                        node.getString("state", "on") == expected
                    }
                }
                BluetoothAdapter.ACTION_STATE_CHANGED -> {
                    val state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)
                    val event = when (state) {
                        BluetoothAdapter.STATE_ON -> "bt_on"
                        BluetoothAdapter.STATE_OFF -> "bt_off"
                        else -> null
                    } ?: return
                    MacroEngine.dispatchTrigger(context, "trigger.bluetooth_device") { node ->
                        node.getString("event", "device_connected") == event
                    }
                }
                BluetoothDevice.ACTION_ACL_CONNECTED, BluetoothDevice.ACTION_ACL_DISCONNECTED -> {
                    val event = if (intent.action == BluetoothDevice.ACTION_ACL_CONNECTED) {
                        "device_connected"
                    } else {
                        "device_disconnected"
                    }
                    val device = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
                    } else {
                        @Suppress("DEPRECATION")
                        intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
                    }
                    val devName = runCatching {
                        if (PermissionHelper.hasBluetoothConnect(context)) device?.name else null
                    }.getOrNull() ?: device?.address ?: ""
                    MacroEngine.dispatchTrigger(
                        context,
                        "trigger.bluetooth_device",
                        extras = mapOf("bt_device" to devName)
                    ) { node ->
                        val filterEvent = node.getString("event", "device_connected")
                        val filterName = node.getString("deviceName", "").trim()
                        filterEvent == event &&
                            (filterName.isEmpty() || devName.contains(filterName, ignoreCase = true))
                    }
                    if (event == "device_disconnected") {
                        serviceScope.launch {
                            delay(500L)
                            DeviceModesHelper.enforceOfficeMediaIfNoBluetooth(applicationContext)
                        }
                    }
                }
                LocationManager.PROVIDERS_CHANGED_ACTION -> {
                    val locEnabled = PermissionHelper.isLocationServicesEnabled(context)
                    geofenceMonitor.syncWithMacros()
                    MacroEngine.notifyMacrosChanged()
                    if (locEnabled && wifiConnected && lastConnectedSsid.isEmpty()) {
                        // Location was just turned ON while already on Wi-Fi: re-read SSID now that Android exposes it
                        val ssid = WifiHelper.getCurrentSsid(context)
                        if (ssid.isNotEmpty()) {
                            lastConnectedSsid = ssid
                            MacroEngine.logSystem(
                                context,
                                "Location turned ON — resolved current Wi-Fi '$ssid'"
                            )
                            MacroEngine.dispatchTrigger(
                                context,
                                "trigger.wifi_state",
                                extras = mapOf("wifi_ssid" to ssid)
                            ) { node ->
                                node.getString("state", "connected") == "connected" &&
                                    WifiHelper.matchesSsidFilter(ssid, node.getString("ssid", ""))
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        sensorMonitor = SensorTriggerMonitor(this)
        webhookServer = LocalWebhookServer(this, serviceScope)
        geofenceMonitor = GeofenceMonitor(this)
        createNotificationChannel()
        startForeground(NOTIFICATION_ID, buildForegroundNotification())
        registerSystemReceivers()
        registerWifiCallback()
        MacroEngine.rescheduleTimeTriggers(this)
        sensorMonitor.syncWithMacros()
        webhookServer.syncWithMacros()
        geofenceMonitor.syncWithMacros()
        FloatingButtonService.sync(this)
        startUsageStatsMonitor()
        MacroEngine.logSystem(this, "MacroForge background engine started")
        MacroEngine.notifyMacrosChanged()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_REFRESH_NOTIFICATION) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIFICATION_ID, buildForegroundNotification())
            MacroEngine.rescheduleTimeTriggers(this)
            sensorMonitor.syncWithMacros()
            webhookServer.syncWithMacros()
            geofenceMonitor.syncWithMacros()
            if (MacroWidgetUpdater.hasAnyPinnedWidgets(this)) {
                runCatching { MacroWidgetUpdater.updateAllWidgets(this) }
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        runCatching { unregisterReceiver(systemReceiver) }
        networkCallback?.let { cb ->
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            runCatching { cm.unregisterNetworkCallback(cb) }
        }
        sensorMonitor.stopAll()
        webhookServer.stop()
        geofenceMonitor.stop()
        usageMonitorJob?.cancel()
        serviceScope.cancel()
        MacroEngine.logSystem(this, "MacroForge background engine stopped")
        MacroEngine.notifyMacrosChanged()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun registerSystemReceivers() {
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_POWER_CONNECTED)
            addAction(Intent.ACTION_POWER_DISCONNECTED)
            addAction(Intent.ACTION_BATTERY_CHANGED)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_USER_PRESENT)
            addAction(Intent.ACTION_HEADSET_PLUG)
            addAction(Intent.ACTION_AIRPLANE_MODE_CHANGED)
            addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
            addAction(BluetoothAdapter.ACTION_STATE_CHANGED)
            addAction(BluetoothDevice.ACTION_ACL_CONNECTED)
            addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED)
            addAction(LocationManager.PROVIDERS_CHANGED_ACTION)
            addAction(Intent.ACTION_TIME_TICK)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(systemReceiver, filter, Context.RECEIVER_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(systemReceiver, filter)
        }
    }

    private fun registerWifiCallback() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .build()

        val handleConnected: (Network, NetworkCapabilities?) -> Unit = { network, caps ->
            activeWifiNetwork = network
            val ssid = WifiHelper.getCurrentSsid(this@MacroForegroundService, caps)
            val ssidChanged = ssid.isNotEmpty() && !ssid.equals(lastConnectedSsid, ignoreCase = true)
            if (!wifiConnected || ssidChanged) {
                wifiConnected = true
                if (ssid.isNotEmpty()) {
                    lastConnectedSsid = ssid
                } else if (!PermissionHelper.isLocationServicesEnabled(this@MacroForegroundService)) {
                    val hasSsidFilter = MacroDatabase.getInstance(this@MacroForegroundService)
                        .getEnabledMacros()
                        .any { m ->
                            m.triggers.any { t ->
                                t.enabled && t.type == "trigger.wifi_state" &&
                                    t.getString("ssid", "").trim().isNotEmpty()
                            }
                        }
                    if (hasSsidFilter) {
                        MacroEngine.logSystem(
                            this@MacroForegroundService,
                            "Wi-Fi connected, but Android hides the Wi-Fi SSID while Phone Location is OFF",
                            level = "WARN"
                        )
                    }
                }
                MacroEngine.dispatchTrigger(
                    this@MacroForegroundService,
                    "trigger.wifi_state",
                    extras = mapOf("wifi_ssid" to ssid)
                ) { node ->
                    node.getString("state", "connected") == "connected" &&
                        WifiHelper.matchesSsidFilter(ssid, node.getString("ssid", ""))
                }
            }
        }

        val handleLost: (Network) -> Unit = { network ->
            // Ignore stale network drops when switching directly between Wi-Fi APs/bands (e.g. 5G -> 2G)
            val isStaleNetwork = activeWifiNetwork != null && activeWifiNetwork != network
            val stillOnWifi = !isStaleNetwork && runCatching {
                val active = cm.activeNetwork
                active != null && active != network &&
                    cm.getNetworkCapabilities(active)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
            }.getOrDefault(false)
            if (!isStaleNetwork && !stillOnWifi && wifiConnected) {
                wifiConnected = false
                activeWifiNetwork = null
                val prevSsid = lastConnectedSsid
                lastConnectedSsid = ""
                MacroEngine.dispatchTrigger(
                    this@MacroForegroundService,
                    "trigger.wifi_state",
                    extras = mapOf("wifi_ssid" to prevSsid)
                ) { node ->
                    node.getString("state", "connected") == "disconnected" &&
                        WifiHelper.matchesSsidFilter(prevSsid, node.getString("ssid", ""))
                }
            }
        }

        val cb = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            object : ConnectivityManager.NetworkCallback(FLAG_INCLUDE_LOCATION_INFO) {
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                    handleConnected(network, caps)
                }

                override fun onLost(network: Network) {
                    handleLost(network)
                }
            }
        } else {
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    handleConnected(network, null)
                }

                override fun onLost(network: Network) {
                    handleLost(network)
                }
            }
        }
        networkCallback = cb
        runCatching { cm.registerNetworkCallback(request, cb) }
    }

    private fun startUsageStatsMonitor() {
        usageMonitorJob?.cancel()
        usageMonitorJob = serviceScope.launch {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            var lastQueryTimeMs = System.currentTimeMillis() - 1500L
            while (isActive) {
                if (!pm.isInteractive) {
                    delay(1000L)
                    lastQueryTimeMs = System.currentTimeMillis() - 500L
                    continue
                }
                if (!PermissionHelper.hasUsageStatsPermission(this@MacroForegroundService)) {
                    delay(1500L)
                    continue
                }

                val db = MacroDatabase.getInstance(this@MacroForegroundService)
                val hasProtectedApps = db.getProtectedBankingApps().isNotEmpty()
                val hasAppTrigger = db.getEnabledMacros().any { m ->
                    m.triggers.any { it.enabled && it.type == "trigger.app_launched" }
                }
                if (!hasProtectedApps && !hasAppTrigger) {
                    delay(1500L)
                    lastQueryTimeMs = System.currentTimeMillis() - 500L
                    continue
                }

                lastQueryTimeMs = processNewUsageEvents(lastQueryTimeMs)
                delay(120L)
            }
        }
    }

    private fun processNewUsageEvents(sinceMs: Long): Long {
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val now = System.currentTimeMillis()
        val start = sinceMs.coerceAtLeast(now - 10_000L)
        if (start >= now) return now

        val events = usm.queryEvents(start, now)
        val event = UsageEvents.Event()
        var newestTs = sinceMs

        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            if (event.timeStamp > newestTs) {
                newestTs = event.timeStamp
            }
            val pkg = event.packageName ?: continue
            if (pkg in TRANSIENT_SYSTEM_PACKAGES) continue

            @Suppress("DEPRECATION")
            if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            ) {
                onForegroundPackageObserved(this@MacroForegroundService, pkg)
            }
        }

        return if (newestTs > sinceMs) newestTs + 1L else now - 150L
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "MacroForge Engine",
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                description = "Keeps MacroForge triggers running reliably in the background"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(ch)
        }
    }

    private fun buildForegroundNotification(): Notification {
        val db = MacroDatabase.getInstance(this)
        val activeCount = db.getEnabledMacros().size
        val mode = db.getCurrentMode()
        val banking = BankingModeManager.isBankingModeActive(this)

        val openIntent = Intent(this, MainActivity::class.java)
        val pi = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val subtitle = buildString {
            append("$activeCount active macro")
            if (activeCount != 1) append("s")
            append(" • Mode: $mode")
            if (banking) append(" • Banking Mode ON")
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_macroforge)
            .setContentTitle("MacroForge Running")
            .setContentText(subtitle)
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(pi)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "macroforge_engine_channel"
        private const val NOTIFICATION_ID = 9001
        private const val ACTION_REFRESH_NOTIFICATION = "com.macroforge.REFRESH_NOTIFICATION"

        private val TRANSIENT_SYSTEM_PACKAGES = setOf(
            "com.android.systemui",
            "com.google.android.permissioncontroller",
            "com.android.permissioncontroller",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller"
        )

        private val fgLock = Any()

        @Volatile
        private var lastForegroundPackage: String? = null

        @Volatile
        var isRunning: Boolean = false
            private set

        fun clearForegroundPackage() {
            synchronized(fgLock) {
                lastForegroundPackage = null
            }
        }

        fun onForegroundPackageObserved(context: Context, currentPkg: String) {
            if (currentPkg.isBlank() || currentPkg in TRANSIENT_SYSTEM_PACKAGES) return
            val previousPkg: String?
            synchronized(fgLock) {
                if (currentPkg == lastForegroundPackage) return
                previousPkg = lastForegroundPackage
                lastForegroundPackage = currentPkg
            }

            BankingModeManager.onForegroundAppChanged(context, currentPkg)

            MacroEngine.dispatchTrigger(
                context,
                "trigger.app_launched",
                extras = mapOf("fg_app" to currentPkg)
            ) { node ->
                val event = node.getString("event", "launched")
                val targets = buildSet {
                    addAll(node.getStringList("packageNames"))
                    val single = node.getString("packageName").trim()
                    if (single.isNotEmpty()) add(single)
                }
                when (event) {
                    "launched" -> targets.isNotEmpty() && currentPkg in targets
                    "closed" -> targets.isNotEmpty() && previousPkg != null && previousPkg in targets
                    else -> false
                }
            }
        }

        fun start(context: Context) {
            val intent = Intent(context, MacroForegroundService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, MacroForegroundService::class.java))
        }

        fun refresh(context: Context) {
            if (!isRunning) return
            val intent = Intent(context, MacroForegroundService::class.java).apply {
                action = ACTION_REFRESH_NOTIFICATION
            }
            context.startService(intent)
        }
    }
}
