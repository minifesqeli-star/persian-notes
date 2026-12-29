package ir.sampastudy.sampa_consulting_native

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Data-only, generic, user-visible push: old session binding is checked locally
 * even if an old notification was queued while the device was offline. */
class SampaMessagingService:FirebaseMessagingService(){
    override fun onMessageReceived(m:RemoteMessage){
        if(SampaPushState.compileOnly(this))return
        val d=m.data
        val binding=SampaPushState.prefs(this).getString("binding",null)?:return
        if(binding!=d["binding"]||!SampaPushState.allowed(this))return
        val category=d["category"]?:return
        val body=when(category){
          "announcements"->"اطلاعیه تازه‌ای منتشر شده است."
          "meetings"->"جلسه یا یادآوری تازه‌ای داری."
          "renewals"->"زمان بررسی وضعیت اشتراک رسیده است."
          "messages"->"پیام تازه‌ای داری."
          "study"->"رویداد تازه‌ای در برنامه مطالعاتی داری."
          "exams"->"رویداد تازه‌ای در بخش آزمون داری."
          else->return
        }+" پنل را بررسی کن."
        val tag=d["tag"]?.takeIf{Regex("^[0-9a-f]{32}$").matches(it)}?:return
        SampaPushState.channel(this)
        // Never deep-link to arbitrary URLs or disclose account identifiers.
        val i=Intent(this,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("sampa_push_category",category)
        val pi=PendingIntent.getActivity(this,tag.hashCode(),i,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,SampaPushState.CHANNEL_ID)else Notification.Builder(this)
        b.setSmallIcon(R.drawable.sampa_notification).setContentTitle("سمپا مشاوره").setContentText(body)
          .setStyle(Notification.BigTextStyle().bigText(body)).setVisibility(Notification.VISIBILITY_PRIVATE)
          .setOnlyAlertOnce(true).setAutoCancel(true).setContentIntent(pi)
        getSystemService(NotificationManager::class.java).notify(tag,1,b.build())
    }
    // A changed FCM token is reconciled on the next verified app panel resume.
    // No SamPa authentication token is persisted or sent from this service.
}
