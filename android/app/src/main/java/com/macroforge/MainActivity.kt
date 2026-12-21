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
    // Always pass null to prevent React Native Fragment/Modal state-restoration crashes & freezes
    // when the activity is recreated while MacroForegroundService kept the process alive.
    super.onCreate(null)
    val hasDeepLink = handleShortcutIntent(intent)
    if (!hasDeepLink && isLauncherLaunch(intent)) {
      pendingOpenFolderPath = null
      pendingEditWidgetDesignId = null
      pendingOpenMacroId = null
      pendingResetToHome = true
      resetHomeListeners.forEach { runCatching { it() } }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleShortcutIntent(intent)
  }

  override fun onResume() {
    super.onResume()
    runCatching {
      if (MacroWidgetUpdater.hasAnyPinnedWidgets(applicationContext)) {
        MacroWidgetUpdater.updateAllWidgets(applicationContext)
      }
    }
  }

  override fun onDestroy() {
    if (isFinishing) {
      pendingOpenFolderPath = null
      pendingEditWidgetDesignId = null
      pendingOpenMacroId = null
      pendingResetToHome = true
    }
    super.onDestroy()
  }

  private fun isLauncherLaunch(intent: Intent?): Boolean {
    if (intent == null) return true
    return intent.action == Intent.ACTION_MAIN && intent.hasCategory(Intent.CATEGORY_LAUNCHER)
  }

  private fun handleShortcutIntent(intent: Intent?): Boolean {
    if (intent == null) return false
    var handled = false

    val folderPath = intent.getStringExtra(EXTRA_OPEN_FOLDER_PATH)?.trim()
    if (!folderPath.isNullOrEmpty()) {
      handled = true
      pendingResetToHome = false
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
        setResult(
          Activity.RESULT_OK,
          Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        )
        editDesignId = MacroWidgetUpdater.ensureDesignForAppWidget(applicationContext, appWidgetId)
        MacroWidgetUpdater.updateAllWidgets(applicationContext)
      }
    }

    if (editDesignId.isNotEmpty()) {
      handled = true
      pendingResetToHome = false
      pendingEditWidgetDesignId = editDesignId
      widgetEditListeners.forEach { runCatching { it(editDesignId) } }
    }

    val openMacroId = intent.getStringExtra(EXTRA_OPEN_MACRO_ID)?.trim()
    if (!openMacroId.isNullOrEmpty()) {
      handled = true
      pendingResetToHome = false
      pendingOpenMacroId = openMacroId
      macroOpenListeners.forEach { runCatching { it(openMacroId) } }
    }

    return handled
  }

  companion object {
    const val EXTRA_OPEN_FOLDER_PATH = "open_folder_path"
    const val EXTRA_EDIT_WIDGET_DESIGN_ID = "edit_widget_design_id"
    const val EXTRA_OPEN_MACRO_ID = "open_macro_id"

    @Volatile
    private var pendingOpenFolderPath: String? = null
    @Volatile
    private var pendingEditWidgetDesignId: String? = null
    @Volatile
    private var pendingOpenMacroId: String? = null
    @Volatile
    private var pendingResetToHome: Boolean = false
    private val folderListeners = CopyOnWriteArrayList<(String) -> Unit>()
    private val widgetEditListeners = CopyOnWriteArrayList<(String) -> Unit>()
    private val macroOpenListeners = CopyOnWriteArrayList<(String) -> Unit>()
    private val resetHomeListeners = CopyOnWriteArrayList<() -> Unit>()

    fun consumePendingOpenMacroId(): String? {
      val value = pendingOpenMacroId
      pendingOpenMacroId = null
      return value
    }

    fun addMacroOpenListener(listener: (String) -> Unit) {
      macroOpenListeners.add(listener)
    }

    fun removeMacroOpenListener(listener: (String) -> Unit) {
      macroOpenListeners.remove(listener)
    }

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

    fun consumePendingResetToHome(): Boolean {
      val value = pendingResetToHome
      pendingResetToHome = false
      return value
    }

    fun addResetHomeListener(listener: () -> Unit) {
      resetHomeListeners.add(listener)
    }

    fun removeResetHomeListener(listener: () -> Unit) {
      resetHomeListeners.remove(listener)
    }
  }
}
