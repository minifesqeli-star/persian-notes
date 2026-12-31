package ir.sampastudy.study

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private var permissionResult: MethodChannel.Result? = null
    private fun notificationsAvailable(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        return (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled()
    }
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "ir.sampastudy.study/focus_service")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "availability" -> result.success(notificationsAvailable())
                    "openFocusSettings" -> {
                        // Only open Android's own settings on an explicit tap;
                        // never change global DND or monitor other apps.
                        try {
                            val action = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                                Settings.ACTION_ZEN_MODE_PRIORITY_SETTINGS else Settings.ACTION_SOUND_SETTINGS
                            startActivity(Intent(action))
                            result.success(true)
                        } catch (_: Exception) {
                            try { startActivity(Intent(Settings.ACTION_SETTINGS)); result.success(true) }
                            catch (_: Exception) { result.success(false) }
                        }
                    }
                    "requestPermission" -> {
                        if (notificationsAvailable()) { result.success(true); return@setMethodCallHandler }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                            if (permissionResult != null) { result.success(false); return@setMethodCallHandler }
                            permissionResult = result
                            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 207)
                        } else result.success(false)
                    }
                    "update" -> {
                        if (!notificationsAvailable()) { result.success(false); return@setMethodCallHandler }
                        val args = call.arguments as? Map<*, *> ?: emptyMap<Any, Any>()
                        val intent = Intent(this, FocusService::class.java).setAction(FocusService.UPDATE)
                        listOf("groupId", "baseUrl", "token", "status").forEach { key ->
                            intent.putExtra(key, (args[key] as? String).orEmpty().take(4096))
                        }
                        listOf("restRunning", "countDown").forEach { key ->
                            intent.putExtra(key, args[key] == true)
                        }
                        listOf("elapsedMs", "targetSeconds", "sampledAtMs", "nextRestSeconds", "restRemainingMs").forEach { key ->
                            intent.putExtra(key, (args[key] as? Number)?.toLong() ?: 0L)
                        }
                        try {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent) else startService(intent)
                            result.success(true)
                        } catch (_: Exception) { result.success(false) }
                    }
                    "stop" -> {
                        try {
                            if (FocusService.active) startService(Intent(this, FocusService::class.java).setAction(FocusService.STOP))
                        } catch (_: Exception) { }
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 207) { permissionResult?.success(notificationsAvailable()); permissionResult = null }
    }
}
