package com.campussync.app.plugins

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import android.text.TextUtils
import com.campussync.app.notifications.CampusNotificationListenerService
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Capacitor plugin bridging Android Notification Listener access,
 * Room database inspection, and Calendar permission checks to the React UI.
 */
@CapacitorPlugin(name = "CampusSyncDb")
class CampusSyncDbPlugin : Plugin() {

    @PluginMethod
    fun getNotificationAccessStatus(call: PluginCall) {
        val enabled = isNotificationServiceEnabled()
        val ret = JSObject().apply {
            put("granted", enabled)
            put("platform", "android")
            put("supportedPackages", listOf(
                CampusNotificationListenerService.PKG_WHATSAPP,
                CampusNotificationListenerService.PKG_WHATSAPP_BUSINESS
            ))
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun openNotificationListenerSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("opened", true))
    }

    private fun isNotificationServiceEnabled(): Boolean {
        val pkgName = context.packageName
        val flat = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ) ?: return false
        if (TextUtils.isEmpty(flat)) return false
        val target = ComponentName(pkgName, CampusNotificationListenerService::class.java.name)
        return flat.split(":").any { entry ->
            ComponentName.unflattenFromString(entry) == target
        }
    }
}
