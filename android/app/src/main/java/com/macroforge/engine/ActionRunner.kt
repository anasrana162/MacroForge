package com.macroforge.engine

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.media.MediaRecorder
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.view.KeyEvent
import android.widget.Toast
import androidx.core.app.NotificationCompat
import com.macroforge.R
import com.macroforge.ShortcutActivity
import com.macroforge.data.ComponentNode
import com.macroforge.data.LogEntry
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroDefinition
import com.macroforge.data.MacroVariable
import com.macroforge.data.TriggerContext
import com.macroforge.linux.AlpineLinuxManager
import com.macroforge.services.GeofenceMonitor
import com.macroforge.services.MacroAccessibilityService
import com.macroforge.services.MacroForegroundService
import com.macroforge.services.MacroNotificationListenerService
import com.macroforge.system.BankingModeManager
import com.macroforge.system.DeviceModesHelper
import com.macroforge.system.PermissionHelper
import com.macroforge.widgets.MacroWidgetUpdater
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger

object ActionRunner {

    private const val ACTION_NOTIF_CHANNEL = "macroforge_macro_notifications"
    private const val MAX_CALL_DEPTH = 8
    private const val MAX_LOOP_ITERATIONS = 1000

    private val notifCounter = AtomicInteger(2000)
    private var torchEnabled = false
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var activeWakeLock: PowerManager.WakeLock? = null
    private var activeRecorder: MediaRecorder? = null

    suspend fun runActions(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        triggerContext: TriggerContext,
        seedLocalVars: Map<String, String> = emptyMap(),
        depth: Int = 0,
        onLog: (LogEntry) -> Unit
    ): Map<String, String> {
        if (depth >= MAX_CALL_DEPTH) {
            val entry = db.insertLog(
                LogEntry(
                    level = "WARN",
                    category = "ACTION",
                    macroId = macro.id,
                    macroName = macro.name,
                    message = "Max recursion depth ($MAX_CALL_DEPTH) reached — stopping."
                )
            )
            onLog(entry)
            return emptyMap()
        }

        val localVars = macro.localVariables.toMutableMap().apply { putAll(seedLocalVars) }
        var currentTriggerCtx = triggerContext
        val activeActions = macro.actions.filter { it.enabled }
        val table = ControlFlowCompiler.compile(activeActions)

        // Track loop iteration counters keyed by loop header index
        val loopCounters = mutableMapOf<Int, Int>()
        val loopTargets = mutableMapOf<Int, Int>()
        var pc = 0

        fun eval(raw: String): String =
            MagicTextEvaluator.evaluate(raw, context, db, macro, currentTriggerCtx, localVars)

        fun logAction(msg: String, category: String = "ACTION", level: String = "INFO") {
            if (macro.excludeFromLog && category != "USER" && level == "INFO") return
            val entry = db.insertLog(
                LogEntry(
                    level = level,
                    category = category,
                    macroId = macro.id,
                    macroName = macro.name,
                    message = msg
                )
            )
            onLog(entry)
        }

        while (pc < activeActions.size) {
            val action = activeActions[pc]
            try {
                // Per-action trigger filter: skip action if bound to a different trigger
                val boundTriggerId = action.getString("onlyForTriggerId", "").trim()
                val isStructural = action.type in setOf(
                    "action.if_clause",
                    "action.else_if_clause",
                    "action.else_clause",
                    "action.end_if",
                    "action.loop_repeat",
                    "action.loop_while",
                    "action.end_loop"
                )
                if (!isStructural &&
                    boundTriggerId.isNotEmpty() &&
                    currentTriggerCtx.triggerId.isNotEmpty() &&
                    currentTriggerCtx.triggerId != boundTriggerId
                ) {
                    pc++
                    continue
                }

                when (action.type) {
                    // --- Control Flow ---
                    "action.if_clause" -> {
                        val passed = ConstraintEvaluator.evaluateInlineCondition(
                            context, db, macro, action, localVars, currentTriggerCtx.triggerId
                        )
                        if (passed) {
                            pc++
                        } else {
                            val nextBranch = table.nextBranchOnFalse[pc] ?: (pc + 1)
                            pc = nextBranch
                            // Handle chained else_if / else immediately in loop
                            while (pc < activeActions.size) {
                                val nextNode = activeActions[pc]
                                if (nextNode.type == "action.else_if_clause") {
                                    val elifPassed = ConstraintEvaluator.evaluateInlineCondition(
                                        context, db, macro, nextNode, localVars, currentTriggerCtx.triggerId
                                    )
                                    if (elifPassed) {
                                        pc++
                                        break
                                    } else {
                                        pc = table.nextBranchOnFalse[pc] ?: (pc + 1)
                                    }
                                } else if (nextNode.type == "action.else_clause") {
                                    pc++
                                    break
                                } else {
                                    // Reached EndIf
                                    pc++
                                    break
                                }
                            }
                        }
                    }

                    "action.else_if_clause", "action.else_clause" -> {
                        // We only hit these naturally after finishing a TRUE branch -> jump to EndIf
                        val endIf = table.branchToEndIf[pc] ?: pc
                        pc = endIf + 1
                    }

                    "action.end_if" -> {
                        pc++
                    }

                    "action.loop_repeat" -> {
                        val currentCount = loopCounters[pc] ?: 0
                        val targetCount = if (currentCount == 0) {
                            val raw = eval(action.getString("count", "3"))
                            val parsed = raw.toDoubleOrNull()?.toInt() ?: action.getInt("count", 3)
                            parsed.coerceIn(0, MAX_LOOP_ITERATIONS).also { loopTargets[pc] = it }
                        } else {
                            loopTargets[pc] ?: 0
                        }

                        if (currentCount < targetCount) {
                            val nextIter = currentCount + 1
                            loopCounters[pc] = nextIter
                            val idxVar = action.getString("indexVariable", "").trim()
                            if (idxVar.isNotEmpty()) {
                                localVars[idxVar] = nextIter.toString()
                            }
                            pc++
                        } else {
                            loopCounters.remove(pc)
                            loopTargets.remove(pc)
                            val endLoop = table.loopToEnd[pc] ?: pc
                            pc = endLoop + 1
                        }
                    }

                    "action.loop_while" -> {
                        val currentCount = loopCounters[pc] ?: 0
                        val condOk = currentCount < MAX_LOOP_ITERATIONS &&
                            ConstraintEvaluator.evaluateInlineCondition(
                                context, db, macro, action, localVars
                            )
                        if (condOk) {
                            loopCounters[pc] = currentCount + 1
                            pc++
                        } else {
                            if (currentCount >= MAX_LOOP_ITERATIONS) {
                                logAction("Loop While stopped at safety limit ($MAX_LOOP_ITERATIONS)", level = "WARN")
                            }
                            loopCounters.remove(pc)
                            val endLoop = table.loopToEnd[pc] ?: pc
                            pc = endLoop + 1
                        }
                    }

                    "action.end_loop" -> {
                        val loopStart = table.endToLoop[pc]
                        pc = loopStart ?: (pc + 1)
                    }

                    "action.break_loop" -> {
                        val endLoop = table.breakToEndLoop[pc]
                        if (endLoop != null) {
                            val loopStart = table.endToLoop[endLoop]
                            if (loopStart != null) {
                                loopCounters.remove(loopStart)
                                loopTargets.remove(loopStart)
                            }
                            pc = endLoop + 1
                        } else {
                            pc++
                        }
                    }

                    "action.continue_loop" -> {
                        val loopStart = table.continueToLoop[pc]
                        pc = loopStart ?: (pc + 1)
                    }

                    "action.stop_macro" -> {
                        logAction("Stopped macro execution")
                        return localVars
                    }

                    "action.wait_until_trigger" -> {
                        val waitType = action.getString("waitTriggerType", "trigger.app_launched")
                        val timeoutSecs = action.getDouble("timeoutSeconds", 300.0).coerceIn(0.0, 86400.0)
                        val matchValue = eval(action.getString("matchValue", "")).trim()
                        logAction("Waiting for $waitType (timeout ${timeoutSecs}s)")
                        val firedExtras = MacroEngine.awaitTrigger(waitType, timeoutSecs) { extras ->
                            if (matchValue.isEmpty()) {
                                true
                            } else {
                                extras.values.any { it.contains(matchValue, ignoreCase = true) }
                            }
                        }
                        if (firedExtras != null) {
                            currentTriggerCtx = currentTriggerCtx.copy(
                                extras = currentTriggerCtx.extras + firedExtras
                            )
                            logAction("Resumed after $waitType fired")
                        } else {
                            logAction("Wait Until Trigger timed out after ${timeoutSecs}s", level = "WARN")
                        }
                        pc++
                    }

                    "action.trigger_macro" -> {
                        val targetId = action.getString("targetMacroId").trim()
                        val targetMacro = db.getMacroById(targetId)
                        if (targetMacro != null) {
                            logAction("Triggering macro '${targetMacro.name}'")
                            runActions(
                                context,
                                db,
                                targetMacro,
                                currentTriggerCtx,
                                depth = depth + 1,
                                onLog = onLog
                            )
                        } else {
                            logAction("Target macro not found ($targetId)", level = "WARN")
                        }
                        pc++
                    }

                    "action.toggle_macro" -> {
                        val targetId = action.getString("targetMacroId").trim()
                        val mode = action.getString("state", "toggle").lowercase()
                        val targetMacro = db.getMacroById(targetId)
                        if (targetMacro != null) {
                            val next = when (mode) {
                                "enable" -> true
                                "disable" -> false
                                else -> !targetMacro.enabled
                            }
                            db.setMacroEnabled(targetId, next)
                            MacroEngine.rescheduleTimeTriggers(context)
                            MacroForegroundService.refresh(context)
                            MacroEngine.notifyMacrosChanged()
                            logAction("${if (next) "Enabled" else "Disabled"} macro '${targetMacro.name}'")
                        } else {
                            logAction("Macro not found ($targetId)", level = "WARN")
                        }
                        pc++
                    }

                    "action.cancel_macro" -> {
                        val targetId = action.getString("targetMacroId").trim()
                        val cancelled = MacroEngine.cancelMacroRuns(targetId)
                        logAction("Cancelled $cancelled running instance(s) of target macro")
                        pc++
                    }

                    "action.run_action_block" -> {
                        val blockId = action.getString("actionBlockId").trim()
                        val block = db.getMacroById(blockId)
                        if (block != null) {
                            val inputsRaw = eval(action.getString("inputsJson", ""))
                            val seed = mutableMapOf<String, String>()
                            if (inputsRaw.isNotBlank()) {
                                runCatching {
                                    val obj = JSONObject(inputsRaw)
                                    val keys = obj.keys()
                                    while (keys.hasNext()) {
                                        val k = keys.next()
                                        seed[k] = obj.optString(k, "")
                                    }
                                }
                            }
                            logAction("Running Action Block '${block.name}'")
                            val resultVars = runActions(
                                context,
                                db,
                                block,
                                currentTriggerCtx,
                                seedLocalVars = seed,
                                depth = depth + 1,
                                onLog = onLog
                            )
                            // Copy declared outputs back to caller localVars (or mapped names)
                            val outputsRaw = action.getString("outputsJson", "")
                            if (outputsRaw.isNotBlank()) {
                                runCatching {
                                    val mapObj = JSONObject(outputsRaw)
                                    val keys = mapObj.keys()
                                    while (keys.hasNext()) {
                                        val outKey = keys.next()
                                        val destVar = mapObj.optString(outKey, outKey).trim()
                                        if (destVar.isNotEmpty() && resultVars.containsKey(outKey)) {
                                            localVars[destVar] = resultVars[outKey] ?: ""
                                        }
                                    }
                                }
                            } else {
                                for (outKey in block.actionBlockOutputs) {
                                    if (resultVars.containsKey(outKey)) {
                                        localVars[outKey] = resultVars[outKey] ?: ""
                                    }
                                }
                            }
                        } else {
                            logAction("Action Block not found ($blockId)", level = "WARN")
                        }
                        pc++
                    }

                    "action.stopwatch" -> {
                        val swName = eval(action.getString("stopwatchName", "default")).trim()
                        val op = action.getString("operation", "start").lowercase()
                        if (swName.isNotEmpty()) {
                            val sw = db.applyStopwatchAction(swName, op)
                            val secs = sw.currentElapsedMs() / 1000L
                            logAction("Stopwatch '$swName' -> $op (${secs}s)")
                        }
                        pc++
                    }

                    else -> {
                        executeStandardAction(
                            context, db, macro, action, currentTriggerCtx, localVars, ::eval, ::logAction
                        )
                        pc++
                    }
                }
            } catch (ce: CancellationException) {
                throw ce
            } catch (e: Exception) {
                logAction("Action ${action.type} failed: ${e.message}", level = "ERROR")
                pc++
            }
        }

        return localVars
    }

    private suspend fun executeStandardAction(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        node: ComponentNode,
        triggerContext: TriggerContext,
        localVars: MutableMap<String, String>,
        eval: (String) -> String,
        logAction: (String, String, String) -> Unit
    ) {
        fun info(msg: String) = logAction(msg, "ACTION", "INFO")
        fun warn(msg: String) = logAction(msg, "ACTION", "WARN")

        when (node.type) {
            "action.show_notification" -> {
                val title = eval(node.getString("title", "MacroForge"))
                val body = eval(node.getString("body", "Macro executed"))
                showNotification(context, title, body)
                info("Notification shown: $title")
            }

            "action.toast" -> {
                val msg = eval(node.getString("message", "Macro executed"))
                Handler(Looper.getMainLooper()).post {
                    Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                }
                info("Toast: $msg")
            }

            "action.vibrate" -> {
                val pattern = node.getString("pattern", "short")
                vibrate(context, pattern)
                info("Vibrated ($pattern)")
            }

            "action.wait" -> {
                val seconds = node.getDouble("seconds", 1.0).coerceIn(0.1, 3600.0)
                info("Waiting ${seconds}s")
                delay((seconds * 1000).toLong())
            }

            "action.set_volume" -> {
                val streamName = node.getString("stream", "media")
                val percent = node.getInt("percent", 50).coerceIn(0, 100)
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val streamType = when (streamName.lowercase()) {
                    "ring" -> AudioManager.STREAM_RING
                    "notification" -> AudioManager.STREAM_NOTIFICATION
                    "alarm" -> AudioManager.STREAM_ALARM
                    "call" -> AudioManager.STREAM_VOICE_CALL
                    else -> AudioManager.STREAM_MUSIC
                }
                val maxVol = am.getStreamMaxVolume(streamType)
                val target = (maxVol * percent) / 100
                am.setStreamVolume(streamType, target, 0)
                if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
                    MacroWidgetUpdater.updateAllWidgets(context)
                }
                info("Set $streamName volume to $percent%")
            }

            "action.set_ringer_mode" -> {
                val mode = node.getString("mode", "vibrate").lowercase()
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val resolvedMode = if (mode == "cycle") {
                    when (am.ringerMode) {
                        AudioManager.RINGER_MODE_NORMAL -> "vibrate"
                        AudioManager.RINGER_MODE_VIBRATE ->
                            if (PermissionHelper.hasNotificationPolicyAccess(context)) "silent" else "normal"
                        else -> "normal"
                    }
                } else {
                    mode
                }
                when (resolvedMode) {
                    "normal" -> {
                        if (PermissionHelper.hasNotificationPolicyAccess(context)) {
                            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                        }
                        am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                    }
                    "full" -> {
                        if (PermissionHelper.hasNotificationPolicyAccess(context)) {
                            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                        }
                        am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                        am.setStreamVolume(
                            AudioManager.STREAM_RING,
                            am.getStreamMaxVolume(AudioManager.STREAM_RING),
                            0
                        )
                        am.setStreamVolume(
                            AudioManager.STREAM_NOTIFICATION,
                            am.getStreamMaxVolume(AudioManager.STREAM_NOTIFICATION),
                            0
                        )
                    }
                    "vibrate" -> am.ringerMode = AudioManager.RINGER_MODE_VIBRATE
                    "silent" -> {
                        if (PermissionHelper.hasNotificationPolicyAccess(context)) {
                            // AOSP ZenModeHelper workaround: VIBRATE -> SILENT directly stays internal VIBRATE
                            if (am.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
                                am.ringerMode = AudioManager.RINGER_MODE_NORMAL
                            }
                            am.ringerMode = AudioManager.RINGER_MODE_SILENT
                        } else {
                            warn("DND access required for Silent mode")
                            return
                        }
                    }
                    "dnd_priority" -> {
                        if (PermissionHelper.hasNotificationPolicyAccess(context)) {
                            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
                        } else {
                            warn("DND access required for Priority DND")
                            return
                        }
                    }
                    "dnd_none" -> {
                        if (PermissionHelper.hasNotificationPolicyAccess(context)) {
                            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_NONE)
                        } else {
                            warn("DND access required for Total Silence")
                            return
                        }
                    }
                }
                if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
                    MacroWidgetUpdater.updateAllWidgets(context)
                }
                info("Set ringer/DND mode to $resolvedMode")
            }

            "action.lock_screen" -> {
                val ok = MacroAccessibilityService.performSystemAction("lock_screen")
                if (ok) {
                    info("Locked device screen")
                } else {
                    warn("Lock Screen failed — enable MacroForge Accessibility Service")
                }
            }

            "action.set_brightness" -> {
                if (!Settings.System.canWrite(context)) {
                    warn("WRITE_SETTINGS permission required for brightness")
                    return
                }
                val auto = node.getBoolean("auto", false)
                if (auto) {
                    Settings.System.putInt(
                        context.contentResolver,
                        Settings.System.SCREEN_BRIGHTNESS_MODE,
                        Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
                    )
                    info("Set brightness to Auto")
                } else {
                    val pct = node.getInt("percent", 50).coerceIn(1, 100)
                    Settings.System.putInt(
                        context.contentResolver,
                        Settings.System.SCREEN_BRIGHTNESS_MODE,
                        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
                    )
                    Settings.System.putInt(
                        context.contentResolver,
                        Settings.System.SCREEN_BRIGHTNESS,
                        (pct * 255) / 100
                    )
                    info("Set brightness to $pct%")
                }
                if (MacroWidgetUpdater.hasAnyPinnedWidgets(context)) {
                    MacroWidgetUpdater.updateAllWidgets(context)
                }
            }

            "action.flashlight" -> {
                val state = node.getString("state", "toggle").lowercase()
                val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
                val cameraId = cm.cameraIdList.firstOrNull { id ->
                    cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
                }
                if (cameraId == null) {
                    warn("No camera flash available on device")
                    return
                }
                val next = when (state) {
                    "on" -> true
                    "off" -> false
                    else -> !torchEnabled
                }
                cm.setTorchMode(cameraId, next)
                torchEnabled = next
                info("Flashlight turned ${if (next) "ON" else "OFF"}")
            }

            "action.speak_text" -> {
                val text = eval(node.getString("text", "Macro triggered"))
                speakText(context, text)
                info("Spoke text: $text")
            }

            "action.launch_app" -> {
                val pkg = eval(node.getString("packageName")).trim()
                val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launchIntent)
                    info("Launched app: $pkg")
                } else {
                    warn("App not found or cannot be launched: $pkg")
                }
            }

            "action.open_url" -> {
                val url = eval(node.getString("url")).trim()
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
                info("Opened URL: $url")
            }

            "action.http_request" -> {
                val method = node.getString("method", "GET").uppercase()
                val urlStr = eval(node.getString("url")).trim()
                val bodyStr = eval(node.getString("body", ""))
                val headersRaw = eval(node.getString("headersJson", ""))
                val saveToVar = node.getString("saveToVariable", "").trim()

                val response = withContext(Dispatchers.IO) {
                    performHttpRequest(method, urlStr, headersRaw, bodyStr)
                }
                if (saveToVar.isNotBlank()) {
                    db.upsertVariable(MacroVariable(name = saveToVar, type = "STRING", value = response.second))
                }
                info("HTTP $method $urlStr -> ${response.first}")
            }

            "action.set_variable" -> {
                val varName = node.getString("variableName").trim()
                val varType = node.getString("variableType", "STRING").uppercase()
                val scope = node.getString("scope", "global").lowercase()
                val op = node.getString("operation", "set").lowercase()
                val rawValue = eval(node.getString("value", ""))
                if (varName.isNotBlank()) {
                    val existingVal = if (scope == "local") {
                        localVars[varName] ?: ""
                    } else {
                        db.getVariable(varName)?.value ?: ""
                    }
                    val computed = computeNextVariableValue(existingVal, rawValue, op)
                    if (scope == "local") {
                        localVars[varName] = computed
                    } else {
                        db.upsertVariable(MacroVariable(name = varName, type = varType, value = computed))
                        if (triggerContext.triggerType != "trigger.variable_changed") {
                            MacroEngine.dispatchTrigger(
                                context,
                                "trigger.variable_changed",
                                extras = mapOf("var_name" to varName, "var_value" to computed)
                            ) { trig ->
                                val filter = trig.getString("variableName").trim()
                                filter.isEmpty() || filter.equals(varName, ignoreCase = true)
                            }
                        }
                    }
                    info("Set $scope variable '$varName' ($op) = $computed")
                }
            }

            "action.set_mode" -> {
                val mode = eval(node.getString("mode", "Standard")).trim()
                if (mode.isNotBlank()) {
                    val prevMode = db.getCurrentMode()
                    val statusMsg = DeviceModesHelper.activateMode(context, mode)
                    MacroForegroundService.refresh(context)
                    info(statusMsg)
                    if (!prevMode.equals(mode, ignoreCase = true) &&
                        triggerContext.triggerType != "trigger.mode_changed"
                    ) {
                        MacroEngine.dispatchTrigger(
                            context,
                            "trigger.mode_changed",
                            extras = mapOf("mode" to mode, "prev_mode" to prevMode)
                        ) { trig ->
                            val filter = trig.getString("mode").trim()
                            filter.isEmpty() || filter.equals(mode, ignoreCase = true)
                        }
                    }
                }
            }

            "action.log_message" -> {
                val msg = eval(node.getString("message", ""))
                logAction(msg, "USER", "INFO")
            }

            "action.ui_click_text" -> {
                val targetText = eval(node.getString("text", "")).trim()
                val longClick = node.getBoolean("longClick", false)
                val clicked = MacroAccessibilityService.clickNodeByText(targetText, longClick)
                if (clicked) {
                    info("UI ${if (longClick) "long-clicked" else "clicked"} text: '$targetText'")
                } else {
                    warn("UI click '$targetText' skipped (Accessibility disabled, Banking Mode active, or text not found)")
                }
            }

            "action.ui_click_coords" -> {
                val x = node.getDouble("x", 500.0).toFloat()
                val y = node.getDouble("y", 500.0).toFloat()
                val longClick = node.getBoolean("longClick", false)
                val ok = MacroAccessibilityService.clickAtCoordinates(x, y, longClick)
                if (ok) info("UI tapped ($x, $y)") else warn("UI tap skipped (Accessibility disabled)")
            }

            "action.ui_swipe" -> {
                val dir = node.getString("direction", "up")
                val sx = node.getDouble("startX", 500.0).toFloat()
                val sy = node.getDouble("startY", 1200.0).toFloat()
                val ex = node.getDouble("endX", 500.0).toFloat()
                val ey = node.getDouble("endY", 400.0).toFloat()
                val dur = node.getInt("durationMs", 300).toLong()
                val ok = MacroAccessibilityService.swipeGesture(dir, sx, sy, ex, ey, dur)
                if (ok) info("UI swiped ($dir)") else warn("UI swipe skipped (Accessibility disabled)")
            }

            "action.ui_set_text" -> {
                val target = eval(node.getString("targetHint", "")).trim()
                val value = eval(node.getString("text", ""))
                val ok = MacroAccessibilityService.setTextOnNode(target, value)
                if (ok) info("UI set text on '${target.ifEmpty { "focused input" }}'")
                else warn("UI set text skipped (Accessibility disabled or no editable field)")
            }

            "action.ui_read_screen" -> {
                val saveToVar = node.getString("saveToVariable", "screenText").trim()
                val screenText = MacroAccessibilityService.readVisibleScreenText()
                if (screenText != null && saveToVar.isNotEmpty()) {
                    db.upsertVariable(MacroVariable(name = saveToVar, type = "STRING", value = screenText))
                    info("Read screen text (${screenText.length} chars) into '$saveToVar'")
                } else {
                    warn("Read screen skipped (Accessibility disabled)")
                }
            }

            "action.global_action" -> {
                val actionName = node.getString("actionName", "back")
                val ok = MacroAccessibilityService.performSystemAction(actionName)
                if (ok) info("Performed global action: $actionName")
                else warn("Global action '$actionName' failed (Accessibility disabled)")
            }

            "action.developer_options" -> {
                if (!PermissionHelper.hasWriteSecureSettings(context)) {
                    warn("WRITE_SECURE_SETTINGS required (grant once via ADB) to toggle Developer Options")
                    return
                }
                val state = node.getString("state", "off").lowercase()
                val manageAdb = node.getBoolean("manageAdb", true)
                val resolver = context.contentResolver
                val currentlyOn = Settings.Global.getInt(
                    resolver,
                    Settings.Global.DEVELOPMENT_SETTINGS_ENABLED,
                    0
                ) == 1
                val nextOn = when (state) {
                    "on" -> true
                    "off" -> false
                    else -> !currentlyOn
                }
                val errors = mutableListOf<String>()
                if (nextOn) {
                    runCatching {
                        Settings.Global.putInt(resolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 1)
                    }.onFailure { errors.add("dev:${it.message}") }
                    if (manageAdb) {
                        runCatching {
                            Settings.Global.putInt(resolver, Settings.Global.ADB_ENABLED, 1)
                        }.onFailure { errors.add("adb:${it.message}") }
                        if (db.getSetting("restore_adb_wifi", "false") == "true") {
                            runCatching {
                                Settings.Global.putInt(resolver, "adb_wifi_enabled", 1)
                            }.onFailure { errors.add("wifiAdb:${it.message}") }
                            db.setSetting("restore_adb_wifi", "false")
                        }
                    }
                } else {
                    val wifiAdbWasOn = if (manageAdb) {
                        Settings.Global.getInt(resolver, "adb_wifi_enabled", 0) == 1
                    } else {
                        false
                    }
                    // Disable Developer Options FIRST so banking apps checking on launch see 0 immediately
                    runCatching {
                        Settings.Global.putInt(resolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0)
                    }.onFailure { errors.add("dev:${it.message}") }
                    if (manageAdb) {
                        if (wifiAdbWasOn) {
                            db.setSetting("restore_adb_wifi", "true")
                        }
                        runCatching {
                            Settings.Global.putInt(resolver, "adb_wifi_enabled", 0)
                        }.onFailure { errors.add("wifiAdb:${it.message}") }
                        runCatching {
                            Settings.Global.putInt(resolver, Settings.Global.ADB_ENABLED, 0)
                        }.onFailure { errors.add("adb:${it.message}") }
                    }
                }

                val devAfter = Settings.Global.getInt(resolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, -1)
                val adbAfter = Settings.Global.getInt(resolver, Settings.Global.ADB_ENABLED, -1)
                val wifiAfter = Settings.Global.getInt(resolver, "adb_wifi_enabled", -1)
                val errSuffix = if (errors.isNotEmpty()) " | errors: ${errors.joinToString(", ")}" else ""
                logAction(
                    "Dev Options ${if (nextOn) "ON" else "OFF"} -> dev=$devAfter, adb=$adbAfter, wifiAdb=$wifiAfter$errSuffix",
                    "ACTION",
                    if (errors.isEmpty()) "INFO" else "WARN"
                )
            }

            "action.usb_debugging" -> {
                if (!PermissionHelper.hasWriteSecureSettings(context)) {
                    warn("WRITE_SECURE_SETTINGS required (grant once via ADB) to toggle USB Debugging")
                    return
                }
                val state = node.getString("state", "toggle").lowercase()
                val resolver = context.contentResolver
                val currentlyOn = Settings.Global.getInt(resolver, Settings.Global.ADB_ENABLED, 0) == 1
                val nextOn = when (state) {
                    "on" -> true
                    "off" -> false
                    else -> !currentlyOn
                }
                if (nextOn) {
                    Settings.Global.putInt(resolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 1)
                }
                Settings.Global.putInt(resolver, Settings.Global.ADB_ENABLED, if (nextOn) 1 else 0)
                info("USB Debugging turned ${if (nextOn) "ON" else "OFF"}")
            }

            "action.banking_mode" -> {
                val state = node.getString("state", "toggle").lowercase()
                val currentlyOn = BankingModeManager.isBankingModeActive(context)
                val nextOn = when (state) {
                    "on" -> true
                    "off" -> false
                    else -> !currentlyOn
                }
                if (nextOn) {
                    BankingModeManager.enterBankingMode(context, "Macro: ${macro.name}")
                } else {
                    BankingModeManager.exitBankingMode(context, "Macro: ${macro.name}")
                }
                MacroForegroundService.refresh(context)
                info("Banking Mode turned ${if (nextOn) "ON" else "OFF"}")
            }

            "action.system_setting" -> {
                val table = node.getString("table", "global").lowercase()
                val key = eval(node.getString("key", "")).trim()
                val valueType = node.getString("valueType", "int").lowercase()
                val valueStr = eval(node.getString("value", "")).trim()
                if (key.isEmpty()) {
                    warn("System Setting skipped: empty key")
                    return
                }
                if (table == "system") {
                    if (!Settings.System.canWrite(context)) {
                        warn("WRITE_SETTINGS permission required for System table")
                        return
                    }
                } else if (!PermissionHelper.hasWriteSecureSettings(context)) {
                    warn("WRITE_SECURE_SETTINGS permission required for $table table")
                    return
                }
                val resolver = context.contentResolver
                when (table) {
                    "system" -> when (valueType) {
                        "int" -> Settings.System.putInt(resolver, key, valueStr.toInt())
                        "float" -> Settings.System.putFloat(resolver, key, valueStr.toFloat())
                        else -> Settings.System.putString(resolver, key, valueStr)
                    }
                    "secure" -> when (valueType) {
                        "int" -> Settings.Secure.putInt(resolver, key, valueStr.toInt())
                        "float" -> Settings.Secure.putFloat(resolver, key, valueStr.toFloat())
                        else -> Settings.Secure.putString(resolver, key, valueStr)
                    }
                    else -> when (valueType) {
                        "int" -> Settings.Global.putInt(resolver, key, valueStr.toInt())
                        "float" -> Settings.Global.putFloat(resolver, key, valueStr.toFloat())
                        else -> Settings.Global.putString(resolver, key, valueStr)
                    }
                }
                info("Set $table.$key = $valueStr")
            }

            // --- Phase 3 Actions ---
            "action.media_control" -> {
                val cmd = node.getString("command", "play_pause").lowercase()
                val keyCode = when (cmd) {
                    "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
                    "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
                    "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
                    "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
                    "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
                    else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                }
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val now = SystemClock.uptimeMillis()
                am.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
                am.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
                info("Media control: $cmd")
            }

            "action.set_clipboard" -> {
                val text = eval(node.getString("text", ""))
                Handler(Looper.getMainLooper()).post {
                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("MacroForge", text))
                }
                info("Copied to clipboard (${text.length} chars)")
            }

            "action.clear_notifications" -> {
                val targets = buildSet {
                    addAll(node.getStringList("packageNames"))
                    val single = node.getString("packageName").trim()
                    if (single.isNotEmpty()) add(single)
                }
                val kw = eval(node.getString("keyword", "")).trim()
                val cleared = MacroNotificationListenerService.clearNotifications(targets, kw)
                if (cleared < 0) {
                    warn("Notification Access required to clear notifications")
                } else {
                    info("Cleared $cleared notification(s)")
                }
            }

            "action.screen_timeout" -> {
                if (!Settings.System.canWrite(context)) {
                    warn("WRITE_SETTINGS permission required for Screen Timeout")
                    return
                }
                val secs = node.getInt("seconds", 60).coerceIn(15, 1800)
                Settings.System.putInt(
                    context.contentResolver,
                    Settings.System.SCREEN_OFF_TIMEOUT,
                    secs * 1000
                )
                info("Set screen timeout to ${secs}s")
            }

            "action.auto_rotate" -> {
                if (!Settings.System.canWrite(context)) {
                    warn("WRITE_SETTINGS permission required for Auto-Rotate")
                    return
                }
                val state = node.getString("state", "toggle").lowercase()
                val cur = Settings.System.getInt(
                    context.contentResolver,
                    Settings.System.ACCELEROMETER_ROTATION,
                    0
                ) == 1
                val next = when (state) {
                    "on" -> true
                    "off" -> false
                    else -> !cur
                }
                Settings.System.putInt(
                    context.contentResolver,
                    Settings.System.ACCELEROMETER_ROTATION,
                    if (next) 1 else 0
                )
                info("Auto-Rotate turned ${if (next) "ON" else "OFF"}")
            }

            "action.keep_awake" -> {
                val secs = node.getInt("seconds", 300).coerceIn(0, 7200)
                runCatching {
                    if (activeWakeLock?.isHeld == true) activeWakeLock?.release()
                }
                if (secs == 0) {
                    info("Released Keep Screen Awake lock")
                } else {
                    val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                    @Suppress("DEPRECATION")
                    val wl = pm.newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
                        "MacroForge::KeepAwake"
                    )
                    wl.acquire(secs * 1000L)
                    activeWakeLock = wl
                    info("Keeping screen awake for ${secs}s")
                }
            }

            "action.wake_on_lan" -> {
                val mac = eval(node.getString("macAddress", "")).trim()
                val broadcast = eval(node.getString("broadcastIp", "255.255.255.255")).trim()
                    .ifEmpty { "255.255.255.255" }
                if (mac.isEmpty()) {
                    warn("Wake-on-LAN skipped: MAC address is empty")
                } else {
                    withContext(Dispatchers.IO) {
                        com.macroforge.network.LanScannerHelper.sendWakeOnLan(mac, broadcast)
                    }
                    info("Sent Wake-on-LAN magic packet to $mac")
                }
            }

            "action.file_operation" -> {
                val op = node.getString("operation", "write").lowercase()
                val rawName = eval(node.getString("fileName", "notes.txt")).trim()
                val safeName = rawName.replace("..", "").trimStart('/').ifEmpty { "notes.txt" }
                val content = eval(node.getString("content", ""))
                val saveToVar = node.getString("saveToVariable", "").trim()
                val baseDir = context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: context.filesDir
                val targetFile = File(baseDir, safeName)
                targetFile.parentFile?.mkdirs()

                withContext(Dispatchers.IO) {
                    when (op) {
                        "write" -> targetFile.writeText(content)
                        "append" -> targetFile.appendText(content + "\n")
                        "read" -> {
                            val text = if (targetFile.exists()) targetFile.readText() else ""
                            if (saveToVar.isNotEmpty()) {
                                db.upsertVariable(MacroVariable(name = saveToVar, type = "STRING", value = text))
                            }
                        }
                        "delete" -> if (targetFile.exists()) targetFile.delete()
                    }
                }
                info("File $op: $safeName")
            }

            "action.send_intent" -> {
                val target = node.getString("target", "broadcast").lowercase()
                val actionStr = eval(node.getString("intentAction", "")).trim()
                val pkg = eval(node.getString("packageName", "")).trim()
                val extrasRaw = eval(node.getString("extrasJson", ""))
                if (actionStr.isEmpty()) {
                    warn("Send Intent skipped: empty action")
                    return
                }
                val intent = Intent(actionStr)
                if (pkg.isNotEmpty()) intent.setPackage(pkg)
                if (extrasRaw.isNotBlank()) {
                    runCatching {
                        val obj = JSONObject(extrasRaw)
                        val keys = obj.keys()
                        while (keys.hasNext()) {
                            val k = keys.next()
                            when (val v = obj.get(k)) {
                                is Boolean -> intent.putExtra(k, v)
                                is Int -> intent.putExtra(k, v)
                                is Double -> intent.putExtra(k, v)
                                else -> intent.putExtra(k, v.toString())
                            }
                        }
                    }
                }
                if (target == "activity") {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                } else {
                    context.sendBroadcast(intent)
                }
                info("Sent $target intent: $actionStr")
            }

            "action.play_sound" -> {
                val soundType = node.getString("soundType", "notification").lowercase()
                val typeInt = when (soundType) {
                    "ringtone" -> RingtoneManager.TYPE_RINGTONE
                    "alarm" -> RingtoneManager.TYPE_ALARM
                    else -> RingtoneManager.TYPE_NOTIFICATION
                }
                val uri = RingtoneManager.getDefaultUri(typeInt)
                if (uri != null) {
                    val ringtone = RingtoneManager.getRingtone(context, uri)
                    ringtone?.play()
                    info("Played $soundType sound")
                } else {
                    warn("No default $soundType sound found")
                }
            }

            // --- Phase 5 Actions ---
            "action.get_location" -> {
                val loc = GeofenceMonitor.getLastKnownLocation(context)
                val saveToVar = node.getString("saveToVariable", "").trim()
                if (loc != null) {
                    val coords = String.format(Locale.US, "%.6f,%.6f", loc.latitude, loc.longitude)
                    if (saveToVar.isNotEmpty()) {
                        db.upsertVariable(MacroVariable(name = saveToVar, type = "STRING", value = coords))
                    }
                    info("Location captured: $coords")
                } else {
                    warn("Location unavailable (grant Location permission & enable GPS)")
                }
            }

            "action.record_audio" -> {
                val operation = node.getString("operation", "start").lowercase()
                if (operation == "stop") {
                    stopAudioRecording()
                    info("Stopped audio recording")
                    return
                }
                if (!PermissionHelper.hasRecordAudio(context)) {
                    warn("Microphone permission required to record audio")
                    return
                }
                val durationSecs = node.getInt("durationSeconds", 15).coerceIn(3, 600)
                val dir = File(
                    context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: context.filesDir,
                    "Recordings"
                )
                dir.mkdirs()
                val outFile = File(dir, "rec_${System.currentTimeMillis()}.m4a")
                stopAudioRecording()
                val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    MediaRecorder(context)
                } else {
                    @Suppress("DEPRECATION")
                    MediaRecorder()
                }
                recorder.apply {
                    setAudioSource(MediaRecorder.AudioSource.MIC)
                    setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                    setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                    setOutputFile(outFile.absolutePath)
                    prepare()
                    start()
                }
                activeRecorder = recorder
                info("Recording audio for ${durationSecs}s -> ${outFile.name}")
                delay(durationSecs * 1000L)
                if (activeRecorder === recorder) {
                    stopAudioRecording()
                    info("Finished recording: ${outFile.name}")
                }
            }

            "action.open_android_settings" -> {
                val targetAction = eval(node.getString("settingsAction", "android.settings.APPLICATION_DEVELOPMENT_SETTINGS")).trim()
                val targetComp = eval(node.getString("settingsComponent", "")).trim()
                val ok = ShortcutActivity.launchSettingsTarget(context, targetAction, targetComp)
                if (ok) {
                    info("Opened Android Settings: ${targetAction.ifEmpty { targetComp }}")
                } else {
                    warn("Could not open Settings target: ${targetAction.ifEmpty { targetComp }}")
                }
            }

            "action.refresh_widgets" -> {
                MacroWidgetUpdater.updateAllWidgets(context)
                info("Refreshed all MacroForge Home Screen widgets")
            }

            "action.run_linux_command" -> {
                val cmd = eval(node.getString("command", "")).trim()
                val workDir = eval(node.getString("workDir", "/root")).trim().ifEmpty { "/root" }
                val saveVar = node.getString("saveToVariable", "").trim()
                val timeoutSecs = node.getInt("timeoutSeconds", 30).coerceIn(2, 180)
                if (cmd.isEmpty()) {
                    warn("Run Linux Command skipped: empty command")
                    return
                }
                if (!AlpineLinuxManager.isInstalled(context)) {
                    warn("Alpine Linux is not installed yet — open Linux Terminal in MacroForge to download it first")
                    return
                }
                val res = withContext(Dispatchers.IO) {
                    AlpineLinuxManager.runCommandSync(context, cmd, workDir, timeoutSecs)
                }
                if (saveVar.isNotEmpty()) {
                    val outText = res.output.ifEmpty { res.error }
                    if (localVars.containsKey(saveVar)) {
                        localVars[saveVar] = outText
                    } else {
                        db.upsertVariable(MacroVariable(saveVar, "STRING", outText))
                    }
                }
                if (res.exitCode == 0) {
                    val snippet = res.output.replace("\n", " ").take(120)
                    info("Linux cmd OK (exit 0)${if (snippet.isNotEmpty()) ": $snippet" else ""}")
                } else {
                    val errText = (res.error.ifEmpty { res.output }).replace("\n", " ").take(140)
                    warn("Linux cmd exited ${res.exitCode}: $errText")
                }
            }

            else -> {
                warn("Unknown action type: ${node.type}")
            }
        }
    }

    private fun stopAudioRecording() {
        runCatching {
            activeRecorder?.stop()
        }
        runCatching {
            activeRecorder?.release()
        }
        activeRecorder = null
    }

    internal fun computeNextVariableValue(existing: String, operand: String, op: String): String {
        return when (op) {
            "increment" -> {
                val base = existing.toDoubleOrNull() ?: 0.0
                val delta = operand.toDoubleOrNull() ?: 1.0
                MathEvaluator.evaluate("${base}+${delta}") ?: (base + delta).toString()
            }
            "decrement" -> {
                val base = existing.toDoubleOrNull() ?: 0.0
                val delta = operand.toDoubleOrNull() ?: 1.0
                MathEvaluator.evaluate("${base}-${delta}") ?: (base - delta).toString()
            }
            "toggle_boolean" -> {
                val cur = existing.equals("true", ignoreCase = true) || existing == "1"
                (!cur).toString()
            }
            "append" -> existing + operand
            else -> operand
        }
    }

    private fun showNotification(context: Context, title: String, body: String) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                ACTION_NOTIF_CHANNEL,
                "Macro Notifications",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            nm.createNotificationChannel(ch)
        }
        val notif = NotificationCompat.Builder(context, ACTION_NOTIF_CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_macroforge)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .build()
        nm.notify(notifCounter.incrementAndGet(), notif)
    }

    private fun vibrate(context: Context, pattern: String) {
        val timings = when (pattern.lowercase()) {
            "long" -> longArrayOf(0, 600)
            "double" -> longArrayOf(0, 180, 120, 180)
            "sos" -> longArrayOf(0, 120, 100, 120, 100, 120, 200, 300, 100, 300, 100, 300)
            else -> longArrayOf(0, 200)
        }
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(timings, -1))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(timings, -1)
        }
    }

    private fun speakText(context: Context, text: String) {
        Handler(Looper.getMainLooper()).post {
            if (tts == null) {
                tts = TextToSpeech(context.applicationContext) { status ->
                    if (status == TextToSpeech.SUCCESS) {
                        tts?.language = Locale.getDefault()
                        ttsReady = true
                        tts?.speak(text, TextToSpeech.QUEUE_ADD, null, "mf_${System.currentTimeMillis()}")
                    }
                }
            } else if (ttsReady) {
                tts?.speak(text, TextToSpeech.QUEUE_ADD, null, "mf_${System.currentTimeMillis()}")
            }
        }
    }

    private fun performHttpRequest(
        method: String,
        urlStr: String,
        headersJson: String,
        body: String
    ): Pair<Int, String> {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 15000
            doInput = true
        }
        if (headersJson.isNotBlank()) {
            runCatching {
                val obj = JSONObject(headersJson)
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    conn.setRequestProperty(k, obj.optString(k))
                }
            }
        }
        if (method in listOf("POST", "PUT", "PATCH") && body.isNotBlank()) {
            conn.doOutput = true
            if (conn.getRequestProperty("Content-Type") == null) {
                conn.setRequestProperty("Content-Type", "application/json")
            }
            OutputStreamWriter(conn.outputStream).use { it.write(body) }
        }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
        conn.disconnect()
        return Pair(code, text.take(4096))
    }
}
