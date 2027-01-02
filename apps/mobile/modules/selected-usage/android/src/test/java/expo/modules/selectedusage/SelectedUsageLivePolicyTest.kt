package expo.modules.selectedusage

class SelectedUsageLivePolicyTest {
  private fun assertEquals(expected:Any?,actual:Any?){check(expected==actual){"Expected $expected, got $actual"}}
  private fun assertNull(actual:Any?){check(actual==null){"Expected null, got $actual"}}

  private val e=1_800_000_000_000L
  private val m=60_000L
  private fun span(a:Long,b:Long?)=SelectedUsageLivePolicy.Span(e+a*m,b?.let{e+it*m})
  private fun eval(now:Long,spans:List<SelectedUsageLivePolicy.Span>,receipts:List<SelectedUsageLivePolicy.Receipt> = emptyList())=
    SelectedUsageLivePolicy.evaluate(e,e+now*m,e+now*m,spans,receipts)
  fun exactDeadlinesAndReceiptDedup(){
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(19,listOf(span(0,null))))
    assertEquals(SelectedUsageLivePolicy.Decision.Warn(1,e,20*m),eval(20,listOf(span(0,null))))
    val first=SelectedUsageLivePolicy.Receipt(e,e,1,e+20*m)
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(22,listOf(span(0,null)),listOf(first)))
    assertEquals(SelectedUsageLivePolicy.Decision.Warn(2,e,30*m),eval(30,listOf(span(0,null)),listOf(first)))
    val second=SelectedUsageLivePolicy.Receipt(e,e,2,e+30*m)
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(31,listOf(span(0,null)),listOf(first,second)))
  }
  fun shortExitDoesNotResetAndLongExitDoes(){
    val short=listOf(span(0,10),SelectedUsageLivePolicy.Span(e+10*m+5000,null))
    val now=e+20*m+5000
    assertEquals(SelectedUsageLivePolicy.Decision.Warn(1,e,20*m),SelectedUsageLivePolicy.evaluate(e,now,now,short,emptyList()))
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(20,listOf(span(0,10),span(11,null))))
  }
  fun stopMustBeActualAndSustained(){
    val r=SelectedUsageLivePolicy.Receipt(e,e,1,e+20*m)
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(21,listOf(span(0,21)),listOf(r)))
    assertEquals(SelectedUsageLivePolicy.Decision.Stopped(r,e+21*m),eval(22,listOf(span(0,21)),listOf(r)))
    r.stopped=e+22*m
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(23,listOf(span(0,21)),listOf(r)))
  }
  fun quietHourAcrossEpisodes(){
    val r=SelectedUsageLivePolicy.Receipt(e,e,2,e+30*m)
    assertEquals(SelectedUsageLivePolicy.Decision.Quiet,eval(52,listOf(span(31,null)),listOf(r)))
    assertEquals(SelectedUsageLivePolicy.Decision.Warn(1,e+70*m,20*m),eval(90,listOf(span(70,null)),listOf(r)))
  }
  fun receiptBookScopeAndConfirmedPostDedup(){
    val book=SelectedUsageLivePolicy.ReceiptBook()
    val scope=SelectedUsageLivePolicy.ReceiptScope("owner","session","com.example.selected",e)
    val replacement=scope.copy(sessionId="replacement")
    val posted=SelectedUsageLivePolicy.Receipt(e,e,1,e+20*m)
    assertEquals(emptyList<SelectedUsageLivePolicy.Receipt>(),book.snapshot(scope))
    book.begin(scope)
    book.record(replacement,posted)
    assertEquals(emptyList<SelectedUsageLivePolicy.Receipt>(),book.snapshot(scope))
    book.record(scope,posted)
    book.record(scope,posted)
    book.recordStop(scope,posted,e+20*m+1)
    assertNull(book.snapshot(scope)!!.single().stopped)
    book.recordStop(scope,posted,e+22*m)
    book.recordStop(scope,posted,e+23*m)
    assertEquals(e+22*m,book.snapshot(scope)!!.single().stopped)
    // Returned copies cannot mutate the receipt book; no session/owner leak.
    book.snapshot(scope)!!.single().stopped=null
    assertEquals(e+22*m,book.snapshot(scope)!!.single().stopped)
    assertNull(book.snapshot(replacement))
    assertNull(book.snapshot(scope.copy(owner="other")))
    book.begin(scope)
    assertEquals(e+22*m,book.snapshot(scope)!!.single().stopped)
    book.begin(replacement)
    assertNull(book.snapshot(scope))
    assertEquals(emptyList<SelectedUsageLivePolicy.Receipt>(),book.snapshot(replacement))
    book.clear()
    assertEquals(emptyList<SelectedUsageLivePolicy.Receipt>(),book.snapshot(replacement))
  }
  fun unknownOrMalformedNeverWarn(){
    assertEquals(SelectedUsageLivePolicy.Decision.Unavailable,eval(25,listOf(span(0,22),span(21,null))))
    val window=mapOf("packageId" to "com.example.selected","fromMs" to e,"toMs" to (e+20*m),
      "permissionGranted" to true,"initialForeground" to false,"marks" to listOf(mapOf("kind" to "entered","atMs" to e)))
    assertEquals(listOf(span(0,null)),SelectedUsageLivePolicy.spans(window,"com.example.selected",e,e+20*m))
    assertNull(SelectedUsageLivePolicy.spans(window+("permissionGranted" to false),"com.example.selected",e,e+20*m))
    assertNull(SelectedUsageLivePolicy.spans(window,"com.example.other",e,e+20*m))
    assertNull(SelectedUsageLivePolicy.spans(window,"com.example.selected",e,e+20*m+5001))
  }
}

/** Dependency-free JVM test entry point; any assertion fails the CI step. */
fun main(){
  val test=SelectedUsageLivePolicyTest()
  test.exactDeadlinesAndReceiptDedup()
  test.shortExitDoesNotResetAndLongExitDoes()
  test.stopMustBeActualAndSustained()
  test.quietHourAcrossEpisodes()
  test.unknownOrMalformedNeverWarn()
  test.receiptBookScopeAndConfirmedPostDedup()
  println("PASS: 6 native selected-app warning and receipt policy checks")
}
