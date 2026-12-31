package ir.sampastudy.study

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Opt-in, visible ongoing focus timer. It retains no account credentials on disk.
 * A verified active service sends low-frequency presence heartbeats while locked;
 * if killed/offline, the server's presence expires naturally. It never counts
 * an elapsed interval as a completed study session; Flutter owns durable records. */
class FocusService : Service() {
    companion object {
        const val UPDATE = "ir.sampastudy.study.FOCUS_UPDATE"
        const val STOP = "ir.sampastudy.study.FOCUS_STOP"
        const val CHANNEL = "study_active_session"
        const val ID = 711
        @Volatile var active = false
    }
    data class Snapshot(
        val group: String, val base: String, val token: String,
        val status: String, val elapsed: Long, val target: Long, val anchor: Long,
        val nextRest: Long = 0, val remainingRest: Long = 0
    ) {
        fun seconds(): Long {
            val delta = if (status == "studying") ((SystemClock.elapsedRealtime() - anchor).coerceAtLeast(0L) / 1000L) else 0L
            val limit = if (target > 0) target else 86400L
            return (elapsed.coerceAtLeast(0L) + delta).coerceAtMost(limit)
        }
        fun restSecondsLeft(): Long = if (status == "break" && remainingRest > 0) {
            (remainingRest - (SystemClock.elapsedRealtime() - anchor).coerceAtLeast(0L) / 1000L).coerceAtLeast(0L)
        } else 0L
    }
    private val worker = Executors.newSingleThreadScheduledExecutor()
    @Volatile private var current: Snapshot? = null
    @Volatile private var stopping = false
    override fun onCreate() {
        super.onCreate()
        active = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "جلسه مطالعه", NotificationManager.IMPORTANCE_LOW).apply {
                setShowBadge(false)
            })
        }
        worker.scheduleWithFixedDelay({
            val s = current ?: return@scheduleWithFixedDelay
            if (stopping) return@scheduleWithFixedDelay
            val sec = s.seconds()
            val cap = if (s.target > 0) s.target else 86400L
            if (s.status == "studying" && sec >= cap) {
                if (current !== s) return@scheduleWithFixedDelay
                val delay = ((SystemClock.elapsedRealtime() - s.anchor) / 1000L - (cap - s.elapsed)).coerceAtLeast(0)
                val remaining = (s.nextRest - delay).coerceAtLeast(0)
                if (remaining > 0) {
                    // Pomodoro rest starts but the next study round NEVER starts automatically.
                    val rest = s.copy(status="break", elapsed=sec, target=0, anchor=SystemClock.elapsedRealtime(),
                        nextRest=0, remainingRest=remaining)
                    current=rest; post(rest,"break",sec); if(current===rest&&!stopping) notify(rest)
                } else { current = null; post(s, "offline", 0); stopSelf() }
            } else if (s.status == "break" && s.remainingRest > 0 && s.restSecondsLeft()==0L) {
                if(current===s){current=null;post(s,"offline",0);stopSelf()}
            } else {
                post(s, s.status, sec)
                if (current === s && !stopping) notify(s)
            }
        }, 1, 30, TimeUnit.SECONDS)
    }
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            val old = current
            stopping = true
            current = null
            worker.execute {
                if (old != null) post(old, "offline", 0)
                if (stopping && current == null) stopSelf()
            }
            return START_NOT_STICKY
        }
        if (intent?.action != UPDATE) { stopSelf(); return START_NOT_STICKY }
        val rawStatus = intent.getStringExtra("status") ?: "studying"
        if (rawStatus !in setOf("studying", "break")) { stopSelf(); return START_NOT_STICKY }
        val s = Snapshot(
            intent.getStringExtra("groupId").orEmpty(), intent.getStringExtra("baseUrl").orEmpty(),
            intent.getStringExtra("token").orEmpty(), rawStatus,
            intent.getLongExtra("elapsedSeconds", 0).coerceIn(0, 86400),
            intent.getLongExtra("targetSeconds", 0).coerceIn(0,86400),
            SystemClock.elapsedRealtime(),
            intent.getLongExtra("nextRestSeconds", 0).coerceIn(0,10800),
            intent.getLongExtra("restRemainingSeconds",0).coerceIn(0,10800)
        )
        stopping = false; current = s; active = true
        try {
            val n = notification(s)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
                startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(ID, n)
            worker.execute { if (!stopping && current === s) post(s, s.status, s.seconds()) }
        } catch (_: Exception) { stopSelf() }
        return START_NOT_STICKY
    }
    private fun notification(s: Snapshot): Notification {
        val intent = Intent(this, MainActivity::class.java).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val click = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        val elapsed = s.seconds()
        val h = elapsed / 3600; val m = elapsed / 60 % 60
        val time = if (h > 0) "%d:%02d".format(h, m) else "%d دقیقه".format(m)
        val restLeft = s.restSecondsLeft()
        val detail = if(s.status=="break" && s.remainingRest>0)
            "%d:%02d باقی‌مانده".format(restLeft/60,restLeft%60) else "مطالعه: $time"
        builder.setSmallIcon(R.drawable.ic_study_notification).setContentTitle(if (s.status == "break") "استراحت" else "در حال مطالعه")
            .setContentText(detail).setContentIntent(click).setOngoing(true).setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH).setVisibility(Notification.VISIBILITY_PRIVATE)
        return builder.build()
    }
    private fun notify(s: Snapshot) {
        try { (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(ID, notification(s)) } catch (_: Exception) {}
    }
    private fun post(s: Snapshot, status: String, seconds: Long) {
        if (s.group.isEmpty() || s.token.isEmpty() || s.base.isEmpty() || !s.group.matches(Regex("[A-Za-z0-9_-]{1,128}"))) return
        var conn: HttpURLConnection? = null
        try {
            val base = URI(s.base)
            if (base.scheme != "https" || base.host.isNullOrEmpty() || base.userInfo != null || base.query != null || base.fragment != null) return
            val url = URI(s.base.trimEnd('/') + "/v1/groups/" + s.group + "/presence").toURL()
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                instanceFollowRedirects = false
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Content-Type","application/json")
                setRequestProperty("Authorization","Bearer " + s.token)
            }
            val json = JSONObject().put("status", status).put("sessionSeconds", seconds.coerceIn(0,86400)).toString().toByteArray(Charsets.UTF_8)
            conn.outputStream.use { it.write(json) }
            val code = conn.responseCode
            if (code in 200..299) conn.inputStream.use { it.readBytes() }
            else conn.errorStream?.close()
        } catch (_: Exception) {
            // No fake presence: an unavailable service expires this group status.
        } finally { conn?.disconnect() }
    }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onDestroy() {
        current = null; active = false
        worker.shutdownNow()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
