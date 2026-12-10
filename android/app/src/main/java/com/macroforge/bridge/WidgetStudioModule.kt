package com.macroforge.bridge

import android.graphics.Bitmap
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.macroforge.MainActivity
import com.macroforge.data.MacroDatabase
import com.macroforge.widgets.MacroWidgetUpdater
import com.macroforge.widgets.WidgetCanvasRenderer
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

class WidgetStudioModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var listenerCount = 0
    private val ioExecutor = Executors.newFixedThreadPool(2)
    private val previewExecutor = Executors.newSingleThreadExecutor()
    private val previewGeneration = AtomicInteger(0)

    private val widgetEditListener: (String) -> Unit = { designId ->
        if (listenerCount > 0 && reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MacroForgeEditWidget", designId)
        }
    }

    private val resetHomeListener: () -> Unit = {
        if (listenerCount > 0 && reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MacroForgeResetHome", true)
        }
    }

    override fun getName(): String = "WidgetStudioModule"

    override fun initialize() {
        super.initialize()
        MainActivity.addWidgetEditListener(widgetEditListener)
        MainActivity.addResetHomeListener(resetHomeListener)
    }

    override fun invalidate() {
        MainActivity.removeWidgetEditListener(widgetEditListener)
        MainActivity.removeResetHomeListener(resetHomeListener)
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
    fun consumePendingEditWidgetId(promise: Promise) {
        promise.resolve(MainActivity.consumePendingEditWidgetId() ?: "")
    }

    @ReactMethod
    fun consumePendingResetHome(promise: Promise) {
        promise.resolve(MainActivity.consumePendingResetToHome())
    }

    @ReactMethod
    fun getWidgetDesigns(promise: Promise) {
        ioExecutor.execute {
            try {
                val db = MacroDatabase.getInstance(reactContext)
                val arr = JSONArray().apply { db.getAllWidgetDesigns().forEach { put(it) } }
                promise.resolve(arr.toString())
            } catch (e: Exception) {
                promise.reject("GET_WIDGETS_ERR", e)
            }
        }
    }

    @ReactMethod
    fun saveWidgetDesign(designJson: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val db = MacroDatabase.getInstance(reactContext)
                val saved = db.upsertWidgetDesign(JSONObject(designJson))
                promise.resolve(saved.toString())
                runCatching { MacroWidgetUpdater.updateAllWidgets(reactContext) }
            } catch (e: Exception) {
                promise.reject("SAVE_WIDGET_ERR", e)
            }
        }
    }

    @ReactMethod
    fun deleteWidgetDesign(id: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val ok = MacroDatabase.getInstance(reactContext).deleteWidgetDesign(id)
                promise.resolve(ok)
                runCatching { MacroWidgetUpdater.updateAllWidgets(reactContext) }
            } catch (e: Exception) {
                promise.reject("DEL_WIDGET_ERR", e)
            }
        }
    }

    @ReactMethod
    fun pinWidgetDesign(designId: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val ok = MacroWidgetUpdater.requestPinWidget(reactContext, designId)
                promise.resolve(ok)
            } catch (e: Exception) {
                promise.reject("PIN_WIDGET_ERR", e)
            }
        }
    }

    @ReactMethod
    fun refreshAllWidgets(promise: Promise) {
        ioExecutor.execute {
            try {
                MacroWidgetUpdater.updateAllWidgets(reactContext)
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("REFRESH_WIDGETS_ERR", e)
            }
        }
    }

    @ReactMethod
    fun getPlacedWidgets(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(MacroWidgetUpdater.getPlacedWidgets(reactContext).toString())
            } catch (e: Exception) {
                promise.reject("PLACED_WIDGETS_ERR", e)
            }
        }
    }

    @ReactMethod
    fun assignDesignToWidget(appWidgetId: Int, designId: String, promise: Promise) {
        ioExecutor.execute {
            try {
                val ok = MacroWidgetUpdater.assignDesignToAppWidget(reactContext, appWidgetId, designId)
                promise.resolve(ok)
            } catch (e: Exception) {
                promise.reject("ASSIGN_WIDGET_ERR", e)
            }
        }
    }

    @ReactMethod
    fun removePlacedWidget(appWidgetId: Int, promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(MacroWidgetUpdater.removePlacedWidget(reactContext, appWidgetId))
            } catch (e: Exception) {
                promise.reject("REMOVE_PLACED_ERR", e)
            }
        }
    }

    @ReactMethod
    fun getLauncherPackage(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(MacroWidgetUpdater.getDefaultLauncherPackage(reactContext))
            } catch (e: Exception) {
                promise.reject("LAUNCHER_ERR", e)
            }
        }
    }

    @ReactMethod
    fun getWallpaperAccentHex(promise: Promise) {
        ioExecutor.execute {
            try {
                promise.resolve(WidgetCanvasRenderer.resolveWallpaperAccentHex(reactContext))
            } catch (e: Exception) {
                promise.reject("WALLPAPER_COLOR_ERR", e)
            }
        }
    }

    @ReactMethod
    fun renderPreviewBase64(designJson: String, promise: Promise) {
        val gen = previewGeneration.incrementAndGet()
        previewExecutor.execute {
            if (gen != previewGeneration.get()) {
                // Newer preview already queued — skip stale PNG encode immediately
                promise.resolve("")
                return@execute
            }
            var bmp: Bitmap? = null
            try {
                val obj = JSONObject(designJson)
                val kind = obj.optString("kind", "clock")
                bmp = if (kind == "control_panel") {
                    WidgetCanvasRenderer.renderCardBackground(
                        context = reactContext,
                        theme = obj.optString("theme", "crimson_grid"),
                        accentHex = obj.optString("accentColor", "#EF233C"),
                        cornerRadius = obj.optDouble("cornerRadius", 40.0).toFloat(),
                        width = 520,
                        height = 260,
                        showBackdropPattern = obj.optBoolean("showBackdropPattern", true)
                    )
                } else {
                    WidgetCanvasRenderer.renderClockOrStatusWidget(
                        context = reactContext,
                        design = obj,
                        width = 520,
                        height = 260
                    )
                }
                if (gen != previewGeneration.get()) {
                    promise.resolve("")
                    return@execute
                }
                val baos = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.PNG, 85, baos)
                val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                promise.resolve("data:image/png;base64,$b64")
            } catch (e: Exception) {
                promise.reject("PREVIEW_ERR", e)
            } finally {
                bmp?.recycle()
            }
        }
    }
}
