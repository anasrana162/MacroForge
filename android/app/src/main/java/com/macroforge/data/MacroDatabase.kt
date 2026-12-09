package com.macroforge.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

class MacroDatabase private constructor(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DB_NAME, null, DB_VERSION) {

    init {
        setWriteAheadLoggingEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS macros (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'General',
                enabled INTEGER NOT NULL DEFAULT 1,
                exclude_from_log INTEGER NOT NULL DEFAULT 0,
                is_action_block INTEGER NOT NULL DEFAULT 0,
                triggers_json TEXT NOT NULL DEFAULT '[]',
                actions_json TEXT NOT NULL DEFAULT '[]',
                constraints_json TEXT NOT NULL DEFAULT '[]',
                constraint_logic TEXT NOT NULL DEFAULT 'AND',
                local_vars_json TEXT NOT NULL DEFAULT '{}',
                last_triggered_at INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS variables (
                name TEXT PRIMARY KEY,
                type TEXT NOT NULL DEFAULT 'STRING',
                value TEXT NOT NULL DEFAULT ''
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp INTEGER NOT NULL,
                level TEXT NOT NULL DEFAULT 'INFO',
                category TEXT NOT NULL DEFAULT 'SYSTEM',
                macro_id TEXT,
                macro_name TEXT,
                message TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_logs_ts ON logs(timestamp DESC)")
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS stopwatches (
                name TEXT PRIMARY KEY,
                started_at INTEGER NOT NULL DEFAULT 0,
                accumulated_ms INTEGER NOT NULL DEFAULT 0,
                is_running INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )
        ensurePhase2Schema(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        ensurePhase2Schema(db)
    }

    override fun onOpen(db: SQLiteDatabase) {
        super.onOpen(db)
        if (!db.isReadOnly) {
            ensurePhase2Schema(db)
        }
    }

    private fun ensurePhase2Schema(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS stopwatches (
                name TEXT PRIMARY KEY,
                started_at INTEGER NOT NULL DEFAULT 0,
                accumulated_ms INTEGER NOT NULL DEFAULT 0,
                is_running INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )
        val existingCols = mutableSetOf<String>()
        db.rawQuery("PRAGMA table_info(macros)", null).use { c ->
            val nameIdx = c.getColumnIndex("name")
            while (c.moveToNext()) {
                if (nameIdx >= 0) existingCols.add(c.getString(nameIdx))
            }
        }
        if ("ab_inputs_json" !in existingCols) {
            db.execSQL("ALTER TABLE macros ADD COLUMN ab_inputs_json TEXT NOT NULL DEFAULT '[]'")
        }
        if ("ab_outputs_json" !in existingCols) {
            db.execSQL("ALTER TABLE macros ADD COLUMN ab_outputs_json TEXT NOT NULL DEFAULT '[]'")
        }
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS floating_buttons (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                macro_id TEXT NOT NULL,
                color TEXT NOT NULL DEFAULT '#EF233C',
                enabled INTEGER NOT NULL DEFAULT 1,
                x INTEGER NOT NULL DEFAULT 40,
                y INTEGER NOT NULL DEFAULT 260
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS geofences (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                radius_meters REAL NOT NULL DEFAULT 150.0
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS custom_widgets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                kind TEXT NOT NULL DEFAULT 'control_panel',
                config_json TEXT NOT NULL DEFAULT '{}',
                updated_at INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS widget_bindings (
                app_widget_id INTEGER PRIMARY KEY,
                design_id TEXT NOT NULL
            )
            """.trimIndent()
        )
    }

    // --- Macros CRUD ---

    @Synchronized
    fun getAllMacros(): List<MacroDefinition> {
        val list = mutableListOf<MacroDefinition>()
        readableDatabase.rawQuery(
            "SELECT * FROM macros ORDER BY updated_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                list.add(cursorToMacro(c))
            }
        }
        return list
    }

    @Synchronized
    fun getEnabledMacros(): List<MacroDefinition> {
        val list = mutableListOf<MacroDefinition>()
        readableDatabase.rawQuery(
            "SELECT * FROM macros WHERE enabled = 1 AND is_action_block = 0",
            null
        ).use { c ->
            while (c.moveToNext()) {
                list.add(cursorToMacro(c))
            }
        }
        return list
    }

    @Synchronized
    fun getMacroById(id: String): MacroDefinition? {
        readableDatabase.rawQuery(
            "SELECT * FROM macros WHERE id = ? LIMIT 1",
            arrayOf(id)
        ).use { c ->
            return if (c.moveToFirst()) cursorToMacro(c) else null
        }
    }

    @Synchronized
    fun upsertMacro(macro: MacroDefinition): MacroDefinition {
        val now = System.currentTimeMillis()
        val updated = macro.copy(updatedAt = now)
        val cv = ContentValues().apply {
            put("id", updated.id)
            put("name", updated.name)
            put("description", updated.description)
            put("category", updated.category)
            put("enabled", if (updated.enabled) 1 else 0)
            put("exclude_from_log", if (updated.excludeFromLog) 1 else 0)
            put("is_action_block", if (updated.isActionBlock) 1 else 0)
            put("triggers_json", JSONArray().apply { updated.triggers.forEach { put(it.toJson()) } }.toString())
            put("actions_json", JSONArray().apply { updated.actions.forEach { put(it.toJson()) } }.toString())
            put("constraints_json", JSONArray().apply { updated.constraints.forEach { put(it.toJson()) } }.toString())
            put("constraint_logic", updated.constraintLogic)
            put("local_vars_json", JSONObject().apply { updated.localVariables.forEach { (k, v) -> put(k, v) } }.toString())
            put("ab_inputs_json", JSONArray().apply { updated.actionBlockInputs.forEach { put(it) } }.toString())
            put("ab_outputs_json", JSONArray().apply { updated.actionBlockOutputs.forEach { put(it) } }.toString())
            put("last_triggered_at", updated.lastTriggeredAt)
            put("created_at", updated.createdAt)
            put("updated_at", updated.updatedAt)
        }
        writableDatabase.insertWithOnConflict("macros", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
        return updated
    }

    @Synchronized
    fun setMacroEnabled(id: String, enabled: Boolean): Boolean {
        val cv = ContentValues().apply {
            put("enabled", if (enabled) 1 else 0)
            put("updated_at", System.currentTimeMillis())
        }
        return writableDatabase.update("macros", cv, "id = ?", arrayOf(id)) > 0
    }

    @Synchronized
    fun updateLastTriggered(id: String, timestamp: Long = System.currentTimeMillis()) {
        val cv = ContentValues().apply { put("last_triggered_at", timestamp) }
        writableDatabase.update("macros", cv, "id = ?", arrayOf(id))
    }

    @Synchronized
    fun deleteMacro(id: String): Boolean {
        return writableDatabase.delete("macros", "id = ?", arrayOf(id)) > 0
    }

    private fun cursorToMacro(c: android.database.Cursor): MacroDefinition {
        val triggersArr = runCatching { JSONArray(c.getString(c.getColumnIndexOrThrow("triggers_json"))) }.getOrNull()
        val actionsArr = runCatching { JSONArray(c.getString(c.getColumnIndexOrThrow("actions_json"))) }.getOrNull()
        val constraintsArr = runCatching { JSONArray(c.getString(c.getColumnIndexOrThrow("constraints_json"))) }.getOrNull()
        val localVarsObj = runCatching { JSONObject(c.getString(c.getColumnIndexOrThrow("local_vars_json"))) }.getOrNull()
        val localVars = mutableMapOf<String, String>()
        localVarsObj?.let { obj ->
            val keys = obj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                localVars[k] = obj.optString(k, "")
            }
        }
        val abInputsIdx = c.getColumnIndex("ab_inputs_json")
        val abOutputsIdx = c.getColumnIndex("ab_outputs_json")
        val abInputs = mutableListOf<String>()
        if (abInputsIdx >= 0) {
            runCatching { JSONArray(c.getString(abInputsIdx)) }.getOrNull()?.let { arr ->
                for (i in 0 until arr.length()) {
                    val s = arr.optString(i, "").trim()
                    if (s.isNotEmpty()) abInputs.add(s)
                }
            }
        }
        val abOutputs = mutableListOf<String>()
        if (abOutputsIdx >= 0) {
            runCatching { JSONArray(c.getString(abOutputsIdx)) }.getOrNull()?.let { arr ->
                for (i in 0 until arr.length()) {
                    val s = arr.optString(i, "").trim()
                    if (s.isNotEmpty()) abOutputs.add(s)
                }
            }
        }
        return MacroDefinition(
            id = c.getString(c.getColumnIndexOrThrow("id")),
            name = c.getString(c.getColumnIndexOrThrow("name")),
            description = c.getString(c.getColumnIndexOrThrow("description")),
            category = c.getString(c.getColumnIndexOrThrow("category")),
            enabled = c.getInt(c.getColumnIndexOrThrow("enabled")) == 1,
            excludeFromLog = c.getInt(c.getColumnIndexOrThrow("exclude_from_log")) == 1,
            isActionBlock = c.getInt(c.getColumnIndexOrThrow("is_action_block")) == 1,
            triggers = MacroDefinition.parseNodeList(triggersArr),
            actions = MacroDefinition.parseNodeList(actionsArr),
            constraints = MacroDefinition.parseNodeList(constraintsArr),
            constraintLogic = c.getString(c.getColumnIndexOrThrow("constraint_logic")),
            localVariables = localVars,
            actionBlockInputs = abInputs,
            actionBlockOutputs = abOutputs,
            lastTriggeredAt = c.getLong(c.getColumnIndexOrThrow("last_triggered_at")),
            createdAt = c.getLong(c.getColumnIndexOrThrow("created_at")),
            updatedAt = c.getLong(c.getColumnIndexOrThrow("updated_at"))
        )
    }

    // --- Variables CRUD ---

    @Synchronized
    fun getAllVariables(): List<MacroVariable> {
        val list = mutableListOf<MacroVariable>()
        readableDatabase.rawQuery("SELECT * FROM variables ORDER BY name ASC", null).use { c ->
            while (c.moveToNext()) {
                list.add(
                    MacroVariable(
                        name = c.getString(c.getColumnIndexOrThrow("name")),
                        type = c.getString(c.getColumnIndexOrThrow("type")),
                        value = c.getString(c.getColumnIndexOrThrow("value"))
                    )
                )
            }
        }
        return list
    }

    @Synchronized
    fun getVariable(name: String): MacroVariable? {
        readableDatabase.rawQuery("SELECT * FROM variables WHERE name = ? LIMIT 1", arrayOf(name)).use { c ->
            return if (c.moveToFirst()) {
                MacroVariable(
                    name = c.getString(c.getColumnIndexOrThrow("name")),
                    type = c.getString(c.getColumnIndexOrThrow("type")),
                    value = c.getString(c.getColumnIndexOrThrow("value"))
                )
            } else null
        }
    }

    @Synchronized
    fun upsertVariable(variable: MacroVariable) {
        val cv = ContentValues().apply {
            put("name", variable.name)
            put("type", variable.type)
            put("value", variable.value)
        }
        writableDatabase.insertWithOnConflict("variables", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun deleteVariable(name: String): Boolean {
        return writableDatabase.delete("variables", "name = ?", arrayOf(name)) > 0
    }

    // --- Stopwatches CRUD ---

    @Synchronized
    fun getAllStopwatches(): List<MacroStopwatch> {
        val list = mutableListOf<MacroStopwatch>()
        readableDatabase.rawQuery("SELECT * FROM stopwatches ORDER BY name ASC", null).use { c ->
            while (c.moveToNext()) {
                list.add(
                    MacroStopwatch(
                        name = c.getString(c.getColumnIndexOrThrow("name")),
                        startedAt = c.getLong(c.getColumnIndexOrThrow("started_at")),
                        accumulatedMs = c.getLong(c.getColumnIndexOrThrow("accumulated_ms")),
                        isRunning = c.getInt(c.getColumnIndexOrThrow("is_running")) == 1
                    )
                )
            }
        }
        return list
    }

    @Synchronized
    fun getStopwatch(name: String): MacroStopwatch? {
        readableDatabase.rawQuery("SELECT * FROM stopwatches WHERE name = ? LIMIT 1", arrayOf(name)).use { c ->
            return if (c.moveToFirst()) {
                MacroStopwatch(
                    name = c.getString(c.getColumnIndexOrThrow("name")),
                    startedAt = c.getLong(c.getColumnIndexOrThrow("started_at")),
                    accumulatedMs = c.getLong(c.getColumnIndexOrThrow("accumulated_ms")),
                    isRunning = c.getInt(c.getColumnIndexOrThrow("is_running")) == 1
                )
            } else null
        }
    }

    @Synchronized
    fun upsertStopwatch(sw: MacroStopwatch) {
        val cv = ContentValues().apply {
            put("name", sw.name)
            put("started_at", sw.startedAt)
            put("accumulated_ms", sw.accumulatedMs)
            put("is_running", if (sw.isRunning) 1 else 0)
        }
        writableDatabase.insertWithOnConflict("stopwatches", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun applyStopwatchAction(name: String, action: String): MacroStopwatch {
        val cleanName = name.trim()
        val now = System.currentTimeMillis()
        val existing = getStopwatch(cleanName) ?: MacroStopwatch(name = cleanName)
        val updated = when (action.lowercase()) {
            "start" -> if (existing.isRunning) existing else existing.copy(startedAt = now, isRunning = true)
            "pause", "stop" -> if (!existing.isRunning) existing else existing.copy(
                accumulatedMs = existing.currentElapsedMs(now),
                startedAt = 0L,
                isRunning = false
            )
            "reset" -> MacroStopwatch(name = cleanName, startedAt = 0L, accumulatedMs = 0L, isRunning = false)
            "restart" -> MacroStopwatch(name = cleanName, startedAt = now, accumulatedMs = 0L, isRunning = true)
            else -> existing
        }
        upsertStopwatch(updated)
        return updated
    }

    @Synchronized
    fun deleteStopwatch(name: String): Boolean {
        return writableDatabase.delete("stopwatches", "name = ?", arrayOf(name)) > 0
    }

    // --- Floating Buttons CRUD ---

    @Synchronized
    fun getAllFloatingButtons(): List<FloatingButtonConfig> {
        val list = mutableListOf<FloatingButtonConfig>()
        readableDatabase.rawQuery("SELECT * FROM floating_buttons ORDER BY label ASC", null).use { c ->
            while (c.moveToNext()) {
                list.add(
                    FloatingButtonConfig(
                        id = c.getString(c.getColumnIndexOrThrow("id")),
                        label = c.getString(c.getColumnIndexOrThrow("label")),
                        macroId = c.getString(c.getColumnIndexOrThrow("macro_id")),
                        color = c.getString(c.getColumnIndexOrThrow("color")),
                        enabled = c.getInt(c.getColumnIndexOrThrow("enabled")) == 1,
                        x = c.getInt(c.getColumnIndexOrThrow("x")),
                        y = c.getInt(c.getColumnIndexOrThrow("y"))
                    )
                )
            }
        }
        return list
    }

    @Synchronized
    fun upsertFloatingButton(btn: FloatingButtonConfig) {
        val cv = ContentValues().apply {
            put("id", btn.id)
            put("label", btn.label)
            put("macro_id", btn.macroId)
            put("color", btn.color)
            put("enabled", if (btn.enabled) 1 else 0)
            put("x", btn.x)
            put("y", btn.y)
        }
        writableDatabase.insertWithOnConflict("floating_buttons", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun updateFloatingButtonPosition(id: String, x: Int, y: Int) {
        val cv = ContentValues().apply {
            put("x", x)
            put("y", y)
        }
        writableDatabase.update("floating_buttons", cv, "id = ?", arrayOf(id))
    }

    @Synchronized
    fun deleteFloatingButton(id: String): Boolean {
        return writableDatabase.delete("floating_buttons", "id = ?", arrayOf(id)) > 0
    }

    // --- Quick Settings Tiles ---

    fun getQuickTileMacroId(slot: Int): String = getSetting("quick_tile_$slot", "")

    fun setQuickTileMacroId(slot: Int, macroId: String) = setSetting("quick_tile_$slot", macroId)

    // --- Geofences CRUD ---

    @Synchronized
    fun getAllGeofences(): List<GeofenceZone> {
        val list = mutableListOf<GeofenceZone>()
        readableDatabase.rawQuery("SELECT * FROM geofences ORDER BY name ASC", null).use { c ->
            while (c.moveToNext()) {
                list.add(
                    GeofenceZone(
                        id = c.getString(c.getColumnIndexOrThrow("id")),
                        name = c.getString(c.getColumnIndexOrThrow("name")),
                        latitude = c.getDouble(c.getColumnIndexOrThrow("latitude")),
                        longitude = c.getDouble(c.getColumnIndexOrThrow("longitude")),
                        radiusMeters = c.getDouble(c.getColumnIndexOrThrow("radius_meters"))
                    )
                )
            }
        }
        return list
    }

    @Synchronized
    fun getGeofenceById(id: String): GeofenceZone? {
        readableDatabase.rawQuery("SELECT * FROM geofences WHERE id = ? LIMIT 1", arrayOf(id)).use { c ->
            return if (c.moveToFirst()) {
                GeofenceZone(
                    id = c.getString(c.getColumnIndexOrThrow("id")),
                    name = c.getString(c.getColumnIndexOrThrow("name")),
                    latitude = c.getDouble(c.getColumnIndexOrThrow("latitude")),
                    longitude = c.getDouble(c.getColumnIndexOrThrow("longitude")),
                    radiusMeters = c.getDouble(c.getColumnIndexOrThrow("radius_meters"))
                )
            } else null
        }
    }

    @Synchronized
    fun upsertGeofence(zone: GeofenceZone) {
        val cv = ContentValues().apply {
            put("id", zone.id)
            put("name", zone.name)
            put("latitude", zone.latitude)
            put("longitude", zone.longitude)
            put("radius_meters", zone.radiusMeters)
        }
        writableDatabase.insertWithOnConflict("geofences", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun deleteGeofence(id: String): Boolean {
        return writableDatabase.delete("geofences", "id = ?", arrayOf(id)) > 0
    }

    // --- Logs ---

    @Synchronized
    fun insertLog(entry: LogEntry): LogEntry {
        val cv = ContentValues().apply {
            put("timestamp", entry.timestamp)
            put("level", entry.level)
            put("category", entry.category)
            put("macro_id", entry.macroId)
            put("macro_name", entry.macroName)
            put("message", entry.message)
        }
        val id = writableDatabase.insert("logs", null, cv)
        // Auto-prune logs beyond 1000 rows
        writableDatabase.execSQL(
            "DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY id DESC LIMIT 1000)"
        )
        return entry.copy(id = id)
    }

    @Synchronized
    fun getLogs(limit: Int = 200): List<LogEntry> {
        val list = mutableListOf<LogEntry>()
        readableDatabase.rawQuery(
            "SELECT * FROM logs ORDER BY id DESC LIMIT ?",
            arrayOf(limit.toString())
        ).use { c ->
            while (c.moveToNext()) {
                list.add(
                    LogEntry(
                        id = c.getLong(c.getColumnIndexOrThrow("id")),
                        timestamp = c.getLong(c.getColumnIndexOrThrow("timestamp")),
                        level = c.getString(c.getColumnIndexOrThrow("level")),
                        category = c.getString(c.getColumnIndexOrThrow("category")),
                        macroId = c.getString(c.getColumnIndexOrThrow("macro_id")),
                        macroName = c.getString(c.getColumnIndexOrThrow("macro_name")),
                        message = c.getString(c.getColumnIndexOrThrow("message"))
                    )
                )
            }
        }
        return list
    }

    @Synchronized
    fun clearLogs() {
        writableDatabase.delete("logs", null, null)
    }

    // --- Settings Key/Value ---

    @Synchronized
    fun getSetting(key: String, default: String = ""): String {
        readableDatabase.rawQuery("SELECT value FROM settings WHERE key = ? LIMIT 1", arrayOf(key)).use { c ->
            return if (c.moveToFirst()) c.getString(0) else default
        }
    }

    @Synchronized
    fun setSetting(key: String, value: String) {
        val cv = ContentValues().apply {
            put("key", key)
            put("value", value)
        }
        writableDatabase.insertWithOnConflict("settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun isEngineEnabled(): Boolean = getSetting(KEY_ENGINE_ENABLED, "true") == "true"

    fun setEngineEnabled(enabled: Boolean) = setSetting(KEY_ENGINE_ENABLED, enabled.toString())

    fun getCurrentMode(): String = getSetting(KEY_CURRENT_MODE, "Standard")

    fun setCurrentMode(mode: String) = setSetting(KEY_CURRENT_MODE, mode)

    fun getProtectedBankingApps(): List<String> {
        val raw = getSetting(KEY_PROTECTED_APPS, "[]")
        val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
        val list = mutableListOf<String>()
        for (i in 0 until arr.length()) {
            val pkg = arr.optString(i, "")
            if (pkg.isNotBlank()) list.add(pkg)
        }
        return list
    }

    fun setProtectedBankingApps(packages: List<String>) {
        val arr = JSONArray()
        packages.distinct().filter { it.isNotBlank() }.forEach { arr.put(it) }
        setSetting(KEY_PROTECTED_APPS, arr.toString())
    }

    // --- Backup Export / Import ---

    @Synchronized
    fun exportBackupJson(): String {
        val root = JSONObject()
        root.put("version", 1)
        root.put("exportedAt", System.currentTimeMillis())
        root.put("macros", JSONArray().apply { getAllMacros().forEach { put(it.toJson()) } })
        root.put("variables", JSONArray().apply { getAllVariables().forEach { put(it.toJson()) } })
        root.put("stopwatches", JSONArray().apply { getAllStopwatches().forEach { put(it.toJson()) } })
        root.put("geofences", JSONArray().apply { getAllGeofences().forEach { put(it.toJson()) } })
        root.put("protectedApps", JSONArray().apply { getProtectedBankingApps().forEach { put(it) } })
        return root.toString(2)
    }

    @Synchronized
    fun importBackupJson(json: String): Int {
        val root = JSONObject(json)
        var count = 0
        root.optJSONArray("macros")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                upsertMacro(MacroDefinition.fromJson(obj))
                count++
            }
        }
        root.optJSONArray("variables")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val v = MacroVariable.fromJson(obj)
                if (v.name.isNotBlank()) upsertVariable(v)
            }
        }
        root.optJSONArray("stopwatches")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val sw = MacroStopwatch.fromJson(obj)
                if (sw.name.isNotBlank()) upsertStopwatch(sw)
            }
        }
        root.optJSONArray("geofences")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val z = GeofenceZone.fromJson(obj)
                if (z.name.isNotBlank()) upsertGeofence(z)
            }
        }
        root.optJSONArray("protectedApps")?.let { arr ->
            val pkgs = mutableListOf<String>()
            for (i in 0 until arr.length()) {
                val p = arr.optString(i, "")
                if (p.isNotBlank()) pkgs.add(p)
            }
            if (pkgs.isNotEmpty()) setProtectedBankingApps(pkgs)
        }
        return count
    }

    // --- Custom Home Screen Widgets CRUD ---

    @Synchronized
    fun getAllWidgetDesigns(): List<JSONObject> {
        val list = mutableListOf<JSONObject>()
        readableDatabase.rawQuery(
            "SELECT id, name, kind, config_json, updated_at FROM custom_widgets ORDER BY updated_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                val id = c.getString(0)
                val obj = runCatching { JSONObject(c.getString(3)) }.getOrElse { JSONObject() }
                obj.put("id", id)
                obj.put("name", c.getString(1))
                obj.put("kind", c.getString(2))
                obj.put("updatedAt", c.getLong(4))
                list.add(obj)
            }
        }
        return list
    }

    @Synchronized
    fun getWidgetDesignById(id: String): JSONObject? {
        readableDatabase.rawQuery(
            "SELECT id, name, kind, config_json, updated_at FROM custom_widgets WHERE id = ?",
            arrayOf(id)
        ).use { c ->
            if (c.moveToFirst()) {
                val obj = runCatching { JSONObject(c.getString(3)) }.getOrElse { JSONObject() }
                obj.put("id", c.getString(0))
                obj.put("name", c.getString(1))
                obj.put("kind", c.getString(2))
                obj.put("updatedAt", c.getLong(4))
                return obj
            }
        }
        return null
    }

    @Synchronized
    fun upsertWidgetDesign(design: JSONObject): JSONObject {
        val now = System.currentTimeMillis()
        val id = design.optString("id").ifBlank { "w_${now.toString(36)}_${(1000..9999).random()}" }
        val name = design.optString("name", "My Widget").ifBlank { "My Widget" }
        val kind = design.optString("kind", "control_panel").ifBlank { "control_panel" }
        design.put("id", id)
        design.put("name", name)
        design.put("kind", kind)
        design.put("updatedAt", now)

        val cv = ContentValues().apply {
            put("id", id)
            put("name", name)
            put("kind", kind)
            put("config_json", design.toString())
            put("updated_at", now)
        }
        writableDatabase.insertWithOnConflict("custom_widgets", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
        return design
    }

    @Synchronized
    fun deleteWidgetDesign(id: String): Boolean {
        writableDatabase.delete("widget_bindings", "design_id = ?", arrayOf(id))
        return writableDatabase.delete("custom_widgets", "id = ?", arrayOf(id)) > 0
    }

    @Synchronized
    fun bindAppWidgetId(appWidgetId: Int, designId: String) {
        val cv = ContentValues().apply {
            put("app_widget_id", appWidgetId)
            put("design_id", designId)
        }
        writableDatabase.insertWithOnConflict("widget_bindings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun unbindAppWidgetId(appWidgetId: Int) {
        writableDatabase.delete("widget_bindings", "app_widget_id = ?", arrayOf(appWidgetId.toString()))
    }

    @Synchronized
    fun getDesignIdForAppWidget(appWidgetId: Int): String? {
        readableDatabase.rawQuery(
            "SELECT design_id FROM widget_bindings WHERE app_widget_id = ?",
            arrayOf(appWidgetId.toString())
        ).use { c ->
            return if (c.moveToFirst()) c.getString(0) else null
        }
    }

    @Synchronized
    fun getAllWidgetBindings(): Map<Int, String> {
        val map = mutableMapOf<Int, String>()
        readableDatabase.rawQuery("SELECT app_widget_id, design_id FROM widget_bindings", null).use { c ->
            while (c.moveToNext()) {
                map[c.getInt(0)] = c.getString(1)
            }
        }
        return map
    }

    companion object {
        private const val DB_NAME = "macroforge.db"
        private const val DB_VERSION = 1

        const val KEY_ENGINE_ENABLED = "engine_enabled"
        const val KEY_CURRENT_MODE = "current_mode"
        const val KEY_PROTECTED_APPS = "protected_banking_apps"
        const val KEY_BANKING_MODE_ACTIVE = "banking_mode_active"
        const val KEY_A11Y_WAS_ENABLED_BEFORE_BANKING = "a11y_was_enabled_before_banking"

        @Volatile
        private var instance: MacroDatabase? = null

        fun getInstance(context: Context): MacroDatabase {
            return instance ?: synchronized(this) {
                instance ?: MacroDatabase(context).also { instance = it }
            }
        }
    }
}
