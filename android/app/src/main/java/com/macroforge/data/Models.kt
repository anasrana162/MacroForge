package com.macroforge.data

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class ComponentNode(
    val id: String = UUID.randomUUID().toString(),
    val type: String,
    val enabled: Boolean = true,
    val config: Map<String, Any?> = emptyMap()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("type", type)
        put("enabled", enabled)
        put("config", mapToJsonObject(config))
    }

    fun getString(key: String, default: String = ""): String {
        val v = config[key] ?: return default
        return v.toString()
    }

    fun getInt(key: String, default: Int = 0): Int {
        val v = config[key] ?: return default
        return when (v) {
            is Number -> v.toInt()
            is String -> v.toIntOrNull() ?: default
            else -> default
        }
    }

    fun getDouble(key: String, default: Double = 0.0): Double {
        val v = config[key] ?: return default
        return when (v) {
            is Number -> v.toDouble()
            is String -> v.toDoubleOrNull() ?: default
            else -> default
        }
    }

    fun getBoolean(key: String, default: Boolean = false): Boolean {
        val v = config[key] ?: return default
        return when (v) {
            is Boolean -> v
            is String -> v.equals("true", ignoreCase = true)
            is Number -> v.toInt() != 0
            else -> default
        }
    }

    fun getStringList(key: String): List<String> {
        val v = config[key] ?: return emptyList()
        return when (v) {
            is List<*> -> v.mapNotNull { it?.toString() }
            is String -> if (v.isBlank()) emptyList() else v.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            else -> emptyList()
        }
    }

    companion object {
        fun fromJson(obj: JSONObject): ComponentNode {
            val cfgObj = obj.optJSONObject("config")
            return ComponentNode(
                id = obj.optString("id", UUID.randomUUID().toString()),
                type = obj.optString("type", ""),
                enabled = obj.optBoolean("enabled", true),
                config = if (cfgObj != null) jsonObjectToMap(cfgObj) else emptyMap()
            )
        }
    }
}

data class MacroDefinition(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val description: String = "",
    val category: String = "General",
    val enabled: Boolean = true,
    val excludeFromLog: Boolean = false,
    val isActionBlock: Boolean = false,
    val triggers: List<ComponentNode> = emptyList(),
    val actions: List<ComponentNode> = emptyList(),
    val constraints: List<ComponentNode> = emptyList(),
    val constraintLogic: String = "AND", // "AND" or "OR"
    val localVariables: Map<String, String> = emptyMap(),
    val actionBlockInputs: List<String> = emptyList(),
    val actionBlockOutputs: List<String> = emptyList(),
    val lastTriggeredAt: Long = 0L,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("description", description)
        put("category", category)
        put("enabled", enabled)
        put("excludeFromLog", excludeFromLog)
        put("isActionBlock", isActionBlock)
        put("triggers", JSONArray().apply { triggers.forEach { put(it.toJson()) } })
        put("actions", JSONArray().apply { actions.forEach { put(it.toJson()) } })
        put("constraints", JSONArray().apply { constraints.forEach { put(it.toJson()) } })
        put("constraintLogic", constraintLogic)
        put("localVariables", JSONObject().apply { localVariables.forEach { (k, v) -> put(k, v) } })
        put("actionBlockInputs", JSONArray().apply { actionBlockInputs.forEach { put(it) } })
        put("actionBlockOutputs", JSONArray().apply { actionBlockOutputs.forEach { put(it) } })
        put("lastTriggeredAt", lastTriggeredAt)
        put("createdAt", createdAt)
        put("updatedAt", updatedAt)
    }

    companion object {
        fun fromJson(obj: JSONObject): MacroDefinition {
            val triggers = parseNodeList(obj.optJSONArray("triggers"))
            val actions = parseNodeList(obj.optJSONArray("actions"))
            val constraints = parseNodeList(obj.optJSONArray("constraints"))
            val localVars = mutableMapOf<String, String>()
            obj.optJSONObject("localVariables")?.let { lv ->
                val keys = lv.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    localVars[k] = lv.optString(k, "")
                }
            }
            val inputs = parseStringList(obj.optJSONArray("actionBlockInputs"))
            val outputs = parseStringList(obj.optJSONArray("actionBlockOutputs"))
            val now = System.currentTimeMillis()
            return MacroDefinition(
                id = obj.optString("id").takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString(),
                name = obj.optString("name", "Untitled Macro"),
                description = obj.optString("description", ""),
                category = obj.optString("category", "General"),
                enabled = obj.optBoolean("enabled", true),
                excludeFromLog = obj.optBoolean("excludeFromLog", false),
                isActionBlock = obj.optBoolean("isActionBlock", false),
                triggers = triggers,
                actions = actions,
                constraints = constraints,
                constraintLogic = obj.optString("constraintLogic", "AND").uppercase(),
                localVariables = localVars,
                actionBlockInputs = inputs,
                actionBlockOutputs = outputs,
                lastTriggeredAt = obj.optLong("lastTriggeredAt", 0L),
                createdAt = obj.optLong("createdAt", now),
                updatedAt = obj.optLong("updatedAt", now)
            )
        }

        private fun parseStringList(arr: JSONArray?): List<String> {
            if (arr == null) return emptyList()
            val list = mutableListOf<String>()
            for (i in 0 until arr.length()) {
                val s = arr.optString(i, "").trim()
                if (s.isNotEmpty()) list.add(s)
            }
            return list
        }

        fun parseNodeList(arr: JSONArray?): List<ComponentNode> {
            if (arr == null) return emptyList()
            val list = mutableListOf<ComponentNode>()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                list.add(ComponentNode.fromJson(item))
            }
            return list
        }
    }
}

data class MacroVariable(
    val name: String,
    val type: String = "STRING", // STRING, INTEGER, DECIMAL, BOOLEAN
    val value: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("name", name)
        put("type", type)
        put("value", value)
    }

    companion object {
        fun fromJson(obj: JSONObject): MacroVariable = MacroVariable(
            name = obj.optString("name", ""),
            type = obj.optString("type", "STRING"),
            value = obj.optString("value", "")
        )
    }
}

data class MacroStopwatch(
    val name: String,
    val startedAt: Long = 0L,
    val accumulatedMs: Long = 0L,
    val isRunning: Boolean = false
) {
    fun currentElapsedMs(now: Long = System.currentTimeMillis()): Long {
        return if (isRunning && startedAt > 0L) {
            accumulatedMs + (now - startedAt).coerceAtLeast(0L)
        } else {
            accumulatedMs
        }
    }

    fun toJson(now: Long = System.currentTimeMillis()): JSONObject = JSONObject().apply {
        put("name", name)
        put("startedAt", startedAt)
        put("accumulatedMs", accumulatedMs)
        put("isRunning", isRunning)
        put("elapsedMs", currentElapsedMs(now))
    }

    companion object {
        fun fromJson(obj: JSONObject): MacroStopwatch = MacroStopwatch(
            name = obj.optString("name", ""),
            startedAt = obj.optLong("startedAt", 0L),
            accumulatedMs = obj.optLong("accumulatedMs", 0L),
            isRunning = obj.optBoolean("isRunning", false)
        )
    }
}

data class FloatingButtonConfig(
    val id: String = UUID.randomUUID().toString(),
    val label: String,
    val macroId: String,
    val color: String = "#EF233C",
    val enabled: Boolean = true,
    val x: Int = 40,
    val y: Int = 260
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("label", label)
        put("macroId", macroId)
        put("color", color)
        put("enabled", enabled)
        put("x", x)
        put("y", y)
    }

    companion object {
        fun fromJson(obj: JSONObject): FloatingButtonConfig = FloatingButtonConfig(
            id = obj.optString("id").takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString(),
            label = obj.optString("label", "MF"),
            macroId = obj.optString("macroId", ""),
            color = obj.optString("color", "#EF233C"),
            enabled = obj.optBoolean("enabled", true),
            x = obj.optInt("x", 40),
            y = obj.optInt("y", 260)
        )
    }
}

data class GeofenceZone(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val latitude: Double,
    val longitude: Double,
    val radiusMeters: Double = 150.0
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("latitude", latitude)
        put("longitude", longitude)
        put("radiusMeters", radiusMeters)
    }

    companion object {
        fun fromJson(obj: JSONObject): GeofenceZone = GeofenceZone(
            id = obj.optString("id").takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString(),
            name = obj.optString("name", "Zone"),
            latitude = obj.optDouble("latitude", 0.0),
            longitude = obj.optDouble("longitude", 0.0),
            radiusMeters = obj.optDouble("radiusMeters", 150.0)
        )
    }
}

data class LogEntry(
    val id: Long = 0L,
    val timestamp: Long = System.currentTimeMillis(),
    val level: String = "INFO", // INFO, WARN, ERROR
    val category: String = "SYSTEM", // TRIGGER, ACTION, CONSTRAINT, SYSTEM, USER
    val macroId: String? = null,
    val macroName: String? = null,
    val message: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("timestamp", timestamp)
        put("level", level)
        put("category", category)
        put("macroId", macroId ?: JSONObject.NULL)
        put("macroName", macroName ?: JSONObject.NULL)
        put("message", message)
    }
}

data class TriggerContext(
    val triggerType: String,
    val triggerId: String = "",
    val extras: Map<String, String> = emptyMap()
)

fun mapToJsonObject(map: Map<String, Any?>): JSONObject {
    val obj = JSONObject()
    for ((k, v) in map) {
        when (v) {
            null -> obj.put(k, JSONObject.NULL)
            is Map<*, *> -> {
                @Suppress("UNCHECKED_CAST")
                obj.put(k, mapToJsonObject(v as Map<String, Any?>))
            }
            is List<*> -> {
                val arr = JSONArray()
                v.forEach { item ->
                    when (item) {
                        is Map<*, *> -> {
                            @Suppress("UNCHECKED_CAST")
                            arr.put(mapToJsonObject(item as Map<String, Any?>))
                        }
                        else -> arr.put(item)
                    }
                }
                obj.put(k, arr)
            }
            else -> obj.put(k, v)
        }
    }
    return obj
}

fun jsonObjectToMap(obj: JSONObject): Map<String, Any?> {
    val map = mutableMapOf<String, Any?>()
    val keys = obj.keys()
    while (keys.hasNext()) {
        val key = keys.next()
        val value = obj.get(key)
        map[key] = when (value) {
            JSONObject.NULL -> null
            is JSONObject -> jsonObjectToMap(value)
            is JSONArray -> jsonArrayToList(value)
            else -> value
        }
    }
    return map
}

fun jsonArrayToList(arr: JSONArray): List<Any?> {
    val list = mutableListOf<Any?>()
    for (i in 0 until arr.length()) {
        val value = arr.get(i)
        list.add(
            when (value) {
                JSONObject.NULL -> null
                is JSONObject -> jsonObjectToMap(value)
                is JSONArray -> jsonArrayToList(value)
                else -> value
            }
        )
    }
    return list
}
