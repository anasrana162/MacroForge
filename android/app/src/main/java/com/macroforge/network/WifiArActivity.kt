package com.macroforge.network

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.text.TextUtils
import android.util.Size
import android.view.Gravity
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.macroforge.data.MacroDatabase
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * WiFiAR-style live camera Wi-Fi signal mapper with floating frosted glass HUD,
 * continuous autofocus Camera2 preview, 3D-anchored signal orbs, and mini floorplan radar.
 */
class WifiArActivity : Activity(), SensorEventListener {

    private lateinit var textureView: TextureView
    private lateinit var overlayView: WifiArOverlayView
    private lateinit var headerSsidText: TextView
    private lateinit var headerMetaText: TextView
    private lateinit var autoBtn: TextView
    private lateinit var permissionBanner: TextView

    private lateinit var sensorManager: SensorManager
    private var rotSensor: Sensor? = null
    private var accelSensor: Sensor? = null

    private var cameraThread: HandlerThread? = null
    private var cameraHandler: Handler? = null
    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var previewSize: Size = Size(1280, 720)

    private val mainHandler = Handler(Looper.getMainLooper())
    private val rotMatrix = FloatArray(9)
    private val remappedMatrix = FloatArray(9)
    private val orientation = FloatArray(3)

    private var autoDropEnabled = true
    private var nextPinId = 1
    private var lastStepMs = 0L
    private var lastAutoDropMs = 0L
    private var lastDropX = 0f
    private var lastDropZ = 0f
    private var lastDropAz = 0f
    private var lastDropRssi = -999
    private var isResumed = false

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (!isResumed) return
            val info = NetworkInfoHelper.getWifiTelemetry(applicationContext)
            val connected = info.optBoolean("connected", false)
            val rssi = info.optInt("rssi", -100)
            val pct = info.optInt("signalPercent", 0)
            val quality = info.optString("quality", "Offline")
            val rawSsid = info.optString("ssid", "Wi-Fi")
            val ssid = if (rawSsid.startsWith("Connected Wi-Fi")) "Wi-Fi Connected" else rawSsid
            val std = info.optString("wifiStandard", "Wi-Fi")
            val band = info.optString("band", "--")
            val ch = info.optInt("channel", 0)
            val speed = info.optInt("linkSpeedMbps", 0)

            overlayView.connected = connected
            overlayView.currentRssi = rssi
            overlayView.currentPercent = pct
            overlayView.currentQuality = quality
            overlayView.currentSpeedMbps = speed

            headerSsidText.text = ssid
            headerMetaText.text = if (connected) {
                "$std • $band Ch $ch • $speed Mbps"
            } else {
                "Connect to Wi-Fi to map live signal"
            }

            if (connected && autoDropEnabled) {
                val now = System.currentTimeMillis()
                val dx = overlayView.userX - lastDropX
                val dz = overlayView.userZ - lastDropZ
                val movedDist = sqrt(dx * dx + dz * dz)
                val azDelta = abs(overlayView.azimuthRad - lastDropAz)
                val rssiDelta = abs(rssi - lastDropRssi)
                if (
                    (overlayView.pins.isEmpty() && now - lastAutoDropMs > 900) ||
                    (now - lastAutoDropMs > 1800 && (movedDist >= 0.65f || azDelta >= 0.42f || rssiDelta >= 4))
                ) {
                    dropPinAtCurrentView()
                }
            }

            overlayView.invalidate()
            mainHandler.postDelayed(this, 450)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        rotSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION)

        setContentView(buildUi())

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
        }
    }

    private fun buildUi(): View {
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#050506"))
        }

        textureView = TextureView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
                    openCameraIfPermitted()
                }
                override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
                    configureTransform(width, height)
                }
                override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean = true
                override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit
            }
        }
        root.addView(textureView)

        overlayView = WifiArOverlayView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            safeTopPx = dp(112).toFloat()
            safeBottomPx = dp(116).toFloat()
        }
        root.addView(overlayView)

        // Floating Frosted Top Capsule HUD
        val topCapsule = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(10), dp(10), dp(10))
            background = makeGlassBg(dp(18), Color.argb(195, 12, 12, 17), Color.argb(55, 255, 255, 255))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
            ).apply {
                topMargin = dp(42)
                marginStart = dp(14)
                marginEnd = dp(14)
            }
        }

        val closeBtn = makePillButton("←", Color.argb(210, 28, 28, 36), Color.WHITE, padH = 13) {
            finish()
        }
        topCapsule.addView(closeBtn)

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(10), 0, dp(8), 0)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        headerSsidText = TextView(this).apply {
            text = "Wi-Fi AR Scanner"
            setTextColor(Color.WHITE)
            textSize = 14f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        headerMetaText = TextView(this).apply {
            text = "Walk slowly to map signal strength"
            setTextColor(Color.parseColor("#B4B4BE"))
            textSize = 11f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        titleCol.addView(headerSsidText)
        titleCol.addView(headerMetaText)
        topCapsule.addView(titleCol)

        autoBtn = makePillButton("AUTO ON", Color.parseColor("#EF233C"), Color.WHITE, padH = 12) {
            autoDropEnabled = !autoDropEnabled
            updateAutoButtonVisual()
        }
        topCapsule.addView(autoBtn)
        root.addView(topCapsule)

        permissionBanner = TextView(this).apply {
            text = "Camera permission needed for AR view — tap to grant"
            setTextColor(Color.WHITE)
            textSize = 13f
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = makeGlassBg(dp(14), Color.argb(225, 239, 35, 60), Color.argb(90, 255, 255, 255))
            visibility = View.GONE
            setOnClickListener {
                ActivityCompat.requestPermissions(this@WifiArActivity, arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
            }
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            ).apply {
                marginStart = dp(24)
                marginEnd = dp(24)
            }
        }
        root.addView(permissionBanner)

        // Floating Frosted Bottom Action Dock
        val bottomDock = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(dp(10), dp(10), dp(10), dp(10))
            background = makeGlassBg(dp(20), Color.argb(205, 12, 12, 17), Color.argb(55, 255, 255, 255))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM
            ).apply {
                bottomMargin = dp(28)
                marginStart = dp(14)
                marginEnd = dp(14)
            }
        }

        val clearBtn = makePillButton("Clear", Color.argb(215, 28, 28, 36), Color.parseColor("#D4D4DC"), padH = 15) {
            overlayView.pins.clear()
            overlayView.userX = 0f
            overlayView.userZ = 0f
            lastDropX = 0f
            lastDropZ = 0f
            lastDropRssi = -999
            overlayView.invalidate()
        }
        val dropBtn = makePillButton("+ Drop Pin", Color.parseColor("#EF233C"), Color.WHITE, padH = 16) {
            dropPinAtCurrentView()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginStart = dp(8)
                marginEnd = dp(8)
            }
            gravity = Gravity.CENTER
        }
        val saveBtn = makePillButton("Save Best", Color.parseColor("#22C55E"), Color.parseColor("#09090B"), padH = 15) {
            saveBestAndCurrentToRoomMapper()
        }

        bottomDock.addView(clearBtn)
        bottomDock.addView(dropBtn)
        bottomDock.addView(saveBtn)
        root.addView(bottomDock)

        return root
    }

    private fun makeGlassBg(radiusPx: Int, fillColor: Int, strokeColor: Int): GradientDrawable {
        return GradientDrawable().apply {
            setColor(fillColor)
            setStroke(dp(1), strokeColor)
            cornerRadius = radiusPx.toFloat()
        }
    }

    private fun updateAutoButtonVisual() {
        autoBtn.text = if (autoDropEnabled) "AUTO ON" else "AUTO OFF"
        autoBtn.background = GradientDrawable().apply {
            setColor(if (autoDropEnabled) Color.parseColor("#EF233C") else Color.argb(210, 32, 32, 40))
            cornerRadius = dp(99).toFloat()
        }
    }

    private fun makePillButton(
        label: String,
        bgColor: Int,
        textColor: Int,
        padH: Int = 14,
        onClick: () -> Unit
    ): TextView {
        return TextView(this).apply {
            text = label
            setTextColor(textColor)
            textSize = 12f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            setPadding(dp(padH), dp(10), dp(padH), dp(10))
            background = GradientDrawable().apply {
                setColor(bgColor)
                cornerRadius = dp(99).toFloat()
            }
            setOnClickListener { onClick() }
        }
    }

    private fun dropPinAtCurrentView() {
        if (!overlayView.connected) {
            Toast.makeText(this, "Connect to Wi-Fi first", Toast.LENGTH_SHORT).show()
            return
        }
        val distAhead = 2.0f
        val az = overlayView.azimuthRad
        val pi = overlayView.pitchRad.coerceIn(-0.45f, 0.45f)
        val px = overlayView.userX + distAhead * sin(az) * cos(pi)
        val py = overlayView.userY + distAhead * sin(pi)
        val pz = overlayView.userZ + distAhead * cos(az) * cos(pi)

        overlayView.pins.add(
            ArSignalPin(
                id = nextPinId++,
                x = px,
                y = py,
                z = pz,
                rssi = overlayView.currentRssi,
                percent = overlayView.currentPercent,
                speedMbps = overlayView.currentSpeedMbps,
                timestamp = System.currentTimeMillis()
            )
        )
        if (overlayView.pins.size > 40) {
            overlayView.pins.removeAt(0)
        }
        lastAutoDropMs = System.currentTimeMillis()
        lastDropX = overlayView.userX
        lastDropZ = overlayView.userZ
        lastDropAz = az
        lastDropRssi = overlayView.currentRssi
        overlayView.invalidate()
    }

    private fun saveBestAndCurrentToRoomMapper() {
        if (!overlayView.connected) return
        val best = overlayView.pins.maxByOrNull { it.rssi }
        val rssi = best?.rssi ?: overlayView.currentRssi
        val pct = best?.percent ?: overlayView.currentPercent
        val label = if (best != null) "AR Best Spot (${overlayView.pins.size} pins)" else "AR Spot"

        runCatching {
            val db = MacroDatabase.getInstance(applicationContext)
            val arr = runCatching { JSONArray(db.getSetting("network_room_readings", "[]")) }.getOrElse { JSONArray() }
            val info = NetworkInfoHelper.getWifiTelemetry(applicationContext)
            val item = JSONObject().apply {
                put("id", "ar_${System.currentTimeMillis().toString(36)}")
                put("room", label)
                put("rssi", rssi)
                put("signalPercent", pct)
                put("band", info.optString("band", "--"))
                put("channel", info.optInt("channel", 0))
                put("ssid", info.optString("ssid", "Wi-Fi"))
                put("linkSpeedMbps", best?.speedMbps ?: overlayView.currentSpeedMbps)
                put("timestamp", System.currentTimeMillis())
            }
            val updated = JSONArray().apply {
                put(item)
                for (i in 0 until arr.length().coerceAtMost(29)) put(arr.get(i))
            }
            db.setSetting("network_room_readings", updated.toString())
            Toast.makeText(this, "Saved $label: $rssi dBm ($pct%)", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onResume() {
        super.onResume()
        isResumed = true
        startCameraThread()
        rotSensor?.let { sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME) }
        accelSensor?.let { sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME) }
        if (textureView.isAvailable) {
            openCameraIfPermitted()
        }
        mainHandler.post(pollRunnable)
    }

    override fun onPause() {
        isResumed = false
        mainHandler.removeCallbacks(pollRunnable)
        sensorManager.unregisterListener(this)
        closeCamera()
        stopCameraThread()
        super.onPause()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_CAMERA) {
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
                permissionBanner.visibility = View.GONE
                openCameraIfPermitted()
            } else {
                permissionBanner.visibility = View.VISIBLE
            }
        }
    }

    override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
            Sensor.TYPE_ROTATION_VECTOR -> {
                SensorManager.getRotationMatrixFromVector(rotMatrix, event.values)
                SensorManager.remapCoordinateSystem(
                    rotMatrix,
                    SensorManager.AXIS_X,
                    SensorManager.AXIS_Z,
                    remappedMatrix
                )
                SensorManager.getOrientation(remappedMatrix, orientation)
                overlayView.azimuthRad = orientation[0]
                overlayView.pitchRad = -orientation[1]
                overlayView.rollRad = orientation[2]
                overlayView.invalidate()
            }
            Sensor.TYPE_LINEAR_ACCELERATION -> {
                val mag = sqrt(
                    event.values[0] * event.values[0] +
                        event.values[1] * event.values[1] +
                        event.values[2] * event.values[2]
                )
                val now = System.currentTimeMillis()
                if (mag > 2.35f && now - lastStepMs > 460L) {
                    lastStepMs = now
                    val stepMeters = 0.68f
                    overlayView.userX += stepMeters * sin(overlayView.azimuthRad)
                    overlayView.userZ += stepMeters * cos(overlayView.azimuthRad)
                }
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    @SuppressLint("MissingPermission")
    private fun openCameraIfPermitted() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            permissionBanner.visibility = View.VISIBLE
            return
        }
        permissionBanner.visibility = View.GONE
        if (!textureView.isAvailable || cameraDevice != null) return

        val mgr = getSystemService(Context.CAMERA_SERVICE) as CameraManager
        runCatching {
            val backId = mgr.cameraIdList.firstOrNull { id ->
                mgr.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) ==
                    CameraCharacteristics.LENS_FACING_BACK
            } ?: mgr.cameraIdList.firstOrNull() ?: return

            val map = mgr.getCameraCharacteristics(backId)
                .get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            val sizes = map?.getOutputSizes(SurfaceTexture::class.java) ?: emptyArray()
            previewSize = sizes
                .filter { it.width <= 1920 && it.height <= 1080 }
                .maxByOrNull { it.width * it.height }
                ?: Size(1280, 720)

            configureTransform(textureView.width, textureView.height)

            mgr.openCamera(backId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    cameraDevice = camera
                    startPreviewSession(camera)
                }
                override fun onDisconnected(camera: CameraDevice) {
                    camera.close()
                    cameraDevice = null
                }
                override fun onError(camera: CameraDevice, error: Int) {
                    camera.close()
                    cameraDevice = null
                }
            }, cameraHandler)
        }
    }

    private fun startPreviewSession(camera: CameraDevice) {
        val st = textureView.surfaceTexture ?: return
        st.setDefaultBufferSize(previewSize.width, previewSize.height)
        val surface = Surface(st)
        runCatching {
            val req = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                addTarget(surface)
                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
                set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON)
            }
            @Suppress("DEPRECATION")
            camera.createCaptureSession(listOf(surface), object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(session: CameraCaptureSession) {
                    if (cameraDevice == null) return
                    captureSession = session
                    runCatching { session.setRepeatingRequest(req.build(), null, cameraHandler) }
                }
                override fun onConfigureFailed(session: CameraCaptureSession) = Unit
            }, cameraHandler)
        }
    }

    private fun configureTransform(viewW: Int, viewH: Int) {
        if (viewW <= 0 || viewH <= 0) return
        val matrix = Matrix()
        val bufW = previewSize.height.toFloat()
        val bufH = previewSize.width.toFloat()
        val scale = maxOf(viewW / bufW, viewH / bufH)
        val cx = viewW / 2f
        val cy = viewH / 2f
        matrix.setScale((bufW * scale) / viewW, (bufH * scale) / viewH, cx, cy)
        mainHandler.post { textureView.setTransform(matrix) }
    }

    private fun closeCamera() {
        runCatching { captureSession?.close() }
        captureSession = null
        runCatching { cameraDevice?.close() }
        cameraDevice = null
    }

    private fun startCameraThread() {
        if (cameraThread != null) return
        cameraThread = HandlerThread("WifiArCamera").also {
            it.start()
            cameraHandler = Handler(it.looper)
        }
    }

    private fun stopCameraThread() {
        cameraThread?.quitSafely()
        runCatching { cameraThread?.join(500) }
        cameraThread = null
        cameraHandler = null
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    companion object {
        private const val REQ_CAMERA = 4077
    }
}
