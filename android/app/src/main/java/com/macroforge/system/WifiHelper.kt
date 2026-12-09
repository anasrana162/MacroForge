package com.macroforge.system

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiInfo
import android.net.wifi.WifiManager
import android.os.Build

object WifiHelper {

    fun getCurrentSsid(context: Context, caps: NetworkCapabilities? = null): String {
        // Android 12+ recommended path via NetworkCapabilities.transportInfo
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolvedCaps = caps ?: run {
                val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                cm.activeNetwork?.let { cm.getNetworkCapabilities(it) }
            }
            val wifiInfo = resolvedCaps?.transportInfo as? WifiInfo
            val cleaned = cleanSsid(wifiInfo?.ssid)
            if (cleaned.isNotEmpty()) return cleaned
        }

        // Fallback via WifiManager
        return runCatching {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            @Suppress("DEPRECATION")
            cleanSsid(wm.connectionInfo?.ssid)
        }.getOrDefault("")
    }

    fun cleanSsid(raw: String?): String {
        if (raw.isNullOrBlank()) return ""
        val stripped = raw.trim().removePrefix("\"").removeSuffix("\"")
        if (stripped.equals("<unknown ssid>", ignoreCase = true) || stripped == "0x") return ""
        return stripped
    }

    fun getAvailableNetworks(context: Context): List<Pair<String, Boolean>> {
        val current = getCurrentSsid(context)
        val seen = linkedMapOf<String, Boolean>()
        if (current.isNotEmpty()) {
            seen[current] = true
        }
        runCatching {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            @Suppress("DEPRECATION")
            val results = wm.scanResults ?: emptyList()
            results
                .sortedByDescending { it.level }
                .forEach { sr ->
                    val name = cleanSsid(
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            sr.wifiSsid?.toString()
                        } else {
                            @Suppress("DEPRECATION")
                            sr.SSID
                        }
                    )
                    if (name.isNotEmpty() && !seen.containsKey(name)) {
                        seen[name] = name.equals(current, ignoreCase = true)
                    }
                }
        }
        return seen.entries.map { Pair(it.key, it.value) }
    }

    fun matchesSsidFilter(actualSsid: String, filterRaw: String): Boolean {
        val trimmed = filterRaw.trim()
        if (trimmed.isEmpty()) return true
        if (actualSsid.isEmpty()) return false
        val allowed = trimmed.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        return allowed.any { it.equals(actualSsid, ignoreCase = true) }
    }
}
