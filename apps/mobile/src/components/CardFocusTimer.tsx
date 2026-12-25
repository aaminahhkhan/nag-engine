import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  focusDurations,focusRemainingMs,focusLogReview,focusMayCreditStudy,matchingFocusStudy,formatProjectDate,studySessionClock,
  type FocusAction,type FocusLogReview,type FocusCredit,type FocusSession,type ProjectCard,type StudySession,
} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';

// Tick only this visual clock, not the entire project card. The native
// accessibility node changes at minute boundaries, not every second; a
// screen-reader user can activate it for the exact current time.
function FocusCountdown({session}:{session:FocusSession}){
  const styles=usePaletteStyles(paletteBase_styles);

 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  let timer:ReturnType<typeof setInterval>|undefined;
  const update=()=>{const at=Date.now();setNow(at);if(session.endAtMs!=null&&focusRemainingMs(session,at)===0&&timer!==undefined)clearInterval(timer);};
  update();
  if(session.endAtMs==null||focusRemainingMs(session,Date.now())===0)return;
  timer=setInterval(update,500);
  const unsub=AppState.addEventListener('change',state=>{if(state==='active')update();});
  return()=>{if(timer!==undefined)clearInterval(timer);unsub.remove();};
 },[session.id,session.endAtMs,session.remainingMs]);
 const remaining=focusRemainingMs(session,now),seconds=Math.ceil(remaining/1000);
 const clock=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 if(Platform.OS==='web')return <Text accessibilityLabel={'Focus time remaining '+clock} style={styles.countdown}>{clock}</Text>;
 const readable=seconds===0?'Focus time remaining zero':session.endAtMs==null?'Focus time remaining '+clock:
   seconds<60?'Focus time remaining less than one minute':'Focus time remaining about '+Math.ceil(seconds/60)+' minutes';
 return <Pressable accessible accessibilityRole="button" accessibilityLabel={readable} accessibilityHint="Activate to hear the exact time remaining"
    onPress={()=>{const n=Math.ceil(focusRemainingMs(session,Date.now())/1000);AccessibilityInfo.announceForAccessibility(Math.floor(n/60)+' minutes '+n%60+' seconds remaining');}}>
   <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Text accessible={false} style={styles.countdown}>{clock}</Text>
   </View>
 </Pressable>;
}

export default function CardFocusTimer({card,today,zone,disabled,anotherCardActive,onAction,onLog,plannedTarget}:{
  card:ProjectCard;today:string;zone:string;disabled:boolean;anotherCardActive:boolean;plannedTarget?:StudySession;
  onAction:(action:FocusAction)=>Promise<boolean>;
  onLog:(review:FocusLogReview)=>Promise<{ok:boolean;error?:string}>;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  const session=card.focusSession;
  const [now,setNow]=useState(Date.now),[confirmDiscard,setConfirmDiscard]=useState(false),[review,setReview]=useState<FocusLogReview|null>(null),
    [saving,setSaving]=useState(false),[error,setError]=useState('');
  useProjectDraftGuard(!!review||confirmDiscard);
  const lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const remaining=session?focusRemainingMs(session,now):0;
  const running=session?.endAtMs!=null&&remaining>0;
  const blocked=disabled||saving;
  useEffect(()=>{
    setNow(Date.now());setReview(null);setConfirmDiscard(false);setError('');
  },[session?.id]);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    const update=()=>{
      if(timer!==undefined)clearTimeout(timer);
      const at=Date.now();setNow(at);
      // Recheck at most once a minute to tolerate a device-clock correction.
      // The independently rendered seconds never drive saved progress.
      if(session?.endAtMs!=null&&session.endAtMs>at)timer=setTimeout(update,Math.min(60_000,Math.max(1,session.endAtMs-at)));
    };
    update();
    const listener=AppState.addEventListener('change',state=>{if(state==='active')update();});
    return()=>{if(timer!==undefined)clearTimeout(timer);listener.remove();};
  },[session?.id,session?.endAtMs]);
  const act=async(action:FocusAction)=>{
    if(lock.current||disabled)return;lock.current=true;setSaving(true);setError('');
    try{const ok=await onAction(action);if(alive.current){if(!ok)setError('The timer could not be saved. Reopen the current card before trying again.');else setConfirmDiscard(false);setNow(Date.now());}}
    catch{if(alive.current)setError('The timer could not be saved. Your previous data remains.');}
    finally{lock.current=false;if(alive.current)setSaving(false);}
  };
  const saveReview=async()=>{
    if(!review||lock.current||disabled)return;
    lock.current=true;setSaving(true);setError('');
    try{const result=await onLog(review);if(alive.current){if(result.ok)setReview(null);else setError(result.error||'Could not save the focus result. Your timer remains open.');}}
    catch{if(alive.current)setError('Could not confirm the local save. Reopen the card to check the saved result.');}
    finally{lock.current=false;if(alive.current)setSaving(false);}
  };
  const openReview=()=>{
    const draft=focusLogReview(card,today,zone,Date.now());
    if(!draft){setError('The timer or profile day changed. Reopen this card to review its current session.');return;}
    setReview(draft);setError('');setConfirmDiscard(false);
  };
  const choice=(label:string,selected:boolean,credit:FocusCredit,key:string)=><Pressable key={key} accessibilityRole="radio" accessibilityLabel={label}
    aria-checked={selected} accessibilityState={{checked:selected,disabled:blocked}} disabled={blocked}
    onPress={()=>{setReview(old=>old?{...old,credit}:null);setError('');}} style={[styles.choice,selected&&styles.selected,blocked&&styles.disabled]}>
    <Text style={styles.choiceText}>{selected?'✓ ':''}{label}</Text>
  </Pressable>;
  if(!session)return <View style={styles.panel} testID={'focus-timer-'+card.id}>
    <Text accessibilityRole="header" style={styles.title}>Focus timer</Text>
    {anotherCardActive?<Text style={styles.copy}>A focus session is open on another card.</Text>:<>
      {plannedTarget?<>
        <Text style={styles.copy}>Study block: {plannedTarget.topic||card.title} · {plannedTarget.minutes} min{studySessionClock(plannedTarget)?' · '+studySessionClock(plannedTarget):''}</Text>
        <Text style={styles.copy}>Start when you’re ready. This local timer never awards XP or Coins. Study is recorded only after your review.</Text>
        <Pressable accessibilityRole="button" disabled={blocked} onPress={()=>void act({kind:'start-study',target:{...plannedTarget},id:Crypto.randomUUID(),zone})} style={[styles.startPlanned,blocked&&styles.disabled]}><Text style={styles.choiceText}>Start planned study focus</Text></Pressable>
      </>:<>
        <Text style={styles.copy}>Pick a quiet block, pause whenever you need to, then decide how to log it when you’re done. This timer does not award XP or Coins.</Text>
        <View style={styles.actions}>{focusDurations.map(minutes=><StudyAction key={minutes} label={'Focus for '+minutes+' min'} disabled={blocked}
          onPress={()=>void act({kind:'start',minutes,id:Crypto.randomUUID(),zone})}/>)} </View>
      </>}
    </>}
    {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View>;
  const canCredit=!!review&&focusMayCreditStudy(card,review);
  const candidates=review?matchingFocusStudy(card,review):[];
  const candidateLabel=(s:typeof candidates[number],index:number)=>{const base='Credit planned: '+(s.topic||'Study block')+' · '+s.minutes+' min · '+(studySessionClock(s)||'No start time');
    return candidates.filter(c=>c.topic===s.topic&&studySessionClock(c)===studySessionClock(s)).length>1?base+' · row '+(index+1):base;};
  return <View style={styles.panel} testID={'focus-timer-'+card.id}>
    <Text accessibilityRole="header" style={styles.title}>Focus timer</Text>
    <Text accessibilityLiveRegion="polite" style={styles.copy}>{remaining===0?'Session ready to log':running?'Focus session running':'Focus session paused'}</Text>
    {!!session.studyTarget&&<Text style={styles.copy}>Planned block: {session.studyTarget.topic||card.title} · {session.minutes} min · {formatProjectDate(session.studyTarget.day)}</Text>}
    <FocusCountdown session={session}/>
    {review?<View style={styles.review} testID="focus-log-review">
      <Text accessibilityRole="header" style={styles.title}>Review completed focus</Text>
      <Text style={styles.copy}>{review.session.minutes} min timer · {formatProjectDate(review.finishDay)} · {review.finishZone}</Text>
      <Text style={styles.copy}>A timer alone doesn’t prove you studied. Choose what you actually did. Nothing is logged until you confirm.</Text>
      {!!session.studyTarget&&!candidates.some(s=>JSON.stringify(s)===JSON.stringify(session.studyTarget))&&<Text style={styles.copy}>The original planned block is no longer an exact match. Check the actual study before you save.</Text>}
      {choice('Log focus only',review.credit.kind==='note',{kind:'note'},'note')}
      {canCredit&&<>
        {candidates.length>0&&<Text style={styles.label}>Match a planned study block of the same length</Text>}
        {candidates.map((s,index)=>choice(candidateLabel(s,index),review.credit.kind==='planned'&&review.credit.session.id===s.id,{kind:'planned',session:{...s}},s.id))}
        <Text style={styles.label}>Or record separate study time</Text>
        <Text style={styles.copy}>This adds completed study history; existing planned sessions stay unchanged. Choose just one option.</Text>
        {choice('Record separate study time',review.credit.kind==='new'&&!review.credit.chapter,{kind:'new'},'new')}
        {(card.chapters??[]).map(c=>choice('Record study for '+c.subject+': '+c.title,review.credit.kind==='new'&&review.credit.chapter?.id===c.id,
          {kind:'new',chapter:{id:c.id,title:c.title,subject:c.subject}},'chapter:'+c.id))}
      </>}
      {!canCredit&&card.kind==='exam'&&<Text style={styles.copy}>This timer’s date or time zone is different from the current study calendar. You can still keep the focus note without changing study progress.</Text>}
      <View style={styles.actions}><StudyAction label="Confirm focus log" disabled={blocked} onPress={()=>void saveReview()}/>
        <StudyAction label="Cancel focus review" disabled={blocked} onPress={()=>{setReview(null);setError('');}}/>
      </View>
    </View>:<View style={styles.actions}>
      {remaining===0?<StudyAction label="Log focus session" disabled={blocked} onPress={openReview}/>:
        <StudyAction label={running?'Pause focus':'Resume focus'} disabled={blocked}
          onPress={()=>void act({kind:running?'pause':'resume',id:session.id})}/>}
      {confirmDiscard?<>
        <Text style={styles.copy}>Discard this timer? No progress will be logged.</Text>
        <StudyAction label="Confirm discard" disabled={blocked} onPress={()=>void act({kind:'discard',id:session.id})}/>
        <StudyAction label="Keep session" disabled={blocked} onPress={()=>setConfirmDiscard(false)}/>
      </>:<StudyAction label="Discard session" disabled={blocked} onPress={()=>setConfirmDiscard(true)}/>}
    </View>}
    {!!error&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:10,gap:8},
 title:{color:blue.ink,fontWeight:'800',fontSize:17},copy:{color:blue.secondary,fontSize:13,lineHeight:19},
 countdown:{color:blue.ink,fontWeight:'800',fontSize:30,fontVariant:['tabular-nums']},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
 review:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:9,gap:8},
 label:{color:blue.ink,fontWeight:'700',fontSize:13},choice:{...buttons.tile,minHeight:44,paddingHorizontal:8,paddingVertical:7,justifyContent:'center'},
 startPlanned:{...buttons.selected,minHeight:44,padding:10,alignItems:'center',justifyContent:'center'},selected:{...buttons.selected},choiceText:{...buttons.label,fontSize:13,lineHeight:18},disabled:{opacity:.45},error:{color:blue.ember,fontWeight:'700'},
});

const paletteBase_styles=styles;
