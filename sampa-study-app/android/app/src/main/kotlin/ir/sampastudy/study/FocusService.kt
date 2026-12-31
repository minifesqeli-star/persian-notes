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
import android.os.Handler
import android.os.Looper
import android.os.IBinder
import android.os.SystemClock
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.util.concurrent.Executors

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
        val status: String, val elapsedMs: Long, val limitMs: Long, val anchor: Long,
        val nextRestMs: Long, val remainingRestMs: Long,
        val restRunning: Boolean, val countDown: Boolean
    ) {
        fun netMs(now: Long): Long {
            val delta = if (status == "studying") (now - anchor).coerceAtLeast(0) else 0L
            return (elapsedMs + delta).coerceAtMost(limitMs)
        }

        // Match the paused Flutter display without changing net time sent to the server.
        fun pausedSeconds(): Long = when {
            remainingRestMs > 0 -> (remainingRestMs + 999) / 1000
            countDown -> ((limitMs - elapsedMs).coerceAtLeast(0) + 999) / 1000
            else -> elapsedMs / 1000
        }

        // Signed so a late wake-up consumes the right portion of a break.
        fun untilBoundary(now: Long): Long? = when {
            status == "studying" -> limitMs - elapsedMs - (now - anchor)
            restRunning -> remainingRestMs - (now - anchor)
            else -> null
        }
    }

    private val worker = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())
    private val refresh = Runnable { refreshPresence() }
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
    }

    // Only the main thread advances the stage. A slow HTTP call cannot
    // hold the notification timer or overwrite a more recent pause/resume.
    private fun refreshPresence() {
        handler.removeCallbacks(refresh)
        val s = current ?: return
        val now = SystemClock.elapsedRealtime()
        val left = s.untilBoundary(now)
        if (left != null && left <= 0) {
            if (s.status == "studying" && s.nextRestMs + left > 0) {
                val rest = s.copy(status = "break", elapsedMs = s.limitMs, anchor = now,
                    remainingRestMs = s.nextRestMs + left, nextRestMs = 0, restRunning = true)
                current = rest
                notify(rest)
                refreshPresence()
            } else {
                stopPresence()
            }
            return
        }
        worker.execute {
            if (!stopping && current === s) post(s, s.status, s.netMs(SystemClock.elapsedRealtime()) / 1000)
        }
        handler.postDelayed(refresh, minOf(30_000L, left ?: 30_000L))
    }

    private fun stopPresence() {
        handler.removeCallbacks(refresh)
        val old = current
        stopping = true
        current = null
        // Never leave a running chronometer visible during the final HTTP call.
        stopForeground(STOP_FOREGROUND_REMOVE)
        worker.execute {
            if (old != null && stopping) post(old, "offline", 0)
            handler.post { if (stopping && current == null) stopSelf() }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            stopPresence()
            return START_NOT_STICKY
        }
        if (intent?.action != UPDATE) { stopSelf(); return START_NOT_STICKY }
        val rawStatus = intent.getStringExtra("status") ?: "studying"
        if (rawStatus !in setOf("studying", "break")) { stopSelf(); return START_NOT_STICKY }
        val age = (System.currentTimeMillis() - intent.getLongExtra("sampledAtMs", 0L)).coerceIn(0L, 10_000L)
        val s = Snapshot(
            intent.getStringExtra("groupId").orEmpty(), intent.getStringExtra("baseUrl").orEmpty(),
            intent.getStringExtra("token").orEmpty(), rawStatus,
            intent.getLongExtra("elapsedMs", 0).coerceIn(0, 86_400_000),
            intent.getLongExtra("targetSeconds", 0).takeIf { it in 1..86400 }?.times(1000L) ?: 86_400_000L,
            SystemClock.elapsedRealtime() - age,
            intent.getLongExtra("nextRestSeconds", 0).coerceIn(0, 10800) * 1000,
            intent.getLongExtra("restRemainingMs", 0).coerceIn(0, 10_800_000),
            intent.getBooleanExtra("restRunning", false),
            intent.getBooleanExtra("countDown", false) && intent.getLongExtra("targetSeconds", 0) > 0
        )
        stopping = false; current = s; active = true
        try {
            val n = notification(s)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
                startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(ID, n)
            refreshPresence()
        } catch (_: Exception) { stopSelf() }
        return START_NOT_STICKY
    }
    private fun notification(s: Snapshot): Notification {
        val intent = Intent(this, MainActivity::class.java).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val click = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        val now = SystemClock.elapsedRealtime()
        val left = s.untilBoundary(now)
        val countdown = s.restRunning || s.countDown
        val rest = s.status == "break" && (s.restRunning || s.remainingRestMs > 0)
        val label = when {
            rest -> "استراحت"
            s.status == "break" -> "مطالعه در مکث"
            else -> "در حال مطالعه"
        }
        builder.setSmallIcon(R.drawable.ic_study_notification).setContentTitle(label)
            .setContentIntent(click).setOngoing(true).setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH).setVisibility(Notification.VISIBILITY_PRIVATE)
        if (left != null) {
            // Android draws every second itself. Flutter's countdown rounds
            // remaining partial seconds up, elapsed whole seconds down.
            val offset = if (countdown) left.coerceAtLeast(0) + 999 else -s.netMs(now)
            builder.setWhen(System.currentTimeMillis() + offset)
                .setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(countdown)
                .setContentText(if (countdown) "زمان باقی‌مانده" else "زمان خالص مطالعه")
        } else {
            val sec = s.pausedSeconds()
            builder.setShowWhen(false).setContentText("%02d:%02d:%02d".format(sec / 3600, sec / 60 % 60, sec % 60))
        }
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
        handler.removeCallbacks(refresh)
        current = null; active = false
        worker.shutdownNow()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
