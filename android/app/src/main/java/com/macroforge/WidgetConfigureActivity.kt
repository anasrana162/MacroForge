package com.macroforge

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import com.macroforge.widgets.MacroWidgetUpdater

/**
 * Standard-launchMode trampoline for Android's APPWIDGET_CONFIGURE / Pixel long-press Edit pencil.
 * MainActivity uses launchMode="singleTask" (which cannot return startActivityForResult to Launcher3),
 * so this lightweight Activity returns RESULT_OK cleanly and forwards into MainActivity's Widget Studio.
 */
class WidgetConfigureActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val appWidgetId = intent?.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            val resultValue = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            setResult(Activity.RESULT_OK, resultValue)

            val designId = MacroWidgetUpdater.ensureDesignForAppWidget(applicationContext, appWidgetId)
            MacroWidgetUpdater.updateAllWidgets(applicationContext)

            val openEditor = Intent(this, MainActivity::class.java).apply {
                action = Intent.ACTION_VIEW
                putExtra(MainActivity.EXTRA_EDIT_WIDGET_DESIGN_ID, designId)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            startActivity(openEditor)
        } else {
            setResult(Activity.RESULT_CANCELED)
        }
        finish()
    }
}
