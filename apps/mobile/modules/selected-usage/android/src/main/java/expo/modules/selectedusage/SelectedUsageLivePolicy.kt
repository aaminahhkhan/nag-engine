package expo.modules.selectedusage

/** Native equivalent of the selected-app foreground episode policy used by
 * the bounded service. Durations are observed activity only, not attention. */
internal object SelectedUsageLivePolicy {
  const val MINUTE=60_000L
  const val FIRST=20*MINUTE
  const val SECOND=30*MINUTE
  const val GRACE=MINUTE
  const val RESPONSE=3*MINUTE
  const val QUIET=60*MINUTE
  data class Span(val start:Long,val end:Long?)
  data class Receipt(val epoch:Long,val episode:Long,val stage:Int,val shown:Long,var stopped:Long?=null)
  /** Private in-memory receipts for one opaque consent. The service calls
   * record only after Android confirms its notification is active. */
  data class ReceiptScope(val owner:String,val sessionId:String,val packageId:String,val epoch:Long)
  class ReceiptBook {
    private var scope:ReceiptScope?=null
    private val receipts=mutableListOf<Receipt>()
    fun begin(next:ReceiptScope){
      if(scope!=next){receipts.clear();scope=next}
    }
    fun snapshot(request:ReceiptScope):List<Receipt>? =
      if(scope==null)emptyList() else if(scope==request)receipts.map{it.copy()} else null
    fun record(request:ReceiptScope,receipt:Receipt){
      if(scope!=request||receipt.epoch!=request.epoch)return
      if(receipts.none{it.episode==receipt.episode&&it.stage==receipt.stage})receipts.add(receipt.copy())
    }
    fun recordStop(request:ReceiptScope,receipt:Receipt,at:Long){
      if(scope!=request||receipt.epoch!=request.epoch)return
      val saved=receipts.firstOrNull{it.epoch==receipt.epoch&&it.episode==receipt.episode&&it.stage==receipt.stage&&it.shown==receipt.shown}
      if(saved!=null&&saved.stopped==null&&at>=saved.shown+GRACE)saved.stopped=at
    }
    fun clear(){scope=null;receipts.clear()}
  }
  sealed class Decision {
    object Unavailable:Decision()
    object Quiet:Decision()
    data class Warn(val stage:Int,val episode:Long,val active:Long):Decision()
    data class Stopped(val receipt:Receipt,val left:Long):Decision()
  }

  fun spans(window:Map<String,Any?>,packageId:String,epoch:Long,now:Long):List<Span>? {
    if(window["packageId"]!=packageId||window["permissionGranted"]!=true||window["initialForeground"]!=false)return null
    val from=(window["fromMs"] as? Number)?.toLong()?:return null
    val to=(window["toMs"] as? Number)?.toLong()?:return null
    if(from!=epoch||to<from||to>now||now-to>5000L||to-from>24*60*MINUTE)return null
    val marks=window["marks"] as? List<*>?:return null
    val spans=mutableListOf<Span>()
    var open:Long?=null
    var last=from
    for(raw in marks){
      val mark=raw as? Map<*,*>?:return null
      val at=(mark["atMs"] as? Number)?.toLong()?:return null
      if(at<last||at>to)return null
      last=at
      when(mark["kind"]){
        "entered"->{if(open!=null)return null;open=at}
        "left"->{val start=open?:return null;if(at>start)spans.add(Span(start,at));open=null}
        else->return null
      }
    }
    if(open!=null)spans.add(Span(open,null))
    return spans
  }

  fun evaluate(epoch:Long,now:Long,to:Long,spans:List<Span>,receipts:List<Receipt>):Decision {
    if(now<epoch||to<epoch||to>now||now-to>5000||to-epoch>24*60*MINUTE)return Decision.Unavailable
    var episode:Long?=null
    var active=0L
    var lastEnd:Long?=null
    var foreground=false
    for(span in spans){
      val end=span.end?:to
      if(span.start<epoch||span.start>end||end>to||foreground||(lastEnd!=null&&span.start<lastEnd))return Decision.Unavailable
      if(episode==null||lastEnd==null||span.start-lastEnd>=GRACE){episode=span.start;active=0}
      active+=end-span.start
      foreground=span.end==null
      lastEnd=end
    }
    if(episode==null||lastEnd==null)return Decision.Quiet
    val valid=receipts.filter{it.epoch==epoch&&it.episode>=epoch&&it.episode<=it.shown&&it.shown<=now&&it.stage in 1..2}
    val current=valid.filter{it.episode==episode}
    val latest=current.maxByOrNull{it.shown}
    if(!foreground){
      if(latest!=null&&latest.stopped==null&&lastEnd>=latest.shown&&lastEnd-latest.shown<=RESPONSE&&
        to-lastEnd>=GRACE&&now-lastEnd<=RESPONSE+GRACE)return Decision.Stopped(latest,lastEnd)
      return Decision.Quiet
    }
    val second=valid.filter{it.stage==2}.maxByOrNull{it.shown}
    if(second!=null&&now-second.shown<QUIET)return Decision.Quiet
    val first=current.firstOrNull{it.stage==1}
    if(first==null&&active>=FIRST)return Decision.Warn(1,episode,active)
    if(first!=null&&current.none{it.stage==2}&&active>=SECOND&&now-first.shown>=RESPONSE)return Decision.Warn(2,episode,active)
    return Decision.Quiet
  }
}
