package com.macroforge.bridge

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.macroforge.linux.AlpineLinuxManager
import com.macroforge.linux.LinuxSessionManager
import org.json.JSONObject
import java.util.concurrent.Executors

class LinuxTerminalModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    private val ioExecutor = Executors.newCachedThreadPool()

    override fun getName(): String = "LinuxTerminalModule"

    override fun initialize() {
        super.initialize()
        LinuxSessionManager.onOutput = { chunk ->
            emitEvent("LinuxTerminalOutput", Arguments.createMap().apply {
                putString("data", chunk)
            })
        }
        LinuxSessionManager.onExit = { code ->
            emitEvent("LinuxTerminalExit", Arguments.createMap().apply {
                putInt("exitCode", code)
            })
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for NativeEventEmitter
    }

    @ReactMethod
    fun getStatus(promise: Promise) {
        ioExecutor.execute {
            runCatching {
                AlpineLinuxManager.getStatusJson(reactContext.applicationContext).toString()
            }.onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("LINUX_STATUS_ERR", it) }
        }
    }

    @ReactMethod
    fun installAlpine(promise: Promise) {
        ioExecutor.execute {
            val ok = AlpineLinuxManager.installAlpine(reactContext.applicationContext) { p ->
                emitEvent("LinuxInstallProgress", Arguments.createMap().apply {
                    putString("stage", p.stage)
                    putInt("progress", p.progress)
                    putString("detail", p.detail)
                    putDouble("bytesDownloaded", p.bytesDownloaded.toDouble())
                    putDouble("totalBytes", p.totalBytes.toDouble())
                })
            }
            promise.resolve(ok)
        }
    }

    @ReactMethod
    fun cancelInstall(promise: Promise) {
        AlpineLinuxManager.cancelInstall()
        promise.resolve(true)
    }

    @ReactMethod
    fun uninstallAlpine(promise: Promise) {
        ioExecutor.execute {
            val ok = AlpineLinuxManager.uninstallAlpine(reactContext.applicationContext)
            promise.resolve(ok)
        }
    }

    @ReactMethod
    fun startSession(workDir: String, rows: Int, cols: Int, promise: Promise) {
        ioExecutor.execute {
            val ok = LinuxSessionManager.startSession(
                reactContext.applicationContext,
                workDir = workDir.ifBlank { "/root" },
                rows = rows,
                cols = cols
            )
            promise.resolve(ok)
        }
    }

    @ReactMethod
    fun writeInput(text: String, promise: Promise) {
        ioExecutor.execute {
            promise.resolve(LinuxSessionManager.writeInput(text))
        }
    }

    @ReactMethod
    fun sendControlKey(key: String, promise: Promise) {
        ioExecutor.execute {
            val seq = when (key.lowercase()) {
                "c", "ctrl_c" -> "\u0003"
                "d", "ctrl_d" -> "\u0004"
                "z", "ctrl_z" -> "\u001A"
                "l", "ctrl_l" -> "\u000C"
                "tab" -> "\t"
                "esc" -> "\u001B"
                "up" -> "\u001B[A"
                "down" -> "\u001B[B"
                "right" -> "\u001B[C"
                "left" -> "\u001B[D"
                "enter" -> "\r"
                else -> key
            }
            promise.resolve(LinuxSessionManager.writeInput(seq))
        }
    }

    @ReactMethod
    fun resizeSession(rows: Int, cols: Int, promise: Promise) {
        LinuxSessionManager.resize(rows, cols)
        promise.resolve(true)
    }

    @ReactMethod
    fun stopSession(promise: Promise) {
        ioExecutor.execute {
            LinuxSessionManager.stopSession()
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun getBufferedOutput(promise: Promise) {
        promise.resolve(LinuxSessionManager.getBufferedOutput())
    }

    @ReactMethod
    fun clearBuffer(promise: Promise) {
        LinuxSessionManager.clearBuffer()
        promise.resolve(true)
    }

    @ReactMethod
    fun runOneShotCommand(command: String, workDir: String, timeoutSeconds: Int, promise: Promise) {
        ioExecutor.execute {
            val res = AlpineLinuxManager.runCommandSync(
                reactContext.applicationContext,
                command = command,
                workDir = workDir.ifBlank { "/root" },
                timeoutSeconds = timeoutSeconds
            )
            val json = JSONObject().apply {
                put("exitCode", res.exitCode)
                put("output", res.output)
                put("error", res.error)
            }
            promise.resolve(json.toString())
        }
    }

    private fun emitEvent(eventName: String, params: com.facebook.react.bridge.WritableMap) {
        runCatching {
            if (reactContext.hasActiveReactInstance()) {
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit(eventName, params)
            }
        }
    }
}
