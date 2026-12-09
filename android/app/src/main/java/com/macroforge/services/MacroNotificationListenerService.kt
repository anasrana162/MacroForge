package com.macroforge.services

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.macroforge.engine.MacroEngine

class MacroNotificationListenerService : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        instance = this
    }

    override fun onListenerDisconnected() {
        if (instance === this) instance = null
        super.onListenerDisconnected()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        if (sbn.packageName == packageName) return
        dispatchNotificationEvent("trigger.notification_received", sbn)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        sbn ?: return
        if (sbn.packageName == packageName) return
        dispatchNotificationEvent("trigger.notification_cleared", sbn)
    }

    private fun dispatchNotificationEvent(triggerType: String, sbn: StatusBarNotification) {
        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
        val pkg = sbn.packageName ?: ""

        MacroEngine.dispatchTrigger(
            applicationContext,
            triggerType,
            extras = mapOf(
                "not_app" to pkg,
                "not_title" to title,
                "not_text" to text
            )
        ) { node ->
            val targets = buildSet {
                addAll(node.getStringList("packageNames"))
                val single = node.getString("packageName").trim()
                if (single.isNotEmpty()) add(single)
            }
            val filterKeyword = node.getString("keyword").trim()
            val pkgMatches = targets.isEmpty() || targets.any { it.equals(pkg, ignoreCase = true) }
            val kwMatches = filterKeyword.isEmpty() ||
                title.contains(filterKeyword, ignoreCase = true) ||
                text.contains(filterKeyword, ignoreCase = true)
            pkgMatches && kwMatches
        }
    }

    companion object {
        @Volatile
        private var instance: MacroNotificationListenerService? = null

        fun clearNotifications(targetPackages: Set<String>, keyword: String): Int {
            val svc = instance ?: return -1
            if (targetPackages.isEmpty() && keyword.isBlank()) {
                val count = svc.activeNotifications?.count { !it.isOngoing } ?: 0
                svc.cancelAllNotifications()
                return count
            }
            var cleared = 0
            val active = svc.activeNotifications ?: return 0
            for (sbn in active) {
                if (sbn.packageName == svc.packageName) continue
                val pkgOk = targetPackages.isEmpty() || targetPackages.any { it.equals(sbn.packageName, ignoreCase = true) }
                if (!pkgOk) continue
                val extras = sbn.notification.extras
                val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
                val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
                val kwOk = keyword.isBlank() ||
                    title.contains(keyword, ignoreCase = true) ||
                    text.contains(keyword, ignoreCase = true)
                if (kwOk) {
                    svc.cancelNotification(sbn.key)
                    cleared++
                }
            }
            return cleared
        }
    }
}
