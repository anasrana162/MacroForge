package com.macroforge.services

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.system.PermissionHelper
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Battery-conscious Location Geofence monitor using Android's built-in LocationManager.
 * Only registers location listeners when an enabled macro actively uses trigger.geofence.
 */
class GeofenceMonitor(private val context: Context) : LocationListener {

    private val locationManager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private var listening = false
    private val zoneInsideState = mutableMapOf<String, Boolean>()

    @SuppressLint("MissingPermission")
    fun syncWithMacros() {
        val db = MacroDatabase.getInstance(context)
        val hasPerm = PermissionHelper.hasFineLocation(context)
        val needMonitor = hasPerm && db.isEngineEnabled() && db.getEnabledMacros().any { m ->
            m.triggers.any { it.enabled && it.type == "trigger.geofence" }
        }

        if (needMonitor && !listening) {
            runCatching {
                if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.NETWORK_PROVIDER,
                        20_000L,
                        25f,
                        this,
                        Looper.getMainLooper()
                    )
                }
                if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.GPS_PROVIDER,
                        30_000L,
                        30f,
                        this,
                        Looper.getMainLooper()
                    )
                }
                listening = true
                // Seed initial state from last known location without firing spurious enter events
                getLastKnownLocation(context)?.let { seedInitialState(it) }
            }
        } else if (!needMonitor && listening) {
            stop()
        }
    }

    fun stop() {
        if (listening) {
            runCatching { locationManager.removeUpdates(this) }
            listening = false
            zoneInsideState.clear()
        }
    }

    private fun seedInitialState(loc: Location) {
        val zones = MacroDatabase.getInstance(context).getAllGeofences()
        for (z in zones) {
            val d = distanceMeters(loc.latitude, loc.longitude, z.latitude, z.longitude)
            zoneInsideState[z.id] = d <= z.radiusMeters
        }
    }

    override fun onLocationChanged(location: Location) {
        lastKnownLat = location.latitude
        lastKnownLng = location.longitude

        val zones = MacroDatabase.getInstance(context).getAllGeofences()
        for (zone in zones) {
            val dist = distanceMeters(location.latitude, location.longitude, zone.latitude, zone.longitude)
            val isInside = dist <= zone.radiusMeters
            val prev = zoneInsideState[zone.id]
            zoneInsideState[zone.id] = isInside
            if (prev != null && prev != isInside) {
                val event = if (isInside) "enter" else "exit"
                val latStr = String.format(java.util.Locale.US, "%.6f", location.latitude)
                val lngStr = String.format(java.util.Locale.US, "%.6f", location.longitude)
                MacroEngine.dispatchTrigger(
                    context,
                    "trigger.geofence",
                    extras = mapOf(
                        "geofence_name" to zone.name,
                        "last_loc_lat" to latStr,
                        "last_loc_lng" to lngStr,
                        "last_loc_latlong" to "$latStr,$lngStr"
                    )
                ) { node ->
                    node.getString("geofenceId") == zone.id &&
                        node.getString("event", "enter") == event
                }
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit

    companion object {
        @Volatile
        var lastKnownLat: Double? = null
        @Volatile
        var lastKnownLng: Double? = null

        /** Pure Haversine distance in meters between two WGS84 points. */
        fun distanceMeters(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
            val earthRadius = 6_371_000.0
            val dLat = Math.toRadians(lat2 - lat1)
            val dLng = Math.toRadians(lng2 - lng1)
            val a = sin(dLat / 2).pow(2) +
                cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLng / 2).pow(2)
            val c = 2 * atan2(sqrt(a), sqrt(1 - a))
            return earthRadius * c
        }

        @SuppressLint("MissingPermission")
        fun getLastKnownLocation(context: Context): Location? {
            if (!PermissionHelper.hasFineLocation(context)) return null
            val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
            val providers = runCatching { lm.getProviders(true) }.getOrDefault(emptyList())
            var best: Location? = null
            for (p in providers) {
                val loc = runCatching { lm.getLastKnownLocation(p) }.getOrNull() ?: continue
                if (best == null || loc.accuracy < best.accuracy) {
                    best = loc
                }
            }
            best?.let {
                lastKnownLat = it.latitude
                lastKnownLng = it.longitude
            }
            return best
        }
    }
}
