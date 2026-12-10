package com.macroforge.network

import android.annotation.SuppressLint
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.ScanResult
import android.net.wifi.WifiInfo
import android.net.wifi.WifiManager
import android.os.Build
import com.macroforge.system.WifiHelper
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address
import java.net.NetworkInterface

object NetworkInfoHelper {

    @SuppressLint("MissingPermission")
    fun getWifiTelemetry(context: Context): JSONObject {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val activeNetwork = cm.activeNetwork
        val caps = activeNetwork?.let { cm.getNetworkCapabilities(it) }
        val isWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true

        @Suppress("DEPRECATION")
        val legacyInfo: WifiInfo? = runCatching { wm.connectionInfo }.getOrNull()
        val wifiInfo: WifiInfo? = when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && caps?.transportInfo is WifiInfo ->
                caps.transportInfo as WifiInfo
            else -> legacyInfo
        }

        val linkProps = activeNetwork?.let { cm.getLinkProperties(it) }

        val localIp = resolveLocalIpv4(linkProps)
        val gatewayIp = resolveGatewayIpv4(linkProps, wm)
        val subnetPrefix = localIp.substringBeforeLast('.', "")
        val prefixLen = linkProps?.linkAddresses
            ?.firstOrNull { it.address is Inet4Address && !it.address.isLoopbackAddress }
            ?.prefixLength ?: 24
        val subnetMask = prefixLengthToMask(prefixLen)

        val dnsArr = JSONArray()
        linkProps?.dnsServers
            ?.filterIsInstance<Inet4Address>()
            ?.forEach { dnsArr.put(it.hostAddress) }

        val resolvedSsid = WifiHelper.getCurrentSsid(context, caps)
        val ssid = if (resolvedSsid.isNotEmpty()) {
            resolvedSsid
        } else if (isWifi) {
            "Connected Wi-Fi"
        } else {
            "Not Connected"
        }
        val bssid = listOf(wifiInfo?.bssid, legacyInfo?.bssid)
            .firstOrNull { !it.isNullOrBlank() && it != "02:00:00:00:00:00" }
            ?: ""
        val rssi = if (isWifi && wifiInfo != null && wifiInfo.rssi in -120..-1) wifiInfo.rssi else -100
        val signalPct = rssiToPercent(rssi)
        val freq = if (isWifi) (wifiInfo?.frequency ?: 0) else 0
        val band = frequencyToBand(freq)
        val channel = frequencyToChannel(freq)
        val linkSpeed = if (isWifi) (wifiInfo?.linkSpeed ?: 0) else 0
        val txSpeed = if (isWifi && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            wifiInfo?.txLinkSpeedMbps ?: linkSpeed
        } else linkSpeed
        val rxSpeed = if (isWifi && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            wifiInfo?.rxLinkSpeedMbps ?: linkSpeed
        } else linkSpeed
        val standard = if (isWifi && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && wifiInfo != null) {
            wifiStandardLabel(wifiInfo.wifiStandard, freq)
        } else if (isWifi) {
            "Wi-Fi"
        } else {
            "Offline"
        }

        return JSONObject().apply {
            put("connected", isWifi)
            put("ssid", ssid)
            put("bssid", bssid)
            put("rssi", rssi)
            put("signalPercent", signalPct)
            put("quality", rssiQualityLabel(rssi, isWifi))
            put("frequencyMhz", freq)
            put("band", band)
            put("channel", channel)
            put("linkSpeedMbps", linkSpeed)
            put("txLinkSpeedMbps", txSpeed)
            put("rxLinkSpeedMbps", rxSpeed)
            put("wifiStandard", standard)
            put("localIp", localIp)
            put("gatewayIp", gatewayIp)
            put("subnetMask", subnetMask)
            put("subnetPrefix", subnetPrefix)
            put("dnsServers", dnsArr)
            put("timestamp", System.currentTimeMillis())
        }
    }

    @SuppressLint("MissingPermission")
    fun scanNearbyWifi(context: Context): JSONObject {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val telemetry = getWifiTelemetry(context)
        val currentBssid = telemetry.optString("bssid", "")
        val currentSsid = telemetry.optString("ssid", "")

        val scanStarted = runCatching {
            @Suppress("DEPRECATION")
            wm.startScan()
        }.getOrDefault(false)

        val results: List<ScanResult> = runCatching { wm.scanResults ?: emptyList() }.getOrDefault(emptyList())
        val sorted = results.sortedByDescending { it.level }

        val apArray = JSONArray()
        val ch24Counts = mutableMapOf<Int, Int>()
        val ch5Counts = mutableMapOf<Int, Int>()

        for (sr in sorted) {
            val freq = sr.frequency
            val band = frequencyToBand(freq)
            val ch = frequencyToChannel(freq)
            val widthMhz = channelWidthToMhz(sr.channelWidth)
            val rawName = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                sr.wifiSsid?.toString()?.removeSurrounding("\"") ?: ""
            } else {
                @Suppress("DEPRECATION")
                sr.SSID ?: ""
            }
            val name = rawName.ifBlank { "<Hidden Network>" }
            val isConn = (currentBssid.isNotEmpty() && sr.BSSID.equals(currentBssid, ignoreCase = true)) ||
                (currentBssid.isEmpty() && name == currentSsid && ch == telemetry.optInt("channel", -1))

            if (band == "2.4 GHz" && ch in 1..14) {
                ch24Counts[ch] = (ch24Counts[ch] ?: 0) + 1
            } else if (band == "5 GHz" && ch > 0) {
                ch5Counts[ch] = (ch5Counts[ch] ?: 0) + 1
            }

            apArray.put(JSONObject().apply {
                put("ssid", name)
                put("bssid", sr.BSSID ?: "")
                put("rssi", sr.level)
                put("signalPercent", rssiToPercent(sr.level))
                put("frequencyMhz", freq)
                put("band", band)
                put("channel", ch)
                put("channelWidthMhz", widthMhz)
                put("security", parseSecurity(sr.capabilities ?: ""))
                put("isConnected", isConn)
            })
        }

        // Recommend least-crowded non-overlapping 2.4 GHz channel (1, 6, or 11)
        val rec24 = listOf(1, 6, 11).minByOrNull { target ->
            ch24Counts.entries.sumOf { (ch, count) ->
                val dist = kotlin.math.abs(ch - target)
                if (dist <= 3) count * (4 - dist) else 0
            }
        } ?: 1

        // Recommend least-crowded common 5 GHz channel
        val common5 = listOf(36, 40, 44, 48, 149, 153, 157, 161)
        val rec5 = common5.minByOrNull { ch5Counts[it] ?: 0 } ?: 36

        return JSONObject().apply {
            put("scanTriggered", scanStarted)
            put("aps", apArray)
            put("recommendedChannel24", rec24)
            put("recommendedChannel5", rec5)
            put("timestamp", System.currentTimeMillis())
        }
    }

    fun rssiToPercent(rssi: Int): Int {
        if (rssi <= -100) return 0
        if (rssi >= -45) return 100
        return (((rssi + 100).toFloat() / 55f) * 100f).toInt().coerceIn(0, 100)
    }

    private fun rssiQualityLabel(rssi: Int, connected: Boolean): String {
        if (!connected) return "Offline"
        return when {
            rssi >= -55 -> "Excellent"
            rssi >= -67 -> "Good"
            rssi >= -77 -> "Fair"
            else -> "Weak"
        }
    }

    fun frequencyToBand(freqMhz: Int): String = when {
        freqMhz in 2400..2500 -> "2.4 GHz"
        freqMhz in 4900..5900 -> "5 GHz"
        freqMhz in 5925..7125 -> "6 GHz"
        else -> "--"
    }

    fun frequencyToChannel(freqMhz: Int): Int = when {
        freqMhz == 2484 -> 14
        freqMhz in 2412..2472 -> (freqMhz - 2407) / 5
        freqMhz in 5170..5885 -> (freqMhz - 5000) / 5
        freqMhz in 5955..7115 -> (freqMhz - 5950) / 5
        else -> 0
    }

    private fun channelWidthToMhz(code: Int): Int = when (code) {
        ScanResult.CHANNEL_WIDTH_40MHZ -> 40
        ScanResult.CHANNEL_WIDTH_80MHZ -> 80
        ScanResult.CHANNEL_WIDTH_160MHZ, ScanResult.CHANNEL_WIDTH_80MHZ_PLUS_MHZ -> 160
        else -> 20
    }

    private fun wifiStandardLabel(std: Int, freqMhz: Int): String = when (std) {
        ScanResult.WIFI_STANDARD_11BE -> "Wi-Fi 7"
        ScanResult.WIFI_STANDARD_11AX -> if (freqMhz >= 5925) "Wi-Fi 6E" else "Wi-Fi 6"
        ScanResult.WIFI_STANDARD_11AC -> "Wi-Fi 5"
        ScanResult.WIFI_STANDARD_11N -> "Wi-Fi 4"
        ScanResult.WIFI_STANDARD_LEGACY -> "Wi-Fi Legacy"
        else -> "Wi-Fi"
    }

    private fun parseSecurity(caps: String): String = when {
        caps.contains("WPA3", ignoreCase = true) || caps.contains("SAE", ignoreCase = true) -> "WPA3"
        caps.contains("WPA2", ignoreCase = true) -> "WPA2"
        caps.contains("WPA", ignoreCase = true) -> "WPA"
        caps.contains("WEP", ignoreCase = true) -> "WEP"
        else -> "OPEN"
    }

    private fun resolveLocalIpv4(linkProps: android.net.LinkProperties?): String {
        val fromLink = linkProps?.linkAddresses
            ?.map { it.address }
            ?.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }
            ?.hostAddress
        if (!fromLink.isNullOrBlank()) return fromLink

        return runCatching {
            val ifaces = NetworkInterface.getNetworkInterfaces()
            while (ifaces.hasMoreElements()) {
                val iface = ifaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        return addr.hostAddress ?: ""
                    }
                }
            }
            ""
        }.getOrDefault("")
    }

    private fun resolveGatewayIpv4(linkProps: android.net.LinkProperties?, wm: WifiManager): String {
        val fromRoute = linkProps?.routes
            ?.firstOrNull { it.isDefaultRoute && it.gateway is Inet4Address }
            ?.gateway
            ?.hostAddress
        if (!fromRoute.isNullOrBlank() && fromRoute != "0.0.0.0") return fromRoute

        @Suppress("DEPRECATION")
        val dhcpGw = runCatching { wm.dhcpInfo?.gateway ?: 0 }.getOrDefault(0)
        if (dhcpGw != 0) {
            return "${dhcpGw and 0xff}.${(dhcpGw shr 8) and 0xff}.${(dhcpGw shr 16) and 0xff}.${(dhcpGw shr 24) and 0xff}"
        }
        val local = resolveLocalIpv4(linkProps)
        val prefix = local.substringBeforeLast('.', "")
        return if (prefix.isNotEmpty()) "$prefix.1" else ""
    }

    private fun prefixLengthToMask(prefixLen: Int): String {
        val clamped = prefixLen.coerceIn(0, 32)
        val mask = if (clamped == 0) 0 else -1 shl (32 - clamped)
        return "${(mask ushr 24) and 0xff}.${(mask ushr 16) and 0xff}.${(mask ushr 8) and 0xff}.${mask and 0xff}"
    }
}
