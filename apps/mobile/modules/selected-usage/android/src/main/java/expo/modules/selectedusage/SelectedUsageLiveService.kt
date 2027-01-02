package expo.modules.selectedusage

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * A deliberately short-lived, explicitly started session. The service exists
 * only in the isolated QA manifest until real-device and distribution review.
 * START_NOT_STICKY: Android must never recreate a consent session after death.
 * No accessibility, screen overlays, app blocking or cloud data.
 */
internal object SelectedUsageLiveRuntime {
  data class Grant(val owner:String,val sessionId:String,val packageId:String,val epoch:Long,val liveStart:Long,
    val read:()->Map<String,Any?>?,val valid:()->Boolean){
    val scope=SelectedUsageLivePolicy.ReceiptScope(owner,sessionId,packageId,epoch)
  }
  private var grant:Grant?=null
  private var state="off"
  private var serviceRunning=false
  private var reason:String?=null
  private var epoch:Long?=null
  private val receipts=SelectedUsageLivePolicy.ReceiptBook()
  private val tags=mutableSetOf<String>()

  @Synchronized fun begin(next:Grant):Boolean{
    if(grant!=null||serviceRunning)return false
    if(epoch!=next.epoch){tags.clear();epoch=next.epoch}
    receipts.begin(next.scope)
    grant=next;state="starting";reason=null
    return true
  }
  @Synchronized fun current():Grant?=grant
  @Synchronized fun attach(candidate:Grant):Boolean{if(grant!==candidate||serviceRunning)return false;serviceRunning=true;return true}
  @Synchronized fun active(candidate:Grant):Boolean=grant===candidate&&state=="active"
  @Synchronized fun markActive(candidate:Grant):Boolean{
    if(grant!==candidate)return false
    state="active";return true
  }
  @Synchronized fun status(owner:String,selectedEpoch:Long):Map<String,Any?> =
    if(grant?.owner==owner&&grant?.epoch==selectedEpoch) mapOf("state" to state,"reason" to reason)
    else mapOf("state" to "off","reason" to if(epoch==selectedEpoch)reason else null)
  @Synchronized fun snapshot(candidate:Grant):List<SelectedUsageLivePolicy.Receipt> =
    if(grant===candidate)receipts.snapshot(candidate.scope)?:emptyList() else emptyList()
  @Synchronized fun history(scope:SelectedUsageLivePolicy.ReceiptScope):List<SelectedUsageLivePolicy.Receipt>? = receipts.snapshot(scope)
  @Synchronized fun record(candidate:Grant,receipt:SelectedUsageLivePolicy.Receipt,tag:String){
    if(grant!==candidate)return
    receipts.record(candidate.scope,receipt)
    tags.add(tag)
  }
  @Synchronized fun recordStop(candidate:Grant,receipt:SelectedUsageLivePolicy.Receipt,tag:String,at:Long){
    if(grant!==candidate)return
    receipts.recordStop(candidate.scope,receipt,at)
    tags.add(tag)
  }
  @Synchronized fun trackTag(candidate:Grant,tag:String):Boolean{
    if(grant!==candidate)return false
    tags.add(tag);return true
  }
  @Synchronized fun stop(candidate:Grant?,why:String?,forget:Boolean=false):Set<String>{
    if(candidate!=null&&grant!==candidate)return emptySet()
    grant=null;state="off";reason=why
    if(forget){receipts.clear();epoch=null}
    val previous=tags.toSet();tags.clear();return previous
  }
  @Synchronized fun detached(){serviceRunning=false}
}

internal object SelectedUsageLiveNotifications {
  const val ONGOING_ID=9204701
  const val WARNING_ID=9204702
  const val ONGOING_CHANNEL="lifequest-selected-usage-active"
  const val WARNING_CHANNEL="lifequest-selected-usage-warnings"
  fun manager(ctx:Context)=ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  fun createChannels(ctx:Context){
    manager(ctx).createNotificationChannels(listOf(
      NotificationChannel(ONGOING_CHANNEL,"App-use check active",NotificationManager.IMPORTANCE_LOW),
      NotificationChannel(WARNING_CHANNEL,"App-use break reminders",NotificationManager.IMPORTANCE_DEFAULT)
    ))
  }
  fun allowed(ctx:Context):Boolean{
    val manager=manager(ctx)
    return ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED&&
      manager.areNotificationsEnabled()&&listOf(ONGOING_CHANNEL,WARNING_CHANNEL).all{
        (manager.getNotificationChannel(it)?.importance?:NotificationManager.IMPORTANCE_NONE)>NotificationManager.IMPORTANCE_NONE
      }
  }
  fun configured(ctx:Context):Boolean = try {
    if(Build.VERSION.SDK_INT<35)false else {
      val info=ctx.packageManager.getServiceInfo(android.content.ComponentName(ctx,SelectedUsageLiveService::class.java),
        PackageManager.ComponentInfoFlags.of(0))
      info.foregroundServiceType and ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE != 0 &&
        ctx.checkSelfPermission(Manifest.permission.FOREGROUND_SERVICE)==PackageManager.PERMISSION_GRANTED &&
        ctx.checkSelfPermission("android.permission.FOREGROUND_SERVICE_SPECIAL_USE")==PackageManager.PERMISSION_GRANTED
    }
  }catch(_:Exception){false}
  fun cancel(ctx:Context,tags:Set<String>){
    val manager=manager(ctx)
    tags.forEach{manager.cancel(it,WARNING_ID)}
  }
  fun end(ctx:Context,why:String?,forget:Boolean=false){
    val tags=SelectedUsageLiveRuntime.stop(null,why,forget)
    cancel(ctx,tags)
    if(configured(ctx))try{ctx.stopService(Intent(ctx,SelectedUsageLiveService::class.java))}catch(_:Exception){}
    if(configured(ctx)||tags.isNotEmpty())manager(ctx).cancel(ONGOING_ID)
  }
}

class SelectedUsageLiveService:Service(){
  private var session:SelectedUsageLiveRuntime.Grant?=null
  private val executor=Executors.newSingleThreadScheduledExecutor()
  private val notificationLock=Any()
  @Volatile private var stopping=false

  override fun onBind(intent:Intent?):IBinder?=null
  override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
    if(intent?.action=="lifequest.stop-selected-usage"){
      cease("Stopped from the notification.");return START_NOT_STICKY
    }
    if(session!=null)return START_NOT_STICKY
    val grant=SelectedUsageLiveRuntime.current()
    if(grant==null||!grant.valid()||!SelectedUsageLiveNotifications.configured(this)){
      cease("The selected session is no longer available.");return START_NOT_STICKY
    }
    SelectedUsageLiveNotifications.createChannels(this)
    if(!SelectedUsageLiveNotifications.allowed(this)){
      cease("Notifications are disabled.");return START_NOT_STICKY
    }
    if(!SelectedUsageLiveRuntime.attach(grant)){cease("Live warnings already running.");return START_NOT_STICKY}
    session=grant
    try{
      startForeground(SelectedUsageLiveNotifications.ONGOING_ID,ongoing(),ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      if(!SelectedUsageLiveRuntime.markActive(grant)){cease("The selected session ended.");return START_NOT_STICKY}
      executor.scheduleWithFixedDelay({poll(grant)},0,15,TimeUnit.SECONDS)
    }catch(error:Exception){Log.w("LifeQuestUsage","Foreground start failed: "+error.javaClass.simpleName);cease("Live warnings could not start.")}
    return START_NOT_STICKY
  }

  private fun ongoing():Notification{
    val stop=PendingIntent.getService(this,130,Intent(this,SelectedUsageLiveService::class.java).setAction("lifequest.stop-selected-usage"),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val launch=packageManager.getLaunchIntentForPackage(packageName)
    val open=launch?.let{PendingIntent.getActivity(this,131,it,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)}
    return Notification.Builder(this,SelectedUsageLiveNotifications.ONGOING_CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("LifeQuest app-use check active")
      .setContentText("Only the app you selected. Tap Stop anytime.")
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setOngoing(true).setOnlyAlertOnce(true)
      .setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
      .setContentIntent(open)
      .addAction(Notification.Action.Builder(null,"Stop",stop).build()).build()
  }

  private fun post(grant:SelectedUsageLiveRuntime.Grant,tag:String,text:String):Boolean=synchronized(notificationLock){
    if(stopping||!SelectedUsageLiveRuntime.active(grant)||!grant.valid()||
      !SelectedUsageLiveNotifications.allowed(this))return@synchronized false
    // Register the tag before posting so account stop/revocation can remove
    // even a notification posted concurrently with cancellation.
    if(!SelectedUsageLiveRuntime.trackTag(grant,tag))return@synchronized false
    val manager=SelectedUsageLiveNotifications.manager(this)
    val notification=Notification.Builder(this,SelectedUsageLiveNotifications.WARNING_CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("LifeQuest · X")
      .setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setAutoCancel(true)
      .build()
    manager.notify(tag,SelectedUsageLiveNotifications.WARNING_ID,notification)
    if(stopping||!SelectedUsageLiveRuntime.active(grant)||!grant.valid()){
      manager.cancel(tag,SelectedUsageLiveNotifications.WARNING_ID);return@synchronized false
    }
    // A system notification posted and still active is the receipt, not
    // an inferred display, promise outcome or claimed user attention.
    repeat(5){
      if(stopping||!SelectedUsageLiveRuntime.active(grant)){manager.cancel(tag,SelectedUsageLiveNotifications.WARNING_ID);return@synchronized false}
      if(manager.activeNotifications.any{it.tag==tag&&it.id==SelectedUsageLiveNotifications.WARNING_ID})return@synchronized true
      Thread.sleep(120)
    }
    manager.cancel(tag,SelectedUsageLiveNotifications.WARNING_ID)
    false
  }

  private fun poll(grant:SelectedUsageLiveRuntime.Grant){
    if(stopping)return
    if(!SelectedUsageLiveRuntime.active(grant)||!grant.valid()){
      cease("The selected session or permission ended.");return
    }
    if(!SelectedUsageLiveNotifications.allowed(this)){
      cease("Notifications are disabled.");return
    }
    try{
      // Never read activity unless the user-visible foreground service
      // notification is confirmed in Android's own active records.
      val manager=SelectedUsageLiveNotifications.manager(this)
      var visible=false
      for(attempt in 0..5){
        if(stopping||!SelectedUsageLiveRuntime.active(grant))return
        if(manager.activeNotifications.any{it.id==SelectedUsageLiveNotifications.ONGOING_ID&&it.tag==null}){visible=true;break}
        Thread.sleep(200)
      }
      if(!visible){cease("The ongoing notification is not available.");return}
      val window=grant.read()?:run{cease("Activity could not be verified.");return}
      val now=System.currentTimeMillis()
      val spans=SelectedUsageLivePolicy.spans(window,grant.packageId,grant.epoch,now)
        ?:run{cease("Activity became uncertain. Return to LifeQuest to start again.");return}
      val to=(window["toMs"] as Number).toLong()
      // Manual review consent may predate the optional live warning opt-in.
      // No warning may count time before the explicit live start. An interval
      // overlapping that boundary makes the observation uncertain.
      if(spans.any{it.start<grant.liveStart&&(it.end?:to)>grant.liveStart}){
        cease("The start of live activity was uncertain.");return
      }
      val liveSpans=spans.filter{it.start>=grant.liveStart}
      when(val decision=SelectedUsageLivePolicy.evaluate(grant.epoch,now,to,liveSpans,SelectedUsageLiveRuntime.snapshot(grant))){
        SelectedUsageLivePolicy.Decision.Unavailable->cease("Activity could not be verified.")
        SelectedUsageLivePolicy.Decision.Quiet->Unit
        is SelectedUsageLivePolicy.Decision.Warn->{
          val tag="lq-usage-warning:${grant.epoch}:${decision.episode}:${decision.stage}"
          val text=if(decision.stage==1)"Hey, a little break? You’ve been in the app you chose for about 20 minutes."
            else "That’s around 30 minutes now. Maybe put the phone down for a bit? I’ll leave you in peace."
          if(post(grant,tag,text)){
            SelectedUsageLiveRuntime.record(grant,SelectedUsageLivePolicy.Receipt(grant.epoch,decision.episode,decision.stage,System.currentTimeMillis()),tag)
          }else cease("Could not confirm the warning notification was posted.")
        }
        is SelectedUsageLivePolicy.Decision.Stopped->{
          val tag="lq-usage-stop:${grant.epoch}:${decision.receipt.episode}:${decision.receipt.stage}"
          if(post(grant,tag,"You stepped away. Nice. Take your time.")){
            SelectedUsageLiveRuntime.recordStop(grant,decision.receipt,tag,System.currentTimeMillis())
          }else cease("Could not confirm the break response was posted.")
        }
      }
    }catch(_:Exception){cease("Could not verify activity.")}
  }

  private fun cease(reason:String?){
    if(stopping)return
    Log.i("LifeQuestUsage","Live service ending: "+reason)
    stopping=true
    executor.shutdownNow()
    synchronized(notificationLock){
      val tags=SelectedUsageLiveRuntime.stop(session,reason)
      SelectedUsageLiveNotifications.cancel(this,tags)
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
    }
  }
  override fun onDestroy(){
    if(!stopping){
      stopping=true;executor.shutdownNow()
      synchronized(notificationLock){
        val tags=SelectedUsageLiveRuntime.stop(session,"Live warnings stopped.")
        SelectedUsageLiveNotifications.cancel(this,tags)
        stopForeground(STOP_FOREGROUND_REMOVE)
      }
    }
    SelectedUsageLiveRuntime.detached()
    super.onDestroy()
  }
}
