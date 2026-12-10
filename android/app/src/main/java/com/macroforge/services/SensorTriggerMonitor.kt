package com.macroforge.services

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Dynamically registers Accelerometer and Proximity sensors ONLY when an enabled macro
 * actively listens for shake, flip, or proximity triggers — zero battery drain otherwise.
 */
class SensorTriggerMonitor(private val context: Context) : SensorEventListener {

    private val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private var accelActive = false
    private var proxActive = false

    private var lastShakeAt = 0L
    private var lastChopAt = 0L
    private var lastFaceDown: Boolean? = null
    private var lastProxNear: Boolean? = null

    // Gravity low-pass filter
    private var gravityInitialized = false
    private var gravX = 0f
    private var gravY = 0f
    private var gravZ = 0f

    // Multi-oscillation Any-Shake state (rejects single back taps / desk drops)
    private var shakeCount = 0
    private var shakeFirstPeakAt = 0L
    private var shakeLastPeakAt = 0L
    private var lastPeakX = 0f
    private var lastPeakY = 0f
    private var lastPeakZ = 0f
    private var shakeMaxLinearG = 0.0

    // Motorola Chop-Chop state (2 sharp lateral chops: + -> - -> + -> -, rejects Z-axis back taps)
    private var chopPhases = 0
    private var chopFirstAt = 0L
    private var chopLastPhaseAt = 0L
    private var chopAxis = 0 // 0 = X (classic karate chop), 1 = Y (vertical chop)
    private var chopLastSign = 0
    private var chopMaxLinearG = 0.0

    fun syncWithMacros() {
        val db = MacroDatabase.getInstance(context)
        val enabled = if (db.isEngineEnabled()) db.getEnabledMacros() else emptyList()
        val triggers = enabled.flatMap { it.triggers }.filter { it.enabled }

        val needShake = triggers.any { it.type == "trigger.shake_device" }
        val needAccel = needShake || triggers.any { it.type == "trigger.flip_device" }
        val needProx = triggers.any { it.type == "trigger.proximity" }

        if (needAccel && !accelActive) {
            sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let { sensor ->
                val delay = if (needShake) SensorManager.SENSOR_DELAY_GAME else SensorManager.SENSOR_DELAY_UI
                sensorManager.registerListener(this, sensor, delay)
                accelActive = true
            }
        } else if (!needAccel && accelActive) {
            sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let {
                sensorManager.unregisterListener(this, it)
            }
            accelActive = false
            lastFaceDown = null
            resetShakeState()
        }

        if (needProx && !proxActive) {
            sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY)?.let { sensor ->
                sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
                proxActive = true
            }
        } else if (!needProx && proxActive) {
            sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY)?.let {
                sensorManager.unregisterListener(this, it)
            }
            proxActive = false
            lastProxNear = null
        }
    }

    fun stopAll() {
        if (accelActive || proxActive) {
            sensorManager.unregisterListener(this)
            accelActive = false
            proxActive = false
            lastFaceDown = null
            lastProxNear = null
            resetShakeState()
        }
    }

    private fun resetShakeState() {
        gravityInitialized = false
        shakeCount = 0
        shakeFirstPeakAt = 0L
        shakeLastPeakAt = 0L
        shakeMaxLinearG = 0.0
        chopPhases = 0
        chopFirstAt = 0L
        chopLastPhaseAt = 0L
        chopLastSign = 0
        chopMaxLinearG = 0.0
    }

    override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
            Sensor.TYPE_ACCELEROMETER -> handleAccelerometer(event.values)
            Sensor.TYPE_PROXIMITY -> handleProximity(event)
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun handleAccelerometer(values: FloatArray) {
        val x = values[0]
        val y = values[1]
        val z = values[2]

        // 1. Multi-oscillation shake detection (high-pass linear acceleration + direction reversal)
        // Rejects single sharp taps on the back of the phone or setting it down on a table.
        if (!gravityInitialized) {
            gravX = x
            gravY = y
            gravZ = z
            gravityInitialized = true
        } else {
            val alpha = 0.80f
            gravX = alpha * gravX + (1f - alpha) * x
            gravY = alpha * gravY + (1f - alpha) * y
            gravZ = alpha * gravZ + (1f - alpha) * z
        }
        val linX = x - gravX
        val linY = y - gravY
        val linZ = z - gravZ
        val linearG = sqrt((linX * linX + linY * linY + linZ * linZ).toDouble()) / SensorManager.GRAVITY_EARTH
        val now = System.currentTimeMillis()

        // 1A. Motorola-style Chop-Chop detection (2 crisp chops along X or Y axis, rejecting Z back-taps)
        val absX = abs(linX)
        val absY = abs(linY)
        val absZ = abs(linZ)
        val lateralG = sqrt((linX * linX + linY * linY).toDouble()) / SensorManager.GRAVITY_EARTH
        val isLateralDominant = lateralG * SensorManager.GRAVITY_EARTH > absZ * 1.15f

        if (chopPhases > 0 && now - chopFirstAt > 900L) {
            chopPhases = 0
            chopLastSign = 0
            chopMaxLinearG = 0.0
        }

        if (isLateralDominant && now - lastChopAt > 1400L) {
            if (chopPhases == 0) {
                val domVal = if (absX >= absY) linX else linY
                val domG = abs(domVal).toDouble() / SensorManager.GRAVITY_EARTH
                if (domG >= 1.25) {
                    chopAxis = if (absX >= absY) 0 else 1
                    chopLastSign = if (domVal >= 0f) 1 else -1
                    chopPhases = 1
                    chopFirstAt = now
                    chopLastPhaseAt = now
                    chopMaxLinearG = domG
                }
            } else if (now - chopLastPhaseAt >= 65L) {
                val axisVal = if (chopAxis == 0) linX else linY
                val axisG = abs(axisVal).toDouble() / SensorManager.GRAVITY_EARTH
                val sign = if (axisVal >= 0f) 1 else -1
                if (axisG >= 1.25 && sign != chopLastSign) {
                    chopPhases++
                    chopLastSign = sign
                    chopLastPhaseAt = now
                    if (axisG > chopMaxLinearG) chopMaxLinearG = axisG

                    // 4 alternating half-cycles (+ -> - -> + -> -) = 2 complete Motorola chops
                    if (chopPhases >= 4) {
                        val chopStrength = chopMaxLinearG
                        lastChopAt = now
                        lastShakeAt = now // prevent double-fire if user also has an Any-Shake macro
                        chopPhases = 0
                        chopLastSign = 0
                        chopMaxLinearG = 0.0
                        MacroEngine.dispatchTrigger(context, "trigger.shake_device") { node ->
                            val style = node.getString("style", "chop_chop").lowercase()
                            if (style != "chop_chop") return@dispatchTrigger false
                            val threshold = when (node.getString("sensitivity", "medium").lowercase()) {
                                "high" -> 1.25
                                "low" -> 2.15
                                else -> 1.65
                            }
                            chopStrength >= threshold
                        }
                    }
                }
            }
        }

        // 1B. Multi-oscillation Any-Shake detection (high-pass linear acceleration + direction reversal)
        if (shakeCount > 0 && now - shakeFirstPeakAt > 750L) {
            shakeCount = 0
            shakeMaxLinearG = 0.0
        }

        if (linearG >= 1.15 && now - lastShakeAt > 1500L) {
            if (shakeCount == 0) {
                shakeCount = 1
                shakeFirstPeakAt = now
                shakeLastPeakAt = now
                lastPeakX = linX
                lastPeakY = linY
                lastPeakZ = linZ
                shakeMaxLinearG = linearG
            } else if (now - shakeLastPeakAt >= 85L) {
                val dot = linX * lastPeakX + linY * lastPeakY + linZ * lastPeakZ
                if (dot < 0f) {
                    shakeCount++
                    shakeLastPeakAt = now
                    lastPeakX = linX
                    lastPeakY = linY
                    lastPeakZ = linZ
                    if (linearG > shakeMaxLinearG) shakeMaxLinearG = linearG

                    if (shakeCount >= 3) {
                        val peakStrength = shakeMaxLinearG
                        lastShakeAt = now
                        shakeCount = 0
                        shakeMaxLinearG = 0.0
                        MacroEngine.dispatchTrigger(context, "trigger.shake_device") { node ->
                            val style = node.getString("style", "chop_chop").lowercase()
                            if (style != "any") return@dispatchTrigger false
                            val threshold = when (node.getString("sensitivity", "medium").lowercase()) {
                                "high" -> 1.15
                                "low" -> 2.10
                                else -> 1.55
                            }
                            peakStrength >= threshold
                        }
                    }
                }
            }
        }

        // 2. Flip Face-Down / Face-Up detection
        val faceDown = when {
            z < -7.5f -> true
            z > 7.5f -> false
            else -> null
        }
        if (faceDown != null && faceDown != lastFaceDown) {
            val hadPrevious = lastFaceDown != null
            lastFaceDown = faceDown
            if (hadPrevious) {
                val expected = if (faceDown) "face_down" else "face_up"
                MacroEngine.dispatchTrigger(context, "trigger.flip_device") { node ->
                    node.getString("state", "face_down") == expected
                }
            }
        }
    }

    private fun handleProximity(event: SensorEvent) {
        val dist = event.values[0]
        val maxRange = event.sensor.maximumRange.coerceAtLeast(1f)
        val isNear = dist < maxRange && dist < 5f
        if (lastProxNear != null && lastProxNear != isNear) {
            val expected = if (isNear) "near" else "far"
            MacroEngine.dispatchTrigger(context, "trigger.proximity") { node ->
                node.getString("state", "near") == expected
            }
        }
        lastProxNear = isNear
    }
}
