package expo.modules.selectedusage

import android.app.AppOpsManager
import android.app.KeyguardManager
import android.app.usage.UsageEvents
import android.app.usage.UsageEventsQuery
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import java.util.UUID
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Queues

/**
 * Explicit one-package, on-demand reader. No background service or usage
 * polling starts here. Android API 35's package-filtered query avoids
 * retrieving other packages' activity records altogether.
 *
 * The special permission is declared only in the isolated Android QA build
 * until the permission/revoke flow is verified. No background monitor.
 */
class SelectedUsageModule : Module() {
  private val packagePattern = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+$")
  private val ownerPattern = Regex("^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$")
  private val lock = Any()
  private var activeOwner: String? = null
  private var watchedOps:AppOpsManager?=null
  private var modeWatcher:AppOpsManager.OnOpChangedListener?=null
  private val maxWindow = 24L * 60L * 60L * 1000L

  private fun context(): Context? = appContext.reactContext
  private fun prefs(context: Context) = context.getSharedPreferences("lifequest_selected_usage_v1", Context.MODE_PRIVATE)
  private fun supported(): Boolean = Build.VERSION.SDK_INT >= 35
  @Suppress("DEPRECATION")
  private fun configured(context: Context): Boolean =
    try {
      context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
        .requestedPermissions?.contains("android.permission.PACKAGE_USAGE_STATS") == true
    } catch (_: Exception) { false }
  private fun permitted(context: Context): Boolean {
    if (!supported() || !configured(context)) return false
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    return ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), context.packageName) == AppOpsManager.MODE_ALLOWED
  }
  private fun validSelection(context:Context, owner:String, name:String):Boolean =
    ownerPattern.matches(owner) && name.length <= 200 && packagePattern.matches(name) && name != context.packageName

  // Observe only LifeQuest's own Usage Access mode. This is not an activity
  // monitor. Any mode transition retires the current consent epoch rather
  // than stitching a possible revoked gap after permission is restored.
  private fun watchOwnPermission(ctx:Context):Boolean{
    if(!supported()||!configured(ctx))return true
    if(modeWatcher!=null)return true
    val ops=ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager?:return false
    val listener=AppOpsManager.OnOpChangedListener{op,name->
      if(op==AppOpsManager.OPSTR_GET_USAGE_STATS&&name==ctx.packageName)synchronized(lock){
        SelectedUsageLiveNotifications.end(ctx,"Usage Access changed.",true)
        if(!prefs(ctx).edit().clear().commit())activeOwner=null
      }
    }
    return try{
      ops.startWatchingMode(AppOpsManager.OPSTR_GET_USAGE_STATS,ctx.packageName,listener)
      watchedOps=ops;modeWatcher=listener;true
    }catch(_:Exception){false}
  }
  private fun stopPermissionWatch(){
    val watcher=modeWatcher
    if(watcher!=null)try{watchedOps?.stopWatchingMode(watcher)}catch(_:Exception){}
    modeWatcher=null;watchedOps=null
  }

  override fun definition() = ModuleDefinition {
    Name("LifeQuestSelectedUsage")
    OnDestroy { synchronized(lock){context()?.let{SelectedUsageLiveNotifications.end(it,"LifeQuest closed.",true)};activeOwner=null;stopPermissionWatch()} }
    // Bind the native reader to the authenticated app owner before any
    // consent/read. No usage events are queried by binding or loading status.
    Function("bindOwner") { owner: String? ->
      synchronized(lock) {
        val previousOwner=activeOwner
        activeOwner=null
        if(owner!=null&&!ownerPattern.matches(owner))return@synchronized false
        val ctx=context()?:return@synchronized false
        val p=prefs(ctx)
        // A native process restart creates an unobserved permission gap.
        // Do not revive a saved consent after a fresh native module instance.
        if(previousOwner!=owner||p.getString("owner",null)!=owner||owner==null){
          // Stop the service before clearing the native consent or changing
          // accounts. No new service or read may use that owner epoch.
          if(previousOwner!=owner||owner==null)SelectedUsageLiveNotifications.end(ctx,"Account session changed.",true)
          if(!p.edit().clear().commit())return@synchronized false
        }
        if(owner==null){stopPermissionWatch();return@synchronized true}
        if(!watchOwnPermission(ctx))return@synchronized false
        activeOwner=owner
        true
      }
    }
    Function("status") {
      val ctx = context()
      mapOf("supported" to supported(), "configured" to (ctx!=null&&configured(ctx)),
        "permissionGranted" to (ctx != null && permitted(ctx)),
        "liveConfigured" to (ctx!=null&&SelectedUsageLiveNotifications.configured(ctx)))
    }
    AsyncFunction("getConsent") { owner: String ->
      synchronized(lock) {
        if(activeOwner!=owner)return@synchronized null
        val ctx=context()?:return@synchronized null
        val p=prefs(ctx)
        if(p.getString("owner",null)!=owner)return@synchronized null
        if(!permitted(ctx)){
          SelectedUsageLiveNotifications.end(ctx,"Usage Access is off.",true)
          if(!p.edit().clear().commit()){activeOwner=null;throw IllegalStateException("Could not clear revoked selection")}
          return@synchronized null
        }
        val name=p.getString("package",null)?:return@synchronized null
        val epoch=p.getLong("epoch",-1L)
        val sessionId=p.getString("sessionId",null)
        val elapsed=p.getLong("elapsed",-1L)
        val now=System.currentTimeMillis()
        val nowElapsed=SystemClock.elapsedRealtime()
        if(sessionId==null||epoch<0L||elapsed<0L||now<epoch||nowElapsed<elapsed||
          now-epoch>=maxWindow||kotlin.math.abs((now-epoch)-(nowElapsed-elapsed))>1000L||!validSelection(ctx,owner,name)){
          SelectedUsageLiveNotifications.end(ctx,"Private session expired or changed.",true)
          if(!p.edit().clear().commit())activeOwner=null
          return@synchronized null
        }
        mapOf("packageId" to name,"enabledAtMs" to epoch,"sessionId" to sessionId)
      }
    }
    AsyncFunction("openUsageAccessSettings") { owner: String ->
      val ctx = context()
      if (ctx == null || !supported() || !configured(ctx) || synchronized(lock){activeOwner!=owner}) false else try {
        ctx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (_: Exception) { false }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("startConsent") { owner: String, name: String ->
      synchronized(lock) {
        val ctx=context()
        val activity=appContext.currentActivity
        if (ctx==null || !supported() || !validSelection(ctx,owner,name) || activeOwner!=owner)
          return@synchronized mapOf("ok" to false,"reason" to "unsupported")
        if (!permitted(ctx)||modeWatcher==null) return@synchronized mapOf("ok" to false,"reason" to "permission")
        // Establish a known initial boundary only with LifeQuest's focused
        // full-window activity on an unlocked interactive device.
        val power=ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val keyguard=ctx.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (activity==null || !activity.hasWindowFocus() || activity.isInMultiWindowMode ||
          activity.isInPictureInPictureMode || power?.isInteractive != true || keyguard?.isKeyguardLocked != false)
          return@synchronized mapOf("ok" to false,"reason" to "boundary")
        val now=System.currentTimeMillis()
        val p=prefs(ctx)
        if(p.getString("owner",null)==owner&&p.contains("epoch"))
          return@synchronized mapOf("ok" to false,"reason" to "already-active")
        // The JS bridge never authorizes operations with a floating-point epoch.
        // Each explicit opt-in has an opaque, native-generated identity.
        val sessionId=UUID.randomUUID().toString()
        val saved=p.edit().clear().putString("owner",owner).putString("package",name).putString("sessionId",sessionId)
          .putLong("epoch",now).putLong("elapsed",SystemClock.elapsedRealtime()).commit()
        mapOf("ok" to saved,"enabledAtMs" to if(saved) now else null,"sessionId" to if(saved) sessionId else null)
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("revokeConsent") { owner: String, sessionId: String ->
      synchronized(lock) {
        val ctx=context()?:return@synchronized false
        val p=prefs(ctx)
        if(activeOwner!=owner)return@synchronized false
        if(p.getString("owner",null)!=owner)return@synchronized p.getString("owner",null)==null
        if(p.getString("sessionId",null)!=sessionId)return@synchronized false
        SelectedUsageLiveNotifications.end(ctx,"Selection removed.",true)
        p.edit().clear().commit()
      }
    }
    Function("liveStatus") { owner:String, sessionId:String ->
      synchronized(lock){
        val p=context()?.let(::prefs)
        if(activeOwner!=owner||p==null||p.getString("owner",null)!=owner||p.getString("sessionId",null)!=sessionId)mapOf("state" to "off")
        else SelectedUsageLiveRuntime.status(owner,p.getLong("epoch",-1L))
      }
    }
    AsyncFunction("readLiveReceipts") { owner:String, sessionId:String ->
      synchronized(lock) {
        val ctx=context()?:return@synchronized null
        val p=prefs(ctx)
        if(activeOwner!=owner||!permitted(ctx)||p.getString("owner",null)!=owner||
          p.getString("sessionId",null)!=sessionId)return@synchronized null
        val name=p.getString("package",null)?:return@synchronized null
        val epoch=p.getLong("epoch",-1L)
        val elapsed=p.getLong("elapsed",-1L)
        val now=System.currentTimeMillis()
        val nowElapsed=SystemClock.elapsedRealtime()
        if(!validSelection(ctx,owner,name)||epoch<0L||elapsed<0L||now<epoch||nowElapsed<elapsed||
          now-epoch>=maxWindow||kotlin.math.abs((now-epoch)-(nowElapsed-elapsed))>1000L)return@synchronized null
        val scope=SelectedUsageLivePolicy.ReceiptScope(owner,sessionId,name,epoch)
        val rows=SelectedUsageLiveRuntime.history(scope)?:return@synchronized null
        // No query of Android activity history, no persistence, and no
        // notification is issued by this explicitly requested snapshot.
        mapOf("owner" to owner,"sessionId" to sessionId,"packageId" to name,"enabledAtMs" to epoch,
          "checkedAtMs" to System.currentTimeMillis(),"records" to rows.map{
            mapOf("episodeStartMs" to it.episode,"stage" to it.stage,"postedAtMs" to it.shown,
              "breakResponsePostedAtMs" to it.stopped)
          })
      }
    }
    AsyncFunction("startLive") { owner:String, sessionId:String ->
      synchronized(lock) {
        fun reject(reason:String):Map<String,Any>{
          // Diagnostics deliberately contain no package ID, user ID, activity or time.
          Log.w("LifeQuestUsage","Live start rejected: "+reason)
          return mapOf("ok" to false,"reason" to reason)
        }
        val ctx=context()?:return@synchronized reject("unsupported")
        val activity=appContext.currentActivity
        if(activeOwner!=owner||!SelectedUsageLiveNotifications.configured(ctx))
          return@synchronized reject("unsupported")
        if(!permitted(ctx)||modeWatcher==null)return@synchronized reject("permission")
        val power=ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val keyguard=ctx.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if(activity==null||!activity.hasWindowFocus()||activity.isInMultiWindowMode||activity.isInPictureInPictureMode||
          power?.isInteractive!=true||keyguard?.isKeyguardLocked!=false)
          return@synchronized reject("boundary")
        val p=prefs(ctx)
        fun invalidSession(category:String):Map<String,Any>{
          Log.w("LifeQuestUsage","Live session invalid: "+category)
          return reject("session")
        }
        val name=p.getString("package",null)?:return@synchronized invalidSession("missing-selection")
        if(p.getString("owner",null)!=owner)return@synchronized invalidSession("owner-mismatch")
        if(p.getString("sessionId",null)!=sessionId)return@synchronized invalidSession("session-mismatch")
        val exactEpoch=p.getLong("epoch",-1L)
        val elapsed=p.getLong("elapsed",-1L)
        val start=System.currentTimeMillis()
        val nowElapsed=SystemClock.elapsedRealtime()
        if(exactEpoch<0L||elapsed<0L||start<exactEpoch||nowElapsed<elapsed||start-exactEpoch>=maxWindow||
          kotlin.math.abs((start-exactEpoch)-(nowElapsed-elapsed))>1000L)
          return@synchronized invalidSession("clock-boundary")
        SelectedUsageLiveNotifications.createChannels(ctx)
        if(!SelectedUsageLiveNotifications.allowed(ctx))return@synchronized reject("notifications")
        val valid={synchronized(lock){activeOwner==owner&&permitted(ctx)&&prefs(ctx).getString("owner",null)==owner&&
          prefs(ctx).getString("package",null)==name&&prefs(ctx).getString("sessionId",null)==sessionId&&prefs(ctx).getLong("epoch",-1L)==exactEpoch}}
        val grant=SelectedUsageLiveRuntime.Grant(owner,sessionId,name,exactEpoch,start,
          read={synchronized(lock){readWindow(owner,name,sessionId)}},valid=valid)
        if(!SelectedUsageLiveRuntime.begin(grant))return@synchronized reject("already-active")
        try{
          activity.startForegroundService(Intent(activity,SelectedUsageLiveService::class.java))
          Log.i("LifeQuestUsage","Live service start requested")
          mapOf("ok" to true)
        }catch(error:Exception){
          Log.w("LifeQuestUsage","Live service request failed: "+error.javaClass.simpleName)
          SelectedUsageLiveNotifications.end(ctx,"Live warning service could not start.")
          mapOf("ok" to false,"reason" to "failed")
        }
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("stopLive") { owner:String, sessionId:String ->
      synchronized(lock){
        val ctx=context()?:return@synchronized false
        if(activeOwner!=owner||prefs(ctx).getString("owner",null)!=owner||prefs(ctx).getString("sessionId",null)!=sessionId)return@synchronized false
        SelectedUsageLiveNotifications.end(ctx,"Stopped by you.")
        true
      }
    }
    AsyncFunction("readSelectedWindow") { owner: String, name: String, sessionId: String ->
      synchronized(lock) { readWindow(owner,name,sessionId) }
    }
  }

  private data class Mark(val at:Long,val kind:String)
  private fun readWindow(owner:String,name:String,sessionId:String):Map<String,Any?>? {
    val ctx=context()?:return null
    if(!supported()||!validSelection(ctx,owner,name)||activeOwner!=owner)return null
    val saved=prefs(ctx)
    if(saved.getString("owner",null)!=owner||saved.getString("package",null)!=name||saved.getString("sessionId",null)!=sessionId)return null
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
      val pausedClasses=mutableSetOf<String>()
      var count=0
      while(events.hasNextEvent()){
        if(!events.getNextEvent(state))return unknown()
        if(++count>20_000||state.packageName!=name||state.timeStamp<from||state.timeStamp>now)return unknown()
        val cls=state.className?:return unknown()
        when(state.eventType){
          UsageEvents.Event.ACTIVITY_RESUMED -> {
            // Concurrent activities/multiple resumed instances are ambiguous.
            if(activeClass!=null)return unknown()
            activeClass=cls;pausedClasses.remove(cls);marks.add(Mark(state.timeStamp,"entered"))
          }
          UsageEvents.Event.ACTIVITY_PAUSED -> {
            if(activeClass!=cls)return unknown()
            activeClass=null;pausedClasses.add(cls);marks.add(Mark(state.timeStamp,"left"))
          }
          UsageEvents.Event.ACTIVITY_STOPPED -> {
            if(activeClass==cls){activeClass=null;marks.add(Mark(state.timeStamp,"left"))}
            else if(!pausedClasses.remove(cls))return unknown() // unexpected or overlapping lifecycle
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
