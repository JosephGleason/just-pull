package app.justpull.rest

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RestTimerModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("JustPullRest")

    // Run commands in order. A later undo or restart wins over the previous deadline.
    AsyncFunction("sync") { startedAt: Double, endAt: Double ->
      RestDisplay.sync(context, startedAt.toLong(), endAt.toLong())
    }.runOnQueue(Queues.MAIN)

    Function("canFloat") {
      Build.VERSION.SDK_INT >= 26 &&
        context.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    AsyncFunction("floatTimer") {
      val activity = appContext.currentActivity
      if (activity == null || activity.isFinishing || RestDisplay.endAt <= System.currentTimeMillis()) {
        return@AsyncFunction false
      }
      FloatingRestActivity.show(activity)
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("notificationSettings") {
      val manager = context.getSystemService(NotificationManager::class.java)
      val channel = Build.VERSION.SDK_INT >= 26 && manager.areNotificationsEnabled() &&
        manager.getNotificationChannel(RestDisplay.CHANNEL) != null
      val intent = Intent(
        if (channel) Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS
        else Settings.ACTION_APP_NOTIFICATION_SETTINGS
      ).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        if (channel) putExtra(Settings.EXTRA_CHANNEL_ID, RestDisplay.CHANNEL)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }.runOnQueue(Queues.MAIN)
  }
}
