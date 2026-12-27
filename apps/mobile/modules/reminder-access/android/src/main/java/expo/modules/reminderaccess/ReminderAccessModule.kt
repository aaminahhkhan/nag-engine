package expo.modules.reminderaccess

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Read only the current app's alarm timing capability. The special access
 * setting is opened only by an explicit user action; this bridge does not
 * grant a permission, create an alarm, or inspect notification contents. */
class ReminderAccessModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LifeQuestReminderAccess")
    AsyncFunction("timing") {
      val context = appContext.reactContext
      if (context == null) "unknown"
      else if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) "exact"
      else try {
        val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        when (manager?.canScheduleExactAlarms()) {
          true -> "exact"
          false -> "approximate"
          null -> "unknown"
        }
      } catch (_: Exception) { "unknown" }
    }
    AsyncFunction("openTimingSettings") {
      val activity = appContext.currentActivity
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || activity == null) false
      else try {
        activity.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + activity.packageName)))
        true
      } catch (_: Exception) { false }
    }.runOnQueue(Queues.MAIN)
  }
}
