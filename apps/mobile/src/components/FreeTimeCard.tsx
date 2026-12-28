import {usePaletteStyles} from '../theme/PlayerPalette';
import { useEffect,useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { activeStudyBlocks, chooseFreeTimeActivity,remainingReservedRest, previewAgendaDay, previewAgendaWindow, profileDayKey, type AgendaPlanningWindow, type NamedStudyBlock,type AgendaSuggestion, type HomeTaskItem, type ProjectCard, type StudySessionRef } from '@foundation/core';
import AgendaDayPreview from './AgendaDayPreview';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function FreeTimeCard({ blueHourReview = false, tasks, now, restPreference = 0, dayPlanner, ready=true, timeZone, protectedBlocks=[],onProtectedTime,onReviewSuggestion,initialWindow,onOpenStudy,onReviewMissing,canReviewMissing }: {
  blueHourReview?: boolean;
  tasks: HomeTaskItem[]; now: Date; restPreference?: number;
  onReviewSuggestion?: (suggestion:AgendaSuggestion)=>void;
  ready?:boolean;timeZone?:string;protectedBlocks?:NamedStudyBlock[];onProtectedTime?:()=>void;
  dayPlanner?: { timeZone: string; cards: ProjectCard[] };
  initialWindow?:AgendaPlanningWindow;onOpenStudy?:(ref:StudySessionRef)=>void;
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
  const [choice, setChoice] = useState<{ until: Date; rest: boolean; minutes: number; restEndsAt:number; skipPreference?:boolean } | null>(null);
  const [heldForFocus,setHeldForFocus]=useState<Date|null>(null);
  const studyBlocks = [...(dayPlanner ? activeStudyBlocks(dayPlanner.cards, now, dayPlanner.timeZone) : []),...protectedBlocks];
  const evaluated = choice && (ready||choice.rest) && choice.until.getTime() > now.getTime()
    ? chooseFreeTimeActivity(tasks,dayPlanner?.cards??[],now,choice.until,{rest:choice.rest,reserveFirstMinutes:choice.skipPreference?0:remainingReservedRest(choice.restEndsAt,now.getTime()),commitments:protectedBlocks,timeZone:timeZone??dayPlanner?.timeZone??'UTC'})
    : null;
  // A prior explicit request that hit a running timer must not silently
  // become a new recommendation when the timer expires or is paused.
  useEffect(()=>{if(choice&&!choice.rest&&evaluated?.kind==='focus_in_progress')setHeldForFocus(choice.until);},[choice,evaluated?.kind]);
  const held=!!choice&&!choice.rest&&heldForFocus===choice.until&&evaluated?.kind!=='focus_in_progress';
  const result=held?null:evaluated;
  const dayRest = extraRest ? Math.max(restPreference, 25) : restPreference;
  const windowResult=ready&&dayOpen&&dayPlanner&&windowReview
    ?previewAgendaWindow(tasks,now,dayPlanner.timeZone,windowReview,dayRest,studyBlocks):null;
  const dayPlan = ready&&dayOpen && dayPlanner && !windowOpen
    ? previewAgendaDay(tasks, now, dayPlanner.timeZone, dayRest, studyBlocks, new Date(now.getTime()+5*60_000).toISOString())
    : (windowResult&&'plan'in windowResult?windowResult.plan:null);
  let message: string | null = held?'That suggestion stayed on hold while your focus timer was running. Ask again when you’re ready.':null;
  if (result?.kind === 'task') message = `${result.task.title} · about ${result.task.duration_min} min`;
  if (result?.kind === 'study') message = 'One thing that fits your '+choice?.minutes+'-minute window.';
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
  const pick = (minutes: number, rest = false) => {setHeldForFocus(null);setChoice({ until: new Date(now.getTime() + minutes * 60_000), rest, minutes,restEndsAt:now.getTime()+Math.min(minutes,Math.max(0,restPreference))*60_000 });};
  return (
    <View style={[styles.card, blueHourReview && review.panel]}>
      {blueHourReview && <Text style={review.eyebrow}>A MOMENT WITH X</Text>}
      <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>What fits right now?</Text>
      {result?.kind==='focus_in_progress'?<View style={styles.focusNotice} testID="free-time-focus-hold">
        <Text style={styles.focusKicker}>FOCUS TIMER RUNNING</Text>
        <Text accessibilityLiveRegion="polite" style={styles.focusText}>{message}</Text>
        <Text style={styles.focusHint}>Rest is still your choice. Choosing it won’t pause or finish the timer.</Text>
        <Pressable accessibilityRole="button" onPress={()=>pick(15,true)} style={[styles.studySecondaryAction,styles.studyRest,styles.focusRest]}><Text style={styles.studyRestText}>Rest</Text></Pressable>
      </View>:<Text accessibilityLiveRegion="polite" style={[styles.caption, blueHourReview && review.body, !!message && styles.answer]}>
        {message ?? (!ready?'I can’t check all your commitments yet. You can still choose rest.':'Ask X to find a task or study block that fits, or use the gap to rest. Nothing on your schedule moves.')}
      </Text>}
      {result?.kind!=='study'&&result?.kind!=='focus_in_progress'&&<View style={styles.options}>
        {[15, 25, 45].map((minutes) => (
          <Pressable key={minutes} accessibilityRole="button" accessibilityLabel={`Suggest work for ${minutes} minutes`}
            disabled={!ready} accessibilityState={{disabled:!ready}} onPress={() => pick(minutes)} style={[styles.option, blueHourReview && review.lightButton]}>
            <Text style={[styles.optionText, blueHourReview && review.actionText]}>{minutes} min</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={() => pick(15, true)} style={[styles.option, blueHourReview && review.lightButton]}>
          <Text style={[styles.optionText, blueHourReview && review.actionText]}>Rest</Text>
        </Pressable>
      </View>}
      {!!message && (
        <View style={styles.result}>
          {result?.kind === 'task' && (
            <Text style={[styles.caption, blueHourReview && review.body]}>{result.task.important ? 'Marked important. ' : ''}
              Fits with time to spare.</Text>
          )}
          {result?.kind==='study'&&<View testID="free-time-study-suggestion" style={styles.studyChoice}>
            <Text style={styles.studyKicker}>{result.nearDeadline?'EXAM COMING UP':'SAVED STUDY BLOCK'}</Text>
            <Text style={styles.studyTitle}>{result.session.topic||result.exam} · {result.session.minutes} min</Text>
            {result.session.topic&&<Text style={styles.studyCopy}>{result.exam}</Text>}
            <Text style={styles.studyCopy}>Today's untimed block · Fits with time to spare. Nothing is scheduled.</Text>
            {!!onOpenStudy&&<Pressable accessibilityRole="button" onPress={()=>onOpenStudy({cardId:result.cardId,sessionId:result.session.id})} style={[styles.option,blueHourReview&&review.add,{alignItems:'center',justifyContent:'center'}]}><Text style={[styles.optionText,blueHourReview&&review.addText]}>Open saved study block</Text></Pressable>}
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
                style={[styles.option,blueHourReview&&review.lightButton]}>
                <Text style={[styles.optionText,blueHourReview&&review.actionText]}>Keep this time free</Text>
              </Pressable>
              {result.kind==='no_fit' && !!choice && choice.minutes<45 && <Pressable accessibilityRole="button"
                onPress={()=>pick(choice.minutes<25?25:45)} style={[styles.option,blueHourReview&&review.lightButton]}>
                <Text style={[styles.optionText,blueHourReview&&review.actionText]}>Try a longer window</Text>
              </Pressable>}
            </View>}
          {result?.kind==='study'?<View style={styles.studySecondary}>
            <Pressable accessibilityRole="button" onPress={()=>pick(choice?.minutes??15,true)} style={[styles.studySecondaryAction,styles.studyRest]}><Text style={styles.studyRestText}>Keep gap free</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={()=>setChoice(null)} style={[styles.studySecondaryAction,styles.studyEdit]}><Text style={styles.studyEditText}>Change window</Text></Pressable>
          </View>:<Pressable accessibilityRole="button" onPress={() => setChoice(null)} style={[styles.clear, blueHourReview && review.lightLink]}>
            <Text style={[styles.optionText, blueHourReview && review.actionText]}>Clear suggestion</Text>
          </Pressable>}
        </View>
      )}
      {result?.kind!=='study'&&!!onProtectedTime&&<Pressable accessibilityRole="button" onPress={onProtectedTime} style={[styles.clear,blueHourReview&&review.lightLink]}><Text style={[styles.optionText,blueHourReview&&review.actionText]}>Manage protected time</Text></Pressable>}
      {result?.kind!=='study'&&ready&&dayPlanner && <Pressable accessibilityRole="button" accessibilityState={{ expanded: dayOpen }}
        onPress={() => { setDayOpen(!dayOpen); setExtraRest(false);setWindowOpen(false);setWindowReview(null);setWindowStart('');setWindowEnd(''); }} style={[styles.clear, blueHourReview && review.lightLink]}>
        <Text style={[styles.optionText, blueHourReview && review.actionText]}>{dayOpen ? 'Hide day preview' : 'Plan the rest of today'}</Text>
      </Pressable>}
      {result?.kind!=='study'&&dayOpen&&ready&&dayPlanner&&<>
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
