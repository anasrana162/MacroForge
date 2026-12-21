package com.macroforge.linux

object NativePty {
    @Volatile
    private var loaded = false

    fun ensureLoaded(): Boolean {
        if (loaded) return true
        return runCatching {
            System.loadLibrary("macropty")
            loaded = true
            true
        }.getOrDefault(false)
    }

    external fun createSubprocess(
        cmd: String,
        cwd: String,
        args: Array<String>,
        envVars: Array<String>,
        rows: Int,
        cols: Int
    ): IntArray?

    external fun setPtyWindowSize(fd: Int, rows: Int, cols: Int)
    external fun readFd(fd: Int, buf: ByteArray): Int
    external fun writeFd(fd: Int, data: ByteArray, length: Int): Int
    external fun closeFd(fd: Int)
    external fun killProcess(pid: Int, sig: Int)
    external fun waitFor(pid: Int): Int
}
