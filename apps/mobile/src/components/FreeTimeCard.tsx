import {usePaletteStyles} from '../theme/PlayerPalette';
import { useEffect,useRef,useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { activeStudyBlocks, checkInAdviceMatches,makeDirectTaskAdvice,makeDirectGapAdvice,type CheckInAdviceSeed,chooseFreeTimeActivity,type FreeTimeLearningChoice,type FreeTimeStudyChoice,remainingReservedRest, previewAgendaDay, previewAgendaWindow, profileDayKey, type AgendaPlanningWindow, type NamedStudyBlock,type AgendaSuggestion, type HomeTaskItem, type ProjectCard, type StudySessionRef } from '@foundation/core';
import AgendaDayPreview from './AgendaDayPreview';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as homeButtons} from '../theme/blueHourButtons';

export default function FreeTimeCard({ owner,onOpenTask,blueHourReview = false, tasks, now, restPreference = 0, dayPlanner, ready=true, timeZone, protectedBlocks=[],onProtectedTime,onReviewSuggestion,initialWindow,onOpenStudy,onOpenLearning,verifyDirectGap,onReviewMissing,canReviewMissing }: {
  owner?:string;onOpenTask?:(seed:CheckInAdviceSeed,guard:()=>boolean)=>Promise<boolean>;
  blueHourReview?: boolean;
  tasks: HomeTaskItem[]; now: Date; restPreference?: number;
  onReviewSuggestion?: (suggestion:AgendaSuggestion)=>void;
  ready?:boolean;timeZone?:string;protectedBlocks?:NamedStudyBlock[];onProtectedTime?:()=>void;
  dayPlanner?: { timeZone: string; cards: ProjectCard[] };
  initialWindow?:AgendaPlanningWindow;onOpenStudy?:(ref:StudySessionRef)=>void;
  onOpenLearning?:(cardId:string,stepId:string)=>void;verifyDirectGap?:(seed:CheckInAdviceSeed,guard:()=>boolean)=>Promise<boolean>;
  onReviewMissing?:(id?:string)=>void;canReviewMissing?:(id:string)=>boolean;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const styles=usePaletteStyles(paletteBase_styles);

  const [dayOpen, setDayOpen] = useState(!!initialWindow);
  const [extraRest, setExtraRest] = useState(false);
  const [windowOpen,setWindowOpen]=useState(!!initialWindow);
  const [windowStart,setWindowStart]=useState(initialWindow?.start??'');
  const [windowEnd,setWindowEnd]=useState(initialWindow?.end??'');
  const [windowReview,setWindowReview]=useState<AgendaPlanningWindow|null>(initialWindow??null);
  const [choice, setChoice] = useState<{ until: Date; rest: boolean; minutes: number; restEndsAt:number;scope:string; skipPreference?:boolean } | null>(null);
  const zone=timeZone??dayPlanner?.timeZone??'UTC';
  const quickScope=JSON.stringify([profileDayKey(now,zone),zone]);
  const [heldForFocus,setHeldForFocus]=useState<Date|null>(null);
  const studyBlocks = [...(dayPlanner ? activeStudyBlocks(dayPlanner.cards, now, dayPlanner.timeZone) : []),...protectedBlocks];
  const evaluated = choice && choice.scope===quickScope && (ready||choice.rest) && choice.until.getTime() > now.getTime()
    ? chooseFreeTimeActivity(tasks,dayPlanner?.cards??[],now,choice.until,{rest:choice.rest,reserveFirstMinutes:choice.skipPreference?0:remainingReservedRest(choice.restEndsAt,now.getTime()),commitments:protectedBlocks,timeZone:timeZone??dayPlanner?.timeZone??'UTC'})
    : null;
  // A prior explicit request that hit a running timer must not silently
  // become a new recommendation when the timer expires or is paused.
  useEffect(()=>{if(choice&&!choice.rest&&evaluated?.kind==='focus_in_progress')setHeldForFocus(choice.until);},[choice,evaluated?.kind]);
  const held=!!choice&&choice.scope===quickScope&&!choice.rest&&heldForFocus===choice.until&&evaluated?.kind!=='focus_in_progress';
  const result=held?null:evaluated;
  const focusedActivity=result?.kind==='study'||result?.kind==='learning';
  const taskActionable=result?.kind==='task'&&!!owner&&!!onOpenTask;
  const [learningOpening,setLearningOpening]=useState(false),[learningError,setLearningError]=useState('');
  const learningLive=useRef({owner,choice,ready,result,tasks,cards:dayPlanner?.cards??[],protectedBlocks,zone:timeZone??dayPlanner?.timeZone??'UTC'});
  learningLive.current={owner,choice,ready,result,tasks,cards:dayPlanner?.cards??[],protectedBlocks,zone:timeZone??dayPlanner?.timeZone??'UTC'};
  const openingRef=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const openActivity=async(expected:FreeTimeLearningChoice|FreeTimeStudyChoice)=>{
    if(openingRef.current||!choice||!owner||!verifyDirectGap||(expected.kind==='learning'?!onOpenLearning:!onOpenStudy))return;
    const selected=choice,at=now.getTime(),advice=makeDirectGapAdvice(expected,tasks,{at,until:selected.until.getTime(),restEndsAt:selected.skipPreference?at:selected.restEndsAt,zone});
    const day=profileDayKey(now,zone);if(!advice||!day)return;
    const seed:CheckInAdviceSeed={owner,day,zone,advice},label=expected.kind==='learning'?'learning step':'study block';
    const valid=()=>{const live=learningLive.current,current=new Date();return mounted.current&&live.ready&&live.choice===selected&&live.owner===seed.owner&&checkInAdviceMatches(seed,live.owner,day,live.zone,current,live.tasks,live.cards,live.protectedBlocks);};
    openingRef.current=true;setLearningOpening(true);setLearningError('');
    try{
      if(valid()&&await verifyDirectGap(seed,valid)&&valid()){
        if(expected.kind==='learning')onOpenLearning?.(expected.cardId,expected.step.id);
        else onOpenStudy?.({cardId:expected.cardId,sessionId:expected.session.id});
      }else if(mounted.current&&learningLive.current.choice===selected){setChoice(null);setLearningError('That gap or '+label+' changed. Ask again before starting. Nothing changed.');}
    }catch{if(mounted.current&&learningLive.current.choice===selected){setChoice(null);setLearningError('Could not verify the saved '+label+'. Keep the gap free for now.');}}
    finally{openingRef.current=false;if(mounted.current)setLearningOpening(false);}
  };
  const openTask=async()=>{
    if(!owner||!onOpenTask||openingRef.current||!choice||result?.kind!=='task')return;
    const selected=choice,at=now.getTime(),advice=makeDirectTaskAdvice(result,tasks,{at,until:selected.until.getTime(),restEndsAt:selected.skipPreference?at:selected.restEndsAt,zone});
    const day=profileDayKey(now,zone);if(!advice||!day)return;
    const seed:CheckInAdviceSeed={owner,day,zone,advice};
    const valid=()=>{const live=learningLive.current,current=new Date();return mounted.current&&live.ready&&live.choice===selected&&live.owner===seed.owner&&profileDayKey(current,live.zone)===seed.day&&checkInAdviceMatches(seed,live.owner,seed.day,live.zone,current,live.tasks,live.cards,live.protectedBlocks);};
    openingRef.current=true;setLearningOpening(true);setLearningError('');
    try{
      if(!valid()||!await onOpenTask(seed,valid)){
        if(mounted.current&&learningLive.current.choice===selected){setChoice(null);setLearningError('That gap or saved task changed. Ask again. Nothing changed.');}
      }
    }catch{if(mounted.current&&learningLive.current.choice===selected){setChoice(null);setLearningError('Could not verify the saved task. Keep the gap free for now.');}}
    finally{openingRef.current=false;if(mounted.current)setLearningOpening(false);}
  };
  const dayRest = extraRest ? Math.max(restPreference, 25) : restPreference;
  const windowResult=ready&&dayOpen&&dayPlanner&&windowReview
    ?previewAgendaWindow(tasks,now,dayPlanner.timeZone,windowReview,dayRest,studyBlocks):null;
  const dayPlan = ready&&dayOpen && dayPlanner && !windowOpen
    ? previewAgendaDay(tasks, now, dayPlanner.timeZone, dayRest, studyBlocks, new Date(now.getTime()+5*60_000).toISOString())
    : (windowResult&&'plan'in windowResult?windowResult.plan:null);
  let message: string | null = held?'That suggestion stayed on hold while your focus timer was running. Ask again when you’re ready.':null;
  if (result?.kind === 'task') message = `${result.task.title} · about ${result.task.duration_min} min`;
  if (focusedActivity) message = 'One thing that fits your '+choice?.minutes+'-minute window.';
  if (result?.kind === 'focus_in_progress') message = 'Your focus timer for “'+result.title+'” is still running. I won’t suggest another task until it ends or you pause it.';
  if (result?.kind === 'study_clock_review') message = 'A saved study time needs review. Keep the gap free.';
  if (result?.kind === 'rest') message = 'Take a break. Your tasks will still be here.';
  if (result?.kind === 'rest_buffer') message = 'Your rest preference covers this gap. No work suggested.';
  if (result?.kind === 'missing_duration') message = 'Add an estimate to a task so X can tell whether it fits.';
  if(result?.kind==='unknown_commitment')message='I don’t know '+(result.reason==='time'?'when ':'how long ')+result.task.title+(result.reason==='time'?' is scheduled.':' lasts.')+' I won’t fill that gap.';
  if (result?.kind === 'next_commitment') {
    const conflict=protectedBlocks.find(block=>choice&&Date.parse(block.starts_at)<choice.until.getTime()&&Date.parse(block.ends_at)>now.getTime());
    message=conflict?'Time is set aside for '+conflict.title+'. Keep the gap free.':'Nothing fits around your scheduled tasks. Keep the gap free.';
  }
  if (result?.kind === 'no_fit') message = 'Nothing on today’s list fits. It’s okay to leave the time open.';
  const pick = (minutes: number, rest = false) => {setLearningError('');setDayOpen(false);setHeldForFocus(null);setChoice({ until: new Date(now.getTime() + minutes * 60_000), rest, minutes,scope:quickScope,restEndsAt:now.getTime()+Math.min(minutes,Math.max(0,restPreference))*60_000 });};
  const activeChoice=choice&&choice.scope===quickScope&&choice.until.getTime()>now.getTime()&&!dayOpen?choice:null;
  const answerTone=result?.kind==='rest'||result?.kind==='rest_buffer'?'care':
    result?.kind==='task'||focusedActivity?'plan':'pending';
  return (
    <View testID="free-time-card" style={[styles.card, blueHourReview && review.panel]}>
      {blueHourReview && <Text style={review.eyebrow}>A MOMENT WITH X</Text>}
      <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>What fits right now?</Text>
      {result?.kind==='focus_in_progress'?<View style={styles.focusNotice} testID="free-time-focus-hold">
        <Text style={styles.focusKicker}>FOCUS TIMER RUNNING</Text>
        <Text accessibilityLiveRegion="polite" style={styles.focusText}>{message}</Text>
        <Text style={styles.focusHint}>Rest is still your choice. Choosing it won’t pause or finish the timer.</Text>
        <Pressable accessibilityRole="button" onPress={()=>pick(15,true)} style={[styles.studySecondaryAction,styles.studyRest,styles.focusRest]}><Text style={styles.studyRestText}>Rest</Text></Pressable>
      </View>:<Text accessibilityLiveRegion="polite" style={[styles.caption, blueHourReview && review.body, !!message && styles.answer,
        blueHourReview&&!!message&&styles.answerCard,blueHourReview&&!!message&&(answerTone==='care'?styles.answerCare:answerTone==='plan'?styles.answerPlan:styles.answerPending)]}>
        {message ?? (!ready?'I can’t check all your commitments yet. You can still choose rest.':'Ask X to find a task, study block or learning step that fits, or use the gap to rest. Nothing on your schedule moves.')}
      </Text>}
      {!!learningError&&<Text accessibilityLiveRegion="polite" style={[styles.caption,blueHourReview&&review.body,styles.answerPending]}>{learningError}</Text>}
      {!focusedActivity&&result?.kind!=='focus_in_progress'&&<View style={styles.options}>
        {[15, 25, 45].map((minutes) => {
          const selected=!!activeChoice&&!activeChoice.rest&&activeChoice.minutes===minutes;
          return <Pressable key={minutes} accessibilityRole="button" accessibilityLabel={`Suggest work for ${minutes} minutes`}
            disabled={!ready} accessibilityState={{disabled:!ready,selected}} aria-pressed={selected} onPress={() => pick(minutes)} style={({pressed})=>[styles.option, blueHourReview && review.lightButton,blueHourReview&&styles.quickOption,
              blueHourReview&&selected&&styles.quickSelected,!ready&&styles.optionDisabled,blueHourReview&&pressed&&homeButtons.pressed]}>
            <Text style={[styles.optionText, blueHourReview && review.actionText]}>{minutes} min</Text>{blueHourReview&&selected&&<Text accessible={false} importantForAccessibility="no" style={styles.quickCheck}>✓</Text>}
          </Pressable>;
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="Rest" accessibilityState={{selected:!!activeChoice?.rest}} aria-pressed={!!activeChoice?.rest} onPress={() => pick(15, true)} style={({pressed})=>[styles.option,blueHourReview&&review.lightButton,blueHourReview&&styles.quickOption,blueHourReview&&styles.quickRest,
          blueHourReview&&activeChoice?.rest&&styles.quickRestSelected,blueHourReview&&pressed&&styles.quickRestPressed]}>
          <Text style={[styles.optionText,blueHourReview&&styles.quickRestLabel]}>Rest</Text>{blueHourReview&&activeChoice?.rest&&<Text accessible={false} importantForAccessibility="no" style={[styles.quickCheck,styles.quickRestCheck]}>✓</Text>}
        </Pressable>
      </View>}
      {!!message && (
        <View style={styles.result}>
          {result?.kind === 'task' && (
            <View style={styles.result}>
              <Text style={[styles.caption, blueHourReview && review.body]}>{result.task.important ? 'Marked important. ' : ''}Fits with time to spare. Nothing is scheduled.</Text>
              {!!owner&&!!onOpenTask&&<Pressable accessibilityRole="button" accessibilityState={{disabled:learningOpening}} disabled={learningOpening} onPress={()=>void openTask()} style={[styles.option,blueHourReview&&review.add,{alignItems:'center',justifyContent:'center'}]}><Text style={[styles.optionText,blueHourReview&&review.addText]}>{learningOpening?'Checking saved task…':'Open saved task'}</Text></Pressable>}
              {!!owner&&!!onOpenTask&&<Pressable accessibilityRole="button" onPress={()=>pick(choice?.minutes??15,true)} style={[styles.studySecondaryAction,styles.studyRest]}><Text style={styles.studyRestText}>Keep gap free</Text></Pressable>}
            </View>
          )}
          {result?.kind==='study'&&<View testID="free-time-study-suggestion" style={styles.studyChoice}>
            <Text style={styles.studyKicker}>{result.nearDeadline?'EXAM COMING UP':'SAVED STUDY BLOCK'}</Text>
            <Text style={styles.studyTitle}>{result.session.topic||result.exam} · {result.session.minutes} min</Text>
            {result.session.topic&&<Text style={styles.studyCopy}>{result.exam}</Text>}
            <Text style={styles.studyCopy}>Today's untimed block · Fits with time to spare. Nothing is scheduled.</Text>
            {!!onOpenStudy&&(!owner||!!verifyDirectGap)&&<Pressable accessibilityRole="button" accessibilityLabel="Open saved study block" disabled={learningOpening} accessibilityState={{disabled:learningOpening}} onPress={()=>owner?void openActivity(result):onOpenStudy({cardId:result.cardId,sessionId:result.session.id})} style={[styles.option,blueHourReview&&review.add,{alignItems:'center',justifyContent:'center',opacity:learningOpening?.6:1}]}><Text style={[styles.optionText,blueHourReview&&review.addText]}>{learningOpening?'Checking saved block…':'Open saved study block'}</Text></Pressable>}
          </View>}
          {result?.kind==='learning'&&<View testID="free-time-learning-suggestion" style={styles.studyChoice}>
            <Text style={styles.studyKicker}>READY LEARNING STEP</Text>
            <Text style={styles.studyTitle}>{result.step.title} · {result.step.minutes} min</Text>
            <Text style={styles.studyCopy}>{result.project}</Text>
            <Text style={styles.studyCopy}>From your saved path · Fits with time to spare. Nothing is scheduled or checked.</Text>
            {!!onOpenLearning&&!!verifyDirectGap&&<Pressable accessibilityRole="button" accessibilityState={{disabled:learningOpening}} disabled={learningOpening} onPress={()=>void openActivity(result)} style={[styles.option,blueHourReview&&review.add,{alignItems:'center',justifyContent:'center',opacity:learningOpening ? .6 : 1}]}><Text style={[styles.optionText,blueHourReview&&review.addText]}>{learningOpening?'Checking saved step…':'Open saved learning step'}</Text></Pressable>}
          </View>}
          {!!result?.reservedRestMinutes && <>
            <Text style={[styles.caption, blueHourReview && review.body]}>{result.reservedRestMinutes} min of your chosen rest still reserved.</Text>
            <Pressable accessibilityRole="button" style={[styles.clear, blueHourReview && review.lightLink]}
              onPress={()=>setChoice(current=>current?{...current,skipPreference:true}:null)}>
              <Text style={[styles.optionText, blueHourReview && review.actionText]}>Skip rest this time</Text>
            </Pressable>
          </>}
          {result?.kind==='missing_duration'&&onReviewMissing&&<Pressable accessibilityRole="button" onPress={()=>onReviewMissing()} style={[styles.option,blueHourReview&&review.lightButton]}><Text style={[styles.optionText,blueHourReview&&review.actionText]}>Review tasks needing details</Text></Pressable>}
          {result?.kind==='unknown_commitment'&&onReviewMissing&&canReviewMissing?.(result.task.id)&&<Pressable accessibilityRole="button" accessibilityLabel={'Review '+(result.reason==='time'?'saved time':'estimate')+' for '+result.task.title} onPress={()=>onReviewMissing(result.task.id)} style={[styles.option,blueHourReview&&review.lightButton]}><Text style={[styles.optionText,blueHourReview&&review.actionText]}>Review {result.reason==='time'?'saved time':'estimate'}</Text></Pressable>}
          {(result?.kind==='no_fit' || result?.kind==='next_commitment' || result?.kind==='missing_duration'||result?.kind==='unknown_commitment'||result?.kind==='study_clock_review') &&
            <View style={styles.options}>
              <Pressable accessibilityRole="button" onPress={()=>pick(choice?.minutes??15,true)}
                style={[styles.option,blueHourReview&&review.lightButton,blueHourReview&&styles.quickRest]}>
                <Text style={[styles.optionText,blueHourReview&&styles.quickRestLabel]}>Keep this time free</Text>
              </Pressable>
              {result.kind==='no_fit' && !!choice && choice.minutes<45 && <Pressable accessibilityRole="button"
                onPress={()=>pick(choice.minutes<25?25:45)} style={[styles.option,blueHourReview&&review.lightButton]}>
                <Text style={[styles.optionText,blueHourReview&&review.actionText]}>Try a longer window</Text>
              </Pressable>}
            </View>}
          {focusedActivity?<View style={styles.studySecondary}>
            <Pressable accessibilityRole="button" onPress={()=>pick(choice?.minutes??15,true)} style={[styles.studySecondaryAction,styles.studyRest]}><Text style={styles.studyRestText}>Keep gap free</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={()=>{setLearningError('');setChoice(null);}} style={[styles.studySecondaryAction,styles.studyEdit]}><Text style={styles.studyEditText}>Change window</Text></Pressable>
          </View>:<Pressable accessibilityRole="button" onPress={() => setChoice(null)} style={[styles.clear, blueHourReview && review.lightLink]}>
            <Text style={[styles.optionText, blueHourReview && review.actionText]}>Clear suggestion</Text>
          </Pressable>}
        </View>
      )}
      {!focusedActivity&&!taskActionable&&(!!onProtectedTime||ready&&!!dayPlanner)&&<View style={blueHourReview?styles.longerPlanGroup:undefined}>
        {blueHourReview&&<Text style={styles.longerPlanLabel}>LOOKING BEYOND THIS GAP</Text>}
        {ready&&dayPlanner&&<Pressable accessibilityRole="button" accessibilityState={{expanded:dayOpen}}
          onPress={() => { setChoice(null);setHeldForFocus(null);setDayOpen(!dayOpen);setExtraRest(false);setWindowOpen(false);setWindowReview(null);setWindowStart('');setWindowEnd(''); }}
          style={({pressed})=>[styles.clear,blueHourReview&&review.lightLink,blueHourReview&&!dayOpen&&review.add,blueHourReview&&styles.longerAction,blueHourReview&&pressed&&homeButtons.pressed]}>
          <Text style={[styles.optionText,blueHourReview&&review.actionText]}>{dayOpen?'Hide day preview':'Plan the rest of today'}</Text>
        </Pressable>}
        {!!onProtectedTime&&<Pressable accessibilityRole="button" onPress={onProtectedTime} style={({pressed})=>[styles.clear,blueHourReview&&review.lightLink,blueHourReview&&styles.protectedAction,blueHourReview&&pressed&&styles.protectedPressed]}><Text style={[styles.optionText,blueHourReview&&styles.protectedLabel]}>Manage protected time</Text></Pressable>}
      </View>}
      {!focusedActivity&&dayOpen&&ready&&dayPlanner&&<>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:windowOpen}}
          onPress={()=>{setWindowOpen(!windowOpen);setWindowReview(null);}} style={[styles.clear,blueHourReview&&review.lightLink]}>
          <Text style={[styles.optionText,blueHourReview&&review.actionText]}>{windowOpen?'Use the rest of today':'Choose my own free window'}</Text>
        </Pressable>
        {windowOpen&&<View style={styles.window}>
          <Text accessibilityRole="header" style={[styles.heading,blueHourReview&&review.heading]}>A window that suits you</Text>
          <Text style={[styles.caption,blueHourReview&&review.body]}>Today · {dayPlanner.timeZone}. Choose start and end in 24-hour time. Nothing outside this window will be scheduled.</Text>
          <View style={styles.windowFields}>
            <View style={styles.windowField}><Text style={[styles.caption,blueHourReview&&review.body]}>From</Text>
              <TextInput accessibilityLabel="Day plan start" placeholder="16:30" placeholderTextColor={blueHourReview?'#655875':theme.colors.textSecondary} value={windowStart} maxLength={5} onChangeText={v=>{setWindowStart(v);setWindowReview(null);}} style={[styles.windowInput,blueHourReview&&styles.windowInputBlue]} /></View>
            <View style={styles.windowField}><Text style={[styles.caption,blueHourReview&&review.body]}>Until</Text>
              <TextInput accessibilityLabel="Day plan end" placeholder="19:00" placeholderTextColor={blueHourReview?'#655875':theme.colors.textSecondary} value={windowEnd} maxLength={5} onChangeText={v=>{setWindowEnd(v);setWindowReview(null);}} style={[styles.windowInput,blueHourReview&&styles.windowInputBlue]} /></View>
          </View>
          <Pressable accessibilityRole="button" onPress={()=>{const day=profileDayKey(now,dayPlanner.timeZone);if(day)setWindowReview({day,zone:dayPlanner.timeZone,start:windowStart.trim(),end:windowEnd.trim()});}} style={[styles.option,blueHourReview&&review.lightButton]}>
            <Text style={[styles.optionText,blueHourReview&&review.actionText]}>Review this window</Text>
          </Pressable>
          {!!windowResult&&'error'in windowResult&&<Text accessibilityLiveRegion="polite" style={[styles.caption,blueHourReview&&review.body]}>{windowResult.error}</Text>}
        </View>}
      </>}
      {dayPlan && dayPlanner && <>
        {restPreference < 25 && <Pressable accessibilityRole="button"
          accessibilityState={{selected:extraRest}} onPress={() => setExtraRest(!extraRest)} style={[styles.clear, blueHourReview && review.lightLink]}>
          <Text style={[styles.optionText, blueHourReview && review.actionText]}>{extraRest ? 'Remove the extra rest from this preview' : (windowOpen?'Keep the first 25 min of this window free':'Keep the next 25 min free')}</Text>
        </Pressable>}
        <AgendaDayPreview blueHourReview={blueHourReview} plan={dayPlan} timeZone={dayPlanner.timeZone} tasks={tasks} onReview={onReviewSuggestion} onReviewMissing={onReviewMissing} canReviewMissing={canReviewMissing} windowLabel={windowOpen&&windowReview?windowReview.start+' – '+windowReview.end:undefined} />
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface, borderRadius: theme.radii.md, borderWidth: 1,
    borderColor: theme.colors.borderSubtle, padding: theme.spacing.md, gap: theme.spacing.xs,
  },
  heading: {
    color: theme.colors.textPrimary, fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  caption: { color: theme.colors.textSecondary, fontSize: theme.typography.size.sm },
  answer: { fontWeight: theme.typography.weight.semibold },
  answerCard:{borderWidth:1,borderRadius:8,padding:9,overflow:'hidden'},
  answerCare:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,color:semantic.care.ink},
  answerPlan:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,color:semantic.plan.ink},
  answerPending:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,color:semantic.pending.ink},
  quickOption:{flexGrow:1,alignItems:'center',minWidth:52,paddingHorizontal:5},
  quickSelected:{...homeButtons.selected},quickCheck:{position:'absolute',right:3,top:1,fontSize:10,lineHeight:12,fontWeight:'800',color:'#f2d293'},quickRestCheck:{color:semantic.care.ink},optionDisabled:{opacity:.48},
  quickRest:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:'#7ca58e'},
  quickRestSelected:{borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},
  quickRestPressed:{borderBottomColor:semantic.care.border},
  quickRestLabel:{fontWeight:'800',fontSize:14,textAlign:'center',color:semantic.care.ink},
  longerPlanGroup:{borderTopWidth:1,borderTopColor:'#c3b1ad',paddingTop:8,gap:6},
  longerPlanLabel:{color:semantic.plan.ink,fontSize:11,lineHeight:15,fontWeight:'800',letterSpacing:.6},
  longerAction:{alignSelf:'stretch',alignItems:'center',paddingHorizontal:8},
  protectedAction:{alignSelf:'stretch',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:'#9fb5c8',alignItems:'center'},
  protectedPressed:{borderBottomColor:semantic.plan.border},
  protectedLabel:{fontSize:13,fontWeight:'700',color:semantic.plan.ink,textAlign:'center'},
  focusNotice:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10,padding:10,gap:7},
  focusKicker:{color:semantic.care.ink,fontSize:11,fontWeight:'800',letterSpacing:.7},focusText:{color:semantic.care.ink,fontSize:14,lineHeight:20,fontWeight:'700'},focusHint:{color:semantic.care.ink,fontSize:12,lineHeight:17},focusRest:{flexGrow:0,alignSelf:'stretch'},
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  option: {
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radii.sm,
    paddingHorizontal: theme.spacing.sm, minHeight: 44, justifyContent: 'center',
  },
  optionText: { color: theme.colors.primary, fontWeight: theme.typography.weight.semibold },
  studyChoice:{backgroundColor:'#E0EAF1',borderColor:'#B6CBD8',borderWidth:1,borderRadius:10,padding:10,gap:6},studyKicker:{color:'#314E66',fontWeight:'800',fontSize:11,letterSpacing:0.5},studyTitle:{color:'#314E66',fontSize:17,fontWeight:'800'},studyCopy:{color:'#314E66',fontSize:13,lineHeight:19},
  studySecondary:{flexDirection:'row',gap:6},studySecondaryAction:{flex:1,minWidth:0,minHeight:44,justifyContent:'center',alignItems:'center',padding:5,borderWidth:1,borderRadius:7},studyRest:{backgroundColor:'#DCEEE6',borderColor:'#ACD0BF'},studyRestText:{color:'#245747',fontWeight:'700',textAlign:'center'},studyEdit:{backgroundColor:'#E9E1EF',borderColor:'#C5B9D0'},studyEditText:{color:'#554661',fontWeight:'700',textAlign:'center'},
  result: { paddingTop: theme.spacing.xs, gap: theme.spacing.xxs },
  window:{gap:theme.spacing.xs,paddingVertical:theme.spacing.xs},
  windowFields:{flexDirection:'row',gap:theme.spacing.xs},
  windowField:{flex:1,minWidth:0,gap:3},
  windowInput:{minHeight:44,borderWidth:1,borderRadius:theme.radii.sm,borderColor:theme.colors.border,paddingHorizontal:theme.spacing.sm,color:theme.colors.textPrimary},
  windowInputBlue:{borderColor:'#9995b2',backgroundColor:'#F7F2FF',color:'#32294A'},
  clear: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
});

const paletteBase_review=review;
const paletteBase_styles=styles;
