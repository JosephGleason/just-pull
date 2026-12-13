package app.justpull.rest

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

// Main-thread only. Android renders the countdown itself, including while
// React Native is asleep. No per-second posts or background service.
internal object RestDisplay {
  const val CHANNEL = "just-pull-rest"
  private const val ID = 17015
  private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  var endAt = 0L
    private set
  var dismissedStart = 0L
  private var postedEnd = 0L

  fun openWorkout(context: Context): Intent? =
    context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

  @RequiresApi(26)
  fun sync(context: Context, startedAt: Long, deadline: Long): String {
    val manager = context.getSystemService(NotificationManager::class.java)
    val remaining = deadline - System.currentTimeMillis()
    endAt = if (remaining > 0) deadline else 0L
    FloatingRestActivity.refresh()
    if (remaining <= 0) {
      manager.cancel(ID)
      postedEnd = 0L
      return "idle"
    }
    if (startedAt == dismissedStart) return "hidden"

    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED
    ) {
      postedEnd = 0L
      return "permission"
    }
    val channel = manager.getNotificationChannel(CHANNEL)
    if (!manager.areNotificationsEnabled() || channel?.importance == NotificationManager.IMPORTANCE_NONE) {
      postedEnd = 0L
      return "blocked"
    }
    if (postedEnd == deadline) return "visible"
    if (channel == null) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL, "Rest timer", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Show a silent countdown between sets"
          setSound(null, null)
          enableVibration(false)
          setShowBadge(false)
        }
      )
    }

    val open = openWorkout(context) ?: return "blocked"
    val deleted = Intent(context, RestDismissed::class.java).putExtra("start", startedAt)
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.just_pull_rest)
      .setColor(Color.rgb(255, 77, 20))
      .setContentTitle("Rest timer")
      .setContentText("Tap to return to Just Pull")
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setContentIntent(PendingIntent.getActivity(context, ID, open, FLAGS))
      .setDeleteIntent(PendingIntent.getBroadcast(context, ID, deleted, FLAGS))
      // Public text is intentionally generic. No account, exercise or weight.
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOnlyAlertOnce(true)
      .setOngoing(true)
      .setWhen(deadline)
      .setShowWhen(true)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      .setTimeoutAfter(remaining)

    // Some Android 16+ phones add a running clock next to the status icons.
    // The ordinary notification remains useful when promotion is unavailable.
    if (Build.VERSION.SDK_INT >= 36 &&
      NotificationManagerCompat.from(context).canPostPromotedNotifications()
    ) {
      builder.setRequestPromotedOngoing(true)
    }
    return try {
      manager.notify(ID, builder.build())
      postedEnd = deadline
      "visible"
    } catch (_: SecurityException) {
      postedEnd = 0L
      "blocked"
    }
  }
}

// Honour a swipe away for the rest of this interval, even if time is added.
class RestDismissed : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    RestDisplay.dismissedStart = intent.getLongExtra("start", 0L)
  }
}
