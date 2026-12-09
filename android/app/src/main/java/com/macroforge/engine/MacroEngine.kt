package com.macroforge.engine

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.macroforge.data.ComponentNode
import com.macroforge.data.LogEntry
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroDefinition
import com.macroforge.data.TriggerContext
import com.macroforge.services.MacroAlarmReceiver
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList

object MacroEngine {

    private data class TriggerWaiter(
        val triggerType: String,
        val matcher: (Map<String, String>) -> Boolean,
        val deferred: CompletableDeferred<Map<String, String>>
    )

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val logListeners = CopyOnWriteArrayList<(LogEntry) -> Unit>()
    private val macroListeners = CopyOnWriteArrayList<() -> Unit>()
    private val activeJobs = ConcurrentHashMap<String, CopyOnWriteArrayList<Job>>()
    private val triggerWaiters = CopyOnWriteArrayList<TriggerWaiter>()

    fun addLogListener(listener: (LogEntry) -> Unit) {
        logListeners.add(listener)
    }

    fun removeLogListener(listener: (LogEntry) -> Unit) {
        logListeners.remove(listener)
    }

    fun addMacroChangeListener(listener: () -> Unit) {
        macroListeners.add(listener)
    }

    fun removeMacroChangeListener(listener: () -> Unit) {
        macroListeners.remove(listener)
    }

    fun notifyMacrosChanged() {
        macroListeners.forEach { runCatching { it() } }
    }

    internal fun emitLog(entry: LogEntry) {
        logListeners.forEach { runCatching { it(entry) } }
    }

    fun logSystem(context: Context, message: String, level: String = "INFO") {
        val db = MacroDatabase.getInstance(context)
        val entry = db.insertLog(LogEntry(level = level, category = "SYSTEM", message = message))
        emitLog(entry)
    }

    /**
     * Suspends until a matching trigger fires (used by action.wait_until_trigger) or timeout expires.
     * Returns the trigger extras map if fired, or null on timeout.
     */
    suspend fun awaitTrigger(
        triggerType: String,
        timeoutSeconds: Double,
        matcher: (Map<String, String>) -> Boolean
    ): Map<String, String>? {
        val deferred = CompletableDeferred<Map<String, String>>()
        val waiter = TriggerWaiter(triggerType, matcher, deferred)
        triggerWaiters.add(waiter)
        return try {
            if (timeoutSeconds > 0.0) {
                withTimeoutOrNull((timeoutSeconds * 1000.0).toLong()) { deferred.await() }
            } else {
                deferred.await()
            }
        } finally {
            triggerWaiters.remove(waiter)
        }
    }

    fun cancelMacroRuns(macroId: String): Int {
        val jobs = activeJobs.remove(macroId) ?: return 0
        var count = 0
        for (job in jobs) {
            if (job.isActive) {
                job.cancel()
                count++
            }
        }
        return count
    }

    fun dispatchTrigger(
        context: Context,
        triggerType: String,
        extras: Map<String, String> = emptyMap(),
        matcher: (ComponentNode) -> Boolean
    ) {
        // Wake up any Wait Until Trigger waiters first
        if (triggerWaiters.isNotEmpty()) {
            for (waiter in triggerWaiters) {
                if (waiter.triggerType == triggerType && waiter.matcher(extras)) {
                    waiter.deferred.complete(extras)
                }
            }
        }

        val db = MacroDatabase.getInstance(context)
        if (!db.isEngineEnabled()) return

        val enabledMacros = db.getEnabledMacros()
        val triggerCtx = TriggerContext(triggerType = triggerType, extras = extras)

        for (macro in enabledMacros) {
            val matchedTrigger = macro.triggers.firstOrNull { node ->
                node.enabled && node.type == triggerType && matcher(node)
            } ?: continue

            executeMacroIfConstraintsPass(
                context,
                db,
                macro,
                matchedTrigger,
                triggerCtx.copy(triggerId = matchedTrigger.id)
            )
        }
    }

    private fun executeMacroIfConstraintsPass(
        context: Context,
        db: MacroDatabase,
        macro: MacroDefinition,
        matchedTrigger: ComponentNode,
        triggerCtx: TriggerContext
    ) {
        launchTrackedJob(macro.id) {
            val passed = ConstraintEvaluator.evaluateAll(context, db, macro, macro.localVariables)
            if (!passed) {
                if (!macro.excludeFromLog) {
                    val entry = db.insertLog(
                        LogEntry(
                            category = "CONSTRAINT",
                            macroId = macro.id,
                            macroName = macro.name,
                            message = "Blocked by constraints (${macro.constraintLogic}) for trigger ${matchedTrigger.type}"
                        )
                    )
                    emitLog(entry)
                }
                return@launchTrackedJob
            }

            db.updateLastTriggered(macro.id)
            if (!macro.excludeFromLog) {
                val entry = db.insertLog(
                    LogEntry(
                        category = "TRIGGER",
                        macroId = macro.id,
                        macroName = macro.name,
                        message = "Triggered by ${matchedTrigger.type}"
                    )
                )
                emitLog(entry)
            }
            notifyMacrosChanged()

            ActionRunner.runActions(context, db, macro, triggerCtx) { logEntry ->
                emitLog(logEntry)
            }
        }
    }

    fun testRunMacro(
        context: Context,
        macroId: String,
        simulatedTriggerId: String = ""
    ): Boolean {
        val db = MacroDatabase.getInstance(context)
        val macro = db.getMacroById(macroId) ?: return false
        val cleanTriggerId = simulatedTriggerId.trim()
        val matchedTrigger = if (cleanTriggerId.isNotEmpty()) {
            macro.triggers.firstOrNull { it.id == cleanTriggerId }
        } else {
            null
        }
        launchTrackedJob(macro.id) {
            db.updateLastTriggered(macro.id)
            val label = matchedTrigger?.type ?: "all actions"
            val entry = db.insertLog(
                LogEntry(
                    category = "TRIGGER",
                    macroId = macro.id,
                    macroName = macro.name,
                    message = "Manual Test Run started ($label)"
                )
            )
            emitLog(entry)
            notifyMacrosChanged()
            ActionRunner.runActions(
                context,
                db,
                macro,
                TriggerContext(
                    triggerType = matchedTrigger?.type ?: "trigger.manual_test",
                    triggerId = matchedTrigger?.id ?: ""
                )
            ) { logEntry -> emitLog(logEntry) }
        }
        return true
    }

    private fun launchTrackedJob(macroId: String, block: suspend () -> Unit) {
        val bucket = activeJobs.computeIfAbsent(macroId) { CopyOnWriteArrayList() }
        lateinit var job: Job
        job = scope.launch {
            try {
                block()
            } finally {
                bucket.remove(job)
            }
        }
        bucket.add(job)
    }

    fun rescheduleTimeTriggers(context: Context) {
        val db = MacroDatabase.getInstance(context)
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val macros = db.getAllMacros()

        for (macro in macros) {
            for (trigger in macro.triggers) {
                if (trigger.type != "trigger.time_of_day" && trigger.type != "trigger.regular_interval") {
                    continue
                }
                val reqCode = (macro.id + ":" + trigger.id).hashCode()
                val intent = Intent(context, MacroAlarmReceiver::class.java).apply {
                    putExtra("macroId", macro.id)
                    putExtra("triggerId", trigger.id)
                    putExtra("triggerType", trigger.type)
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    reqCode,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                am.cancel(pi)

                if (!db.isEngineEnabled() || !macro.enabled || !trigger.enabled || macro.isActionBlock) {
                    continue
                }

                val nextFireMs = if (trigger.type == "trigger.regular_interval") {
                    val mins = trigger.getInt("intervalMinutes", 15).coerceIn(1, 1440)
                    System.currentTimeMillis() + mins * 60_000L
                } else {
                    val hour = trigger.getInt("hour", 8).coerceIn(0, 23)
                    val minute = trigger.getInt("minute", 0).coerceIn(0, 59)
                    computeNextAlarmMillis(hour, minute)
                }

                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextFireMs, pi)
                    } else {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextFireMs, pi)
                    }
                } catch (_: SecurityException) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextFireMs, pi)
                }
            }
        }
    }

    private fun computeNextAlarmMillis(hour: Int, minute: Int): Long {
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        if (cal.timeInMillis <= System.currentTimeMillis() + 1000L) {
            cal.add(Calendar.DAY_OF_YEAR, 1)
        }
        return cal.timeInMillis
    }
}
