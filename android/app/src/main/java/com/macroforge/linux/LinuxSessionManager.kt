package com.macroforge.linux

import android.content.Context
import java.nio.charset.StandardCharsets

/**
 * Manages the active interactive Alpine Linux PTY shell session inside MacroForge.
 * Buffers recent terminal output so navigating away and returning restores the live session.
 */
object LinuxSessionManager {

    private const val MAX_BUFFER_CHARS = 36_000
    private val lock = Any()

    @Volatile
    private var masterFd: Int = -1

    @Volatile
    private var childPid: Int = -1

    private var readerThread: Thread? = null
    private val scrollback = StringBuilder()

    @Volatile
    var onOutput: ((String) -> Unit)? = null

    @Volatile
    var onExit: ((Int) -> Unit)? = null

    fun isRunning(): Boolean = masterFd >= 0 && childPid > 0

    fun getBufferedOutput(): String = synchronized(lock) { scrollback.toString() }

    fun clearBuffer() {
        synchronized(lock) { scrollback.setLength(0) }
    }

    fun startSession(
        context: Context,
        workDir: String = "/root",
        rows: Int = 34,
        cols: Int = 80
    ): Boolean {
        if (!NativePty.ensureLoaded()) return false
        if (!AlpineLinuxManager.isInstalled(context) || !AlpineLinuxManager.isProotAvailable(context)) {
            return false
        }

        stopSession()
        clearBuffer()

        val (argv, envArr) = AlpineLinuxManager.buildProotLaunchSpec(context, workDir, command = null)
        val cmd = argv[0]
        val pair = NativePty.createSubprocess(
            cmd = cmd,
            cwd = context.filesDir.absolutePath,
            args = argv,
            envVars = envArr,
            rows = rows.coerceIn(10, 120),
            cols = cols.coerceIn(30, 220)
        ) ?: return false

        val fd = pair[0]
        val pid = pair[1]
        if (fd < 0 || pid <= 0) return false

        synchronized(lock) {
            masterFd = fd
            childPid = pid
        }

        val t = Thread({
            val buf = ByteArray(4096)
            try {
                while (true) {
                    val curFd = masterFd
                    if (curFd < 0) break
                    val n = NativePty.readFd(curFd, buf)
                    if (n <= 0) break
                    val chunk = String(buf, 0, n, StandardCharsets.UTF_8)
                    appendBuffer(chunk)
                    runCatching { onOutput?.invoke(chunk) }
                }
            } finally {
                val exitPid = childPid
                val exitCode = if (exitPid > 0) NativePty.waitFor(exitPid) else 0
                synchronized(lock) {
                    if (masterFd == fd) {
                        NativePty.closeFd(fd)
                        masterFd = -1
                    }
                    if (childPid == pid) {
                        childPid = -1
                    }
                }
                runCatching { onExit?.invoke(exitCode) }
            }
        }, "macroforge-linux-pty")
        t.isDaemon = true
        readerThread = t
        t.start()
        return true
    }

    fun writeInput(text: String): Boolean {
        val fd = masterFd
        if (fd < 0 || text.isEmpty()) return false
        val bytes = text.toByteArray(StandardCharsets.UTF_8)
        return NativePty.writeFd(fd, bytes, bytes.size) > 0
    }

    fun resize(rows: Int, cols: Int) {
        val fd = masterFd
        if (fd >= 0) {
            NativePty.setPtyWindowSize(fd, rows.coerceIn(10, 120), cols.coerceIn(30, 220))
        }
    }

    fun stopSession() {
        val fdToClose: Int
        val pidToKill: Int
        synchronized(lock) {
            fdToClose = masterFd
            pidToKill = childPid
            masterFd = -1
            childPid = -1
        }
        if (pidToKill > 0) {
            runCatching { NativePty.killProcess(pidToKill, 9) }
        }
        if (fdToClose >= 0) {
            runCatching { NativePty.closeFd(fdToClose) }
        }
    }

    private fun appendBuffer(chunk: String) {
        synchronized(lock) {
            scrollback.append(chunk)
            if (scrollback.length > MAX_BUFFER_CHARS) {
                scrollback.delete(0, scrollback.length - MAX_BUFFER_CHARS)
            }
        }
    }
}
