package com.macroforge.services

import android.content.Context
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.ServerSocket
import java.net.Socket

/**
 * Lightweight local HTTP Webhook Server listening on port 8787 ONLY when an enabled macro
 * uses trigger.webhook. Example: curl http://<phone-ip>:8787/office?from=mac
 */
class LocalWebhookServer(
    private val context: Context,
    private val scope: CoroutineScope
) {
    private var serverSocket: ServerSocket? = null
    private var acceptJob: Job? = null

    fun syncWithMacros() {
        val db = MacroDatabase.getInstance(context)
        val needServer = db.isEngineEnabled() && db.getEnabledMacros().any { m ->
            m.triggers.any { it.enabled && it.type == "trigger.webhook" }
        }
        if (needServer && acceptJob == null) {
            start()
        } else if (!needServer && acceptJob != null) {
            stop()
        }
    }

    private fun start() {
        acceptJob = scope.launch(Dispatchers.IO) {
            try {
                val socket = ServerSocket(PORT)
                serverSocket = socket
                MacroEngine.logSystem(context, "Local Webhook Server listening on port $PORT")
                while (isActive && !socket.isClosed) {
                    val client = runCatching { socket.accept() }.getOrNull() ?: break
                    launch(Dispatchers.IO) { handleClient(client) }
                }
            } catch (e: Exception) {
                MacroEngine.logSystem(context, "Webhook server error: ${e.message}", level = "WARN")
            }
        }
    }

    fun stop() {
        runCatching { serverSocket?.close() }
        serverSocket = null
        acceptJob?.cancel()
        acceptJob = null
    }

    private fun handleClient(client: Socket) {
        client.use { sock ->
            sock.soTimeout = 5000
            val reader = BufferedReader(InputStreamReader(sock.getInputStream()))
            val requestLine = reader.readLine() ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            val rawTarget = parts[1]

            var contentLength = 0
            while (true) {
                val line = reader.readLine() ?: break
                if (line.isEmpty()) break
                if (line.startsWith("Content-Length:", ignoreCase = true)) {
                    contentLength = line.substringAfter(":").trim().toIntOrNull() ?: 0
                }
            }

            val body = if (contentLength in 1..65536) {
                val buf = CharArray(contentLength)
                val read = reader.read(buf, 0, contentLength)
                if (read > 0) String(buf, 0, read) else ""
            } else ""

            val pathPart = rawTarget.substringBefore("?").trimStart('/').trimEnd('/')
            val queryPart = rawTarget.substringAfter("?", "")

            MacroEngine.dispatchTrigger(
                context,
                "trigger.webhook",
                extras = mapOf(
                    "wh_endpoint" to pathPart,
                    "wh_method" to method,
                    "wh_query" to queryPart,
                    "wh_body" to body
                )
            ) { node ->
                val expected = node.getString("endpoint", "").trim().trimStart('/').trimEnd('/')
                expected.isEmpty() || expected.equals(pathPart, ignoreCase = true)
            }

            val respBody = """{"status":"ok","endpoint":"$pathPart"}"""
            val resp = "HTTP/1.1 200 OK\r\n" +
                "Content-Type: application/json\r\n" +
                "Content-Length: ${respBody.toByteArray().size}\r\n" +
                "Connection: close\r\n\r\n" +
                respBody
            sock.getOutputStream().write(resp.toByteArray())
            sock.getOutputStream().flush()
        }
    }

    companion object {
        const val PORT = 8787
    }
}
