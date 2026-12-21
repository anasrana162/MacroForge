package com.macroforge.services

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import com.macroforge.data.MacroDatabase
import com.macroforge.engine.MacroEngine
import com.macroforge.system.BankingModeManager

/**
 * Optional Accessibility Service for Phase 4 UI Interaction & Hardware Key triggers.
 * Supports immediate self-disable via disableSelf() when Banking Mode activates
 * or when a user-configured protected banking app enters the foreground.
 */
class MacroAccessibilityService : AccessibilityService() {

    private var lastScreenContentFireAt = 0L
    private var volumeDownStartAt = 0L
    private var volumeDownKeyCode = 0

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        runCatching { BankingModeManager.onAccessibilityReconnected(applicationContext) }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        event ?: return
        val pkg = event.packageName?.toString() ?: ""

        if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (pkg.isNotBlank() && pkg != packageName) {
                MacroForegroundService.onForegroundPackageObserved(applicationContext, pkg)
            }
        }

        // Screen Content Trigger (only scans if an enabled macro listens for trigger.screen_content)
        val now = System.currentTimeMillis()
        if (now - lastScreenContentFireAt > 2000L && pkg != packageName) {
            val db = MacroDatabase.getInstance(applicationContext)
            if (db.isEngineEnabled()) {
                val hasScreenTrigger = db.getEnabledMacros().any { m ->
                    m.triggers.any { it.enabled && it.type == "trigger.screen_content" }
                }
                if (hasScreenTrigger) {
                    val visibleText = collectVisibleText(rootInActiveWindow, 2000)
                    if (visibleText.isNotBlank()) {
                        var matchedAny = false
                        MacroEngine.dispatchTrigger(
                            applicationContext,
                            "trigger.screen_content",
                            extras = mapOf("fg_app" to pkg, "screen_text" to visibleText.take(500))
                        ) { node ->
                            val needle = node.getString("text", "").trim()
                            val ok = needle.isNotEmpty() && visibleText.contains(needle, ignoreCase = true)
                            if (ok) matchedAny = true
                            ok
                        }
                        if (matchedAny) {
                            lastScreenContentFireAt = now
                        }
                    }
                }
            }
        }
    }

    override fun onKeyEvent(event: KeyEvent?): Boolean {
        event ?: return super.onKeyEvent(event)
        val code = event.keyCode
        if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN) {
            return super.onKeyEvent(event)
        }
        val db = MacroDatabase.getInstance(applicationContext)
        val hasVolTrigger = db.isEngineEnabled() && db.getEnabledMacros().any { m ->
            m.triggers.any { it.enabled && it.type == "trigger.volume_button" }
        }
        if (!hasVolTrigger) return super.onKeyEvent(event)

        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
            volumeDownStartAt = System.currentTimeMillis()
            volumeDownKeyCode = code
        } else if (event.action == KeyEvent.ACTION_UP && volumeDownKeyCode == code) {
            val heldMs = System.currentTimeMillis() - volumeDownStartAt
            volumeDownKeyCode = 0
            if (heldMs >= 550L) {
                val expectedKey = if (code == KeyEvent.KEYCODE_VOLUME_UP) "volume_up" else "volume_down"
                MacroEngine.dispatchTrigger(applicationContext, "trigger.volume_button") { node ->
                    node.getString("button", "volume_up") == expectedKey
                }
                return true
            }
        }
        return super.onKeyEvent(event)
    }

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    companion object {
        @Volatile
        private var instance: MacroAccessibilityService? = null

        fun isConnected(): Boolean = instance != null

        fun requestDisableSelf(): Boolean {
            val service = instance ?: return false
            return runCatching {
                service.disableSelf()
                true
            }.getOrDefault(false)
        }

        fun clickNodeByText(text: String, longClick: Boolean = false): Boolean {
            if (text.isBlank()) return false
            val service = instance ?: return false
            val root = service.rootInActiveWindow ?: return false
            val nodes = root.findAccessibilityNodeInfosByText(text)
            if (nodes.isNullOrEmpty()) return false
            val action = if (longClick) AccessibilityNodeInfo.ACTION_LONG_CLICK else AccessibilityNodeInfo.ACTION_CLICK
            for (node in nodes) {
                if (performActionUpwards(node, action)) return true
            }
            return false
        }

        fun clickAtCoordinates(x: Float, y: Float, longClick: Boolean = false): Boolean {
            val service = instance ?: return false
            val path = Path().apply { moveTo(x, y) }
            val duration = if (longClick) 700L else 60L
            val gesture = GestureDescription.Builder()
                .addStroke(GestureDescription.StrokeDescription(path, 0L, duration))
                .build()
            return service.dispatchGesture(gesture, null, null)
        }

        fun swipeGesture(
            direction: String,
            startX: Float,
            startY: Float,
            endX: Float,
            endY: Float,
            durationMs: Long
        ): Boolean {
            val service = instance ?: return false
            val dm = service.resources.displayMetrics
            val w = dm.widthPixels.toFloat()
            val h = dm.heightPixels.toFloat()

            val (sx, sy, ex, ey) = when (direction.lowercase()) {
                "up" -> listOf(w * 0.5f, h * 0.72f, w * 0.5f, h * 0.25f)
                "down" -> listOf(w * 0.5f, h * 0.25f, w * 0.5f, h * 0.72f)
                "left" -> listOf(w * 0.82f, h * 0.5f, w * 0.18f, h * 0.5f)
                "right" -> listOf(w * 0.18f, h * 0.5f, w * 0.82f, h * 0.5f)
                else -> listOf(startX, startY, endX, endY)
            }

            val path = Path().apply {
                moveTo(sx, sy)
                lineTo(ex, ey)
            }
            val gesture = GestureDescription.Builder()
                .addStroke(GestureDescription.StrokeDescription(path, 0L, durationMs.coerceIn(50L, 3000L)))
                .build()
            return service.dispatchGesture(gesture, null, null)
        }

        fun setTextOnNode(targetText: String, value: String): Boolean {
            val service = instance ?: return false
            val root = service.rootInActiveWindow ?: return false
            val node = if (targetText.isBlank()) {
                root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            } else {
                root.findAccessibilityNodeInfosByText(targetText)?.firstOrNull { it.isEditable }
                    ?: root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            } ?: return false

            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value)
            }
            return node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        }

        fun readVisibleScreenText(): String? {
            val service = instance ?: return null
            val root = service.rootInActiveWindow ?: return null
            return collectVisibleText(root, 4000)
        }

        fun performSystemAction(actionName: String): Boolean {
            val service = instance ?: return false
            val code = when (actionName.lowercase()) {
                "back" -> GLOBAL_ACTION_BACK
                "home" -> GLOBAL_ACTION_HOME
                "recents" -> GLOBAL_ACTION_RECENTS
                "notifications" -> GLOBAL_ACTION_NOTIFICATIONS
                "quick_settings" -> GLOBAL_ACTION_QUICK_SETTINGS
                "power_dialog" -> GLOBAL_ACTION_POWER_DIALOG
                "lock_screen" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) GLOBAL_ACTION_LOCK_SCREEN else return false
                "screenshot" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) GLOBAL_ACTION_TAKE_SCREENSHOT else return false
                else -> return false
            }
            return service.performGlobalAction(code)
        }

        private fun performActionUpwards(startNode: AccessibilityNodeInfo, action: Int): Boolean {
            var curr: AccessibilityNodeInfo? = startNode
            var depth = 0
            while (curr != null && depth < 6) {
                val eligible = if (action == AccessibilityNodeInfo.ACTION_LONG_CLICK) {
                    curr.isLongClickable || curr.isClickable
                } else {
                    curr.isClickable
                }
                if (eligible && curr.performAction(action)) return true
                curr = curr.parent
                depth++
            }
            return false
        }

        private fun collectVisibleText(root: AccessibilityNodeInfo?, maxChars: Int): String {
            if (root == null) return ""
            val sb = StringBuilder()
            val stack = ArrayDeque<AccessibilityNodeInfo>()
            stack.addLast(root)
            while (stack.isNotEmpty() && sb.length < maxChars) {
                val n = stack.removeLast()
                n.text?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let {
                    if (sb.isNotEmpty()) sb.append('\n')
                    sb.append(it)
                }
                for (i in n.childCount - 1 downTo 0) {
                    n.getChild(i)?.let { stack.addLast(it) }
                }
            }
            return sb.toString().take(maxChars)
        }
    }
}
