package com.macroforge.linux

import android.content.Context
import android.os.Environment
import android.system.Os
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.GZIPInputStream

object AlpineLinuxManager {

    private const val ALPINE_RELEASES_YAML =
        "https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/aarch64/latest-releases.yaml"
    private const val FALLBACK_VERSION = "3.21.3"
    private const val FALLBACK_URL =
        "https://dl-cdn.alpinelinux.org/alpine/v3.21/releases/aarch64/alpine-minirootfs-3.21.3-aarch64.tar.gz"

    private val cancelFlag = AtomicBoolean(false)
    private val installingFlag = AtomicBoolean(false)

    data class InstallProgress(
        val stage: String, // resolving, downloading, extracting, configuring, ready, error
        val progress: Int, // 0..100
        val detail: String,
        val bytesDownloaded: Long = 0L,
        val totalBytes: Long = 0L
    )

    data class CommandResult(
        val exitCode: Int,
        val output: String,
        val error: String = ""
    )

    fun rootfsDir(context: Context): File = File(context.filesDir, "alpine")
    fun prootTmpDir(context: Context): File = File(context.cacheDir, "proot-tmp")
    fun versionMarkerFile(context: Context): File = File(rootfsDir(context), ".macroforge_alpine_version")

    fun prootBinary(context: Context): File = File(context.applicationInfo.nativeLibraryDir, "libproot.so")
    fun prootLoaderBinary(context: Context): File = File(context.applicationInfo.nativeLibraryDir, "libproot-loader.so")

    fun isProotAvailable(context: Context): Boolean {
        val p = prootBinary(context)
        val l = prootLoaderBinary(context)
        return p.exists() && p.canExecute() && l.exists()
    }

    fun isInstalled(context: Context): Boolean {
        val root = rootfsDir(context)
        val busybox = File(root, "bin/busybox")
        val sh = File(root, "bin/sh")
        val marker = versionMarkerFile(context)
        return marker.exists() && busybox.exists() && (sh.exists() || runCatching { Os.lstat(sh.absolutePath); true }.getOrDefault(false))
    }

    fun isInstalling(): Boolean = installingFlag.get()

    fun getStatusJson(context: Context): JSONObject {
        val installed = isInstalled(context)
        val prootReady = isProotAvailable(context)
        val version = if (installed) {
            runCatching { versionMarkerFile(context).readText().trim() }.getOrDefault("Alpine")
        } else {
            ""
        }
        val sizeBytes = if (installed) computeDirSize(rootfsDir(context)) else 0L
        return JSONObject().apply {
            put("installed", installed)
            put("installing", installingFlag.get())
            put("prootReady", prootReady)
            put("ptyReady", NativePty.ensureLoaded())
            put("version", version)
            put("sizeBytes", sizeBytes)
            put("rootfsPath", rootfsDir(context).absolutePath)
            put("sessionRunning", LinuxSessionManager.isRunning())
        }
    }

    fun cancelInstall() {
        cancelFlag.set(true)
    }

    fun uninstallAlpine(context: Context): Boolean {
        LinuxSessionManager.stopSession()
        cancelFlag.set(true)
        val root = rootfsDir(context)
        val tmp = prootTmpDir(context)
        runCatching { deleteRecursivelySafe(root) }
        runCatching { deleteRecursivelySafe(tmp) }
        return !root.exists()
    }

    /**
     * Downloads and extracts the latest stable Alpine Linux aarch64 minirootfs into private app storage.
     * Safe against cancellation or network failure (cleans up partial state and never crashes).
     */
    fun installAlpine(context: Context, onProgress: (InstallProgress) -> Unit): Boolean {
        if (!installingFlag.compareAndSet(false, true)) {
            return false
        }
        cancelFlag.set(false)
        val archiveFile = File(context.cacheDir, "alpine-minirootfs.tar.gz")
        val root = rootfsDir(context)

        try {
            if (!isProotAvailable(context)) {
                onProgress(
                    InstallProgress(
                        "error",
                        0,
                        "PRoot native runtime not found on this device architecture (requires arm64-v8a)."
                    )
                )
                return false
            }

            onProgress(InstallProgress("resolving", 4, "Finding latest Alpine Linux ARM64 release..."))
            val (version, downloadUrl) = resolveLatestMinirootfsUrl()
            if (cancelFlag.get()) throw InterruptedException("Cancelled by user")

            // 1. Download archive (5% -> 68%)
            onProgress(InstallProgress("downloading", 6, "Downloading Alpine Linux $version..."))
            downloadFileWithProgress(downloadUrl, archiveFile) { downloaded, total ->
                val pct = if (total > 0L) {
                    6 + ((downloaded * 62L) / total).toInt().coerceIn(0, 62)
                } else {
                    35
                }
                val mbDown = String.format("%.2f MB", downloaded / (1024.0 * 1024.0))
                val mbTot = if (total > 0L) String.format("%.2f MB", total / (1024.0 * 1024.0)) else "~3.5 MB"
                onProgress(
                    InstallProgress(
                        stage = "downloading",
                        progress = pct,
                        detail = "Downloading Alpine $version ($mbDown / $mbTot)",
                        bytesDownloaded = downloaded,
                        totalBytes = total
                    )
                )
            }
            if (cancelFlag.get()) throw InterruptedException("Cancelled by user")

            // 2. Clean target rootfs & extract tar.gz preserving symlinks, hardlinks & permissions (68% -> 94%)
            onProgress(InstallProgress("extracting", 70, "Preparing Linux filesystem..."))
            if (root.exists()) deleteRecursivelySafe(root)
            root.mkdirs()

            extractTarGz(archiveFile, root) { entriesDone ->
                val pct = (70 + (entriesDone / 18).coerceAtMost(24)).coerceIn(70, 94)
                onProgress(InstallProgress("extracting", pct, "Extracting rootfs ($entriesDone files)..."))
            }
            if (cancelFlag.get()) throw InterruptedException("Cancelled by user")

            // 3. Configure DNS, hosts, shell profile, /sdcard mountpoint & version marker (94% -> 100%)
            onProgress(InstallProgress("configuring", 95, "Configuring DNS, repositories & shell..."))
            configureRootfs(context, root, version)

            onProgress(InstallProgress("ready", 100, "Alpine Linux $version ready!"))
            return true
        } catch (e: Exception) {
            runCatching { deleteRecursivelySafe(root) }
            val msg = if (cancelFlag.get()) {
                "Download cancelled."
            } else {
                "Install failed: ${e.message ?: "Network error"}"
            }
            onProgress(InstallProgress("error", 0, msg))
            return false
        } finally {
            runCatching { archiveFile.delete() }
            installingFlag.set(false)
        }
    }

    private fun resolveLatestMinirootfsUrl(): Pair<String, String> {
        return runCatching {
            val conn = (URL(ALPINE_RELEASES_YAML).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "MacroForge/1.0")
            }
            try {
                if (conn.responseCode in 200..299) {
                    val text = conn.inputStream.bufferedReader().use { it.readText() }
                    val regex = Regex("""file:\s*(alpine-minirootfs-([0-9.]+)-aarch64\.tar\.gz)""")
                    val match = regex.find(text)
                    if (match != null) {
                        val fileName = match.groupValues[1]
                        val ver = match.groupValues[2]
                        return@runCatching Pair(
                            ver,
                            "https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/aarch64/$fileName"
                        )
                    }
                }
            } finally {
                conn.disconnect()
            }
            Pair(FALLBACK_VERSION, FALLBACK_URL)
        }.getOrDefault(Pair(FALLBACK_VERSION, FALLBACK_URL))
    }

    private fun downloadFileWithProgress(
        urlStr: String,
        dest: File,
        onChunk: (Long, Long) -> Unit
    ) {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 12_000
            readTimeout = 20_000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", "MacroForge/1.0")
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("HTTP $code downloading Alpine rootfs")
            }
            val total = conn.contentLengthLong
            var downloaded = 0L
            var lastEmit = 0L
            val buf = ByteArray(16 * 1024)
            BufferedInputStream(conn.inputStream).use { input ->
                FileOutputStream(dest).use { output ->
                    while (true) {
                        if (cancelFlag.get()) throw InterruptedException("Cancelled")
                        val n = input.read(buf)
                        if (n <= 0) break
                        output.write(buf, 0, n)
                        downloaded += n
                        val now = System.currentTimeMillis()
                        if (now - lastEmit >= 120L) {
                            lastEmit = now
                            onChunk(downloaded, total)
                        }
                    }
                }
            }
            onChunk(downloaded, total)
        } finally {
            conn.disconnect()
        }
    }

    /**
     * Full POSIX USTAR + PAX + GNU LongName tar.gz extractor supporting directories, regular files,
     * symlinks, hardlinks, and executable permissions without any external library.
     */
    private fun extractTarGz(
        tarGzFile: File,
        destDir: File,
        onCount: (Int) -> Unit
    ) {
        val header = ByteArray(512)
        val pendingHardlinks = mutableListOf<Pair<File, String>>()
        var count = 0
        var lastEmit = 0L

        GZIPInputStream(BufferedInputStream(FileInputStream(tarGzFile))).use { gis ->
            var nextLongName: String? = null
            var nextLongLink: String? = null
            var paxPath: String? = null
            var paxLinkPath: String? = null

            while (true) {
                if (cancelFlag.get()) throw InterruptedException("Cancelled")
                val read = readFully(gis, header, 512)
                if (read < 512 || isZeroBlock(header)) break

                val typeFlag = header[156].toInt().toChar()
                val size = parseOctal(header, 124, 12)
                val mode = parseOctal(header, 100, 8).toInt()
                val rawName = parseString(header, 0, 100)
                val prefix = parseString(header, 345, 155)
                val rawLinkName = parseString(header, 157, 100)

                // Handle GNU LongName ('L'), GNU LongLink ('K'), PAX extended header ('x' / 'g')
                if (typeFlag == 'L' || typeFlag == 'K') {
                    val data = readEntryBytes(gis, size)
                    val str = String(data, Charsets.UTF_8).trimEnd('\u0000', '\n')
                    if (typeFlag == 'L') nextLongName = str else nextLongLink = str
                    continue
                }
                if (typeFlag == 'x' || typeFlag == 'g') {
                    val data = readEntryBytes(gis, size)
                    if (typeFlag == 'x') {
                        val paxMap = parsePaxHeaders(String(data, Charsets.UTF_8))
                        paxPath = paxMap["path"]
                        paxLinkPath = paxMap["linkpath"]
                    }
                    continue
                }

                val fullName = (paxPath ?: nextLongName ?: if (prefix.isNotEmpty()) "$prefix/$rawName" else rawName)
                    .trimStart('/', '.')
                    .trimStart('/')
                val linkTarget = paxLinkPath ?: nextLongLink ?: rawLinkName

                nextLongName = null
                nextLongLink = null
                paxPath = null
                paxLinkPath = null

                if (fullName.isEmpty() || fullName.contains("..")) {
                    skipEntryBytes(gis, size)
                    continue
                }

                val outFile = File(destDir, fullName)
                when (typeFlag) {
                    '5' -> {
                        outFile.mkdirs()
                        applyMode(outFile, mode, isDir = true)
                        skipEntryBytes(gis, size)
                    }
                    '2' -> {
                        // Symlink
                        outFile.parentFile?.mkdirs()
                        runCatching { outFile.delete() }
                        runCatching { Os.symlink(linkTarget, outFile.absolutePath) }
                        skipEntryBytes(gis, size)
                    }
                    '1' -> {
                        // Hardlink (resolve after extraction or link immediately if target exists)
                        outFile.parentFile?.mkdirs()
                        val cleanTarget = linkTarget.trimStart('/', '.').trimStart('/')
                        val targetFile = File(destDir, cleanTarget)
                        if (targetFile.exists()) {
                            runCatching { outFile.delete() }
                            runCatching { Os.link(targetFile.absolutePath, outFile.absolutePath) }
                                .onFailure { runCatching { Os.symlink("/$cleanTarget", outFile.absolutePath) } }
                        } else {
                            pendingHardlinks.add(Pair(outFile, cleanTarget))
                        }
                        skipEntryBytes(gis, size)
                    }
                    '0', '\u0000' -> {
                        outFile.parentFile?.mkdirs()
                        if (outFile.exists()) outFile.delete()
                        copyEntryToFile(gis, outFile, size)
                        applyMode(outFile, mode, isDir = false)
                    }
                    else -> {
                        skipEntryBytes(gis, size)
                    }
                }

                count++
                val now = System.currentTimeMillis()
                if (now - lastEmit >= 120L) {
                    lastEmit = now
                    onCount(count)
                }
            }
        }

        for ((linkFile, cleanTarget) in pendingHardlinks) {
            val targetFile = File(destDir, cleanTarget)
            if (targetFile.exists()) {
                runCatching { linkFile.delete() }
                runCatching { Os.link(targetFile.absolutePath, linkFile.absolutePath) }
                    .onFailure { runCatching { Os.symlink("/$cleanTarget", linkFile.absolutePath) } }
            }
        }
        onCount(count)
    }

    private fun configureRootfs(context: Context, root: File, version: String) {
        val etc = File(root, "etc").apply { mkdirs() }
        File(etc, "resolv.conf").writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")
        File(etc, "hosts").writeText("127.0.0.1 localhost macroforge\n::1 localhost ip6-localhost\n")
        File(etc, "hostname").writeText("macroforge\n")

        // Ensure standard directories exist
        File(root, "root").mkdirs()
        File(root, "tmp").apply { mkdirs(); runCatching { Os.chmod(absolutePath, 0b111_111_111) } }
        File(root, "sdcard").mkdirs()
        File(root, "dev/shm").mkdirs()
        prootTmpDir(context).mkdirs()

        // Ensure /bin/sh symlink exists (points to busybox)
        val shFile = File(root, "bin/sh")
        val shExists = shFile.exists() || runCatching { Os.lstat(shFile.absolutePath); true }.getOrDefault(false)
        if (!shExists && File(root, "bin/busybox").exists()) {
            runCatching { Os.symlink("/bin/busybox", shFile.absolutePath) }
        }

        // Clean colored prompt & helpful aliases
        File(root, "root/.profile").writeText(
            """
            export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
            export TERM=xterm-256color
            export LANG=C.UTF-8
            export PS1='\033[1;31mmacroforge\033[0m:\033[1;36m\w\033[0m\$ '
            alias ll='ls -la --color=auto'
            alias la='ls -A --color=auto'
            alias ls='ls --color=auto'
            """.trimIndent() + "\n"
        )

        // Write installed marker last so partial installs are never treated as valid
        versionMarkerFile(context).writeText(version)
    }

    /**
     * Builds the exact PRoot argv and environment arrays to launch Alpine Linux safely on targetSdk 36.
     */
    fun buildProotLaunchSpec(
        context: Context,
        workDir: String = "/root",
        command: String? = null
    ): Pair<Array<String>, Array<String>> {
        val prootPath = prootBinary(context).absolutePath
        val loaderPath = prootLoaderBinary(context).absolutePath
        val rootPath = rootfsDir(context).absolutePath
        val tmpDir = prootTmpDir(context).apply { mkdirs() }.absolutePath

        val safeWorkDir = mapAndroidPathToAlpine(workDir)

        val args = mutableListOf(
            prootPath,
            "--link2symlink",
            "-0",
            "-r", rootPath,
            "-b", "/dev",
            "-b", "/proc",
            "-b", "/sys",
            "-b", "$rootPath/dev/shm:/dev/shm"
        )

        val extDir = Environment.getExternalStorageDirectory()
        if (extDir != null && extDir.exists()) {
            args.add("-b")
            args.add("${extDir.absolutePath}:/sdcard")
        }

        args.add("-w")
        args.add(safeWorkDir)
        args.add("/usr/bin/env")
        args.add("-i")
        args.add("HOME=/root")
        args.add("TERM=xterm-256color")
        args.add("LANG=C.UTF-8")
        args.add("USER=root")
        args.add("PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin")
        args.add("/bin/sh")
        if (command != null) {
            args.add("-c")
            args.add(command)
        } else {
            args.add("-l")
        }

        val env = arrayOf(
            "PROOT_LOADER=$loaderPath",
            "PROOT_TMP_DIR=$tmpDir",
            "PROOT_NO_SECCOMP=1",
            "HOME=/root",
            "TERM=xterm-256color",
            "TMPDIR=$tmpDir",
            "PATH=/system/bin:/system/xbin"
        )

        return Pair(args.toTypedArray(), env)
    }

    /**
     * Maps Android storage paths (/storage/emulated/0/Download -> /sdcard/Download) so "Open in Terminal"
     * from MacroForge's File Manager lands in the exact folder inside Alpine.
     */
    fun mapAndroidPathToAlpine(rawPath: String?): String {
        val clean = rawPath?.trim().orEmpty()
        if (clean.isEmpty()) return "/root"
        val extPath = Environment.getExternalStorageDirectory()?.absolutePath ?: "/storage/emulated/0"
        return when {
            clean == extPath || clean == "/storage/emulated/0" -> "/sdcard"
            clean.startsWith("$extPath/") -> "/sdcard/${clean.removePrefix("$extPath/")}"
            clean.startsWith("/storage/emulated/0/") -> "/sdcard/${clean.removePrefix("/storage/emulated/0/")}"
            clean.startsWith("/") -> clean
            else -> "/root"
        }
    }

    /**
     * Runs a non-interactive Linux command inside Alpine (used by Macro Actions & diagnostics).
     * Never crashes if Alpine isn't installed yet.
     */
    fun runCommandSync(
        context: Context,
        command: String,
        workDir: String = "/root",
        timeoutSeconds: Int = 30
    ): CommandResult {
        if (!isProotAvailable(context)) {
            return CommandResult(-1, "", "PRoot binary unavailable on this device.")
        }
        if (!isInstalled(context)) {
            return CommandResult(-1, "", "Alpine Linux is not installed yet. Open Linux Terminal to install it first.")
        }
        val cleanCmd = command.trim()
        if (cleanCmd.isEmpty()) {
            return CommandResult(0, "")
        }

        return runCatching {
            val (argv, envArr) = buildProotLaunchSpec(context, workDir, cleanCmd)
            val pb = ProcessBuilder(*argv)
            pb.redirectErrorStream(true)
            val env = pb.environment()
            env.clear()
            for (entry in envArr) {
                val idx = entry.indexOf('=')
                if (idx > 0) env[entry.substring(0, idx)] = entry.substring(idx + 1)
            }
            val proc = pb.start()
            val outBuf = StringBuilder()
            val readerThread = Thread {
                runCatching {
                    proc.inputStream.bufferedReader().use { r ->
                        val cbuf = CharArray(2048)
                        while (true) {
                            val n = r.read(cbuf)
                            if (n <= 0) break
                            if (outBuf.length < 32_768) {
                                outBuf.append(cbuf, 0, n)
                            }
                        }
                    }
                }
            }
            readerThread.start()
            val finished = proc.waitFor(timeoutSeconds.coerceIn(2, 180).toLong(), TimeUnit.SECONDS)
            if (!finished) {
                proc.destroyForcibly()
                readerThread.join(500)
                return@runCatching CommandResult(
                    124,
                    outBuf.toString().trim(),
                    "Command timed out after ${timeoutSeconds}s"
                )
            }
            readerThread.join(1000)
            CommandResult(proc.exitValue(), outBuf.toString().trim())
        }.getOrElse { err ->
            CommandResult(-1, "", err.message ?: "Failed to execute Linux command")
        }
    }

    // --- Tar Helpers ---

    private fun readFully(input: InputStream, buf: ByteArray, len: Int): Int {
        var total = 0
        while (total < len) {
            val n = input.read(buf, total, len - total)
            if (n < 0) break
            total += n
        }
        return total
    }

    private fun isZeroBlock(block: ByteArray): Boolean = block.all { it == 0.toByte() }

    private fun parseOctal(buf: ByteArray, offset: Int, length: Int): Long {
        var result = 0L
        val end = offset + length
        var i = offset
        while (i < end && (buf[i] == 0.toByte() || buf[i] == ' '.code.toByte())) i++
        while (i < end && buf[i] in '0'.code.toByte()..'7'.code.toByte()) {
            result = (result shl 3) + (buf[i] - '0'.code.toByte())
            i++
        }
        return result
    }

    private fun parseString(buf: ByteArray, offset: Int, length: Int): String {
        var end = offset
        val max = offset + length
        while (end < max && buf[end] != 0.toByte()) end++
        return String(buf, offset, end - offset, Charsets.UTF_8)
    }

    private fun parsePaxHeaders(text: String): Map<String, String> {
        val map = mutableMapOf<String, String>()
        for (line in text.split("\n")) {
            val sp = line.indexOf(' ')
            if (sp <= 0) continue
            val kv = line.substring(sp + 1)
            val eq = kv.indexOf('=')
            if (eq > 0) {
                map[kv.substring(0, eq)] = kv.substring(eq + 1)
            }
        }
        return map
    }

    private fun readEntryBytes(input: InputStream, size: Long): ByteArray {
        val intSize = size.coerceAtMost(65_536L).toInt()
        val data = ByteArray(intSize)
        readFully(input, data, intSize)
        val pad = ((512L - (size % 512L)) % 512L)
        skipExact(input, (size - intSize) + pad)
        return data
    }

    private fun skipEntryBytes(input: InputStream, size: Long) {
        if (size <= 0L) return
        val pad = ((512L - (size % 512L)) % 512L)
        skipExact(input, size + pad)
    }

    private fun copyEntryToFile(input: InputStream, outFile: File, size: Long) {
        val buf = ByteArray(8192)
        var remaining = size
        FileOutputStream(outFile).use { fos ->
            while (remaining > 0L) {
                val toRead = minOf(buf.size.toLong(), remaining).toInt()
                val n = input.read(buf, 0, toRead)
                if (n <= 0) break
                fos.write(buf, 0, n)
                remaining -= n
            }
        }
        val pad = ((512L - (size % 512L)) % 512L)
        skipExact(input, pad)
    }

    private fun skipExact(input: InputStream, bytes: Long) {
        var rem = bytes
        val sink = ByteArray(2048)
        while (rem > 0L) {
            val n = input.read(sink, 0, minOf(sink.size.toLong(), rem).toInt())
            if (n <= 0) break
            rem -= n
        }
    }

    private fun applyMode(file: File, mode: Int, isDir: Boolean) {
        val safeMode = if (isDir) {
            (mode and 0b111_111_111) or 0b111_000_000
        } else {
            (mode and 0b111_111_111) or 0b110_000_000
        }
        runCatching { Os.chmod(file.absolutePath, safeMode) }
    }

    private fun computeDirSize(dir: File): Long {
        if (!dir.exists()) return 0L
        var total = 0L
        val stack = ArrayDeque<File>()
        stack.add(dir)
        while (stack.isNotEmpty()) {
            val cur = stack.removeLast()
            val isSymlink = runCatching {
                val st = Os.lstat(cur.absolutePath)
                (st.st_mode and 0xF000) == 0xA000
            }.getOrDefault(false)
            if (isSymlink) continue
            if (cur.isDirectory) {
                cur.listFiles()?.forEach { stack.add(it) }
            } else {
                total += cur.length()
            }
        }
        return total
    }

    private fun deleteRecursivelySafe(file: File) {
        val isSymlink = runCatching {
            val st = Os.lstat(file.absolutePath)
            (st.st_mode and 0xF000) == 0xA000
        }.getOrDefault(false)
        if (!isSymlink && file.isDirectory) {
            file.listFiles()?.forEach { deleteRecursivelySafe(it) }
        }
        runCatching { Os.remove(file.absolutePath) }.onFailure { runCatching { file.delete() } }
    }
}
