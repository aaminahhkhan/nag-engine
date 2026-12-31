import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {FOCUS_REWARD_MINUTES,decodeFocusRewardJournal,ownedFocusRewardReceipt,focusRewardPhase,parseFocusRewardHistory,parseFocusRecoverySnapshot,
 type FocusRewardMinutes,type FocusRewardJournal,type FocusRewardReceipt,type FocusRewardHistory,type FocusRecoverySnapshot} from '@foundation/core';
import {supabase} from '../lib/supabase';
import storage from '../lib/accountStorage';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Action='view'|'start'|'confirm'|'claim'|'cancel'|'review_recovery'|'apply_recovery'|'apply_peer';
type Receipt=Extract<FocusRewardReceipt,{id:string}>;
type Props={owner:string;coins?:number;level?:number;onBack:()=>void;backLabel?:string;onWalletChanged:()=>void};
const isTerminal=(r:FocusRewardReceipt|null)=>!!r&&'id'in r&&['claimed','cancelled','expired'].includes(r.outcome);
const elapsed=()=>typeof performance!=='undefined'?performance.now():0;
const coinText=(n:number)=>n+' '+(n===1?'Coin':'Coins');
const timeText=(ms:number)=>{const sec=Math.max(0,Math.ceil(ms/1000));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');};

export default function FocusRewardScreen({owner,coins,level,onBack,backLabel='Home',onWalletChanged}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const key='@lifequest/focus-reward-retry/v1/'+owner;
 const [choice,setChoice]=useState<FocusRewardMinutes|null>(null);
 const [receipt,setReceipt]=useState<FocusRewardReceipt|null>(null),[journal,setJournal]=useState<FocusRewardJournal|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [anchor,setAnchor]=useState(0),[tick,setTick]=useState(0);
 const [cancelReview,setCancelReview]=useState(false);
 const [damaged,setDamaged]=useState(false),[recovery,setRecovery]=useState<FocusRecoverySnapshot|null>(null);
 const recoveryRef=useRef<FocusRecoverySnapshot|null>(null);
 const [peerReview,setPeerReview]=useState<FocusRecoverySnapshot|null>(null),[peerError,setPeerError]=useState('');
 const peerRef=useRef<FocusRecoverySnapshot|null>(null);
 const clearPeer=()=>{peerRef.current=null;setPeerReview(null);};
 const [historyOpen,setHistoryOpen]=useState(false);
 const [history,setHistory]=useState<FocusRewardHistory|null>(null),[historyBusy,setHistoryBusy]=useState(false),[historyError,setHistoryError]=useState('');
 const historyLock=useRef(false);
 const current=useRef({journal:null as FocusRewardJournal|null,bytes:null as string|null,loaded:false,damaged:false,receipt:null as FocusRewardReceipt|null});
 const life=useRef(0),mounted=useRef(false),locked=useRef(false);
 const walletChanged=useRef(onWalletChanged);walletChanged.current=onWalletChanged;
 const valid=(generation:number)=>mounted.current&&life.current===generation;

 const invalidate=useCallback(()=>{
  ++life.current;current.current.loaded=false;current.current.receipt=null;
  locked.current=false;historyLock.current=false;setHistoryBusy(false);setHistory(null);setHistoryOpen(false);setBusy(false);setReady(false);setReceipt(null);setJournal(null);setCancelReview(false);setDamaged(false);setRecovery(null);recoveryRef.current=null;clearPeer();setPeerError('');setError('The saved session changed in another window. Check it again before acting.');
 },[]);

 const perform=useCallback(async(action:Action,minutes?:FocusRewardMinutes)=>{
  if(locked.current||historyLock.current||!mounted.current)return;
  const generation=life.current;
  const live=()=>valid(generation);
  locked.current=true;setBusy(true);setError('');setNotice('');setCancelReview(false);
  setHistory(null);setHistoryError('');setPeerError('');if(action!=='apply_peer')clearPeer();
  const confirmOwner=async()=>{
   const session=await supabase?.auth.getSession();
   if(!session||session.error||session.data.session?.user.id!==owner||!live())throw Error('Account changed');
  };
  const persist=async(next:FocusRewardJournal|null)=>{
   if(!live())throw Error('Session changed');
   const expected=current.current.bytes,bytes=next?JSON.stringify(next):null;
   if(bytes===expected)return;
   const commit=()=>bytes===null?storage.compareAndRemoveItem(key,expected!,live):storage.compareAndSetItem(key,expected,bytes,live);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
     await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!ok||!live())throw Error('Saved session changed');
   current.current.bytes=bytes;current.current.journal=next;setJournal(next);
  };
  // This existing server contract is read-only. In particular it does not
  // abandon an old retry pointer, expire a different session, or claim anything.
  const readSaved=async()=>{
   await confirmOwner();
   const {data,error}=await supabase!.rpc('reviewed_focus_reward_recovery',{expected_owner:owner});
   await confirmOwner();
   const snapshot=!error?parseFocusRecoverySnapshot(data,owner):null;
   if(!snapshot)throw Error('Unverified saved sessions');
   return snapshot;
  };
  const reviewPeer=async(prior:FocusRewardJournal|null)=>{
   try{
    const snapshot=await readSaved();
    if(!live())return false;
    if(snapshot.active){
     if(snapshot.active.id===prior?.id)throw Error('Saved session conflicts with its terminal receipt');
     peerRef.current=snapshot;setPeerReview(snapshot);return false;
    }
    return true;
   }catch{
    if(live())setPeerError('Could not check for another saved session. Your previous receipt is kept.');
    return false;
   }
  };
  try{
   if(!supabase)throw Error('Offline');
   await confirmOwner();
   const bytes=await storage.getItem(key);
   if(!live())return;
   if(!current.current.loaded){
    try{
     const saved=decodeFocusRewardJournal(bytes,owner);
     current.current={journal:saved,bytes,loaded:true,damaged:false,receipt:null};setJournal(saved);setDamaged(false);
    }catch{
     current.current={journal:null,bytes,loaded:true,damaged:true,receipt:null};setDamaged(true);
    }
   }else if(bytes!==current.current.bytes){invalidate();return;}
   if(current.current.damaged){
    if(action!=='review_recovery'&&action!=='apply_recovery'){
     setError('This device’s retry record could not be read. Review your saved server session before replacing it.');return;
    }
    const snapshot=await readSaved();
    if(action==='review_recovery'){
     recoveryRef.current=snapshot;setRecovery(snapshot);return;
    }
    if(!recoveryRef.current||JSON.stringify(snapshot)!==JSON.stringify(recoveryRef.current)){
     recoveryRef.current=null;setRecovery(null);setError('The saved server session changed. Review it again; the local copy is unchanged.');return;
    }
    const next:FocusRewardJournal|null=snapshot.active?{version:1,owner,id:snapshot.active.id,minutes:snapshot.active.minutes,stage:'known'}:null;
    await persist(next);await confirmOwner();current.current.damaged=false;setDamaged(false);recoveryRef.current=null;setRecovery(null);
    // This explicit recovery action now checks the actual server session.
    // It may report its expiry but does not start, claim or cancel anything.
    action='view';
   }else if(action==='review_recovery'||action==='apply_recovery')throw Error('No damaged record');
   let prior=current.current.journal;
   if(action==='apply_peer'){
    const reviewed=peerRef.current;
    if(!reviewed?.active||prior?.stage==='start_pending'||!isTerminal(current.current.receipt))throw Error('No reviewed peer session');
    let fresh:FocusRecoverySnapshot;
    try{fresh=await readSaved();}catch{
     if(live()){clearPeer();setPeerError('Could not check for another saved session. Your previous receipt is kept.');}
     return;
    }
    if(!live())return;
    if(!fresh.active||JSON.stringify(fresh)!==JSON.stringify(reviewed)){
     clearPeer();setPeerError('The saved session changed. Check again before opening it.');return;
    }
    // The previous completed receipt remains on the server/in history.
    // Replace only this device's known retry pointer by explicit selection.
    await persist({version:1,owner,id:fresh.active.id,minutes:fresh.active.minutes,stage:'known'});
    clearPeer();prior=current.current.journal;action='view';
   }
   if(action==='start'){
    if(prior?.stage==='start_pending'){
     if(minutes!==undefined&&minutes!==prior.minutes)throw Error('Check saved start first');
    }else{
     if(!minutes||current.current.receipt?.outcome==='disabled'||(current.current.receipt?.outcome!=='none'&&!isTerminal(current.current.receipt)))throw Error('Check your session first');
     // A previously settled local receipt must not hide another device's
     // ongoing session. Recheck before creating a fresh request identity.
     if(isTerminal(current.current.receipt)&&!await reviewPeer(prior))return;
     prior={version:1,owner,id:Crypto.randomUUID(),minutes,stage:'start_pending'};
     // Persist the exact ID before any server mutation. A lost response is
     // checked/retried with this same ID, not a new session.
     await persist(prior);
    }
   }else if(action!=='view'){
    if(!prior||prior.stage!=='known'||!current.current.receipt||!('id'in current.current.receipt)||
      current.current.receipt.id!==prior.id||isTerminal(current.current.receipt))throw Error('Check your saved session first');
   }
   await confirmOwner();
   const {data,error:rpcError}=await supabase.rpc('reviewed_focus_reward_action',{
    expected_owner:owner,p_action:action,p_session_id:prior?.id??null,p_minutes:action==='start'?(prior?.minutes??null):null,
   });
   if(rpcError)throw Error('Server result not confirmed');
   await confirmOwner();
   const next=ownedFocusRewardReceipt(data,owner);
   if(!next)throw Error('Unrecognized receipt');
   if('id'in next){
    if(prior&&next.outcome!=='active_exists'&&(next.id!==prior.id||next.minutes!==prior.minutes))throw Error('Different session receipt');
    if(next.outcome==='active_exists'&&action!=='start')throw Error('Different session receipt');
    await persist({version:1,owner,id:next.id,minutes:next.minutes,stage:'known'});
   }else if(next.outcome==='none'&&prior?.stage==='known')await persist(null);
   if(!live())return;
   current.current.receipt=next;setReceipt(next);setAnchor(elapsed());setTick(elapsed());setReady(true);
   if(next.outcome==='claimed'){walletChanged.current();setNotice('Your reward is confirmed. Rechecking won’t earn it twice.');}
   else if(next.outcome==='confirmed')setNotice('Halfway check-in saved. Finish at your own pace.');
   else if(next.outcome==='too_early')setNotice('Not yet. The server clock decides when this action is available.');
   else if(next.outcome==='needs_confirmation')setNotice('Check in during the session before you can claim.');
   else if(next.outcome==='active_exists')setNotice('An existing session was found. No second session was started.');
   else if(next.outcome==='cancelled')setNotice('Session cancelled. Your other tasks and rewards are unchanged.');
   if(isTerminal(next)&&current.current.journal?.stage==='known')await reviewPeer(current.current.journal);
  }catch{
   if(live()){
    // An uncertain action must be checked before any replacement is allowed.
    current.current.receipt=null;setReceipt(null);setReady(false);
    setError('Couldn’t confirm the session. Your exact saved request is kept. Check the server before trying again.');
   }
  }finally{if(live()){locked.current=false;setBusy(false);}}
 },[key,owner,invalidate]);

 useEffect(()=>{
  mounted.current=true;++life.current;current.current={journal:null,bytes:null,loaded:false,damaged:false,receipt:null};locked.current=false;
  setReady(false);setReceipt(null);setJournal(null);setDamaged(false);setRecovery(null);setHistoryOpen(false);recoveryRef.current=null;clearPeer();setPeerError('');void perform('view');
  return()=>{mounted.current=false;++life.current;locked.current=false;};
 },[perform]);
 useEffect(()=>{
  const timer=setInterval(()=>setTick(elapsed()),1000);
  const resume=()=>{if(current.current.loaded&&!locked.current&&!peerRef.current&&!recoveryRef.current)void perform('view');};
  const native=AppState.addEventListener('change',s=>{if(s==='active')resume();});
  const visible=()=>{if(typeof document!=='undefined'&&document.visibilityState==='visible')resume();};
  const peer=(e:StorageEvent)=>{if(e.key===key||e.key===null)invalidate();};
  if(Platform.OS==='web'&&typeof window!=='undefined'){window.addEventListener('storage',peer);document.addEventListener('visibilitychange',visible);}
  return()=>{clearInterval(timer);native.remove();if(Platform.OS==='web'&&typeof window!=='undefined'){window.removeEventListener('storage',peer);document.removeEventListener('visibilitychange',visible);}};
 },[key,perform,invalidate]);

 const loadHistory=async()=>{
  if(!supabase||!mounted.current||historyLock.current||locked.current)return;
  const generation=life.current;
  historyLock.current=true;setHistoryBusy(true);setHistoryError('');setHistory(null);
  try{
   const before=await supabase.auth.getSession();
   if(before.error||before.data.session?.user.id!==owner||!valid(generation))return;
   const {data,error}=await supabase.rpc('reviewed_focus_reward_history',{expected_owner:owner,p_limit:20});
   const after=await supabase.auth.getSession();
   if(!valid(generation))return;
   const saved=!error&&!after.error&&after.data.session?.user.id===owner?parseFocusRewardHistory(data,owner):null;
   if(!saved)throw Error('Unverified history');
   setHistory(saved);
  }catch{if(valid(generation))setHistoryError('Couldn’t verify your saved focus history. Nothing was changed.');}
  finally{if(valid(generation)){historyLock.current=false;setHistoryBusy(false);}}
 };
 const active:Receipt|null=ready&&receipt&&'id'in receipt?receipt:null;
 const phase=active?focusRewardPhase(active,Math.max(0,tick-anchor)):null;
 const remaining=active?Math.max(0,active.endsAt-active.serverNow-Math.max(0,tick-anchor)):0;
 const safeStart=ready&&(receipt?.outcome==='none'||isTerminal(receipt))&&journal?.stage!=='start_pending'&&!peerReview&&!peerError;
 const pending=ready&&receipt?.outcome==='none'&&journal?.stage==='start_pending';
 const running=!!active&&!isTerminal(active);
 // This is elapsed time estimated from the verified receipt's monotonic clock,
 // never evidence of work or permission to claim. The RPC still gates every action.
 const elapsedPercent=active?Math.round(100*Math.max(0,Math.min(1,1-remaining/(active.minutes*60000)))):0;
 const closeHistory=()=>{setHistoryOpen(false);setHistory(null);setHistoryError('');};
 const button=(label:string,press:()=>void,disabled=false,primary=false,selected=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:busy||historyBusy||disabled,selected}}
  disabled={busy||historyBusy||disabled} onPress={press} style={({pressed})=>[styles.button,primary?buttons.primary:buttons.tile,selected&&buttons.selected,(busy||historyBusy||disabled)&&styles.disabled,pressed&&buttons.pressed]}>
  <Text style={[selected?buttons.selectedLabel:buttons.label,(busy||historyBusy||disabled)&&styles.disabledLabel]}>{label}</Text></Pressable>;
 return <View style={styles.root} testID="focus-reward-screen">
  <BlueHourHeader title={historyOpen?'Focus history':'Focus & earn'} back={{label:historyOpen?'Focus':backLabel,onPress:historyOpen?closeHistory:onBack,disabled:busy||historyBusy}} action={historyOpen?undefined:{label:'Check',onPress:()=>void perform('view'),disabled:busy||historyBusy}}/>
  <ScrollView key={historyOpen?'history':'session'} contentContainerStyle={styles.content}>
   <View style={styles.hero}>
    <View style={styles.heroRow}><QuestArtBadge id="focus" tone={semantic.pending}/><View style={styles.heroText}>
     <Text style={styles.eyebrow}>{historyOpen?'YOUR FOCUS RECORD':'A MOMENT WITH X'}</Text>
     <Text accessibilityRole="header" style={styles.title}>{historyOpen?'Focus history':running?'One thing at a time.':peerReview?'Resume your focus.':peerError?'Check your session.':'Make time for yourself.'}</Text>
    </View></View>
    <Text numberOfLines={1} style={styles.wallet}>{coins!==undefined&&level!==undefined?'Lv. '+level+' · '+coins+' Coins':'Wallet not loaded'}</Text>
   </View>
   {!historyOpen&&<View style={styles.panel} testID="focus-session-panel">
    <Text accessibilityRole="header" style={styles.heading}>{damaged||peerReview||peerError?'Your saved session':running?'Your focus session':'Choose your time'}</Text>
    {!running&&!damaged&&!peerReview&&!peerError&&<Text style={styles.copy}>Set aside a little time. Check in in the second half, then claim when time is up.</Text>}
    {!ready&&!error&&!damaged&&<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking the saved session…</Text>}
    {receipt?.outcome==='disabled'&&<Text style={styles.copy}>This earning model is not available on this build yet. Your existing task and wallet history stays intact.</Text>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {!!peerError&&<View style={[styles.result,styles.neutral]}><Text accessibilityLiveRegion="polite" style={styles.error}>{peerError}</Text>
      {button('Check saved sessions',()=>void perform('view'),false,true)}</View>}
    {!!peerReview?.active&&<View testID="focus-peer-review" style={[styles.result,styles.medium]}>
      <Text style={styles.peerKicker}>ANOTHER SAVED SESSION</Text>
      <Text accessibilityRole="header" style={styles.heading}>{peerReview.active.minutes}-minute saved session</Text>
      <Text style={styles.copy}>Saved as active on your account. Open to check its current time. Your previous result stays in history.</Text>
      {button('Open saved session',()=>void perform('apply_peer'),false,true)}
      {button('Keep previous receipt',()=>{clearPeer();setPeerError('Previous receipt kept. Check saved sessions before starting again.');})}
    </View>}
    {!!active&&isTerminal(active)&&<View style={[styles.result,active.outcome==='claimed'?styles.earned:styles.neutral]}><Text accessibilityRole="header" style={styles.heading}>{active.outcome==='claimed'?'Reward received':active.outcome==='cancelled'?'Session cancelled':'Session expired'}</Text>
     {active.outcome==='claimed'?<Text style={styles.reward}>+{active.xp} XP · +{coinText(active.coins)}</Text>:<Text style={styles.copy}>No reward was earned. Your task list and prior balance stay intact.</Text>}</View>}
    {damaged&&<View style={styles.result}>
      <Text style={styles.heading}>Recover your saved session</Text>
      <Text style={styles.copy}>Only this device’s retry copy is unreadable. Reviewing will not change the server, claim a reward or start a new session.</Text>
      {button('Review saved server session',()=>void perform('review_recovery'))}
      {recovery&&<>
       <Text style={styles.copy}>{recovery.active?'A saved '+recovery.active.minutes+'-minute active session was found. Its current timing still needs a Check.':'No active session was saved at this check.'}</Text>
       {recovery.latest&&<Text style={styles.copy}>Latest saved record: {recovery.latest.minutes} min · {recovery.latest.status} · {recovery.latest.xp} XP · {coinText(recovery.latest.coins)}. This may not be the lost request.</Text>}
       {button(recovery.active?'Restore and check session':'Close damaged retry copy and check',()=>void perform('apply_recovery'),false,true)}
       {button('Keep local copy',()=>{recoveryRef.current=null;setRecovery(null);})}
      </>}
    </View>}
    {pending&&<><Text style={styles.copy}>The earlier {journal?.minutes}-minute start was not found. Retry its exact ID to avoid duplicate sessions.</Text>{button('Retry saved start',()=>void perform('start'),false,true)}</>}
    {safeStart&&<><View style={styles.choices}>{FOCUS_REWARD_MINUTES.map((n,i)=><Pressable key={n} accessibilityRole="button" accessibilityLabel={n+' min'} accessibilityHint={n+' XP and '+coinText(Math.floor(n/15))+' after a verified session'} aria-pressed={choice===n} accessibilityState={{selected:choice===n,disabled:busy||historyBusy}} disabled={busy||historyBusy}
       onPress={()=>setChoice(n)} style={({pressed})=>[styles.duration,i===0?styles.short:i===1?styles.medium:styles.long,choice===n&&styles.durationSelected,pressed&&buttons.pressed]}>
      <Text style={styles.durationMinutes}>{n}</Text><Text style={styles.durationUnit}>MIN</Text>
      <Text style={styles.durationLabel}>{i===0?'A little':i===1?'Settle in':'Deep focus'}</Text>
      <View style={styles.durationReward}><Text style={styles.durationXP}>{n} XP</Text><Text style={styles.durationCoin}>{coinText(Math.floor(n/15))}</Text></View>
      <Text style={[styles.durationStatus,choice===n&&styles.durationStatusSelected]}>{choice===n?'Selected':'Choose'}</Text>
     </Pressable>)}</View>
     {button('Start focus session',()=>void perform('start',choice??undefined),choice===null,true)}
     <View style={styles.policy}><Text style={styles.policyTitle}>Your time, your rules</Text><Text style={styles.copy}>No reward just for starting. X does not monitor your apps. Cancel without cost. Task checks and ordinary timers are separate.</Text></View></>}
    {!!active&&!isTerminal(active)&&<>
     <View style={styles.timer} testID="focus-clock"><Text style={styles.timerKicker}>SERVER-TIMED SESSION · {active.minutes} MIN</Text><Text style={styles.digits}>{timeText(remaining)}</Text>
      <View accessibilityRole="progressbar" accessibilityLabel="Estimated session time elapsed" accessibilityValue={{min:0,max:100,now:elapsedPercent}} aria-valuemin={0} aria-valuemax={100} aria-valuenow={elapsedPercent} style={styles.track} testID="focus-elapsed-progress"><View style={[styles.fill,{width:`${elapsedPercent}%`}]}/><View style={styles.halfMarker}/></View>
      <View style={styles.milestones} accessible={false}><Text style={styles.milestone}>Start</Text><Text style={styles.milestone}>Halfway</Text><Text style={styles.milestone}>Finish</Text></View>
      <Text style={styles.timerCopy}>{phase==='confirm'?'Ready for your halfway check-in.':phase==='claim'?'Your time is up. You may claim.':phase==='refresh'?'Check the server for the current status.':active.confirmedAt!==null?'Halfway check-in recorded.':'Halfway check-in opens after '+timeText(active.confirmAt-active.serverNow-Math.max(0,tick-anchor))+'.'}</Text></View>
     {button('Confirm halfway check-in',()=>void perform('confirm'),phase!=='confirm',phase==='confirm')}
     {button('Claim focus reward',()=>void perform('claim'),phase!=='claim',phase==='claim')}
     {phase==='refresh'&&button('Check saved session',()=>void perform('view'),false,true)}
     {!cancelReview?button('Cancel session',()=>setCancelReview(true)):<><Text style={styles.copy}>Cancel this session? You will not earn its reward, and no other progress is affected.</Text>{button('Keep session',()=>setCancelReview(false))}{button('Confirm cancellation',()=>void perform('cancel'))}</>}
     <Text style={styles.copy}>X isn’t monitoring your work. You can leave and return; the server never claims automatically.</Text>
    </>}
    {!!notice&&!peerReview&&!peerError&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
   </View>}
   {!historyOpen?<Pressable accessibilityRole="button" accessibilityLabel="Show focus history" disabled={busy||historyBusy} accessibilityState={{disabled:busy||historyBusy}}
    onPress={()=>{setHistoryOpen(true);void loadHistory();}} style={({pressed})=>[styles.historyEntry,pressed&&buttons.pressed]}>
    <QuestArtBadge id="focus" tone={semantic.plan} compact/><View style={styles.historyEntryCopy}><Text style={styles.historyTitle}>Focus history</Text><Text style={styles.historyHint}>Read your saved check-ins and rewards</Text></View><View style={styles.chevron}/></Pressable>:
   <View style={styles.panel} testID="focus-history-panel">
    <Text style={styles.copy}>Your last 20 saved sessions, shown in UTC. These are timed check-in records, not proof of work. Reading them does not change anything.</Text>
    {historyBusy&&<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking history…</Text>}
    {!history&&!historyBusy&&!historyError&&<Text style={styles.copy}>Refresh to see the latest saved records.</Text>}
    {!!historyError&&<Text accessibilityLiveRegion="polite" style={styles.error}>{historyError}</Text>}
    {history&&<>
      {!history.rows.length&&<Text style={styles.copy}>No saved focus sessions yet.</Text>}
      {history.rows.map(row=><View key={row.id} style={[styles.result,row.status==='claimed'?styles.earned:row.status==='active'?styles.medium:styles.neutral]}><Text style={styles.heading}>{row.minutes} minutes · {row.status==='active'?'Last saved: active':row.status==='claimed'?'Claimed':row.status==='cancelled'?'Cancelled':'Expired'}</Text>
       <Text style={styles.copy}>{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(row.start)} UTC</Text>
       <Text style={styles.copy}>{row.confirmed===null?'No halfway check-in':'Halfway check-in saved'}{row.status==='claimed'?' · +'+row.xp+' XP · +'+coinText(row.coins):' · No credited reward'}</Text>
      </View>)}
      {history.hasMore&&<Text style={styles.copy}>Only the latest 20 sessions are shown.</Text>}
    </>}
    {button('Refresh focus history',()=>void loadHistory(),historyBusy)}
    {button('Close focus history',closeHistory,false,true)}
   </View>}
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:24},hero:{gap:8,backgroundColor:blue.tile,borderWidth:1,borderColor:blue.tileBorder,borderRadius:12,padding:12},heroRow:{flexDirection:'row',alignItems:'center',gap:9},heroText:{flex:1,minWidth:0,gap:2},eyebrow:{color:blue.gold,fontSize:11,letterSpacing:1,fontWeight:'800'},title:{fontSize:23,lineHeight:29,color:blue.cream,fontWeight:'800'},wallet:{fontSize:14,lineHeight:20,minHeight:20,color:blue.gold,fontWeight:'700'},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:12,borderWidth:1,padding:12,gap:12},heading:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.secondary},error:{fontSize:14,lineHeight:20,color:'#943f45'},button:{minHeight:44,paddingHorizontal:10,paddingVertical:8,justifyContent:'center',alignItems:'center'},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},disabledLabel:{color:semantic.muted.ink},choices:{flexDirection:'row',gap:6},duration:{flex:1,minWidth:0,minHeight:132,borderWidth:1,borderBottomWidth:3,borderRadius:8,paddingHorizontal:5,paddingVertical:8,alignItems:'center',gap:3},short:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},medium:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},long:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},durationSelected:{borderColor:blue.ember,borderWidth:2,borderBottomWidth:3},durationMinutes:{color:blue.ink,fontSize:30,lineHeight:34,fontWeight:'800',fontVariant:['tabular-nums']},durationUnit:{fontSize:10,fontWeight:'800',letterSpacing:1,color:blue.secondary},durationLabel:{color:blue.ink,fontSize:11,fontWeight:'700',textAlign:'center'},durationReward:{alignItems:'center',paddingVertical:4},durationXP:{fontSize:12,color:blue.ink,fontWeight:'700'},durationCoin:{fontSize:12,color:semantic.pending.ink,fontWeight:'800'},durationStatus:{fontSize:11,color:blue.secondary,fontWeight:'600'},durationStatusSelected:{color:blue.ember,fontWeight:'800'},policy:{borderLeftWidth:3,borderLeftColor:semantic.care.ink,backgroundColor:semantic.care.surface,borderRadius:6,padding:9,gap:3},policyTitle:{color:semantic.care.ink,fontSize:13,fontWeight:'800'},earned:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},neutral:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},historyEntry:{minHeight:62,borderRadius:9,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderBottomWidth:3,flexDirection:'row',alignItems:'center',gap:9,padding:10},historyEntryCopy:{flex:1,minWidth:0,gap:3},historyTitle:{color:semantic.plan.ink,fontSize:15,fontWeight:'800'},historyHint:{color:semantic.plan.ink,fontSize:12,lineHeight:16},chevron:{width:9,height:9,borderTopWidth:2,borderRightWidth:2,borderColor:semantic.plan.ink,transform:[{rotate:'45deg'}],marginRight:4},timer:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,padding:12,gap:6,alignItems:'center'},peerKicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:.6},timerKicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:.8},timerCopy:{color:semantic.plan.ink,fontSize:13,lineHeight:18,textAlign:'center'},digits:{fontSize:46,color:semantic.plan.ink,fontWeight:'800',fontVariant:['tabular-nums']},track:{height:12,width:'100%',borderRadius:4,backgroundColor:'#bdcfdd',overflow:'hidden',borderWidth:1,borderColor:semantic.plan.ink},fill:{height:'100%',backgroundColor:semantic.plan.ink},halfMarker:{position:'absolute',left:'50%',top:0,bottom:0,width:2,backgroundColor:'#fff0cf'},milestones:{flexDirection:'row',justifyContent:'space-between',width:'100%'},milestone:{color:semantic.plan.ink,fontSize:11,fontWeight:'700'},result:{padding:10,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,gap:5},reward:{fontSize:22,fontWeight:'800',color:blue.ink}});
