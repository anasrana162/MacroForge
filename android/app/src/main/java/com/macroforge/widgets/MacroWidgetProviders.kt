package com.macroforge.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.AlarmClock
import android.widget.Toast
import com.macroforge.MainActivity
import com.macroforge.ShortcutActivity
import com.macroforge.data.MacroDatabase
import com.macroforge.data.MacroVariable
import com.macroforge.engine.MacroEngine
import com.macroforge.services.MacroForegroundService
import com.macroforge.system.BankingModeManager
import com.macroforge.system.DeviceModesHelper

class MacroControlPanelWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, mgr: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            MacroWidgetUpdater.updateControlPanelWidget(context, mgr, id)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        MacroWidgetUpdater.onWidgetActiveOrResized(context, appWidgetId)
        MacroWidgetUpdater.updateControlPanelWidget(context, mgr, appWidgetId, newOptions)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        for (id in appWidgetIds) MacroWidgetUpdater.onWidgetDeletedByLauncher(context, id)
    }
}

class MacroClockWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, mgr: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            MacroWidgetUpdater.updateClockWidget(context, mgr, id)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        mgr: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        MacroWidgetUpdater.onWidgetActiveOrResized(context, appWidgetId)
        MacroWidgetUpdater.updateClockWidget(context, mgr, appWidgetId, newOptions)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        for (id in appWidgetIds) MacroWidgetUpdater.onWidgetDeletedByLauncher(context, id)
    }
}

class WidgetPinReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val designId = intent.getStringExtra(EXTRA_DESIGN_ID)?.trim().orEmpty()
        val appWidgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        )
        if (designId.isNotEmpty() && appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            MacroDatabase.getInstance(context).bindAppWidgetId(appWidgetId, designId)
            MacroWidgetUpdater.updateAllWidgets(context)
        }
    }

    companion object {
        const val ACTION_WIDGET_PINNED = "com.macroforge.WIDGET_PINNED"
        const val EXTRA_DESIGN_ID = "design_id"
    }
}

class WidgetActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val type = intent.getStringExtra("type")?.trim().orEmpty()
        val target = intent.getStringExtra("target")?.trim().orEmpty()
        val extra = intent.getStringExtra("extra")?.trim().orEmpty()

        when (type) {
            "macro" -> {
                if (target.isNotEmpty()) {
                    if (!MacroForegroundService.isRunning) {
                        runCatching { MacroForegroundService.start(context.applicationContext) }
                    }
                    MacroEngine.testRunMacro(context.applicationContext, target)
                }
            }
            "folder", "file_manager" -> {
                val path = target.ifEmpty { "/storage/emulated/0" }
                val launch = Intent(context, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    putExtra(MainActivity.EXTRA_OPEN_FOLDER_PATH, path)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                context.startActivity(launch)
            }
            "settings" -> {
                ShortcutActivity.launchSettingsTarget(context, target, extra)
            }
            "mode" -> {
                val modeName = target.ifEmpty { "Standard" }
                DeviceModesHelper.activateMode(context.applicationContext, modeName)
                MacroForegroundService.refresh(context.applicationContext)
                MacroEngine.notifyMacrosChanged()
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "banking" -> {
                val active = BankingModeManager.isBankingModeActive(context.applicationContext)
                if (active) {
                    BankingModeManager.exitBankingMode(context.applicationContext, "Home Widget")
                } else {
                    BankingModeManager.enterBankingMode(context.applicationContext, "Home Widget")
                }
                MacroForegroundService.refresh(context.applicationContext)
                MacroEngine.notifyMacrosChanged()
                MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
            }
            "var_toggle" -> {
                if (target.isNotEmpty()) {
                    val db = MacroDatabase.getInstance(context.applicationContext)
                    val cur = db.getVariable(target)?.value.equals("true", ignoreCase = true)
                    db.upsertVariable(MacroVariable(target, "BOOLEAN", (!cur).toString()))
                    MacroEngine.notifyMacrosChanged()
                    MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
                }
            }
            "var_inc" -> {
                if (target.isNotEmpty()) {
                    val db = MacroDatabase.getInstance(context.applicationContext)
                    val cur = db.getVariable(target)?.value?.toIntOrNull() ?: 0
                    db.upsertVariable(MacroVariable(target, "INTEGER", (cur + 1).toString()))
                    MacroEngine.notifyMacrosChanged()
                    MacroWidgetUpdater.updateAllWidgets(context.applicationContext)
                }
            }
            "app" -> {
                if (target.isNotEmpty()) {
                    val launch = context.packageManager.getLaunchIntentForPackage(target)
                    if (launch != null) {
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(launch)
                    } else {
                        Toast.makeText(context, "App not installed", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            "clock_app" -> {
                val ok = runCatching {
                    context.startActivity(
                        Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                    true
                }.getOrDefault(false)
                if (!ok) {
                    context.startActivity(
                        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
            }
            else -> {
                context.startActivity(
                    Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            }
        }
    }

    companion object {
        const val ACTION_TILE_CLICK = "com.macroforge.WIDGET_TILE_CLICK"
    }
}
