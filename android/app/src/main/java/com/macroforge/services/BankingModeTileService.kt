package com.macroforge.services

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.macroforge.engine.MacroEngine
import com.macroforge.system.BankingModeManager
import com.macroforge.widgets.MacroWidgetUpdater

class BankingModeTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        updateTileState()
    }

    override fun onClick() {
        super.onClick()
        val appCtx = applicationContext
        val active = BankingModeManager.isBankingModeActive(appCtx)
        if (active) {
            val restored = BankingModeManager.exitBankingMode(
                appCtx,
                "Quick Settings Tile",
                openSettingsIfManualNeeded = false
            )
            if (!restored) {
                val a11yIntent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    val pi = PendingIntent.getActivity(
                        appCtx,
                        9021,
                        a11yIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    runCatching { startActivityAndCollapse(pi) }
                } else {
                    @Suppress("DEPRECATION")
                    runCatching { startActivityAndCollapse(a11yIntent) }
                }
            }
        } else {
            BankingModeManager.enterBankingMode(appCtx, "Quick Settings Tile")
        }
        MacroForegroundService.refresh(appCtx)
        MacroEngine.notifyMacrosChanged()
        runCatching {
            if (MacroWidgetUpdater.hasAnyPinnedWidgets(appCtx)) {
                MacroWidgetUpdater.updateAllWidgets(appCtx)
            }
        }
        updateTileState()
    }

    private fun updateTileState() {
        val tile = qsTile ?: return
        val active = BankingModeManager.isBankingModeActive(applicationContext)
        tile.state = if (active) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.label = if (active) "Banking ON" else "Banking Mode"
        tile.updateTile()
    }
}
