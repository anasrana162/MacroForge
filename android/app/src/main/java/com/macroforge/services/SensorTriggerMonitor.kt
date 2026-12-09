package com.macroforge.services

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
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
    private var lastFaceDown: Boolean? = null
    private var lastProxNear: Boolean? = null

    fun syncWithMacros() {
        val db = MacroDatabase.getInstance(context)
        val enabled = if (db.isEngineEnabled()) db.getEnabledMacros() else emptyList()
        val triggers = enabled.flatMap { it.triggers }.filter { it.enabled }

        val needAccel = triggers.any {
            it.type == "trigger.shake_device" || it.type == "trigger.flip_device"
        }
        val needProx = triggers.any { it.type == "trigger.proximity" }

        if (needAccel && !accelActive) {
            sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let { sensor ->
                sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
                accelActive = true
            }
        } else if (!needAccel && accelActive) {
            sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let {
                sensorManager.unregisterListener(this, it)
            }
            accelActive = false
            lastFaceDown = null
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
        }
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

        // 1. Shake detection (g-force magnitude)
        val gForce = sqrt((x * x + y * y + z * z).toDouble()) / SensorManager.GRAVITY_EARTH
        val now = System.currentTimeMillis()
        if (gForce > 1.85 && now - lastShakeAt > 1500L) {
            lastShakeAt = now
            MacroEngine.dispatchTrigger(context, "trigger.shake_device") { node ->
                val threshold = when (node.getString("sensitivity", "medium").lowercase()) {
                    "high" -> 1.85
                    "low" -> 2.7
                    else -> 2.25
                }
                gForce >= threshold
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
