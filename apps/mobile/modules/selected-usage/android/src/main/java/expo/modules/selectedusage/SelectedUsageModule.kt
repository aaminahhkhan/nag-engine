package expo.modules.selectedusage

import android.app.AppOpsManager
import android.app.KeyguardManager
import android.app.usage.UsageEvents
import android.app.usage.UsageEventsQuery
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Explicit one-package, on-demand reader. No background service or usage
 * polling starts here. Android API 35's package-filtered query avoids
 * retrieving other packages' activity records altogether.
 *
 * No manifest usage permission by default: enabling a reviewed UI and
 * declaring the special permission are a separate, tested integration step.
 */
class SelectedUsageModule : Module() {
  private val packagePattern = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+$")
  private val ownerPattern = Regex("^[a-fA-F0-9-]{36}$")
  private val lock = Any()
  private val maxWindow = 24L * 60L * 60L * 1000L

  private fun context(): Context? = appContext.reactContext
  private fun prefs(context: Context) = context.getSharedPreferences("lifequest_selected_usage_v1", Context.MODE_PRIVATE)
  private fun supported(): Boolean = Build.VERSION.SDK_INT >= 35
  private fun permitted(context: Context): Boolean {
    if (!supported()) return false
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    return ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), context.packageName) == AppOpsManager.MODE_ALLOWED
  }
  private fun validSelection(context:Context, owner:String, name:String):Boolean =
    ownerPattern.matches(owner) && name.length <= 200 && packagePattern.matches(name) && name != context.packageName

  override fun definition() = ModuleDefinition {
    Name("LifeQuestSelectedUsage")
    Function("status") {
      val ctx = context()
      mapOf("supported" to supported(), "permissionGranted" to (ctx != null && permitted(ctx)))
    }
    AsyncFunction("openUsageAccessSettings") {
      val ctx = context()
      if (ctx == null || !supported()) false else try {
        ctx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (_: Exception) { false }
    }
    AsyncFunction("startConsent") { owner: String, name: String ->
      synchronized(lock) {
        val ctx=context()
        val activity=appContext.currentActivity
        if (ctx==null || !supported() || !validSelection(ctx,owner,name))
          return@synchronized mapOf("ok" to false,"reason" to "unsupported")
        if (!permitted(ctx)) return@synchronized mapOf("ok" to false,"reason" to "permission")
        // Establish a known initial boundary only with LifeQuest's focused
        // full-window activity on an unlocked interactive device.
        val power=ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val keyguard=ctx.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (activity==null || !activity.hasWindowFocus() || activity.isInMultiWindowMode ||
          activity.isInPictureInPictureMode || power?.isInteractive != true || keyguard?.isKeyguardLocked != false)
          return@synchronized mapOf("ok" to false,"reason" to "boundary")
        val now=System.currentTimeMillis()
        val saved=prefs(ctx).edit().clear().putString("owner",owner).putString("package",name)
          .putLong("epoch",now).putLong("elapsed",SystemClock.elapsedRealtime()).commit()
        mapOf("ok" to saved,"enabledAtMs" to if(saved) now else null)
      }
    }
    AsyncFunction("revokeConsent") { owner: String ->
      synchronized(lock) {
        val ctx=context()?:return@synchronized false
        val p=prefs(ctx)
        if(p.getString("owner",null)!=owner)return@synchronized p.getString("owner",null)==null
        p.edit().clear().commit()
      }
    }
    AsyncFunction("readSelectedWindow") { owner: String, name: String ->
      synchronized(lock) { readWindow(owner,name) }
    }
  }

  private data class Mark(val at:Long,val kind:String)
  private fun readWindow(owner:String,name:String):Map<String,Any?>? {
    val ctx=context()?:return null
    if(!supported()||!validSelection(ctx,owner,name))return null
    val saved=prefs(ctx)
    if(saved.getString("owner",null)!=owner||saved.getString("package",null)!=name)return null
    val from=saved.getLong("epoch",-1L)
    val elapsed=saved.getLong("elapsed",-1L)
    val now=System.currentTimeMillis()
    val nowElapsed=SystemClock.elapsedRealtime()
    val permission=permitted(ctx)
    fun unknown()=mapOf("packageId" to name,"fromMs" to from,"toMs" to now,
      "permissionGranted" to permission,"initialForeground" to null,"marks" to emptyList<Map<String,Any>>())
    if(!permission){saved.edit().clear().commit();return unknown()}
    if(from<0L||elapsed<0L||now<from||nowElapsed<elapsed||
      now-from>maxWindow||kotlin.math.abs((now-from)-(nowElapsed-elapsed))>1000L) return unknown()
    if(now==from)return unknown()
    val manager=ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return unknown()
    val marks=mutableListOf<Mark>()
    try {
      val targetQuery=UsageEventsQuery.Builder(from,now).setPackageNames(name).setEventTypes(
        UsageEvents.Event.ACTIVITY_RESUMED,UsageEvents.Event.ACTIVITY_PAUSED,UsageEvents.Event.ACTIVITY_STOPPED).build()
      val events=manager.queryEvents(targetQuery)?:return unknown()
      val state=UsageEvents.Event()
      var activeClass:String?=null
      var pausedClass:String?=null
      var count=0
      while(events.hasNextEvent()){
        if(!events.getNextEvent(state))return unknown()
        if(++count>20_000||state.packageName!=name||state.timeStamp<from||state.timeStamp>now)return unknown()
        val cls=state.className?:return unknown()
        when(state.eventType){
          UsageEvents.Event.ACTIVITY_RESUMED -> {
            // Concurrent activities/multiple resumed instances are ambiguous.
            if(activeClass!=null)return unknown()
            activeClass=cls;pausedClass=null;marks.add(Mark(state.timeStamp,"entered"))
          }
          UsageEvents.Event.ACTIVITY_PAUSED -> {
            if(activeClass!=cls)return unknown()
            activeClass=null;pausedClass=cls;marks.add(Mark(state.timeStamp,"left"))
          }
          UsageEvents.Event.ACTIVITY_STOPPED -> {
            if(activeClass==cls){activeClass=null;pausedClass=cls;marks.add(Mark(state.timeStamp,"left"))}
            else if(pausedClass!=cls)return unknown() // unexpected or overlapping lifecycle
          }
        }
      }
      // This query contains only device-level state events, not other apps'
      // activity events. A lock/reboot can make the usage interval uncertain.
      val device=manager.queryEvents(UsageEventsQuery.Builder(from,now).setEventTypes(
        UsageEvents.Event.SCREEN_NON_INTERACTIVE,UsageEvents.Event.KEYGUARD_SHOWN,
        UsageEvents.Event.DEVICE_SHUTDOWN,UsageEvents.Event.DEVICE_STARTUP).build())?:return unknown()
      if(device.hasNextEvent())return unknown()
      if(!permitted(ctx)){saved.edit().clear().commit();return unknown()}
      return mapOf("packageId" to name,"fromMs" to from,"toMs" to now,
        "permissionGranted" to true,"initialForeground" to false,
        "marks" to marks.map{mapOf("atMs" to it.at,"kind" to it.kind)})
    } catch(_:Exception) { return unknown() }
  }
}
