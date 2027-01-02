import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import {AccessibilityInfo,AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  focusDurations,focusRemainingMs,focusElapsedWholeMinutes,focusLogReview,focusMayCreditStudy,matchingFocusStudy,matchingFocusLearningSteps,learningKindLabels,formatProjectDate,studySessionClock,
  type NamedFocusMinutes,type FocusAction,type FocusLogReview,type FocusCredit,type FocusSession,type ProjectCard,type StudySession,
} from '@foundation/core';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';

// Tick only this visual clock, not the entire project card. The native
// accessibility node changes at minute boundaries, not every second; a
// screen-reader user can activate it for the exact current time.
function FocusCountdown({session,focused=false}:{session:FocusSession;focused?:boolean}){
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
 const fraction=Math.max(0,Math.min(1,1-remaining/(session.minutes*60000)));
 const tone=remaining===0?semantic.done:session.endAtMs==null?semantic.pending:semantic.plan;
 const percent=Math.floor(fraction*100);
 const accessiblePercent=Platform.OS==='web'?percent:Math.floor(Math.floor(Math.max(0,session.minutes*60000-remaining)/60000)/session.minutes*100);
 const progress=focused&&<View accessibilityRole="progressbar" accessibilityLabel="Timer elapsed, not study credit" accessibilityValue={{min:0,max:100,now:Math.max(0,Math.min(100,accessiblePercent))}} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,accessiblePercent))} style={[styles.timerTrack,{backgroundColor:tone.border}]}><View style={{width:`${fraction*100}%`,height:'100%',backgroundColor:tone.ink,borderRadius:5}}/></View>;
 if(Platform.OS==='web')return <><Text accessibilityLabel={'Focus time remaining '+clock} style={[styles.countdown,focused&&styles.focusedCountdown,focused&&{color:tone.ink}]}>{clock}</Text>{progress}</>;
 const readable=seconds===0?'Focus time remaining zero':session.endAtMs==null?'Focus time remaining '+clock:
   seconds<60?'Focus time remaining less than one minute':'Focus time remaining about '+Math.ceil(seconds/60)+' minutes';
 return <><Pressable accessible accessibilityRole="button" accessibilityLabel={readable} accessibilityHint="Activate to hear the exact time remaining"
    onPress={()=>{const n=Math.ceil(focusRemainingMs(session,Date.now())/1000);AccessibilityInfo.announceForAccessibility(Math.floor(n/60)+' minutes '+n%60+' seconds remaining');}}>
   <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Text accessible={false} style={[styles.countdown,focused&&styles.focusedCountdown,focused&&{color:tone.ink}]}>{clock}</Text>
   </View>
 </Pressable>{progress}</>;
}

export default function CardFocusTimer({card,today,zone,disabled,anotherCardActive,onAction,onLog,plannedTarget,requestedMinutes,requestedBlocked=false,focusedLayout=false}:{
  card:ProjectCard;today:string;zone:string;disabled:boolean;anotherCardActive:boolean;plannedTarget?:StudySession;requestedMinutes?:NamedFocusMinutes;requestedBlocked?:boolean;focusedLayout?:boolean;
  onAction:(action:FocusAction)=>Promise<boolean>;
  onLog:(review:FocusLogReview)=>Promise<{ok:boolean;error?:string}>;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  const session=card.focusSession,projectLayout=card.kind==='project',compactLayout=focusedLayout||projectLayout;
  const [now,setNow]=useState(Date.now),[confirmDiscard,setConfirmDiscard]=useState(false),[review,setReview]=useState<FocusLogReview|null>(null),
    [saving,setSaving]=useState(false),[error,setError]=useState(''),[creditOptionsOpen,setCreditOptionsOpen]=useState(false);
  useProjectDraftGuard(!!review||confirmDiscard);
  const changeCreditRef=useRef<ComponentRef<typeof Pressable>>(null),restoreCreditFocus=useRef(false);
  useLayoutEffect(()=>{
    if(Platform.OS!=='web'||!compactLayout||creditOptionsOpen||!restoreCreditFocus.current)return;
    restoreCreditFocus.current=false;
    (changeCreditRef.current as unknown as {focus?:(options?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});
  },[compactLayout,creditOptionsOpen]);
  const lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const remaining=session?focusRemainingMs(session,now):0;
  const early=session?.earlyEndAtMs!==undefined;
  const elapsed=session?focusElapsedWholeMinutes(session,now):0;
  const running=session?.endAtMs!=null&&remaining>0;
  const blocked=disabled||saving;
  const endEarly=()=>{if(!session)return;void act({kind:'finish-early',id:session.id,zone,day:today,expected:{...session}});};
  useEffect(()=>{
    setNow(Date.now());setReview(null);setConfirmDiscard(false);setError('');setCreditOptionsOpen(false);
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
    try{const ok=await onAction(action);if(alive.current){if(!ok&&!(requestedMinutes&&action.kind==='start'))setError('The timer could not be saved. Reopen the current card before trying again.');else if(ok)setConfirmDiscard(false);setNow(Date.now());}}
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
    setReview(draft);setError('');setConfirmDiscard(false);setCreditOptionsOpen(false);
  };
  const choice=(label:string,selected:boolean,credit:FocusCredit,key:string)=><Pressable key={key} accessibilityRole="radio" accessibilityLabel={label}
    aria-checked={selected} accessibilityState={{checked:selected,disabled:blocked}} disabled={blocked}
    onPress={()=>{setReview(old=>old?{...old,credit}:null);setError('');if(compactLayout&&creditOptionsOpen){restoreCreditFocus.current=true;setCreditOptionsOpen(false);}}} style={[styles.choice,selected&&(projectLayout?styles.learningSelected:styles.selected),blocked&&styles.disabled]}>
    <Text style={[styles.choiceText,selected&&projectLayout&&styles.learningSelectedText]}>{selected?'✓ ':''}{label}</Text>
  </Pressable>;
  const primaryAction=(label:string,press:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press} disabled={blocked} style={[styles.startPlanned,styles.focusPrimary,blocked&&styles.disabled]}><Text style={styles.primaryText}>{label}</Text></Pressable>;
  const secondaryAction=(label:string,press:()=>void,inactive=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={blocked||inactive} onPress={press} style={[styles.focusSecondary,(blocked||inactive)&&styles.disabled]}><Text style={styles.secondaryText}>{label}</Text></Pressable>;
  if(!session)return <View style={[styles.panel,compactLayout&&styles.focusPanel,compactLayout&&styles.readyPanel]} testID={'focus-timer-'+card.id}>
    <Text accessibilityRole="header" style={[styles.title,focusedLayout&&styles.center]}>{requestedBlocked?"Start unavailable":focusedLayout?"Ready when you are":"Focus timer"}</Text>
    {anotherCardActive?<Text style={styles.copy}>A focus session is open on another card.</Text>:<>
      {plannedTarget?<>
        {focusedLayout?<><Text style={styles.focusTopic}>{plannedTarget.topic||card.title}</Text><Text style={[styles.countdown,styles.focusedCountdown,styles.timerInk]}>{plannedTarget.minutes}:00</Text><Text style={[styles.copy,styles.center]}>Start when ready. Study is recorded only after your review; no XP or Coins.</Text></>:<><Text style={styles.copy}>Study block: {plannedTarget.topic||card.title} · {plannedTarget.minutes} min{studySessionClock(plannedTarget)?' · '+studySessionClock(plannedTarget):''}</Text>
        <Text style={styles.copy}>Start when you’re ready. This local timer never awards XP or Coins. Study is recorded only after your review.</Text></>}
        <Pressable accessibilityRole="button" disabled={blocked} onPress={()=>void act({kind:'start-study',target:{...plannedTarget},id:Crypto.randomUUID(),zone})} style={[styles.startPlanned,focusedLayout&&styles.focusPrimary,blocked&&styles.disabled]}><Text style={focusedLayout?styles.primaryText:styles.choiceText}>Start planned study focus</Text></Pressable>
      </>:requestedMinutes?<><Text style={[styles.countdown,styles.focusedCountdown,styles.timerInk]}>{requestedMinutes}:00</Text>
        <Text style={[styles.copy,styles.center]}>Start when ready. No study checkmark or XP or Coins; review elapsed time afterward.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Start '+requestedMinutes+' minute focus'} accessibilityState={{disabled:blocked}} disabled={blocked} onPress={()=>void act({kind:'start',minutes:requestedMinutes,id:Crypto.randomUUID(),zone})} style={[styles.startPlanned,styles.focusPrimary,blocked&&styles.namedDisabled]}><Text style={[styles.primaryText,blocked&&styles.namedDisabledText]}>Start {requestedMinutes} minute focus</Text></Pressable>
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
  const learningCandidates=review?matchingFocusLearningSteps(card,review):[];
  const candidateLabel=(s:typeof candidates[number],index:number)=>{const base='Credit planned: '+(s.topic||'Study block')+' · '+s.minutes+' min · '+(studySessionClock(s)||'No start time');
    return candidates.filter(c=>c.topic===s.topic&&studySessionClock(c)===studySessionClock(s)).length>1?base+' · row '+(index+1):base;};
  const chosen=review?review.credit:null;
  const options=review?[
    {key:'note',label:'Log focus only',credit:{kind:'note'} as FocusCredit,selected:chosen?.kind==='note'},
    ...(canCredit?candidates.map((s,index)=>({key:s.id,label:candidateLabel(s,index),credit:{kind:'planned',session:{...s}} as FocusCredit,selected:chosen?.kind==='planned'&&JSON.stringify(chosen.session)===JSON.stringify(s)})):[]),
    ...(canCredit?[{key:'new',label:'Record separate study time',credit:{kind:'new'} as FocusCredit,selected:chosen?.kind==='new'&&!chosen.chapter},
       ...(card.chapters??[]).map(c=>({key:'chapter:'+c.id,label:'Record study for '+c.subject+': '+c.title,credit:{kind:'new',chapter:{id:c.id,title:c.title,subject:c.subject}} as FocusCredit,selected:chosen?.kind==='new'&&chosen.chapter?.id===c.id&&chosen.chapter.title===c.title&&chosen.chapter.subject===c.subject}))]:[]),
    ...learningCandidates.map(target=>({key:'learning:'+target.step.id,label:'Record focus for '+learningKindLabels[target.step.kind]+': '+target.step.title,
      credit:{kind:'learning',target} as FocusCredit,selected:chosen?.kind==='learning'&&JSON.stringify(chosen.target)===JSON.stringify(target)})),
  ]:[];
  const selectedOption=options.find(o=>o.selected);
  const earlySummary=early&&<View style={styles.learningSummary}><Text style={styles.learningMinutes}>{elapsed} of {session!.minutes} min</Text><Text style={styles.learningCaption}>Ended early. Only active whole minutes are available to review.</Text></View>;
  const earlyReview=early&&<View style={styles.learningSummary}><Text style={styles.learningMinutes}>{review?.creditedMinutes} of {session!.minutes} min</Text><Text style={styles.learningCaption}>{review&&formatProjectDate(review.finishDay)} · {review?.finishZone}</Text><Text style={styles.learningCaption}>{projectLayout?"Ended early. Your learning steps stay unchanged.":"Ended early. No planned study block is checked off."}</Text></View>;
  const legacyPaused=session.endAtMs===null&&!early&&session.pausedAtMs===undefined;
  const endEarlyAction=remaining>0&&(compactLayout?secondaryAction("End early",endEarly,elapsed<1||legacyPaused):<StudyAction label="End early" disabled={blocked||elapsed<1||legacyPaused} onPress={endEarly}/>);
  const focusedReview=review&&<View style={styles.focusCredit} testID="focus-log-review">
    <Text accessibilityRole="header" style={styles.title}>{early?"Review elapsed focus":"Review completed focus"}</Text>
    {earlyReview}
    {!early&&(projectLayout?<View style={styles.learningSummary}><Text style={styles.learningMinutes}>{review.creditedMinutes} min</Text><Text style={styles.learningCaption}>{formatProjectDate(review.finishDay)} · {review.finishZone}</Text><Text style={styles.learningCaption}>{early?'Ended early · recorded time only':'Completed timer, not proof of learning'}</Text></View>:<Text style={styles.copy}>{review.creditedMinutes} min timer · {formatProjectDate(review.finishDay)} · {review.finishZone}</Text>)}
    <Text style={styles.copy}>{projectLayout?'Keep a focus note or link the time to a ready learning step. Nothing is logged until you confirm.':'Choose what you actually studied. Nothing is logged until you confirm.'}</Text>
    {!!session.studyTarget&&!early&&!candidates.some(s=>JSON.stringify(s)===JSON.stringify(session.studyTarget))&&<Text style={styles.copy}>The original block is no longer an exact match. Check what you actually studied.</Text>}
    {!canCredit&&card.kind==='exam'&&<Text style={styles.copy}>The timer’s date or zone differs from the study calendar. Keep the focus note without changing study progress.</Text>}
    {selectedOption?<>{choice(selectedOption.label,true,selectedOption.credit,selectedOption.key)}</>:<Text style={styles.error}>The selected credit is no longer available. Choose another option.</Text>}
    {projectLayout&&<Text style={styles.copy}>{chosen?.kind==='learning'?'This keeps a dated time record for the exact step. It does not check the step off or award XP or Coins.':'A focus note does not change a learning step or award XP or Coins.'}</Text>}
    {options.some(o=>!o.selected)&&<Pressable accessibilityRole="button" ref={changeCreditRef} accessibilityLabel="Change how to log focus" accessibilityState={{expanded:creditOptionsOpen,disabled:blocked}} aria-expanded={creditOptionsOpen} disabled={blocked} onPress={()=>setCreditOptionsOpen(v=>!v)} style={styles.focusSecondary}><Text style={styles.secondaryText}>{creditOptionsOpen?'Hide other credit options ↑':'Change how to log focus ↓'}</Text></Pressable>}
    {creditOptionsOpen&&<View style={styles.alternatives} testID="focus-credit-options">
      <Text style={styles.copy}>{projectLayout?'Ready learning steps only. Prerequisites must have been checked by the timer’s finish day. Choose one option.':'Separate study time adds history without changing the planned blocks. Choose one option.'}</Text>
      {options.filter(o=>!o.selected).map(o=>choice(o.label,false,o.credit,o.key))}
    </View>}
    <Pressable accessibilityRole="button" accessibilityLabel="Confirm focus log" disabled={blocked||!selectedOption} onPress={()=>void saveReview()} style={[styles.startPlanned,styles.focusPrimary,(blocked||!selectedOption)&&styles.disabled]}><Text style={styles.primaryText}>Confirm focus log</Text></Pressable>
    {secondaryAction('Cancel focus review',()=>{setReview(null);setError('');setCreditOptionsOpen(false);})}
  </View>;
  if(compactLayout)return <View style={[styles.panel,styles.focusPanel,review?styles.reviewPanel:remaining===0?styles.completePanel:running?styles.readyPanel:styles.pausedPanel]} testID={'focus-timer-'+card.id}>
    {review?focusedReview:<>
      <Text accessibilityRole="header" style={[styles.title,styles.center]}>{early?'Focus ended early':remaining===0?'Focus complete':running?'Focus session running':'Focus session paused'}</Text>
      {!!session.studyTarget&&<Text style={styles.focusTopic}>{session.studyTarget.topic||card.title}</Text>}
      {early?earlySummary:<FocusCountdown session={session} focused/>}
      {confirmDiscard?<><Text style={[styles.copy,styles.center]}>Discard this timer? No progress will be logged.</Text>{primaryAction('Confirm discard',()=>void act({kind:'discard',id:session.id}))}{secondaryAction('Keep session',()=>setConfirmDiscard(false))}</>:
        <>{remaining===0?primaryAction(early?'Review elapsed time':'Log focus session',openReview):primaryAction(running?'Pause focus':'Resume focus',()=>void act({kind:running?'pause':'resume',id:session.id}))}{remaining>0&&(legacyPaused||elapsed<1)?<Text style={[styles.copy,styles.center]}>{legacyPaused?'Resume this older paused timer before ending it early.':'End early is available after one active minute.'}</Text>:null}{endEarlyAction}{secondaryAction('Discard session',()=>setConfirmDiscard(true))}</>}
    </>}
    {!!error&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  </View>;
  return <View style={styles.panel} testID={'focus-timer-'+card.id}>
    <Text accessibilityRole="header" style={styles.title}>Focus timer</Text>
    <Text accessibilityLiveRegion="polite" style={styles.copy}>{early?'Focus ended early':remaining===0?'Session ready to log':running?'Focus session running':'Focus session paused'}</Text>
    {!!session.studyTarget&&<Text style={styles.copy}>Planned block: {session.studyTarget.topic||card.title} · {session.minutes} min · {formatProjectDate(session.studyTarget.day)}</Text>}
    {early?earlySummary:<FocusCountdown session={session}/>}
    {review?<View style={styles.review} testID="focus-log-review">
      <Text accessibilityRole="header" style={styles.title}>{early?"Review elapsed focus":"Review completed focus"}</Text>
    {earlyReview}
      {!early&&<Text style={styles.copy}>{review.creditedMinutes} min timer · {formatProjectDate(review.finishDay)} · {review.finishZone}</Text>}
      <Text style={styles.copy}>A timer alone doesn’t prove you studied. Choose what you actually did. Nothing is logged until you confirm.</Text>
      {!!session.studyTarget&&!early&&!candidates.some(s=>JSON.stringify(s)===JSON.stringify(session.studyTarget))&&<Text style={styles.copy}>The original planned block is no longer an exact match. Check the actual study before you save.</Text>}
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
      {remaining===0?<StudyAction label={early?"Review elapsed time":"Log focus session"} disabled={blocked} onPress={openReview}/>:
        <StudyAction label={running?'Pause focus':'Resume focus'} disabled={blocked}
          onPress={()=>void act({kind:running?'pause':'resume',id:session.id})}/>}
      {!confirmDiscard&&remaining>0&&(legacyPaused||elapsed<1)&&<Text style={styles.copy}>{legacyPaused?'Resume this older paused timer before ending it early.':'End early is available after one active minute.'}</Text>}{!confirmDiscard&&endEarlyAction}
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
 countdown:{color:blue.ink,fontWeight:'800',fontSize:30,fontVariant:['tabular-nums']},focusedCountdown:{fontSize:52,lineHeight:65,textAlign:'center'},center:{textAlign:'center'},focusPanel:{padding:14,gap:12},readyPanel:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},pausedPanel:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},completePanel:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},reviewPanel:{backgroundColor:blue.paper,borderColor:blue.paperBorder},timerInk:{color:semantic.plan.ink},timerTrack:{height:8,borderRadius:5,overflow:'hidden'},focusTopic:{color:blue.ink,fontSize:19,lineHeight:24,fontWeight:'700',textAlign:'center'},focusPrimary:{...buttons.primary,minHeight:48},primaryText:{...buttons.selectedLabel,fontSize:15,textAlign:'center'},namedDisabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},namedDisabledText:{color:semantic.muted.ink},focusSecondary:{minHeight:44,justifyContent:'center',alignItems:'center',paddingVertical:6},secondaryText:{color:blue.secondary,fontSize:14,fontWeight:'700',textAlign:'center'},focusCredit:{gap:8},alternatives:{gap:6,paddingTop:5,borderTopWidth:1,borderTopColor:blue.paperBorder},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
 learningSummary:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border,borderWidth:1,borderRadius:10,padding:12,gap:4},learningMinutes:{fontSize:28,lineHeight:34,fontWeight:'800',color:semantic.done.ink},learningCaption:{fontSize:13,lineHeight:18,color:semantic.done.ink},
 learningSelected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},learningSelectedText:{color:semantic.plan.ink,fontWeight:'800'},
 review:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:9,gap:8},
 label:{color:blue.ink,fontWeight:'700',fontSize:13},choice:{...buttons.tile,minHeight:44,paddingHorizontal:8,paddingVertical:7,justifyContent:'center'},
 startPlanned:{...buttons.selected,minHeight:44,padding:10,alignItems:'center',justifyContent:'center'},selected:{...buttons.selected},choiceText:{...buttons.label,fontSize:13,lineHeight:18},disabled:{opacity:.45},error:{color:blue.ember,fontWeight:'700'},
});

const paletteBase_styles=styles;
