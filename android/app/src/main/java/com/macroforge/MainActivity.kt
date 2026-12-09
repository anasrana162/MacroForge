package com.macroforge

import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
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
    val folderPath = intent?.getStringExtra(EXTRA_OPEN_FOLDER_PATH)?.trim()
    if (!folderPath.isNullOrEmpty()) {
      pendingOpenFolderPath = folderPath
      folderListeners.forEach { runCatching { it(folderPath) } }
    }
  }

  companion object {
    const val EXTRA_OPEN_FOLDER_PATH = "open_folder_path"

    @Volatile
    private var pendingOpenFolderPath: String? = null
    private val folderListeners = CopyOnWriteArrayList<(String) -> Unit>()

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
  }
}
