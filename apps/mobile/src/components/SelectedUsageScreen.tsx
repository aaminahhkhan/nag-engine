import {usePaletteStyles} from '../theme/PlayerPalette';
import {useCallback,useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {reviewSelectedAppUsage,parseUsageReceiptReview,type SelectedUsageReview,type UsageReceiptReview} from '@foundation/core';
import {selectedUsageNative,type SelectedUsageNative,type UsageConsent,type UsageStatus,type UsageLiveStatus} from '../../modules/selected-usage';
import BlueHourHeader from './BlueHourHeader';
import {requestNotificationPermissions} from '../lib/notifications';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';

const choices=[
  {label:'Instagram',packageId:'com.instagram.android'},
  {label:'YouTube',packageId:'com.google.android.youtube'},
  {label:'TikTok',packageId:'com.zhiliaoapp.musically'},
  {label:'Reddit',packageId:'com.reddit.frontpage'},
] as const;
const packagePattern=/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const labelFor=(id:string)=>choices.find(choice=>choice.packageId===id)?.label??id;
const receiptTime=(ms:number)=>new Date(ms).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const duration=(ms:number)=>{
  const seconds=Math.floor(ms/1000);
  return seconds<60?seconds+' sec':Math.floor(seconds/60)+' min '+seconds%60+' sec';
};
const Action=({label,onPress,disabled=false,primary=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean;danger?:boolean})=>{
  const art=usePaletteStyles(paletteBase_buttons),s=usePaletteStyles(paletteBase_styles);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.action,primary&&art.primary,danger&&art.danger,disabled&&s.disabled,pressed&&art.pressed]}>
    <Text style={[primary?art.label:danger?art.dangerLabel:s.actionLabel,disabled&&s.disabledLabel]}>{label}</Text>
  </Pressable>;
};

export default function SelectedUsageScreen({owner,onBack,backLabel='Promises',bridge=selectedUsageNative,isAndroid=Platform.OS==='android',requestNoticeAccess=requestNotificationPermissions}:{
  owner:string;onBack:()=>void;backLabel?:string;bridge?:SelectedUsageNative|null;isAndroid?:boolean;requestNoticeAccess?:()=>Promise<boolean>;
}){
  const styles=usePaletteStyles(paletteBase_styles);
  useEffect(()=>{if(Platform.OS==='web')return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{onBack();return true;});return()=>back.remove();},[onBack]);

  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const [status,setStatus]=useState<UsageStatus|null>(null);
  const [consent,setConsent]=useState<UsageConsent|null>(null);
  const [selected,setSelected]=useState('');
  const [custom,setCustom]=useState('');
  const [review,setReview]=useState<SelectedUsageReview|null>(null);
  const [receiptReview,setReceiptReview]=useState<UsageReceiptReview|null|undefined>(undefined);
  const [receiptPage,setReceiptPage]=useState(0);
  const receiptPageCount=receiptReview?Math.ceil(receiptReview.records.length/5):0;
  const pageIndex=Math.min(receiptPage,Math.max(0,receiptPageCount-1));
  useEffect(()=>setReceiptPage(0),[receiptReview]);
  const [live,setLive]=useState<UsageLiveStatus>({state:'off'});
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef<symbol|null>(null),liveness=useRef(0);
  const refreshOnIdle=useRef(false),refreshRef=useRef<()=>void>(()=>{});
  const packageId=selected==='custom'?custom.trim():selected;
  const isValid=packageId.length<=200&&packagePattern.test(packageId);

  // A newly confirmed/removed session replaces the form. Do not strand
  // its heading and primary action above the scrolled viewport.
  useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[consent?.sessionId]);

  const run=useCallback(async(action:(isCurrent:()=>boolean)=>Promise<void>)=>{
    if(pending.current||!bridge)return;
    const token=Symbol();pending.current=token;setBusy(true);
    const epoch=liveness.current;
    const current=()=>liveness.current===epoch;
    try{await action(current);}
    catch{if(current()){setReview(null);setReceiptReview(undefined);setNotice('Could not verify this device session. Try again; no promise result was recorded.');}}
    finally{
      if(pending.current===token){
        pending.current=null;
        if(current()){
          setBusy(false);
          if(refreshOnIdle.current){refreshOnIdle.current=false;refreshRef.current();}
        }
      }
    }
  },[bridge]);
  const refresh=useCallback(()=>run(async current=>{
    if(!bridge)return;
    const next=bridge.status();
    const saved=next.permissionGranted?await bridge.getConsent(owner):null;
    // Even on revoked permission native getConsent is invoked to remove the
    // owner-scoped stale selection. Never read any events on resume.
    if(!next.permissionGranted)await bridge.getConsent(owner);
    if(!current())return;
    setStatus(next);setConsent(saved);setReview(null);setReceiptReview(undefined);
    setLive(saved&&next.liveConfigured&&bridge.liveStatus?bridge.liveStatus(owner,saved.sessionId):{state:'off'});
    if(!next.permissionGranted)setNotice('Usage access is off. No app activity is being checked.');
    else setNotice('');
  }),[bridge,owner,run]);
  refreshRef.current=()=>void refresh();
  useEffect(()=>{
    liveness.current++;pending.current=null;refreshOnIdle.current=false;
    void refresh();
    const subscription=AppState.addEventListener('change',state=>{if(state==='active'){if(pending.current)refreshOnIdle.current=true;else void refresh();}});
    return()=>{liveness.current++;pending.current=null;refreshOnIdle.current=false;subscription.remove();};
  },[refresh]);

  // The notification tray can stop the native service while this screen
  // remains mounted and AppState never changes. Query only the existing
  // same-owner service metadata while it is visibly starting/active.
  // Do not read usage events or receipts, restart, or request permission.
  useEffect(()=>{
    if(!bridge?.liveStatus||!status?.liveConfigured||!consent||live.state==='off')return;
    const epoch=liveness.current;
    const verify=()=>{
      if(epoch!==liveness.current||pending.current||AppState.currentState!=='active')return;
      try{
        const next=bridge.liveStatus!(owner,consent.sessionId);
        setLive(previous=>previous.state===next.state&&previous.reason===next.reason?previous:next);
        if(next.state==='off')setNotice(previous=>previous.startsWith('Live warnings active.')||previous.startsWith('Waiting for Android to confirm the service.')
          ?'Live warnings stopped. Your private manual review remains available.':previous);
      }catch{/* Leave the last verified state; explicit status check remains available. */}
    };
    const timer=setInterval(verify,1500);
    const focus=Platform.OS==='android'?AppState.addEventListener('focus',verify):null;
    return()=>{clearInterval(timer);focus?.remove();};
  },[bridge,owner,consent?.sessionId,status?.liveConfigured,live.state]);
  const openSettings=()=>void run(async current=>{
    if(!bridge)return;
    if(!await bridge.openUsageAccessSettings(owner)&&current())setNotice('Usage Access settings could not open. You can use Android Settings manually.');
  });
  const start=()=>void run(async current=>{
    if(!bridge||!isValid||!status?.permissionGranted||consent)return;
    const result=await bridge.startConsent(owner,packageId);
    if(!current())return;
    if(!result.ok||!Number.isSafeInteger(result.enabledAtMs)||!result.sessionId){
      setNotice(result.reason==='boundary'?'Return to full-screen LifeQuest on an unlocked phone, then try again.':'Could not start a verified session. Nothing was recorded.');
      return;
    }
    const saved=await bridge.getConsent(owner);
    if(!current())return;
    if(saved?.packageId!==packageId||saved.enabledAtMs!==result.enabledAtMs||saved.sessionId!==result.sessionId){setNotice('Could not verify the saved selection. Check access and try again.');return;}
    setConsent(saved);setReview(null);setReceiptReview(undefined);setNotice('Private session started. Return here to check after using the selected app.');
  });
  const check=()=>void run(async current=>{
    if(!bridge||!consent)return;
    setReview(null);setReceiptReview(undefined);
    const next=bridge.status();const saved=await bridge.getConsent(owner);
    if(!current())return;
    setStatus(next);
    if(!next.permissionGranted||!saved||saved.enabledAtMs!==consent.enabledAtMs||saved.sessionId!==consent.sessionId||saved.packageId!==consent.packageId){
      setConsent(saved);setReceiptReview(undefined);setLive({state:'off'});setNotice('Session or permission changed. No activity result was displayed.');return;
    }
    const window=await bridge.readSelectedWindow(owner,consent.packageId,consent.sessionId);
    if(!current())return;
    const latestStatus=bridge.status();const latest=await bridge.getConsent(owner);
    if(!current())return;
    setStatus(latestStatus);setConsent(latest);
    if(!latestStatus.permissionGranted||latest?.enabledAtMs!==consent.enabledAtMs||latest?.sessionId!==consent.sessionId||latest?.packageId!==consent.packageId){
      setReceiptReview(undefined);setLive({state:'off'});setNotice('Session or permission changed. No activity result was displayed.');return;
    }
    setLive(latestStatus.liveConfigured&&bridge.liveStatus?bridge.liveStatus(owner,consent.sessionId):{state:'off'});
    setReview(window?reviewSelectedAppUsage(consent,window,Date.now()):{kind:'unavailable',reason:'incomplete'});
    setNotice('');
  });
  const checkReceipts=()=>void run(async current=>{
    if(!bridge?.readLiveReceipts||!consent)return;
    setReceiptReview(undefined);setReceiptPage(0);
    const scope={owner,...consent};
    const same=(saved:UsageConsent|null)=>saved?.sessionId===consent.sessionId&&saved.packageId===consent.packageId&&saved.enabledAtMs===consent.enabledAtMs;
    const before=bridge.status(),saved=await bridge.getConsent(owner);
    if(!current())return;
    if(!before.permissionGranted||!same(saved)){
      setStatus(before);setConsent(saved);setReview(null);setLive({state:'off'});setNotice('Session or permission changed. No reminder history was displayed.');return;
    }
    const raw=await bridge.readLiveReceipts(owner,consent.sessionId);
    if(!current())return;
    const after=bridge.status(),latest=await bridge.getConsent(owner);
    if(!current())return;
    setStatus(after);setConsent(latest);
    if(!after.permissionGranted||!same(latest)){
      setReview(null);setLive({state:'off'});setNotice('Session or permission changed. No reminder history was displayed.');return;
    }
    setLive(after.liveConfigured&&bridge.liveStatus?bridge.liveStatus(owner,consent.sessionId):{state:'off'});
    setReceiptReview(parseUsageReceiptReview(raw,scope,Date.now()));
    setNotice('');
  });
  const refreshLive=()=>void run(async current=>{
    if(!bridge||!consent||!bridge.liveStatus)return;
    const status=bridge.liveStatus(owner,consent.sessionId);
    if(current()){setLive(status);setReceiptReview(undefined);}
  });
  const startLive=()=>void run(async current=>{
    if(!bridge?.startLive||!bridge.liveStatus||!consent||!status?.liveConfigured)return;
    setReceiptReview(undefined);
    // An explicit user action is the only path to notification permission.
    const allowed=await requestNoticeAccess();
    if(!current())return;
    // Android permission dialogs can invalidate the selected-app consent.
    // Re-read it, never silently start a replacement session.
    const next=bridge.status();const saved=await bridge.getConsent(owner);
    if(!current())return;
    setStatus(next);
    if(!next.permissionGranted||!saved||saved.sessionId!==consent.sessionId||saved.packageId!==consent.packageId||saved.enabledAtMs!==consent.enabledAtMs){
      setConsent(saved);setReview(null);setLive({state:'off'});
      refreshOnIdle.current=false;
      setNotice('Private session changed while enabling notifications. Start a new session explicitly.');return;
    }
    if(!allowed){
      setNotice('Notifications are off. Enable them before starting live warnings.');
      return;
    }
    const result=await bridge.startLive(owner,consent.sessionId);
    if(!current())return;
    if(!result.ok){
      if(result.reason==='session'||result.reason==='permission'){
        const latestStatus=bridge.status();const latest=await bridge.getConsent(owner);
        if(!current())return;
        setStatus(latestStatus);setConsent(latest);setReview(null);
      }
      setNotice(result.reason==='notifications'?'Enable both LifeQuest app-use notification channels in Android Settings.':
        result.reason==='boundary'?'Return to full-screen LifeQuest and try again.':
        result.reason==='permission'?'Usage Access changed. Check permission again before starting.':
        result.reason==='session'?'Your selection expired or changed. Start a new private session.':
        result.reason==='unsupported'?'Live warnings are not available for this Android session.':
        result.reason==='already-active'?'Android is still starting or stopping the previous service. Check the live status and retry.':
        'Android could not start live warnings. No background check is running.');
      setLive(bridge.liveStatus(owner,consent.sessionId));return;
    }
    // Wait only on service status, never automatically read activity. A
    // starting notification is not a confirmed live service.
    for(let i=0;i<8&&current();i++){
      const state=bridge.liveStatus(owner,consent.sessionId);setLive(state);
      if(state.state!=='starting'){
        setNotice(state.state==='active'?'Live warnings active. Stop them anytime from this screen or the notification.':state.reason??'Live warnings stopped.');
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    if(current())setNotice('Waiting for Android to confirm the service. Check its status.');
  });
  const stopLive=()=>void run(async current=>{
    if(!bridge?.stopLive||!bridge.liveStatus||!consent)return;
    setReceiptReview(undefined);
    const ok=await bridge.stopLive(owner,consent.sessionId);
    if(!current())return;
    setLive(bridge.liveStatus(owner,consent.sessionId));
    setNotice(ok?'Live warnings stopped. Your private manual review remains available.':'Could not confirm live warnings stopped. Use Stop in the persistent notification or revoke Usage Access.');
  });
  const stop=()=>void run(async current=>{
    if(!bridge)return;
    if(!consent)return;
    const ok=await bridge.revokeConsent(owner,consent.sessionId);
    if(!current())return;
    setReview(null);setReceiptReview(undefined);
    if(!ok){setNotice('Could not confirm the selection was removed. Turn off Android Usage Access or try again.');return;}
    setConsent(null);setLive({state:'off'});setSelected('');setCustom('');setNotice('Private session stopped. The saved selection is removed.');
  });

  const unsupported=!isAndroid||!bridge||status?.supported===false;
  const configured=!!status?.configured;
  const supported=!!bridge&&isAndroid&&status?.supported&&configured;

  return <View style={styles.root} testID="selected-usage-screen">
    <BlueHourHeader title="App-use promise" back={{label:backLabel,onPress:onBack}}/>
    <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <View style={styles.heroRow}><QuestArtBadge id="rest" tone={semantic.care}/><View style={styles.heroCopy}>
          <Text style={styles.kicker}>OPTIONAL · PRIVATE DEVICE REVIEW</Text>
          <Text accessibilityRole="header" style={styles.title}>A little space from scrolling</Text>
        </View></View>
        <Text style={styles.body}>Choose one app you want to step away from. Review its observed activity when you return to LifeQuest.</Text>
        <View style={styles.pillRow}><Text style={styles.pill}>No Coins or Trust changes</Text><Text style={[styles.pill,live.state==='active'?styles.activePill:live.state==='starting'?styles.startingPill:styles.offPill]}>{live.state==='active'?'Live warnings active':live.state==='starting'?'Live warnings starting':'Live warnings off'}</Text></View>
      </View>
      {unsupported?<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Android 15 or newer required</Text>
        <Text style={styles.body}>{!isAndroid&&Platform.OS==='web'?'A web browser cannot read Android usage activity.':'This device cannot use the selected-package reader.'} Regular promises still work.</Text>
      </View>:!status?<View style={styles.card}><Text style={styles.body}>Checking device support…</Text></View>:!configured?<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Not enabled in this build</Text>
        <Text style={styles.body}>This review feature is still being tested on Android. No device usage is read.</Text>
      </View>:null}
      {supported&&<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{consent?'Your private session':'Choose one app'}</Text>
        {consent?<>
          <View style={styles.session}> <Text style={styles.sessionKicker}>SELECTED APP</Text><Text style={styles.appName}>{labelFor(consent.packageId)}</Text></View>
          <Text style={styles.body}>Started {new Date(consent.enabledAtMs).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}. Session expires after 24 hours. A lock, app restart, missing or conflicting events can make the review unavailable.</Text>
          {receiptReview===undefined&&<Action label="Check selected app activity" primary onPress={check} disabled={busy}/>}
          {receiptReview===undefined&&review?.kind==='observed'&&<View style={styles.result} accessibilityLiveRegion="polite">
            <Text style={styles.resultKicker}>OBSERVED ACTIVITY · {receiptTime(review.checkedAtMs)}</Text>
            <Text accessibilityLabel={'Observed duration '+duration(review.totalMs)} style={styles.measure}>{duration(review.totalMs)}</Text>
            <Text style={styles.body}>Longest related session: {duration(review.longestEpisodeMs)} · {review.episodes} {review.episodes===1?'session':'sessions'}</Text>
            <Text style={styles.small}>Only closed activity intervals returned by Android. This is not proof of exclusive attention or a kept/broken promise.</Text>
          </View>}
          {receiptReview===undefined&&review?.kind==='no-events'&&<View style={[styles.result,styles.resultNeutral]}><Text accessibilityLiveRegion="polite" style={styles.body}>Android returned no closed activity events for this session. That does not prove there was no use.</Text></View>}
          {receiptReview===undefined&&review?.kind==='unavailable'&&<View style={[styles.result,styles.resultNeutral]}><Text accessibilityLiveRegion="polite" style={styles.body}>Activity could not be verified. No estimate or penalty was created. Stop and start a new session if you want to try again.</Text></View>}
          {status?.liveConfigured&&<View style={styles.liveCard}>
            <Text accessibilityRole="header" style={styles.heading}>Optional live break reminders</Text>
            {receiptReview===undefined&&<Text style={styles.body}>Turn on a visible Android service for this one app. X can post a break reminder after 20 and 30 observed minutes, then stay quiet for an hour. Stop from the ongoing notification anytime. A lock, restart or uncertain observation stops the service.</Text>}
            <Text accessibilityLiveRegion="polite" style={[styles.liveStatus,live.state==='active'&&styles.activePill]}>Live status: {live.state}{live.reason?' · '+live.reason:''}</Text>
            {live.state==='off'?(receiptReview===undefined?<Action label="Start live break reminders" onPress={startLive} disabled={busy}/>:null):
              <Action label="Stop live break reminders" danger onPress={stopLive} disabled={busy}/>}
            {receiptReview===undefined&&<><Action label="Check live service status" onPress={refreshLive} disabled={busy}/>
            {!!bridge?.readLiveReceipts&&<Action label="Review posted reminders" onPress={checkReceipts} disabled={busy}/>}</>}
            {receiptReview!==undefined&&<View testID="usage-receipt-review" style={styles.receiptCard} accessibilityLiveRegion="polite">
              <Text style={styles.receiptKicker}>X’S BREAK REMINDERS</Text>
              {receiptReview===null?<Text style={styles.body}>Reminder history could not be verified. Nothing was scored.</Text>:receiptReview.records.length===0?
                <Text style={styles.body}>No posted reminders recorded for this private session.</Text>:<>
                <Text accessibilityRole="header" style={styles.heading}>{receiptReview.records.length} posted {receiptReview.records.length===1?'reminder':'reminders'}</Text>
                {receiptReview.records.slice(pageIndex*5,pageIndex*5+5).map(row=><View key={row.episodeStartMs+':'+row.stage} style={styles.receiptRow}>
                  <Text style={styles.receiptTime}>{receiptTime(row.postedAtMs)}</Text>
                  <Text style={styles.receiptHeading}>{row.stage===1?'First break reminder':'Second break reminder'} posted</Text>
                  <Text style={styles.small}>Episode started {receiptTime(row.episodeStartMs)} · {duration(row.postedAtMs-row.episodeStartMs)} elapsed to post</Text>
                  {row.breakResponsePostedAtMs!==null&&<Text style={styles.breakReceipt}>✓ X posted a response after a verified break · {receiptTime(row.breakResponsePostedAtMs)}</Text>}
                </View>)}
                {receiptPageCount>1&&<View style={styles.receiptPages}>
                  <Text style={styles.small} accessibilityLiveRegion="polite">Showing {pageIndex*5+1}{Math.min(pageIndex*5+5,receiptReview.records.length)>pageIndex*5+1?'–'+Math.min(pageIndex*5+5,receiptReview.records.length):''} of {receiptReview.records.length} posted reminders</Text>
                  <View style={styles.receiptPageActions}>
                    <View style={styles.receiptPageAction}><Action label="Newer reminders" disabled={busy||pageIndex===0} onPress={()=>setReceiptPage(pageIndex-1)}/></View>
                    <View style={styles.receiptPageAction}><Action label="Older reminders" disabled={busy||pageIndex+1>=receiptPageCount} onPress={()=>setReceiptPage(pageIndex+1)}/></View>
                  </View>
                </View>}
              </>}
              {receiptReview&&<Text style={styles.small}>Checked {receiptTime(receiptReview.checkedAtMs)} · Device time</Text>}
              <Text style={styles.small}>Local session only. Elapsed time includes any short gaps; it is not a measure of attention. A posted notification does not prove you saw it. No promise result, Coins or Trust change.</Text>
              <Action label="Close reminder review" primary onPress={()=>setReceiptReview(undefined)} disabled={busy}/>
              <Action label="Refresh reminder review" onPress={checkReceipts} disabled={busy}/>
            </View>}

          </View>}
          <Action label="Stop and remove selection" danger onPress={stop} disabled={busy}/>
        </>:<>
          <Text style={styles.body}>Select a package directly. LifeQuest does not scan your installed apps.</Text>
          <View style={styles.options}>
            {choices.map(c=><Pressable key={c.packageId} accessibilityRole="button" accessibilityLabel={c.label} aria-pressed={selected===c.packageId} accessibilityState={{selected:selected===c.packageId,disabled:busy}}
              disabled={busy} onPress={()=>{setSelected(c.packageId);setReview(null);}} style={[styles.option,selected===c.packageId&&styles.optionSelected,busy&&styles.disabled]}>
              <Text style={[styles.optionLabel,selected===c.packageId&&styles.optionSelectedLabel,busy&&styles.disabledLabel]}>{selected===c.packageId?'✓ ':''}{c.label}</Text>
            </Pressable>)}
            <Pressable accessibilityRole="button" accessibilityLabel="Other app package" aria-pressed={selected==='custom'} accessibilityState={{selected:selected==='custom',disabled:busy}}
              disabled={busy} onPress={()=>setSelected('custom')} style={[styles.option,selected==='custom'&&styles.optionSelected,busy&&styles.disabled]}>
              <Text style={[styles.optionLabel,selected==='custom'&&styles.optionSelectedLabel,busy&&styles.disabledLabel]}>{selected==='custom'?'✓ ':''}Other package</Text>
            </Pressable>
          </View>
          {selected==='custom'&&<TextInput accessibilityLabel="App package ID" placeholder="com.example.app" placeholderTextColor={blue.secondary} autoCapitalize="none" autoCorrect={false} value={custom} editable={!busy}
            onChangeText={setCustom} style={styles.input}/>}
          <Text style={styles.small}>Android Usage Access grants access at the system level. LifeQuest only asks Android for the one selected package's activity records, plus device lock/restart states needed to detect missing evidence. No screen content or other-app history is read.</Text>
          {!status?.permissionGranted?<Action label="Open Android Usage Access" primary onPress={openSettings} disabled={busy||!isValid}/>:<Action label="Start private session" primary onPress={start} disabled={busy||!isValid}/>}
          <Action label="Check permission again" onPress={()=>void refresh()} disabled={busy}/>
        </>}
      </View>}
      {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      <View style={styles.privacyCard}>
        <Text accessibilityRole="header" style={styles.heading}>You stay in control</Text>
        <Text style={styles.body}>No automatic activity reads unless you explicitly start live break reminders. No full-device survey, app blocking or cloud upload. Sign-out, account changes or removing the selection stop this local session. You can revoke Usage Access in Android Settings anytime.</Text>
        {supported&&status?.permissionGranted&&<Action label="Manage Android Usage Access" onPress={openSettings} disabled={busy}/>}
      </View>
    </ScrollView>
  </View>;
}
const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:blue.night},
  content:{padding:12,gap:10,paddingBottom:28},
  hero:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:12,padding:12,gap:8},
  heroRow:{flexDirection:'row',alignItems:'center',gap:9},heroCopy:{flex:1,minWidth:0,gap:2},
  card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:13,gap:10},
  privacyCard:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:12,padding:13,gap:8},
  kicker:{fontSize:10,fontWeight:'800',color:semantic.care.ink,letterSpacing:.6},
  title:{color:semantic.care.ink,fontSize:19,lineHeight:25,fontWeight:'900'},
  heading:{color:blue.ink,fontSize:17,lineHeight:23,fontWeight:'800'},
  session:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,gap:3},
  sessionKicker:{fontSize:10,fontWeight:'800',letterSpacing:.7,color:semantic.plan.ink},appName:{color:semantic.plan.ink,fontSize:20,fontWeight:'800'},
  body:{color:blue.ink,fontSize:14,lineHeight:20},
  small:{color:blue.secondary,fontSize:12,lineHeight:18},
  pillRow:{flexDirection:'row',flexWrap:'wrap',gap:6},
  pill:{backgroundColor:semantic.plan.surface,color:semantic.plan.ink,borderRadius:7,padding:7,fontSize:12,fontWeight:'700'},
  activePill:{backgroundColor:semantic.done.surface,color:semantic.done.ink},startingPill:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink},offPill:{backgroundColor:semantic.muted.surface,color:semantic.muted.ink},
  options:{flexDirection:'row',flexWrap:'wrap',gap:7},
  option:{...buttons.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:10,flexGrow:1},
  optionLabel:{color:semantic.plan.ink,fontWeight:'700'},optionSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},optionSelectedLabel:{color:semantic.care.ink,fontWeight:'800'},
  action:{...buttons.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,minHeight:48,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:7},
  actionLabel:{color:semantic.plan.ink,fontWeight:'700'},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},disabledLabel:{color:semantic.muted.ink},
  input:{backgroundColor:blue.paper,color:blue.ink,minHeight:48,borderRadius:7,borderColor:blue.paperBorder,borderWidth:1,paddingHorizontal:10},
  liveCard:{backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,borderRadius:9,padding:10,gap:8},
  receiptCard:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:10,gap:8},
  receiptHeading:{color:blue.ink,fontSize:14,fontWeight:'800'},receiptPages:{gap:5,borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:7},receiptPageActions:{flexDirection:'row',gap:5,flexWrap:'wrap'},receiptPageAction:{flexGrow:1,flexBasis:112},
  receiptKicker:{color:semantic.care.ink,fontSize:11,fontWeight:'800',letterSpacing:.5},receiptRow:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8,gap:3},receiptTime:{color:blue.secondary,fontSize:12,fontWeight:'700'},breakReceipt:{color:semantic.done.ink,backgroundColor:semantic.done.surface,padding:7,borderRadius:6,fontSize:13,lineHeight:19},
  liveStatus:{fontSize:12,lineHeight:18,color:semantic.muted.ink,backgroundColor:semantic.muted.surface,borderRadius:6,padding:7,fontWeight:'700'},
  result:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9,padding:12,gap:5},
  resultNeutral:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},resultKicker:{fontSize:10,fontWeight:'800',letterSpacing:.7,color:semantic.pending.ink},
  measure:{fontSize:27,fontWeight:'900',color:semantic.pending.ink},
  notice:{fontSize:13,lineHeight:18,color:semantic.plan.ink,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,padding:10,borderRadius:8},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
