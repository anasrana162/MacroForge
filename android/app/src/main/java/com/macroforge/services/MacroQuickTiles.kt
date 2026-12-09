package com.macroforge.services

import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine

abstract class BaseMacroTileService(private val slot: Int) : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        refreshTile()
    }

    override fun onClick() {
        super.onClick()
        val db = MacroDatabase.getInstance(applicationContext)
        val macroId = db.getQuickTileMacroId(slot)
        if (macroId.isNotBlank()) {
            MacroEngine.testRunMacro(applicationContext, macroId)
        }
        refreshTile()
    }

    private fun refreshTile() {
        val tile = qsTile ?: return
        val db = MacroDatabase.getInstance(applicationContext)
        val macroId = db.getQuickTileMacroId(slot)
        val macro = if (macroId.isNotBlank()) db.getMacroById(macroId) else null
        tile.label = macro?.name?.take(18) ?: "Macro Tile $slot"
        tile.state = if (macro != null) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.updateTile()
    }
}

class MacroQuickTile1Service : BaseMacroTileService(1)
class MacroQuickTile2Service : BaseMacroTileService(2)
