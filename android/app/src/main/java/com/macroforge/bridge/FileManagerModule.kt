package com.macroforge.bridge

import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Environment
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.macroforge.MainActivity
import com.macroforge.MediaViewerActivity
import com.macroforge.R
import com.macroforge.ShortcutActivity
import com.macroforge.files.DocumentParserHelper
import com.macroforge.files.FileArchiveHelper
import com.macroforge.system.PermissionHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class FileManagerModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var listenerCount = 0

    private val folderOpenListener: (String) -> Unit = { folderPath ->
        if (listenerCount > 0 && reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MacroForgeOpenFolder", folderPath)
        }
    }

    override fun getName(): String = "FileManagerModule"

    override fun initialize() {
        super.initialize()
        MainActivity.addFolderOpenListener(folderOpenListener)
    }

    override fun invalidate() {
        MainActivity.removeFolderOpenListener(folderOpenListener)
        ioScope.cancel()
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

    @ReactMethod
    fun consumePendingOpenFolder(promise: Promise) {
        promise.resolve(MainActivity.consumePendingFolderPath() ?: "")
    }

    @ReactMethod
    fun hasAllFilesAccess(promise: Promise) {
        promise.resolve(PermissionHelper.hasAllFilesAccess(reactContext))
    }

    @ReactMethod
    fun requestAllFilesAccess(promise: Promise) {
        promise.resolve(PermissionHelper.openPermissionSettings(reactContext, "allFiles"))
    }

    @ReactMethod
    fun getQuickRoots(promise: Promise) {
        try {
            val ext = Environment.getExternalStorageDirectory()
            val roots = listOf(
                Triple("Internal Storage", ext.absolutePath, "storage"),
                Triple("Downloads", File(ext, "Download").absolutePath, "folder"),
                Triple("Documents", File(ext, "Documents").absolutePath, "folder"),
                Triple("DCIM / Camera", File(ext, "DCIM").absolutePath, "folder"),
                Triple("Pictures", File(ext, "Pictures").absolutePath, "folder"),
                Triple("Music", File(ext, "Music").absolutePath, "folder"),
                Triple("Movies", File(ext, "Movies").absolutePath, "folder"),
                Triple("System Root (/)", "/", "system"),
                Triple("System (/system)", "/system", "system"),
                Triple("Config (/etc)", "/etc", "system"),
                Triple("Kernel (/proc)", "/proc", "system")
            )
            val arr = JSONArray()
            for ((label, path, kind) in roots) {
                val f = File(path)
                if (f.exists()) {
                    arr.put(JSONObject().apply {
                        put("label", label)
                        put("path", path)
                        put("kind", kind)
                    })
                }
            }
            promise.resolve(arr.toString())
        } catch (e: Exception) {
            promise.reject("ROOTS_ERR", e)
        }
    }

    @ReactMethod
    fun listDirectory(
        dirPath: String,
        showHidden: Boolean,
        sortBy: String,
        sortAsc: Boolean,
        promise: Promise
    ) {
        ioScope.launch {
            try {
                val dir = File(dirPath)
                if (!dir.exists() || !dir.isDirectory) {
                    promise.reject("NOT_DIR", "Directory not accessible: $dirPath")
                    return@launch
                }
                val rawFiles = dir.listFiles()
                if (rawFiles == null) {
                    promise.reject("ACCESS_DENIED", "Android restricts reading this folder without root")
                    return@launch
                }

                val filtered = rawFiles.filter { f -> showHidden || !f.name.startsWith(".") }

                val comparator = Comparator<File> { a, b ->
                    // Folders always first
                    if (a.isDirectory != b.isDirectory) {
                        return@Comparator if (a.isDirectory) -1 else 1
                    }
                    val cmp = when (sortBy.lowercase()) {
                        "size" -> a.length().compareTo(b.length())
                        "date" -> a.lastModified().compareTo(b.lastModified())
                        "type" -> a.extension.lowercase().compareTo(b.extension.lowercase())
                        else -> a.name.lowercase().compareTo(b.name.lowercase())
                    }
                    if (sortAsc) cmp else -cmp
                }

                val sorted = filtered.sortedWith(comparator)
                val arr = JSONArray()
                for (f in sorted) {
                    val isDir = f.isDirectory
                    val ext = if (isDir) "" else f.extension.lowercase()
                    val mime = if (isDir) "inode/directory"
                    else MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
                    val childCount = if (isDir) runCatching { f.list()?.size ?: 0 }.getOrDefault(0) else 0
                    arr.put(JSONObject().apply {
                        put("name", f.name)
                        put("path", f.absolutePath)
                        put("isDirectory", isDir)
                        put("isHidden", f.name.startsWith("."))
                        put("size", if (isDir) 0L else f.length())
                        put("lastModified", f.lastModified())
                        put("extension", ext)
                        put("mimeType", mime)
                        put("canRead", f.canRead())
                        put("canWrite", f.canWrite())
                        put("childCount", childCount)
                    })
                }
                promise.resolve(arr.toString())
            } catch (e: Exception) {
                promise.reject("LIST_ERR", e)
            }
        }
    }

    @ReactMethod
    fun createFolder(parentPath: String, name: String, promise: Promise) {
        ioScope.launch {
            try {
                val target = File(parentPath, name.trim())
                if (target.exists()) {
                    promise.reject("EXISTS", "A file or folder with that name already exists")
                    return@launch
                }
                if (target.mkdirs()) {
                    promise.resolve(target.absolutePath)
                } else {
                    promise.reject("CREATE_ERR", "Cannot create folder here (read-only or missing All Files permission)")
                }
            } catch (e: Exception) {
                promise.reject("CREATE_ERR", e)
            }
        }
    }

    @ReactMethod
    fun createFile(parentPath: String, name: String, content: String, promise: Promise) {
        ioScope.launch {
            try {
                val target = File(parentPath, name.trim())
                if (target.exists()) {
                    promise.reject("EXISTS", "A file with that name already exists")
                    return@launch
                }
                target.writeText(content, Charsets.UTF_8)
                promise.resolve(target.absolutePath)
            } catch (e: Exception) {
                promise.reject("CREATE_FILE_ERR", e)
            }
        }
    }

    @ReactMethod
    fun renameEntry(path: String, newName: String, promise: Promise) {
        ioScope.launch {
            try {
                val src = File(path)
                val dest = File(src.parentFile, newName.trim())
                if (dest.exists()) {
                    promise.reject("EXISTS", "Target name already exists")
                    return@launch
                }
                if (src.renameTo(dest)) {
                    promise.resolve(dest.absolutePath)
                } else {
                    promise.reject("RENAME_ERR", "Failed to rename entry")
                }
            } catch (e: Exception) {
                promise.reject("RENAME_ERR", e)
            }
        }
    }

    @ReactMethod
    fun deleteEntries(paths: ReadableArray, promise: Promise) {
        ioScope.launch {
            try {
                var deleted = 0
                for (i in 0 until paths.size()) {
                    val p = paths.getString(i) ?: continue
                    val f = File(p)
                    if (f.exists() && f.deleteRecursively()) deleted++
                }
                promise.resolve(deleted)
            } catch (e: Exception) {
                promise.reject("DELETE_ERR", e)
            }
        }
    }

    @ReactMethod
    fun copyOrMoveEntries(paths: ReadableArray, destDirPath: String, move: Boolean, promise: Promise) {
        ioScope.launch {
            try {
                val destDir = File(destDirPath)
                if (!destDir.exists() || !destDir.isDirectory) {
                    promise.reject("DEST_ERR", "Destination folder not found")
                    return@launch
                }
                var count = 0
                for (i in 0 until paths.size()) {
                    val p = paths.getString(i) ?: continue
                    val src = File(p)
                    if (!src.exists()) continue
                    var target = File(destDir, src.name)
                    if (target.canonicalPath == src.canonicalPath) continue
                    if (target.exists()) {
                        val base = src.nameWithoutExtension
                        val ext = if (src.extension.isNotEmpty() && !src.isDirectory) ".${src.extension}" else ""
                        target = File(destDir, "${base}_copy_${System.currentTimeMillis() % 10000}$ext")
                    }
                    if (move && src.renameTo(target)) {
                        count++
                    } else {
                        if (src.isDirectory) {
                            src.copyRecursively(target, overwrite = true)
                        } else {
                            src.copyTo(target, overwrite = true)
                        }
                        if (move) src.deleteRecursively()
                        count++
                    }
                }
                promise.resolve(count)
            } catch (e: Exception) {
                promise.reject("TRANSFER_ERR", e)
            }
        }
    }

    @ReactMethod
    fun readTextFile(path: String, maxBytes: Int, promise: Promise) {
        ioScope.launch {
            try {
                val file = File(path)
                if (!file.exists() || !file.canRead()) {
                    promise.reject("READ_ERR", "Cannot read file")
                    return@launch
                }
                val limit = maxBytes.coerceIn(1024, 512 * 1024)
                val bytes = file.inputStream().use { input ->
                    val buf = ByteArray(limit)
                    val read = input.read(buf)
                    if (read <= 0) ByteArray(0) else buf.copyOf(read)
                }
                val obj = JSONObject().apply {
                    put("content", String(bytes, Charsets.UTF_8))
                    put("truncated", file.length() > limit)
                    put("size", file.length())
                }
                promise.resolve(obj.toString())
            } catch (e: Exception) {
                promise.reject("READ_ERR", e)
            }
        }
    }

    @ReactMethod
    fun writeTextFile(path: String, content: String, promise: Promise) {
        ioScope.launch {
            try {
                File(path).writeText(content, Charsets.UTF_8)
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("WRITE_ERR", e)
            }
        }
    }

    @ReactMethod
    fun parseDocument(path: String, promise: Promise) {
        ioScope.launch {
            try {
                val file = File(path)
                val result = when (file.extension.lowercase()) {
                    "csv", "tsv" -> DocumentParserHelper.parseCsv(file)
                    "docx" -> DocumentParserHelper.parseDocx(file)
                    "xlsx" -> DocumentParserHelper.parseXlsx(file)
                    else -> throw IllegalArgumentException("Unsupported document type: .${file.extension}")
                }
                promise.resolve(result.toString())
            } catch (e: Exception) {
                promise.reject("PARSE_DOC_ERR", e.message ?: "Failed to parse document", e)
            }
        }
    }

    @ReactMethod
    fun renderPdfPage(path: String, pageIndex: Int, promise: Promise) {
        ioScope.launch {
            try {
                val result = DocumentParserHelper.renderPdfPage(reactContext, File(path), pageIndex)
                promise.resolve(result.toString())
            } catch (e: Exception) {
                promise.reject("PDF_ERR", e.message ?: "Failed to render PDF", e)
            }
        }
    }

    @ReactMethod
    fun openMediaPlayer(path: String, isVideo: Boolean, promise: Promise) {
        try {
            val intent = Intent(reactContext, MediaViewerActivity::class.java).apply {
                putExtra(MediaViewerActivity.EXTRA_FILE_PATH, path)
                putExtra(MediaViewerActivity.EXTRA_IS_VIDEO, isVideo)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("MEDIA_ERR", e)
        }
    }

    @ReactMethod
    fun openWithSystem(path: String, promise: Promise) {
        try {
            val file = File(path)
            val uri = FileProvider.getUriForFile(
                reactContext,
                "${reactContext.packageName}.fileprovider",
                file
            )
            val ext = file.extension.lowercase()
            val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, mime)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val chooser = Intent.createChooser(viewIntent, "Open ${file.name} with").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(chooser)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_SYS_ERR", e.message ?: "Cannot open file externally", e)
        }
    }

    @ReactMethod
    fun zipFiles(paths: ReadableArray, outputZipPath: String, promise: Promise) {
        ioScope.launch {
            try {
                val list = mutableListOf<String>()
                for (i in 0 until paths.size()) {
                    paths.getString(i)?.let { if (it.isNotBlank()) list.add(it) }
                }
                val count = FileArchiveHelper.zipEntries(list, outputZipPath)
                promise.resolve(count)
            } catch (e: Exception) {
                promise.reject("ZIP_ERR", e.message ?: "ZIP creation failed", e)
            }
        }
    }

    @ReactMethod
    fun extractArchive(archivePath: String, destDirPath: String, promise: Promise) {
        ioScope.launch {
            try {
                val lower = archivePath.lowercase()
                val count = when {
                    lower.endsWith(".zip") || lower.endsWith(".jar") || lower.endsWith(".apk") ->
                        FileArchiveHelper.unzipArchive(archivePath, destDirPath)
                    lower.endsWith(".rar") ->
                        FileArchiveHelper.unrarArchive(archivePath, destDirPath)
                    else -> throw IllegalArgumentException("Unsupported archive format")
                }
                promise.resolve(count)
            } catch (e: Exception) {
                promise.reject("EXTRACT_ERR", e.message ?: "Extraction failed", e)
            }
        }
    }

    @ReactMethod
    fun pinFolderShortcut(folderPath: String, label: String, promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                promise.resolve(false)
                return
            }
            val sm = reactContext.getSystemService(ShortcutManager::class.java)
            if (sm == null || !sm.isRequestPinShortcutSupported) {
                promise.resolve(false)
                return
            }
            val cleanLabel = label.trim().ifEmpty { File(folderPath).name.ifEmpty { "Folder" } }
            val launchIntent = Intent(reactContext, MainActivity::class.java).apply {
                action = Intent.ACTION_VIEW
                putExtra(MainActivity.EXTRA_OPEN_FOLDER_PATH, folderPath)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val shortcutId = "folder_${folderPath.hashCode().toUInt().toString(16)}"
            val shortcut = ShortcutInfo.Builder(reactContext, shortcutId)
                .setShortLabel(cleanLabel.take(25))
                .setLongLabel(cleanLabel)
                .setIcon(Icon.createWithResource(reactContext, R.mipmap.ic_launcher))
                .setIntent(launchIntent)
                .build()
            promise.resolve(sm.requestPinShortcut(shortcut, null))
        } catch (e: Exception) {
            promise.reject("PIN_FOLDER_ERR", e)
        }
    }

    // --- Hidden / Buried Android Settings Shortcuts ---

    @ReactMethod
    fun openSettingsTarget(action: String, component: String, promise: Promise) {
        try {
            val ok = ShortcutActivity.launchSettingsTarget(reactContext, action, component)
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("OPEN_SETTINGS_ERR", e)
        }
    }

    @ReactMethod
    fun pinSettingsShortcut(
        id: String,
        label: String,
        action: String,
        component: String,
        promise: Promise
    ) {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                promise.resolve(false)
                return
            }
            val sm = reactContext.getSystemService(ShortcutManager::class.java)
            if (sm == null || !sm.isRequestPinShortcutSupported) {
                promise.resolve(false)
                return
            }
            val cleanLabel = label.trim().ifEmpty { "Settings" }
            val launchIntent = Intent(reactContext, ShortcutActivity::class.java).apply {
                this.action = Intent.ACTION_VIEW
                putExtra(ShortcutActivity.EXTRA_SETTINGS_ACTION, action)
                putExtra(ShortcutActivity.EXTRA_SETTINGS_COMPONENT, component)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val shortcut = ShortcutInfo.Builder(reactContext, "settings_$id")
                .setShortLabel(cleanLabel.take(25))
                .setLongLabel(cleanLabel)
                .setIcon(Icon.createWithResource(reactContext, R.mipmap.ic_launcher))
                .setIntent(launchIntent)
                .build()
            promise.resolve(sm.requestPinShortcut(shortcut, null))
        } catch (e: Exception) {
            promise.reject("PIN_SETTINGS_ERR", e)
        }
    }
}
