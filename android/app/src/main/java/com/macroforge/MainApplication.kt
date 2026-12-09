package com.macroforge

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.macroforge.bridge.MacroForgePackage
import com.macroforge.data.MacroDatabase
import com.macroforge.services.MacroForegroundService

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(MacroForgePackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    // Auto-ensure background engine is running when app starts if enabled
    if (MacroDatabase.getInstance(this).isEngineEnabled() && !MacroForegroundService.isRunning) {
      runCatching { MacroForegroundService.start(this) }
    }
  }
}
