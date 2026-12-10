package com.macroforge.bridge

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.macroforge.data.MacroDatabase
import com.macroforge.network.LanScannerHelper
import com.macroforge.network.NetworkInfoHelper
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

class NetworkToolkitModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val ioExecutor = Executors.newFixedThreadPool(3)

    override fun getName(): String = "NetworkToolkitModule"

    @ReactMethod
    fun getWifiTelemetry(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(NetworkInfoHelper.getWifiTelemetry(reactContext).toString())
            } catch (e: Exception) {
                promise.reject("WIFI_TELEMETRY_ERR", e)
            }
        }
    }

    @ReactMethod
    fun scanNearbyWifi(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(NetworkInfoHelper.scanNearbyWifi(reactContext).toString())
            } catch (e: Exception) {
                promise.reject("WIFI_SCAN_ERR", e)
            }
        }
    }

    @ReactMethod
    fun requestLocalNetworkPermission(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT < 36) {
                promise.resolve(true)
                return
            }
            val perm = "android.permission.ACCESS_LOCAL_NETWORK"
            val granted = ContextCompat.checkSelfPermission(reactContext, perm) == PackageManager.PERMISSION_GRANTED
            if (granted) {
                promise.resolve(true)
                return
            }
            val activity = reactContext.currentActivity
            if (activity != null) {
                ActivityCompat.requestPermissions(activity, arrayOf(perm), 4088)
            }
            promise.resolve(false)
        } catch (e: Exception) {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun scanLanDevices(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.scanLanDevices(reactContext).toString())
            } catch (e: Exception) {
                promise.reject("LAN_SCAN_ERR", e)
            }
        }
    }

    @ReactMethod
    fun scanDevicePorts(ip: String, promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.scanDevicePorts(ip).toString())
            } catch (e: Exception) {
                promise.reject("PORT_SCAN_ERR", e)
            }
        }
    }

    @ReactMethod
    fun pingHost(host: String, count: Int, promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.pingHost(host, count).toString())
            } catch (e: Exception) {
                promise.reject("PING_ERR", e)
            }
        }
    }

    @ReactMethod
    fun tracerouteHost(host: String, maxHops: Int, promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.tracerouteHost(host, maxHops).toString())
            } catch (e: Exception) {
                promise.reject("TRACEROUTE_ERR", e)
            }
        }
    }

    @ReactMethod
    fun forgetDevice(ip: String, promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.forgetDevice(reactContext, ip))
            } catch (e: Exception) {
                promise.reject("FORGET_ERR", e)
            }
        }
    }

    @ReactMethod
    fun copyToClipboard(text: String, promise: Promise) {
        try {
            val cm = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("MacroForge", text))
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLIP_ERR", e)
        }
    }

    @ReactMethod
    fun sendWakeOnLan(mac: String, broadcastIp: String, promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.sendWakeOnLan(mac, broadcastIp))
            } catch (e: Exception) {
                promise.reject("WOL_ERR", e)
            }
        }
    }

    @ReactMethod
    fun getPublicIp(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(LanScannerHelper.getPublicIp().toString())
            } catch (e: Exception) {
                promise.reject("PUBLIC_IP_ERR", e)
            }
        }
    }

    @ReactMethod
    fun openWifiArCamera(promise: Promise) {
        try {
            val intent = Intent(reactContext, com.macroforge.network.WifiArActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("WIFI_AR_ERR", e)
        }
    }

    @ReactMethod
    fun openUrl(url: String, promise: Promise) {
        try {
            val clean = url.trim()
            val normalized = if (clean.startsWith("http://") || clean.startsWith("https://")) {
                clean
            } else {
                "http://$clean"
            }
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(normalized)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_URL_ERR", e)
        }
    }

    @ReactMethod
    fun getRoomReadings(promise: Promise) {
        ioExecutor.execute {
            try {
                val raw = MacroDatabase.getInstance(reactContext).getSetting(KEY_ROOM_READINGS, "[]")
                promise.resolve(raw)
            } catch (e: Exception) {
                promise.reject("ROOMS_GET_ERR", e)
            }
        }
    }

    @ReactMethod
    fun saveRoomReading(readingJson: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val db = MacroDatabase.getInstance(reactContext)
                val arr = runCatching { JSONArray(db.getSetting(KEY_ROOM_READINGS, "[]")) }.getOrElse { JSONArray() }
                val item = JSONObject(readingJson)
                val updated = JSONArray()
                updated.put(item)
                for (i in 0 until arr.length().coerceAtMost(29)) {
                    updated.put(arr.get(i))
                }
                db.setSetting(KEY_ROOM_READINGS, updated.toString())
                promise.resolve(updated.toString())
            } catch (e: Exception) {
                promise.reject("ROOMS_SAVE_ERR", e)
            }
        }
    }

    @ReactMethod
    fun deleteRoomReading(id: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val db = MacroDatabase.getInstance(reactContext)
                val arr = runCatching { JSONArray(db.getSetting(KEY_ROOM_READINGS, "[]")) }.getOrElse { JSONArray() }
                val updated = JSONArray()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    if (obj.optString("id") != id) updated.put(obj)
                }
                db.setSetting(KEY_ROOM_READINGS, updated.toString())
                promise.resolve(updated.toString())
            } catch (e: Exception) {
                promise.reject("ROOMS_DEL_ERR", e)
            }
        }
    }

    @ReactMethod
    fun saveTrustedDevice(ip: String, label: String, trusted: Boolean, macAddress: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val db = MacroDatabase.getInstance(reactContext)
                val obj = runCatching { JSONObject(db.getSetting(KEY_TRUSTED_DEVICES, "{}")) }.getOrElse { JSONObject() }
                obj.put(ip.trim(), JSONObject().apply {
                    put("label", label.trim())
                    put("trusted", trusted)
                    put("macAddress", macAddress.trim())
                    put("updatedAt", System.currentTimeMillis())
                })
                db.setSetting(KEY_TRUSTED_DEVICES, obj.toString())
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("TRUSTED_SAVE_ERR", e)
            }
        }
    }

    companion object {
        private const val KEY_ROOM_READINGS = "network_room_readings"
        private const val KEY_TRUSTED_DEVICES = "network_trusted_devices"
    }
}
