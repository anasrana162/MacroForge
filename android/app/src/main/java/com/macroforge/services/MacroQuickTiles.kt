package com.macroforge.services

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.macroforge.ShortcutActivity
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.system.MacroPermissionChecker

abstract class BaseMacroTileService(private val slot: Int) : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        refreshTile()
    }

    override fun onClick() {
        super.onClick()
        val appCtx = applicationContext
        val db = MacroDatabase.getInstance(appCtx)
        val macroId = db.getQuickTileMacroId(slot)
        if (macroId.isNotBlank()) {
            val macro = db.getMacroById(macroId)
            if (macro != null && MacroPermissionChecker.findMissingRequirements(appCtx, macro).isNotEmpty()) {
                val promptIntent = Intent(appCtx, ShortcutActivity::class.java).apply {
                    action = "com.macroforge.PROMPT_MACRO_PERMS_$macroId"
                    putExtra(ShortcutActivity.EXTRA_MACRO_ID, macroId)
                    putExtra(ShortcutActivity.EXTRA_MACRO_MODE, ShortcutActivity.MODE_RUN)
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                            Intent.FLAG_ACTIVITY_NO_ANIMATION
                    )
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    val pi = PendingIntent.getActivity(
                        appCtx,
                        macroId.hashCode(),
                        promptIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    runCatching { startActivityAndCollapse(pi) }
                } else {
                    @Suppress("DEPRECATION")
                    runCatching { startActivityAndCollapse(promptIntent) }
                }
            } else {
                MacroEngine.testRunMacro(appCtx, macroId)
            }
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
