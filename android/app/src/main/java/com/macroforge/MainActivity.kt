package com.macroforge

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.macroforge.widgets.MacroWidgetUpdater
import java.util.concurrent.CopyOnWriteArrayList

class MainActivity : ReactActivity() {

  override fun getMainComponentName(): String = "MacroForge"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    handleShortcutIntent(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleShortcutIntent(intent)
  }

  private fun handleShortcutIntent(intent: Intent?) {
    if (intent == null) return

    val folderPath = intent.getStringExtra(EXTRA_OPEN_FOLDER_PATH)?.trim()
    if (!folderPath.isNullOrEmpty()) {
      pendingOpenFolderPath = folderPath
      folderListeners.forEach { runCatching { it(folderPath) } }
    }

    var editDesignId = intent.getStringExtra(EXTRA_EDIT_WIDGET_DESIGN_ID)?.trim().orEmpty()
    if (intent.action == AppWidgetManager.ACTION_APPWIDGET_CONFIGURE) {
      val appWidgetId = intent.getIntExtra(
        AppWidgetManager.EXTRA_APPWIDGET_ID,
        AppWidgetManager.INVALID_APPWIDGET_ID
      )
      if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
        // Confirm widget placement immediately so launcher keeps it while user edits
        setResult(
          Activity.RESULT_OK,
          Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        )
        editDesignId = MacroWidgetUpdater.ensureDesignForAppWidget(applicationContext, appWidgetId)
        MacroWidgetUpdater.updateAllWidgets(applicationContext)
      }
    }

    if (editDesignId.isNotEmpty()) {
      pendingEditWidgetDesignId = editDesignId
      widgetEditListeners.forEach { runCatching { it(editDesignId) } }
    }
  }

  companion object {
    const val EXTRA_OPEN_FOLDER_PATH = "open_folder_path"
    const val EXTRA_EDIT_WIDGET_DESIGN_ID = "edit_widget_design_id"

    @Volatile
    private var pendingOpenFolderPath: String? = null
    @Volatile
    private var pendingEditWidgetDesignId: String? = null
    private val folderListeners = CopyOnWriteArrayList<(String) -> Unit>()
    private val widgetEditListeners = CopyOnWriteArrayList<(String) -> Unit>()

    fun consumePendingFolderPath(): String? {
      val value = pendingOpenFolderPath
      pendingOpenFolderPath = null
      return value
    }

    fun addFolderOpenListener(listener: (String) -> Unit) {
      folderListeners.add(listener)
    }

    fun removeFolderOpenListener(listener: (String) -> Unit) {
      folderListeners.remove(listener)
    }

    fun consumePendingEditWidgetId(): String? {
      val value = pendingEditWidgetDesignId
      pendingEditWidgetDesignId = null
      return value
    }

    fun addWidgetEditListener(listener: (String) -> Unit) {
      widgetEditListeners.add(listener)
    }

    fun removeWidgetEditListener(listener: (String) -> Unit) {
      widgetEditListeners.remove(listener)
    }
  }
}
