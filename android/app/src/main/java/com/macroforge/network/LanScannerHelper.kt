package com.macroforge.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.system.Os
import android.system.OsConstants
import android.system.StructPollfd
import android.util.Log
import com.macroforge.data.MacroDatabase
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.FileDescriptor
import java.io.InputStreamReader
import java.net.ConnectException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URL
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

object LanScannerHelper {

    private const val TAG = "MacroForgeLan"

    private enum class TcpProbeResult { OPEN, ALIVE_REFUSED, NO_RESPONSE }

    private val DISCOVERY_TCP_PORTS = intArrayOf(80, 443, 62078, 445, 22, 8008, 8080)
    private val FINGERPRINT_PORTS = intArrayOf(80, 443, 62078, 8008, 445, 22, 53, 8080, 554, 9100, 5555, 3389, 5000)

    private val FULL_SCAN_PORTS: List<Pair<Int, String>> = listOf(
        21 to "FTP",
        22 to "SSH",
        23 to "Telnet",
        53 to "DNS",
        80 to "HTTP",
        139 to "NetBIOS",
        443 to "HTTPS",
        445 to "SMB / File Share",
        548 to "AFP (Mac)",
        554 to "RTSP (Camera)",
        631 to "IPP (Printer)",
        3389 to "RDP (Remote Desktop)",
        5000 to "UPnP / NAS",
        5555 to "Android ADB",
        8008 to "Chromecast",
        8080 to "HTTP Alt",
        8443 to "HTTPS Alt",
        9100 to "JetDirect Printer",
        62078 to "Apple Sync (iOS)"
    )

    fun scanLanDevices(context: Context): JSONObject {
        val telemetry = NetworkInfoHelper.getWifiTelemetry(context)
        val connected = telemetry.optBoolean("connected", false)
        val localIp = telemetry.optString("localIp", "")
        val gatewayIp = telemetry.optString("gatewayIp", "")
        val subnetPrefix = telemetry.optString("subnetPrefix", "")

        if (!connected || subnetPrefix.isEmpty()) {
            return JSONObject().apply {
                put("connected", false)
                put("devices", JSONArray())
                put("gatewayIp", gatewayIp)
                put("localIp", localIp)
                put("subnetPrefix", subnetPrefix)
                put("scannedAt", System.currentTimeMillis())
            }
        }

        val wifiNetwork = findActiveWifiNetwork(context)
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val multicastLock = runCatching {
            wm.createMulticastLock("MacroForgeLanScan").apply {
                setReferenceCounted(false)
                acquire()
            }
        }.getOrNull()

        try {
            val ssdpHints = ConcurrentHashMap<String, String>()
            val mdnsHints = ConcurrentHashMap<String, String>()
            val liveLatencies = ConcurrentHashMap<String, Int>()
            val initialOpenPorts = ConcurrentHashMap<String, MutableList<Int>>()

            if (localIp.isNotEmpty()) liveLatencies[localIp] = 0
            if (gatewayIp.isNotEmpty()) liveLatencies[gatewayIp] = 1

            // PHASE 1: Multi-Engine Parallel Discovery (Fing-grade, runs in ~3.5s!)
            // Engine A: Native Linux IPPROTO_ICMP DGRAM 3-burst ping sweep (1 socket, 0 child processes!)
            // Engine B: Parallel TCP SYN sweep catching BOTH OPEN and ECONNREFUSED (RST = alive!)
            // Engine C: Multicast SSDP/UPnP + multi-service mDNS/Bonjour (with MulticastLock!)
            // Engine D: UDP NetBIOS unicast sweep on port 137 (wakes Windows/Mac/NAS & pulls hostnames!)
            val netBiosHints = ConcurrentHashMap<String, String>()
            val nsdHints = ConcurrentHashMap<String, String>()
            val enginePool = Executors.newFixedThreadPool(5)

            enginePool.execute {
                runNativeIcmpSubnetSweep(subnetPrefix, localIp, wifiNetwork, liveLatencies)
            }
            enginePool.execute {
                discoverSsdp(wifiNetwork, ssdpHints)
            }
            enginePool.execute {
                discoverMdns(wifiNetwork, mdnsHints)
            }
            enginePool.execute {
                discoverNsdServices(context, nsdHints)
            }
            enginePool.execute {
                runTcpAndNetbiosSweep(subnetPrefix, localIp, wifiNetwork, liveLatencies, initialOpenPorts, netBiosHints)
            }

            enginePool.shutdown()
            runCatching { enginePool.awaitTermination(8, TimeUnit.SECONDS) }

            // Include every host that answered mDNS, NSD, SSDP, or NetBIOS even if ICMP & TCP were firewalled
            for (ip in (ssdpHints.keys + mdnsHints.keys + nsdHints.keys + netBiosHints.keys)) {
                if (ip.startsWith("$subnetPrefix.")) {
                    liveLatencies.putIfAbsent(ip, 4)
                }
            }

            Log.d(
                TAG,
                "Discovery complete on $subnetPrefix.0/24: totalLive=${liveLatencies.size} " +
                    "(nsd=${nsdHints.size}, ssdp=${ssdpHints.size}, mdns=${mdnsHints.size}, netbios=${netBiosHints.size})"
            )

            // PHASE 2: Fast Fingerprinting ONLY on the discovered live hosts (~0.5-1.0s)
            val nowMs = System.currentTimeMillis()
            val trustedMap = loadTrustedDevicesMap(context)
            val historyMap = loadDeviceHistoryMap(context)
            val foundMap = ConcurrentHashMap<String, JSONObject>()
            val fpPool = Executors.newFixedThreadPool(24)

            for ((ip, latencyMs) in liveLatencies) {
                if (ip == localIp) {
                    val selfName = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
                    val hist = updateDeviceHistory(historyMap, ip, selfName, "", "LOCAL", nowMs)
                    foundMap[ip] = buildDeviceRecord(
                        ip = ip,
                        hostname = selfName,
                        bonjourName = selfName,
                        discoveryMethod = "Local Interface",
                        category = "THIS_PHONE",
                        openPorts = emptyList(),
                        latencyMs = 0,
                        isLocal = true,
                        isGateway = false,
                        trustedEntry = trustedMap[ip],
                        historyEntry = hist
                    )
                    continue
                }

                fpPool.execute {
                    val openPorts = initialOpenPorts[ip]?.toMutableSet() ?: mutableSetOf()
                    for (port in FINGERPRINT_PORTS) {
                        if (openPorts.contains(port)) continue
                        if (probeTcp(ip, port, 110, wifiNetwork) == TcpProbeResult.OPEN) {
                            openPorts.add(port)
                        }
                    }

                    val nsdName = cleanResolvedName(nsdHints[ip].orEmpty())
                    val reverseMdns = cleanResolvedName(queryReverseMdnsName(ip, wifiNetwork))
                    val nbName = cleanResolvedName(netBiosHints[ip] ?: queryNetBiosName(ip, wifiNetwork))
                    val mdnsName = cleanResolvedName(mdnsHints[ip].orEmpty())
                    val ssdpName = cleanResolvedName(ssdpHints[ip].orEmpty())
                    val rdns = cleanResolvedName(
                        runCatching {
                            val inet = InetAddress.getByName(ip)
                            val host = inet.canonicalHostName
                            if (host != null && host != ip) host else ""
                        }.getOrDefault("")
                    )

                    val sources = mutableListOf<String>()
                    if (nsdName.isNotEmpty() || reverseMdns.isNotEmpty() || mdnsName.isNotEmpty()) sources.add("Bonjour/mDNS")
                    if (nbName.isNotEmpty()) sources.add("NetBIOS")
                    if (ssdpName.isNotEmpty()) sources.add("UPnP")
                    if (openPorts.isNotEmpty()) sources.add("TCP")
                    if (sources.isEmpty()) sources.add("ICMP")

                    val bonjourBest = listOf(nsdName, reverseMdns, mdnsName).firstOrNull { it.isNotBlank() } ?: ""
                    val bestName = listOf(nsdName, reverseMdns, nbName, mdnsName, rdns, ssdpName)
                        .firstOrNull { it.isNotBlank() } ?: ""
                    val sortedPorts = openPorts.sorted()
                    val hist = updateDeviceHistory(historyMap, ip, bestName, bonjourBest, sources.joinToString(" + "), nowMs)
                    foundMap[ip] = buildDeviceRecord(
                        ip = ip,
                        hostname = bestName,
                        bonjourName = bonjourBest,
                        discoveryMethod = sources.joinToString(" + "),
                        category = inferCategory(ip == gatewayIp, bestName, sortedPorts),
                        openPorts = sortedPorts,
                        latencyMs = latencyMs,
                        isLocal = false,
                        isGateway = ip == gatewayIp,
                        trustedEntry = trustedMap[ip],
                        historyEntry = hist
                    )
                }
            }

            fpPool.shutdown()
            runCatching { fpPool.awaitTermination(5, TimeUnit.SECONDS) }

            saveDeviceHistoryMap(context, historyMap)

            val sorted = foundMap.values.sortedWith(
                compareBy<JSONObject>(
                    { !it.optBoolean("isGateway", false) },
                    { !it.optBoolean("isLocal", false) },
                    { it.optString("ip", "").substringAfterLast('.').toIntOrNull() ?: 999 }
                )
            )

            val arr = JSONArray()
            sorted.forEach { arr.put(it) }

            return JSONObject().apply {
                put("connected", true)
                put("ssid", telemetry.optString("ssid", ""))
                put("gatewayIp", gatewayIp)
                put("localIp", localIp)
                put("subnetPrefix", subnetPrefix)
                put("devices", arr)
                put("scannedAt", System.currentTimeMillis())
            }
        } finally {
            runCatching {
                if (multicastLock?.isHeld == true) multicastLock.release()
            }
        }
    }

    /**
     * Native Linux unprivileged ICMP Echo (SOCK_DGRAM + IPPROTO_ICMP) 3-burst subnet sweep.
     * Sends all 254 Echo Requests over a SINGLE socket (zero ProcessBuilder overhead!) and repeats
     * twice for sleeping Wi-Fi phones whose ARP resolved on burst #1.
     */
    private fun runNativeIcmpSubnetSweep(
        subnetPrefix: String,
        localIp: String,
        wifiNetwork: Network?,
        liveLatencies: ConcurrentHashMap<String, Int>
    ) {
        var fd: FileDescriptor? = null
        try {
            fd = Os.socket(OsConstants.AF_INET, OsConstants.SOCK_DGRAM, OsConstants.IPPROTO_ICMP)
            if (wifiNetwork != null) {
                runCatching { wifiNetwork.bindSocket(fd) }
            }
            // Bind to 0.0.0.0:0 before polling so the kernel assigns an ICMP ID port immediately
            Os.bind(fd, InetAddress.getByName("0.0.0.0"), 0)

            val sendTimesNs = ConcurrentHashMap<String, Long>()
            val stopReading = AtomicBoolean(false)
            val socketFd = fd

            // Dedicated listener thread collecting all ICMP Echo Replies
            val readerThread = Thread {
                val buf = ByteArray(256)
                val pollFds = arrayOf(StructPollfd().apply {
                    this.fd = socketFd
                    this.events = OsConstants.POLLIN.toShort()
                })
                while (!stopReading.get()) {
                    val ready = runCatching { Os.poll(pollFds, 120) }.getOrDefault(0)
                    if (ready > 0 && (pollFds[0].revents.toInt() and OsConstants.POLLIN) != 0) {
                        val src = InetSocketAddress(0)
                        val len = runCatching {
                            Os.recvfrom(socketFd, buf, 0, buf.size, 0, src)
                        }.getOrDefault(-1)
                        if (len >= 8) {
                            val icmpType = buf[0].toInt() and 0xFF
                            if (icmpType == 0) { // ICMP Echo Reply
                                val senderIp = src.address?.hostAddress ?: continue
                                if (senderIp.startsWith("$subnetPrefix.") && senderIp != localIp) {
                                    val sentAt = sendTimesNs[senderIp]
                                    val rttMs = if (sentAt != null) {
                                        ((System.nanoTime() - sentAt) / 1_000_000L).toInt().coerceIn(1, 999)
                                    } else {
                                        5
                                    }
                                    liveLatencies.putIfAbsent(senderIp, rttMs)
                                }
                            }
                        }
                    }
                }
            }
            readerThread.start()

            // 3 fast bursts: burst 1 warms ARP & wakes sleeping Wi-Fi clients; bursts 2 & 3 catch them!
            for (burst in 0 until 3) {
                for (host in 1..254) {
                    val ip = "$subnetPrefix.$host"
                    if (ip == localIp) continue
                    if (burst > 0 && liveLatencies.containsKey(ip)) continue
                    val pkt = buildIcmpEchoRequest(seq = (burst * 256) + host)
                    sendTimesNs[ip] = System.nanoTime()
                    runCatching {
                        val addr = InetAddress.getByName(ip)
                        Os.sendto(socketFd, pkt, 0, pkt.size, 0, addr, 0)
                    }
                    // Tiny pacing every 32 packets to avoid overflowing Wi-Fi driver TX queue
                    if (host % 32 == 0) runCatching { Thread.sleep(8) }
                }
                runCatching { Thread.sleep(if (burst == 0) 600L else 550L) }
            }

            // Final listen grace window for late replies
            runCatching { Thread.sleep(450L) }
            stopReading.set(true)
            runCatching { readerThread.join(400) }
            Log.d(TAG, "Native IPPROTO_ICMP sweep found ${liveLatencies.size} live hosts so far")
        } catch (e: Exception) {
            Log.w(TAG, "Native ICMP socket unavailable: ${e.message}")
        } finally {
            if (fd != null) {
                runCatching { Os.close(fd) }
            }
        }
    }

    private fun runTcpAndNetbiosSweep(
        subnetPrefix: String,
        localIp: String,
        wifiNetwork: Network?,
        liveLatencies: ConcurrentHashMap<String, Int>,
        initialOpenPorts: ConcurrentHashMap<String, MutableList<Int>>,
        netBiosHints: ConcurrentHashMap<String, String>
    ) {
        val pool = Executors.newFixedThreadPool(48)
        for (host in 1..254) {
            val ip = "$subnetPrefix.$host"
            if (ip == localIp) continue
            pool.execute {
                val startNs = System.nanoTime()
                // Probe 2 high-signal ports with generous 280ms timeout (catches ECONNREFUSED RST!)
                var alive = false
                for (port in intArrayOf(80, 62078, 445)) {
                    if (liveLatencies.containsKey(ip)) {
                        alive = true
                        break
                    }
                    val res = probeTcp(ip, port, 240, wifiNetwork)
                    if (res == TcpProbeResult.OPEN) {
                        initialOpenPorts.computeIfAbsent(ip) { mutableListOf() }.add(port)
                        alive = true
                        break
                    } else if (res == TcpProbeResult.ALIVE_REFUSED) {
                        alive = true
                        break
                    }
                }
                if (alive) {
                    val elapsed = ((System.nanoTime() - startNs) / 1_000_000L).toInt().coerceIn(1, 999)
                    liveLatencies.putIfAbsent(ip, elapsed)
                }
            }
        }
        pool.shutdown()
        runCatching { pool.awaitTermination(5, TimeUnit.SECONDS) }

        // Quick NetBIOS unicast query for any live hosts to grab Windows/Mac/NAS hostnames
        val nbPool = Executors.newFixedThreadPool(20)
        for (ip in liveLatencies.keys) {
            if (ip == localIp) continue
            nbPool.execute {
                val name = queryNetBiosName(ip, wifiNetwork)
                if (name.isNotEmpty()) netBiosHints[ip] = name
            }
        }
        nbPool.shutdown()
        runCatching { nbPool.awaitTermination(2, TimeUnit.SECONDS) }
    }

    private fun buildIcmpEchoRequest(seq: Int): ByteArray {
        val pkt = ByteArray(16)
        pkt[0] = 0x08 // ICMP Echo Request
        pkt[1] = 0x00 // Code 0
        pkt[2] = 0x00 // Checksum hi
        pkt[3] = 0x00 // Checksum lo
        pkt[4] = 0x13 // ID hi
        pkt[5] = 0x37 // ID lo
        pkt[6] = ((seq shr 8) and 0xFF).toByte()
        pkt[7] = (seq and 0xFF).toByte()
        val tag = "MACFORGE".toByteArray(Charsets.US_ASCII)
        System.arraycopy(tag, 0, pkt, 8, 8)
        // RFC 1071 16-bit one's complement checksum
        var sum = 0
        var i = 0
        while (i < pkt.size) {
            val word = ((pkt[i].toInt() and 0xFF) shl 8) or (pkt[i + 1].toInt() and 0xFF)
            sum += word
            i += 2
        }
        while ((sum ushr 16) != 0) {
            sum = (sum and 0xFFFF) + (sum ushr 16)
        }
        val checksum = sum.inv() and 0xFFFF
        pkt[2] = ((checksum shr 8) and 0xFF).toByte()
        pkt[3] = (checksum and 0xFF).toByte()
        return pkt
    }

    private fun pingSingleHostNativeIcmp(ip: String, timeoutMs: Int = 1200): Int {
        var fd: FileDescriptor? = null
        return try {
            fd = Os.socket(OsConstants.AF_INET, OsConstants.SOCK_DGRAM, OsConstants.IPPROTO_ICMP)
            val addr = InetAddress.getByName(ip)
            val pkt = buildIcmpEchoRequest(seq = 1)
            val startNs = System.nanoTime()
            Os.sendto(fd, pkt, 0, pkt.size, 0, addr, 0)

            val pollFds = arrayOf(StructPollfd().apply {
                this.fd = fd
                this.events = OsConstants.POLLIN.toShort()
            })
            val deadline = System.currentTimeMillis() + timeoutMs
            val buf = ByteArray(256)
            while (System.currentTimeMillis() < deadline) {
                val remain = (deadline - System.currentTimeMillis()).toInt().coerceAtLeast(10)
                val ready = Os.poll(pollFds, remain)
                if (ready <= 0) break
                val src = InetSocketAddress(0)
                val len = Os.recvfrom(fd, buf, 0, buf.size, 0, src)
                if (len >= 8 && (buf[0].toInt() and 0xFF) == 0 && src.address?.hostAddress == ip) {
                    return ((System.nanoTime() - startNs) / 1_000_000L).toInt().coerceAtLeast(1)
                }
            }
            -1
        } catch (_: Exception) {
            -1
        } finally {
            if (fd != null) runCatching { Os.close(fd) }
        }
    }

    fun tracerouteHost(host: String, maxHops: Int = 14): JSONObject {
        val cleanHost = host.trim()
        val limit = maxHops.coerceIn(1, 20)
        val hopsArr = JSONArray()
        var resolvedIp = ""
        var reached = false

        val inet = runCatching {
            InetAddress.getAllByName(cleanHost).firstOrNull { it is Inet4Address } ?: InetAddress.getByName(cleanHost)
        }.getOrNull()

        if (inet != null) {
            resolvedIp = inet.hostAddress ?: cleanHost

            // Fast check: if target is directly reachable in 1 hop (LAN device), verify with TTL=1 native ICMP first!
            val directMs = pingSingleHostNativeIcmpWithTtl(resolvedIp, ttl = 1, timeoutMs = 600)
            if (directMs >= 0) {
                reached = true
                hopsArr.put(JSONObject().apply {
                    put("hop", 1)
                    put("ip", resolvedIp)
                    put("hostname", cleanHost)
                    put("rttMs", directMs)
                    put("reached", true)
                })
            } else {
                // Multi-hop traceroute via /system/bin/ping -c 1 -t <ttl> -W 1
                var consecutiveTimeouts = 0
                for (ttl in 1..limit) {
                    val hopRes = runPingTtlHop(resolvedIp, ttl)
                    if (hopRes == null) {
                        consecutiveTimeouts++
                        hopsArr.put(JSONObject().apply {
                            put("hop", ttl)
                            put("ip", "*")
                            put("hostname", "Request timed out")
                            put("rttMs", -1)
                            put("reached", false)
                        })
                        if (consecutiveTimeouts >= 3) break
                    } else {
                        consecutiveTimeouts = 0
                        val hopIp = hopRes.first
                        val hopMs = hopRes.second
                        val isTarget = hopIp == resolvedIp
                        val hopHost = runCatching {
                            val h = InetAddress.getByName(hopIp).canonicalHostName
                            if (h != null && h != hopIp) h else ""
                        }.getOrDefault("")
                        hopsArr.put(JSONObject().apply {
                            put("hop", ttl)
                            put("ip", hopIp)
                            put("hostname", hopHost)
                            put("rttMs", hopMs)
                            put("reached", isTarget)
                        })
                        if (isTarget) {
                            reached = true
                            break
                        }
                    }
                }
            }
        }

        return JSONObject().apply {
            put("host", cleanHost)
            put("resolvedIp", resolvedIp)
            put("reached", reached)
            put("hops", hopsArr)
        }
    }

    private fun pingSingleHostNativeIcmpWithTtl(ip: String, ttl: Int, timeoutMs: Int = 800): Int {
        var fd: FileDescriptor? = null
        return try {
            fd = Os.socket(OsConstants.AF_INET, OsConstants.SOCK_DGRAM, OsConstants.IPPROTO_ICMP)
            Os.bind(fd, InetAddress.getByName("0.0.0.0"), 0)
            Os.setsockoptInt(fd, OsConstants.IPPROTO_IP, OsConstants.IP_TTL, ttl)
            val addr = InetAddress.getByName(ip)
            val pkt = buildIcmpEchoRequest(seq = ttl)
            val startNs = System.nanoTime()
            Os.sendto(fd, pkt, 0, pkt.size, 0, addr, 0)

            val pollFds = arrayOf(StructPollfd().apply {
                this.fd = fd
                this.events = OsConstants.POLLIN.toShort()
            })
            val deadline = System.currentTimeMillis() + timeoutMs
            val buf = ByteArray(256)
            while (System.currentTimeMillis() < deadline) {
                val remain = (deadline - System.currentTimeMillis()).toInt().coerceAtLeast(10)
                val ready = Os.poll(pollFds, remain)
                if (ready <= 0) break
                val src = InetSocketAddress(0)
                val len = Os.recvfrom(fd, buf, 0, buf.size, 0, src)
                if (len >= 8 && (buf[0].toInt() and 0xFF) == 0 && src.address?.hostAddress == ip) {
                    return ((System.nanoTime() - startNs) / 1_000_000L).toInt().coerceAtLeast(1)
                }
            }
            -1
        } catch (_: Exception) {
            -1
        } finally {
            if (fd != null) runCatching { Os.close(fd) }
        }
    }

    private fun runPingTtlHop(targetIp: String, ttl: Int): Pair<String, Int>? {
        return runCatching {
            val startNs = System.nanoTime()
            val proc = ProcessBuilder("/system/bin/ping", "-c", "1", "-t", ttl.toString(), "-W", "1", targetIp)
                .redirectErrorStream(true)
                .start()
            val out = proc.inputStream.bufferedReader().use { it.readText() }
            if (!proc.waitFor(2, TimeUnit.SECONDS)) {
                proc.destroyForcibly()
                return null
            }
            val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).toInt().coerceAtLeast(1)
            val timeMatch = Regex("time=([0-9.]+)\\s*ms").find(out)
            val rtt = timeMatch?.groupValues?.getOrNull(1)?.toFloatOrNull()?.toInt()?.coerceAtLeast(1) ?: elapsedMs
            val fromMatch = Regex("From\\s+([0-9.]+)", RegexOption.IGNORE_CASE).find(out)
                ?: Regex("from\\s+([0-9.]+):", RegexOption.IGNORE_CASE).find(out)
            val hopIp = fromMatch?.groupValues?.getOrNull(1)
            if (!hopIp.isNullOrBlank()) Pair(hopIp, rtt) else null
        }.getOrNull()
    }

    fun forgetDevice(context: Context, ip: String): Boolean {
        val db = MacroDatabase.getInstance(context)
        val trusted = runCatching { JSONObject(db.getSetting("network_trusted_devices", "{}")) }.getOrElse { JSONObject() }
        trusted.remove(ip.trim())
        db.setSetting("network_trusted_devices", trusted.toString())

        val hist = runCatching { JSONObject(db.getSetting("network_device_history", "{}")) }.getOrElse { JSONObject() }
        hist.remove(ip.trim())
        db.setSetting("network_device_history", hist.toString())
        return true
    }

    fun scanDevicePorts(ip: String): JSONArray {
        val openList = ConcurrentHashMap<Int, String>()
        val pool = Executors.newFixedThreadPool(12)
        for ((port, service) in FULL_SCAN_PORTS) {
            pool.execute {
                if (probeTcp(ip, port, timeoutMs = 260, wifiNetwork = null) == TcpProbeResult.OPEN) {
                    openList[port] = service
                }
            }
        }
        pool.shutdown()
        runCatching { pool.awaitTermination(5, TimeUnit.SECONDS) }

        val arr = JSONArray()
        openList.entries.sortedBy { it.key }.forEach { (port, svc) ->
            arr.put(JSONObject().apply {
                put("port", port)
                put("service", svc)
            })
        }
        return arr
    }

    fun pingHost(host: String, count: Int = 4): JSONObject {
        val cleanHost = host.trim()
        val probes = count.coerceIn(1, 8)
        val times = mutableListOf<Int>()
        var resolvedIp = ""

        val inet = runCatching {
            InetAddress.getAllByName(cleanHost).firstOrNull { it is Inet4Address } ?: InetAddress.getByName(cleanHost)
        }.getOrNull()
        if (inet != null) {
            resolvedIp = inet.hostAddress ?: cleanHost
            for (i in 0 until probes) {
                val icmpMs = pingSingleHostNativeIcmp(resolvedIp, timeoutMs = 1400)
                if (icmpMs >= 0) {
                    times.add(icmpMs.coerceAtLeast(1))
                } else {
                    val startNs = System.nanoTime()
                    val r443 = probeTcp(resolvedIp, 443, 1200, null)
                    val ok = r443 != TcpProbeResult.NO_RESPONSE ||
                        probeTcp(resolvedIp, 80, 1200, null) != TcpProbeResult.NO_RESPONSE
                    val ms = ((System.nanoTime() - startNs) / 1_000_000L).toInt().coerceAtLeast(1)
                    if (ok) times.add(ms)
                }
                if (i < probes - 1) runCatching { Thread.sleep(100) }
            }
        }

        val received = times.size
        val lossPct = (((probes - received).toFloat() / probes.toFloat()) * 100f).toInt()
        val samplesArr = JSONArray().apply { times.forEach { put(it) } }

        return JSONObject().apply {
            put("host", cleanHost)
            put("resolvedIp", resolvedIp)
            put("sent", probes)
            put("received", received)
            put("lossPercent", lossPct)
            put("minMs", times.minOrNull() ?: -1)
            put("avgMs", if (times.isNotEmpty()) times.sum() / times.size else -1)
            put("maxMs", times.maxOrNull() ?: -1)
            put("samples", samplesArr)
        }
    }

    fun sendWakeOnLan(macAddress: String, broadcastIp: String = "255.255.255.255"): Boolean {
        val clean = macAddress.trim().replace("-", ":").replace(".", ":")
        val hexParts = clean.split(":").filter { it.isNotBlank() }
        val macBytes = if (hexParts.size == 6) {
            hexParts.map { it.toInt(16).toByte() }.toByteArray()
        } else {
            val rawHex = clean.replace(":", "")
            if (rawHex.length != 12) throw IllegalArgumentException("Invalid MAC address (use AA:BB:CC:DD:EE:FF)")
            ByteArray(6) { i -> rawHex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
        }

        val packetBytes = ByteArray(6 + 16 * 6)
        for (i in 0 until 6) packetBytes[i] = 0xFF.toByte()
        for (i in 0 until 16) {
            System.arraycopy(macBytes, 0, packetBytes, 6 + i * 6, 6)
        }

        val targetIp = broadcastIp.trim().ifEmpty { "255.255.255.255" }
        val addr = InetAddress.getByName(targetIp)
        DatagramSocket().use { socket ->
            socket.broadcast = true
            socket.send(DatagramPacket(packetBytes, packetBytes.size, addr, 9))
            socket.send(DatagramPacket(packetBytes, packetBytes.size, addr, 7))
        }
        return true
    }

    fun getPublicIp(): JSONObject {
        return runCatching {
            val conn = (URL("https://api.ipify.org?format=json").openConnection() as HttpURLConnection).apply {
                connectTimeout = 4000
                readTimeout = 4000
                requestMethod = "GET"
            }
            val code = conn.responseCode
            val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
            conn.disconnect()
            val ip = if (code == 200) JSONObject(body).optString("ip", "") else ""
            JSONObject().apply {
                put("publicIp", ip)
                put("online", ip.isNotEmpty())
            }
        }.getOrElse {
            JSONObject().apply {
                put("publicIp", "")
                put("online", false)
            }
        }
    }

    private fun findActiveWifiNetwork(context: Context): Network? {
        return runCatching {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val active = cm.activeNetwork
            if (active != null && cm.getNetworkCapabilities(active)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true) {
                active
            } else {
                cm.allNetworks.firstOrNull { net ->
                    cm.getNetworkCapabilities(net)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
                }
            }
        }.getOrNull()
    }

    private fun probeTcp(ip: String, port: Int, timeoutMs: Int, wifiNetwork: Network?): TcpProbeResult {
        return try {
            val sock = wifiNetwork?.socketFactory?.createSocket() ?: Socket()
            sock.use { s ->
                s.connect(InetSocketAddress(ip, port), timeoutMs)
                TcpProbeResult.OPEN
            }
        } catch (ce: ConnectException) {
            val msg = ce.message?.lowercase(Locale.US).orEmpty()
            if (msg.contains("econnrefused") || msg.contains("refused")) {
                TcpProbeResult.ALIVE_REFUSED
            } else {
                TcpProbeResult.NO_RESPONSE
            }
        } catch (_: Exception) {
            TcpProbeResult.NO_RESPONSE
        }
    }

    private fun buildDeviceRecord(
        ip: String,
        hostname: String,
        bonjourName: String,
        discoveryMethod: String,
        category: String,
        openPorts: List<Int>,
        latencyMs: Int,
        isLocal: Boolean,
        isGateway: Boolean,
        trustedEntry: JSONObject?,
        historyEntry: JSONObject?
    ): JSONObject {
        val customLabel = trustedEntry?.optString("label", "")?.trim().orEmpty()
        val macAddress = trustedEntry?.optString("macAddress", "")?.trim().orEmpty()
        val trusted = when {
            trustedEntry != null -> trustedEntry.optBoolean("trusted", true)
            isLocal || isGateway -> true
            else -> false
        }
        val displayName = when {
            customLabel.isNotEmpty() -> customLabel
            hostname.isNotEmpty() -> hostname
            isGateway -> "Wi-Fi Router"
            isLocal -> "This Device"
            else -> categoryDisplayFallback(category)
        }
        val now = System.currentTimeMillis()
        val portsArr = JSONArray().apply { openPorts.sorted().forEach { put(it) } }
        return JSONObject().apply {
            put("ip", ip)
            put("name", displayName)
            put("hostname", hostname)
            put("bonjourName", bonjourName)
            put("discoveryMethod", discoveryMethod)
            put("customLabel", customLabel)
            put("macAddress", macAddress)
            put("category", category)
            put("openPorts", portsArr)
            put("latencyMs", latencyMs)
            put("isLocal", isLocal)
            put("isGateway", isGateway)
            put("trusted", trusted)
            put("firstSeenAt", historyEntry?.optLong("firstSeenAt", now) ?: now)
            put("lastSeenAt", historyEntry?.optLong("lastSeenAt", now) ?: now)
            put("onlineSince", historyEntry?.optLong("onlineSince", now) ?: now)
            put("seenCount", historyEntry?.optInt("seenCount", 1) ?: 1)
            put("timeline", historyEntry?.optJSONArray("timeline") ?: JSONArray())
        }
    }

    private fun inferCategory(isGateway: Boolean, name: String, openPorts: List<Int>): String {
        if (isGateway) return "ROUTER"
        val lower = name.lowercase(Locale.US)
        return when {
            openPorts.contains(62078) || lower.contains("iphone") || lower.contains("ipad") || lower.contains("macbook") || lower.contains("imac") || lower.contains("apple") -> "APPLE"
            openPorts.contains(8008) || lower.contains("chromecast") || lower.contains("bravia") || lower.contains("roku") || lower.contains("tv") || lower.contains("shield") -> "TV"
            openPorts.contains(9100) || openPorts.contains(631) || lower.contains("printer") || lower.contains("epson") || lower.contains("hp") || lower.contains("canon") || lower.contains("brother") -> "PRINTER"
            openPorts.contains(445) || openPorts.contains(22) || openPorts.contains(3389) || lower.contains("desktop") || lower.contains("laptop") || lower.contains("pc") || lower.contains("nas") || lower.contains("ubuntu") -> "PC"
            openPorts.contains(554) || lower.contains("cam") || lower.contains("ring") || lower.contains("nest") || lower.contains("esp") || lower.contains("tuya") -> "IOT"
            openPorts.contains(5555) || lower.contains("pixel") || lower.contains("galaxy") || lower.contains("oneplus") || lower.contains("android") -> "PHONE"
            else -> "DEVICE"
        }
    }

    private fun categoryDisplayFallback(cat: String): String = when (cat) {
        "ROUTER" -> "Wi-Fi Router"
        "APPLE" -> "Apple Device"
        "TV" -> "Smart TV / Cast"
        "PRINTER" -> "Network Printer"
        "PC" -> "Computer / NAS"
        "IOT" -> "Smart Device"
        "PHONE" -> "Android / Phone"
        else -> "Network Device"
    }

    private fun queryNetBiosName(ip: String, wifiNetwork: Network?): String {
        return runCatching {
            val query = byteArrayOf(
                0x80.toByte(), 0x94.toByte(), 0x00, 0x00, 0x00, 0x01, 0x00, 0x00,
                0x00, 0x00, 0x00, 0x00, 0x20,
                0x43, 0x4B, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41,
                0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41,
                0x00, 0x00, 0x21, 0x00, 0x01
            )
            DatagramSocket().use { sock ->
                if (wifiNetwork != null) runCatching { wifiNetwork.bindSocket(sock) }
                sock.soTimeout = 160
                val addr = InetAddress.getByName(ip)
                sock.send(DatagramPacket(query, query.size, addr, 137))
                val buf = ByteArray(512)
                val resp = DatagramPacket(buf, buf.size)
                sock.receive(resp)
                if (resp.length > 72) {
                    val count = buf[56].toInt() and 0xFF
                    if (count > 0) {
                        val raw = String(buf, 57, 15, Charsets.US_ASCII).trim()
                        if (raw.isNotEmpty() && raw.all { it.code in 32..126 }) {
                            return raw
                        }
                    }
                }
            }
            ""
        }.getOrDefault("")
    }

    private fun discoverSsdp(wifiNetwork: Network?, hints: ConcurrentHashMap<String, String>) {
        runCatching {
            val msearch = (
                "M-SEARCH * HTTP/1.1\r\n" +
                    "HOST: 239.255.255.250:1900\r\n" +
                    "MAN: \"ssdp:discover\"\r\n" +
                    "MX: 2\r\n" +
                    "ST: ssdp:all\r\n\r\n"
                ).toByteArray()
            DatagramSocket().use { sock ->
                if (wifiNetwork != null) runCatching { wifiNetwork.bindSocket(sock) }
                sock.soTimeout = 1500
                val group = InetAddress.getByName("239.255.255.250")
                sock.send(DatagramPacket(msearch, msearch.size, group, 1900))
                val buf = ByteArray(1536)
                val deadline = System.currentTimeMillis() + 2000
                while (System.currentTimeMillis() < deadline) {
                    val pkt = DatagramPacket(buf, buf.size)
                    try {
                        sock.receive(pkt)
                        val senderIp = pkt.address?.hostAddress ?: continue
                        val text = String(pkt.data, 0, pkt.length, Charsets.UTF_8)
                        val serverLine = text.lines()
                            .firstOrNull { it.startsWith("SERVER:", ignoreCase = true) }
                            ?.substringAfter(':')
                            ?.trim()
                            ?.take(36)
                            .orEmpty()
                        if (serverLine.isNotEmpty()) {
                            hints.putIfAbsent(senderIp, serverLine)
                        } else {
                            hints.putIfAbsent(senderIp, "UPnP Device")
                        }
                    } catch (_: Exception) {
                        break
                    }
                }
            }
        }
    }

    private fun discoverNsdServices(context: Context, hints: ConcurrentHashMap<String, String>) {
        val nsd = runCatching {
            context.applicationContext.getSystemService(Context.NSD_SERVICE) as NsdManager
        }.getOrNull() ?: return

        val serviceTypes = listOf(
            "_companion-link._tcp.",
            "_airplay._tcp.",
            "_raop._tcp.",
            "_googlecast._tcp.",
            "_smb._tcp.",
            "_rfb._tcp.",
            "_ssh._tcp.",
            "_http._tcp.",
            "_ipp._tcp.",
            "_device-info._tcp."
        )
        val activeListeners = mutableListOf<NsdManager.DiscoveryListener>()
        val resolveExec = Executors.newFixedThreadPool(6)

        for (svcType in serviceTypes) {
            val listener = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(regType: String) = Unit
                override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                    runCatching {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                            nsd.registerServiceInfoCallback(
                                serviceInfo,
                                resolveExec,
                                object : NsdManager.ServiceInfoCallback {
                                    override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) = Unit
                                    override fun onServiceUpdated(info: NsdServiceInfo) {
                                        val ip = info.hostAddresses
                                            .firstOrNull { it is Inet4Address }
                                            ?.hostAddress ?: return
                                        val cleanName = cleanResolvedName(info.serviceName.orEmpty())
                                        if (cleanName.isNotEmpty()) {
                                            hints.putIfAbsent(ip, cleanName)
                                        }
                                        runCatching { nsd.unregisterServiceInfoCallback(this) }
                                    }
                                    override fun onServiceLost() = Unit
                                    override fun onServiceInfoCallbackUnregistered() = Unit
                                }
                            )
                        } else {
                            @Suppress("DEPRECATION")
                            nsd.resolveService(serviceInfo, object : NsdManager.ResolveListener {
                                override fun onResolveFailed(si: NsdServiceInfo, errorCode: Int) = Unit
                                override fun onServiceResolved(si: NsdServiceInfo) {
                                    @Suppress("DEPRECATION")
                                    val ip = si.host?.hostAddress ?: return
                                    val cleanName = cleanResolvedName(si.serviceName.orEmpty())
                                    if (cleanName.isNotEmpty()) hints.putIfAbsent(ip, cleanName)
                                }
                            })
                        }
                    }
                }
                override fun onServiceLost(serviceInfo: NsdServiceInfo) = Unit
                override fun onDiscoveryStopped(serviceType: String) = Unit
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
            }
            runCatching {
                nsd.discoverServices(svcType, NsdManager.PROTOCOL_DNS_SD, listener)
                activeListeners.add(listener)
            }
        }

        runCatching { Thread.sleep(2500L) }
        for (l in activeListeners) {
            runCatching { nsd.stopServiceDiscovery(l) }
        }
        runCatching { Thread.sleep(250L) }
        resolveExec.shutdownNow()
    }

    /**
     * Sends a unicast-response mDNS reverse PTR query (<d>.<c>.<b>.<a>.in-addr.arpa) directly
     * to port 5353 on the live host. Macs, iPhones, iPads, Linux, Printers & smart devices
     * reply immediately with their exact `.local` hostname (e.g. `Muhammads-iMac.local`, `iPhone.local`).
     */
    private fun queryReverseMdnsName(ip: String, wifiNetwork: Network?): String {
        val parts = ip.split(".")
        if (parts.size != 4) return ""
        val labels = listOf(parts[3], parts[2], parts[1], parts[0], "in-addr", "arpa")
        val query = buildMdnsPtrQuery(labels, unicastResponse = true)
        return runCatching {
            DatagramSocket().use { sock ->
                if (wifiNetwork != null) runCatching { wifiNetwork.bindSocket(sock) }
                sock.soTimeout = 220
                val addr = InetAddress.getByName(ip)
                sock.send(DatagramPacket(query, query.size, addr, 5353))
                val buf = ByteArray(1024)
                val resp = DatagramPacket(buf, buf.size)
                sock.receive(resp)
                parseDnsAnswerHostName(resp.data, resp.length)
            }
        }.getOrDefault("")
    }

    private fun discoverMdns(wifiNetwork: Network?, hints: ConcurrentHashMap<String, String>) {
        runCatching {
            val services = listOf(
                listOf("_companion-link", "_tcp", "local"),
                listOf("_airplay", "_tcp", "local"),
                listOf("_raop", "_tcp", "local"),
                listOf("_googlecast", "_tcp", "local"),
                listOf("_smb", "_tcp", "local"),
                listOf("_rfb", "_tcp", "local"),
                listOf("_http", "_tcp", "local"),
                listOf("_ipp", "_tcp", "local")
            )
            DatagramSocket().use { sock ->
                if (wifiNetwork != null) runCatching { wifiNetwork.bindSocket(sock) }
                sock.soTimeout = 1500
                val group = InetAddress.getByName("224.0.0.251")
                for (labels in services) {
                    val q = buildMdnsPtrQuery(labels, unicastResponse = true)
                    sock.send(DatagramPacket(q, q.size, group, 5353))
                }
                val buf = ByteArray(2048)
                val deadline = System.currentTimeMillis() + 2000
                while (System.currentTimeMillis() < deadline) {
                    val pkt = DatagramPacket(buf, buf.size)
                    try {
                        sock.receive(pkt)
                        val senderIp = pkt.address?.hostAddress ?: continue
                        val parsed = cleanResolvedName(parseDnsAnswerHostName(pkt.data, pkt.length))
                        if (parsed.isNotEmpty()) {
                            hints.putIfAbsent(senderIp, parsed)
                        }
                    } catch (_: Exception) {
                        break
                    }
                }
            }
        }
    }

    private fun buildMdnsPtrQuery(labels: List<String>, unicastResponse: Boolean = false): ByteArray {
        val out = ArrayList<Byte>(64)
        repeat(4) { out.add(0) }
        out.add(0); out.add(1) // QDCOUNT = 1
        repeat(6) { out.add(0) }
        for (lbl in labels) {
            val bytes = lbl.toByteArray(Charsets.US_ASCII)
            out.add(bytes.size.toByte())
            bytes.forEach { out.add(it) }
        }
        out.add(0)
        out.add(0); out.add(12) // QTYPE = PTR
        // QCLASS = IN (0x0001) | QU unicast bit (0x8000) so devices reply straight back to our socket!
        out.add(if (unicastResponse) 0x80.toByte() else 0x00)
        out.add(0x01)
        return out.toByteArray()
    }

    /**
     * Parses RFC 1035 DNS/mDNS answer & additional records (PTR / SRV / A) to extract
     * the real device instance name or `.local` hostname, supporting compression pointers.
     */
    private fun parseDnsAnswerHostName(data: ByteArray, length: Int): String {
        if (length < 12) return ""
        val qdCount = ((data[4].toInt() and 0xFF) shl 8) or (data[5].toInt() and 0xFF)
        val anCount = ((data[6].toInt() and 0xFF) shl 8) or (data[7].toInt() and 0xFF)
        val nsCount = ((data[8].toInt() and 0xFF) shl 8) or (data[9].toInt() and 0xFF)
        val arCount = ((data[10].toInt() and 0xFF) shl 8) or (data[11].toInt() and 0xFF)

        var pos = 12
        // Skip questions
        for (i in 0 until qdCount) {
            pos = skipDnsName(data, length, pos)
            if (pos < 0 || pos + 4 > length) return ""
            pos += 4
        }

        val totalRecords = (anCount + nsCount + arCount).coerceAtMost(24)
        var fallbackHost = ""
        for (i in 0 until totalRecords) {
            val ownerName = readDnsName(data, length, pos)
            pos = skipDnsName(data, length, pos)
            if (pos < 0 || pos + 10 > length) break
            val rType = ((data[pos].toInt() and 0xFF) shl 8) or (data[pos + 1].toInt() and 0xFF)
            val rdLen = ((data[pos + 8].toInt() and 0xFF) shl 8) or (data[pos + 9].toInt() and 0xFF)
            val rDataStart = pos + 10
            if (rDataStart + rdLen > length) break

            when (rType) {
                12 -> { // PTR: target is either "<Device>.local" or "<Instance>._service._tcp.local"
                    val target = readDnsName(data, length, rDataStart)
                    val candidate = extractReadableFromDnsName(target)
                    if (candidate.isNotEmpty()) return candidate
                }
                33 -> { // SRV: priority(2) weight(2) port(2) target(name)
                    if (rdLen > 6) {
                        val srvTarget = readDnsName(data, length, rDataStart + 6)
                        val candidate = extractReadableFromDnsName(srvTarget)
                        if (candidate.isNotEmpty() && fallbackHost.isEmpty()) fallbackHost = candidate
                    }
                }
                1 -> { // A record: ownerName is often "<Host>.local"
                    val candidate = extractReadableFromDnsName(ownerName)
                    if (candidate.isNotEmpty() && fallbackHost.isEmpty()) fallbackHost = candidate
                }
            }
            pos = rDataStart + rdLen
        }
        return fallbackHost
    }

    private fun skipDnsName(data: ByteArray, length: Int, start: Int): Int {
        var pos = start
        var steps = 0
        while (pos in 0 until length && steps++ < 64) {
            val len = data[pos].toInt() and 0xFF
            if (len == 0) return pos + 1
            if ((len and 0xC0) == 0xC0) return pos + 2
            pos += 1 + len
        }
        return -1
    }

    private fun readDnsName(data: ByteArray, length: Int, start: Int): String {
        val sb = StringBuilder()
        var pos = start
        var jumps = 0
        while (pos in 0 until length && jumps < 16) {
            val len = data[pos].toInt() and 0xFF
            if (len == 0) break
            if ((len and 0xC0) == 0xC0) {
                if (pos + 1 >= length) break
                val ptr = ((len and 0x3F) shl 8) or (data[pos + 1].toInt() and 0xFF)
                pos = ptr
                jumps++
                continue
            }
            pos++
            if (pos + len > length) break
            if (sb.isNotEmpty()) sb.append('.')
            sb.append(String(data, pos, len, Charsets.UTF_8))
            pos += len
        }
        return sb.toString()
    }

    private fun extractReadableFromDnsName(fqdn: String): String {
        if (fqdn.isBlank()) return ""
        val firstLabel = fqdn.split('.').firstOrNull()?.trim().orEmpty()
        if (firstLabel.isEmpty() || firstLabel.startsWith("_")) return ""
        return cleanResolvedName(firstLabel)
    }

    private fun cleanResolvedName(raw: String): String {
        var s = raw.trim()
        if (s.isEmpty()) return ""
        // Strip RAOP AirPlay MAC prefix like "5A9A34F9E65A@Muhammad's iMac"
        val atIdx = s.indexOf('@')
        if (atIdx in 6..18 && s.substring(0, atIdx).all { it.isLetterOrDigit() || it == ':' || it == '-' }) {
            s = s.substring(atIdx + 1).trim()
        }
        s = s.removeSuffix(".local").removeSuffix(".lan").removeSuffix(".home").trim()
        // Reject generic placeholders, raw IPs, or purely hex/MAC tokens
        val lower = s.lowercase(Locale.US)
        if (
            lower == "mdns device" ||
            lower == "upnp device" ||
            lower == "localhost" ||
            Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$").matches(s)
        ) {
            return ""
        }
        return s.take(40)
    }

    private fun loadTrustedDevicesMap(context: Context): Map<String, JSONObject> {
        val raw = MacroDatabase.getInstance(context).getSetting("network_trusted_devices", "{}")
        val obj = runCatching { JSONObject(raw) }.getOrElse { JSONObject() }
        val map = mutableMapOf<String, JSONObject>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            obj.optJSONObject(k)?.let { map[k] = it }
        }
        return map
    }

    private fun loadDeviceHistoryMap(context: Context): ConcurrentHashMap<String, JSONObject> {
        val raw = MacroDatabase.getInstance(context).getSetting("network_device_history", "{}")
        val obj = runCatching { JSONObject(raw) }.getOrElse { JSONObject() }
        val map = ConcurrentHashMap<String, JSONObject>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            obj.optJSONObject(k)?.let { map[k] = it }
        }
        return map
    }

    private fun updateDeviceHistory(
        historyMap: ConcurrentHashMap<String, JSONObject>,
        ip: String,
        name: String,
        bonjourName: String,
        method: String,
        nowMs: Long
    ): JSONObject {
        val existing = historyMap[ip]
        val firstSeen = existing?.optLong("firstSeenAt", nowMs) ?: nowMs
        val prevLastSeen = existing?.optLong("lastSeenAt", 0L) ?: 0L
        // If gap since last scan > 30 mins, treat as newly online session
        val onlineSince = if (existing == null || (nowMs - prevLastSeen) > 30 * 60 * 1000L) {
            nowMs
        } else {
            existing.optLong("onlineSince", firstSeen)
        }
        val count = (existing?.optInt("seenCount", 0) ?: 0) + 1
        val oldTimeline = existing?.optJSONArray("timeline") ?: JSONArray()
        val newTimeline = JSONArray()

        // Append timeline event on first sighting or when coming back online / periodic milestone
        val shouldRecordEvent = existing == null || (nowMs - prevLastSeen) > 5 * 60 * 1000L
        if (shouldRecordEvent) {
            val evtLabel = if (existing == null) "First detected ($method)" else "Online ($method)"
            newTimeline.put(JSONObject().apply {
                put("event", evtLabel)
                put("timestamp", nowMs)
            })
        }
        for (i in 0 until oldTimeline.length().coerceAtMost(11)) {
            newTimeline.put(oldTimeline.get(i))
        }

        val updated = JSONObject().apply {
            put("firstSeenAt", firstSeen)
            put("lastSeenAt", nowMs)
            put("onlineSince", onlineSince)
            put("seenCount", count)
            if (name.isNotEmpty()) put("lastKnownName", name)
            if (bonjourName.isNotEmpty()) put("bonjourName", bonjourName)
            put("timeline", newTimeline)
        }
        historyMap[ip] = updated
        return updated
    }

    private fun saveDeviceHistoryMap(context: Context, historyMap: Map<String, JSONObject>) {
        runCatching {
            val root = JSONObject()
            // Keep at most 80 most recently seen devices so DB setting stays tiny
            historyMap.entries
                .sortedByDescending { it.value.optLong("lastSeenAt", 0L) }
                .take(80)
                .forEach { (ip, obj) -> root.put(ip, obj) }
            MacroDatabase.getInstance(context).setSetting("network_device_history", root.toString())
        }
    }
}
