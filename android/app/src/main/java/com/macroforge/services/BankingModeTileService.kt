package com.macroforge.services

import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.macroforge.system.BankingModeManager

class BankingModeTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        updateTileState()
    }

    override fun onClick() {
        super.onClick()
        val active = BankingModeManager.isBankingModeActive(applicationContext)
        if (active) {
            BankingModeManager.exitBankingMode(applicationContext, "Quick Settings Tile")
        } else {
            BankingModeManager.enterBankingMode(applicationContext, "Quick Settings Tile")
        }
        MacroForegroundService.refresh(applicationContext)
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
