package ir.sampastudy.sampa_consulting_native

import android.Manifest
import android.app.NotificationManager
import android.app.NotificationChannel
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.net.Uri
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.ConnectionResult
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.util.UUID

object SampaPushState {
    const val CHANNEL_ID="sampa_notices"
    fun prefs(c:Context)=c.getSharedPreferences("sampa_push_device",Context.MODE_PRIVATE)
    fun id(c:Context):String {
        val p=prefs(c);return p.getString("installation",null)?:UUID.randomUUID().toString().also{p.edit().putString("installation",it).apply()}
    }
    fun compileOnly(c:Context):Boolean = c.packageManager.getApplicationInfo(c.packageName,PackageManager.GET_META_DATA).metaData?.getBoolean("sampa_push_compile_only",false)==true
    fun allowed(c:Context):Boolean {
        if(compileOnly(c))return false
        val nm=c.getSystemService(NotificationManager::class.java)
        return (Build.VERSION.SDK_INT<33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED) && nm.areNotificationsEnabled()
    }
    fun channel(c:Context){
        if(Build.VERSION.SDK_INT>=26)c.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(CHANNEL_ID,"اعلان‌های سمپا",NotificationManager.IMPORTANCE_DEFAULT).apply{description="اطلاعیه‌ها، یادآوری‌ها و رویدادهای حساب";lockscreenVisibility=android.app.Notification.VISIBILITY_PRIVATE})
    }
}
class MainActivity:FlutterActivity(){
    private var permissionResult:MethodChannel.Result?=null
    private var enabledRequest=false
    private fun state():Map<String,Any> {
        val available=!SampaPushState.compileOnly(this)&&FirebaseApp.getApps(this).isNotEmpty()&&GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this)==ConnectionResult.SUCCESS
        return mapOf("supported" to available,"permission" to SampaPushState.allowed(this),"bound" to (SampaPushState.prefs(this).getString("binding",null)!=null),"installationId" to SampaPushState.id(this))
    }
    private fun register(result:MethodChannel.Result){
        if(!SampaPushState.allowed(this)){result.success(state());return}
        if(state()["supported"]!=true){result.success(mapOf("supported" to false));return}
        SampaPushState.channel(this)
        // Consent is explicit. No Google Analytics dependency or consumption tracking.
        FirebaseMessaging.getInstance().isAutoInitEnabled=true
        FirebaseMessaging.getInstance().token.addOnCompleteListener{task->
            if(!task.isSuccessful){result.success(state()+("error" to true));return@addOnCompleteListener}
            result.success(state()+("token" to task.result))
        }
    }
    override fun onNewIntent(intent:Intent){super.onNewIntent(intent);setIntent(intent)}
    override fun configureFlutterEngine(flutterEngine: FlutterEngine){
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger,"ir.sampastudy/app_info").setMethodCallHandler{call,result->
            if(call.method!="version"){result.notImplemented();return@setMethodCallHandler}
            try {
                @Suppress("DEPRECATION")
                val info=packageManager.getPackageInfo(packageName,0)
                @Suppress("DEPRECATION")
                val code=if(Build.VERSION.SDK_INT>=28)info.longVersionCode else info.versionCode.toLong()
                result.success(mapOf("packageName" to packageName,"version" to info.versionName,"versionCode" to code))
            } catch (_:Exception){result.error("version_unavailable",null,null)}
        }
        if(!SampaPushState.compileOnly(this))SampaPushState.channel(this)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger,"ir.sampastudy/native_push").setMethodCallHandler{call,result->
            if(SampaPushState.compileOnly(this)){result.success(mapOf("supported" to false));return@setMethodCallHandler}
            when(call.method){
                "status"->result.success(state())
                "pending"->{val category=intent?.getStringExtra("sampa_push_category");intent?.removeExtra("sampa_push_category");result.success(mapOf("category" to category))}
                "enable"->{
                    if(state()["supported"]!=true){result.success(mapOf("supported" to false));return@setMethodCallHandler}
                    if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                        if(permissionResult!=null){result.success(state()+("error" to true));return@setMethodCallHandler}
                        enabledRequest=true;permissionResult=result;requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),731)
                    }else register(result)
                }
                "refresh"->if(SampaPushState.prefs(this).getString("binding",null)!=null)register(result)else result.success(state())
                "bind"->{
                    val binding=call.argument<String>("binding")
                    if(binding==null||!Regex("^[a-f0-9-]{36}$").matches(binding)||!SampaPushState.allowed(this)){result.success(state()+("error" to true));return@setMethodCallHandler}
                    SampaPushState.prefs(this).edit().putString("binding",binding).commit()
                    result.success(state())
                }
                "disable"->{
                    // Invalidate immediately on-device, before provider deletion or API network access.
                    SampaPushState.prefs(this).edit().remove("binding").commit()
                    getSystemService(NotificationManager::class.java).cancelAll()
                    if(FirebaseApp.getApps(this).isNotEmpty()){
                        FirebaseMessaging.getInstance().isAutoInitEnabled=false
                        FirebaseMessaging.getInstance().deleteToken()
                    }
                    result.success(state())
                }
                "settings"->{
                    val i=if(Build.VERSION.SDK_INT>=26)Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,packageName)else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+packageName))
                    startActivity(i);result.success(state())
                }
                else->result.notImplemented()
            }
        }
    }
    override fun onRequestPermissionsResult(code:Int,permissions:Array<String>,grants:IntArray){
        super.onRequestPermissionsResult(code,permissions,grants)
        if(code==731){
            val result=permissionResult;permissionResult=null
            if(result!=null&&enabledRequest&&SampaPushState.allowed(this))register(result)else result?.success(state())
            enabledRequest=false
        }
    }
}
