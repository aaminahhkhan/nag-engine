import * as Crypto from 'expo-crypto';
import {useReviewedPromise} from '../lib/useReviewedPromise';
import {supabase} from '../lib/supabase';
import {prepareReviewedPromise,eligiblePromiseOneOff,promiseArchiveFilter,parsePromiseArchivePage,PROMISE_ARCHIVE_PAGE,type PromiseArchiveCursor,dailyPromiseHistory,promiseRuleLabel,parsePromiseCapacity,taskPromiseRule,weeklyStartDay,weeklyEligibleDays,selectedPrayerPromiseRule,streakPromiseRule,STREAK_PROMISE_TARGETS,PRAYER_ORDER,PRAYER_LABELS,routineDaysLabel,formatProjectDate,profileDayKey,type EditableTask,type HomeTaskItem,type SelectedPromiseTask,type SavedTaskRow,type PrayerName,type PrayerPromiseRule,type ReviewedPromiseRequest,type ReviewedPromiseReceipt,type ReviewedPromiseType} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import { useEffect,useRef,useState,type ComponentRef,type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewProps,
} from 'react-native';
import {
  formatVowCheckinFeedback, PROMISE_CHECK_TYPE_LABELS,
  type PromiseCheckType,
  type PromiseItem,
  type VowCheckinRpcResult,
  type VowCheckinUiFeedback,
} from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import XCompanion from './XCompanion';
import PromiseHistoryPanel from './PromiseHistoryPanel';
import HistoricalOneOffPromisePanel from './HistoricalOneOffPromisePanel';
import HistoricalRepeatingPromisePanel from './HistoricalRepeatingPromisePanel';
import WeeklyPromiseProgress from './WeeklyPromiseProgress';
import StreakPromiseProgress from './StreakPromiseProgress';
import ProofPromisePanel,{ProofPromiseReceipt} from './ProofPromisePanel';
import PromiseLaterTaskPicker from './PromiseLaterTaskPicker';

type PromisesScreenProps = {
  ownerId:string; today:string;zone:string;initialChatDraft?:string;backLabel?:string;onChatDraftConsumed?:()=>void;onReloadPromises?:()=>void;onAgendaHistory?:(date:string)=>void;
  routines?:EditableTask[]; taskOccurrences?:HomeTaskItem[]; prayersEnabled?:boolean;
  userState: UserStateData | null;
  promises: PromiseItem[];
  archiveBefore?:PromiseArchiveCursor|null;
  promiseListReady?:boolean;
  tasksDoneToday: number;
  tasksTotalToday: number;
  prayersDoneToday: number; prayerSummary?:string; taskSummary?:string;
  loading: boolean;
  busy: boolean;
  error: string | null;
  bubbles: BubbleMessage[];
  onClearError: () => void;
  onBackHome: () => void;
  onCreatePromise: (request:ReviewedPromiseRequest)=>Promise<ReviewedPromiseReceipt|null>;
  onEditingChange?: (editing:boolean)=>void;
  onOpenSelectedUsage?:()=>void;
  onOpenProofShelf?:()=>void;
  onVowCheckin: (
    promiseId: string,
    kept: boolean
  ) => Promise<{ data: VowCheckinRpcResult | null; error: string | null }>;
  onEndPromise: (promiseId: string) => void;
  onPokeX?: () => void;
  onDismissBubbles: () => void;
};

type PromiseView='active'|'new'|'past';
const PROMISE_VIEWS:readonly {id:PromiseView;label:string}[]=[{id:'active',label:'Active promises'},{id:'new',label:'New promise'},{id:'past',label:'Past promises'}];
const savedPromiseDate=(value:string|null,zone:string)=>{if(!value)return null;const day=profileDayKey(new Date(value),zone);return day?formatProjectDate(day):null;};
const promiseTone=(kind:PromiseCheckType)=>kind==='task_linked'?semantic.plan:kind==='prayer_linked'?semantic.prayer:kind==='vow'?semantic.care:kind==='streak'?semantic.pending:kind==='time_based'?semantic.deadline:semantic.muted;
const CHECK_TYPES: Array<{ value: ReviewedPromiseType; label: string }> = [
  { value: 'task_linked', label: 'Tasks' },
  { value: 'prayer_linked', label: 'Prayer' },
  { value: 'vow', label: 'Vow' },
  { value:'proof',label:'Photo proof' },
  { value:'streak',label:'Streak goal' },
];

export default function PromisesScreen({
  ownerId,today,zone,initialChatDraft,backLabel='Home',onChatDraftConsumed,onReloadPromises,onAgendaHistory,userState,routines=[],taskOccurrences=[],prayersEnabled=true,
  promises,archiveBefore,promiseListReady=true,
  tasksDoneToday,
  tasksTotalToday,
  prayersDoneToday,prayerSummary,taskSummary,
  loading,
  busy,
  error,
  bubbles,
  onClearError,
  onBackHome,
  onCreatePromise,
  onEditingChange,
  onOpenSelectedUsage,onOpenProofShelf,
  onVowCheckin,
  onEndPromise,
  onPokeX,
  onDismissBubbles,
}: PromisesScreenProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const [section,setSection]=useState<PromiseView>(initialChatDraft?'new':'active');
  const userSelected=useRef(false),initialViewReady=useRef(false),restoredReview=useRef(false);
  const tabs=useRef<Partial<Record<PromiseView,ComponentRef<typeof Pressable>|null>>>({});
  const [leaveReview,setLeaveReview]=useState<string|null>(null),leaveAction=useRef<(()=>void)|null>(null);
  const [text, setText] = useState(initialChatDraft??'');
  const [cameFromChat]=useState(!!initialChatDraft),pendingChatSeed=useRef(initialChatDraft??null);
  useEffect(()=>{if(initialChatDraft)onChatDraftConsumed?.();},[initialChatDraft,onChatDraftConsumed]);
  const [checkType, setCheckType] = useState<ReviewedPromiseType>(initialChatDraft?'vow':'task_linked');
  const [taskGoal,setTaskGoal]=useState<'all'|'count'|'selected'|'deadline'|'weekly'>('all'),[taskCount,setTaskCount]=useState('2'),[inputError,setInputError]=useState('');
  const [deadlineClock,setDeadlineClock]=useState('');
  const [streakTarget,setStreakTarget]=useState<number>(3);
  const [weeklyStart,setWeeklyStart]=useState<'today'|'next_week'>('today'),[weeklyCount,setWeeklyCount]=useState('3');
  const [prayerGoal,setPrayerGoal]=useState<'all'|'selected'>('all'),[chosenPrayer,setChosenPrayer]=useState<PrayerName|null>(null),[prayerTiming,setPrayerTiming]=useState<PrayerPromiseRule['timing']>('marked');
  const [selectedTask,setSelectedTask]=useState(''),[taskSearch,setTaskSearch]=useState(''),[taskPage,setTaskPage]=useState(0);
  const [laterPicker,setLaterPicker]=useState(false),[laterChoice,setLaterChoice]=useState<{owner:string;day:string;zone:string;row:SavedTaskRow;description:string}|null>(null);
  const [reviewedTargetDetail,setReviewedTargetDetail]=useState<{requestId:string;detail:string}|null>(null);
  const choices=[...routines.filter(t=>t.kind==='routine').map(t=>({task_id:t.task_id,task_title:t.title,task_kind:'routine' as const,detail:'Routine · '+(t.routineDays?.length?routineDaysLabel(t.routineDays):'Saved repeat days'),days:t.routineDays??[]})),
    ...taskOccurrences.filter(t=>t.kind==='one_off'&&t.status==='pending'&&t.occurrence_date>=today).map(t=>({task_id:t.task_id,task_title:t.title,task_kind:'one_off' as const,detail:formatProjectDate(t.occurrence_date)+(t.schedule_time?' · '+t.schedule_time.slice(0,5):'')}))];
  const seenChoices=new Set<string>(),uniqueChoices=choices.filter(t=>{if(seenChoices.has(t.task_id))return false;seenChoices.add(t.task_id);return true;});
  const choiceGroups=new Map<string,string[]>();for(const item of uniqueChoices){const key=JSON.stringify([item.task_title,item.detail]),group=choiceGroups.get(key)??[];group.push(item.task_id);choiceGroups.set(key,group);}
  const suffixFor=(item:typeof uniqueChoices[number])=>{const same=choiceGroups.get(JSON.stringify([item.task_title,item.detail]))??[];return same.length>1?' · '+(same.indexOf(item.task_id)+1)+' of '+same.length:'';};
  const pickedChoice=uniqueChoices.find(t=>t.task_id===selectedTask);
  const far=taskGoal!=='weekly'&&laterChoice?.owner===ownerId&&laterChoice.day===today&&laterChoice.zone===zone&&eligiblePromiseOneOff(laterChoice.row,today)?laterChoice:null;
  const pickedTask:SelectedPromiseTask|undefined=far?{task_id:far.row.task_id,task_title:far.row.title,task_kind:'one_off'}:pickedChoice;
  const pickedDetail=far?far.description:pickedChoice?pickedChoice.detail+suffixFor(pickedChoice):'';
  const weeklyDays=pickedChoice&&'days'in pickedChoice?pickedChoice.days:[];
  const weekStarts=weeklyStartDay(today,weeklyStart);
  const weeklyAvailable=weekStarts?weeklyEligibleDays(weeklyDays,weekStarts):0;
  const matchingChoices=uniqueChoices.filter(t=>(taskGoal!=='weekly'||(t.task_kind==='routine'&&'days'in t&&t.days.length>0))&&t.task_title.toLowerCase().includes(taskSearch.trim().toLowerCase()));
  const taskPages=Math.max(1,Math.ceil(matchingChoices.length/6)),taskPageIndex=Math.min(taskPage,taskPages-1),shownChoices=matchingChoices.slice(taskPageIndex*6,(taskPageIndex+1)*6);
  const draft=useReviewedPromise(ownerId,onCreatePromise);
  const [capacity,setCapacity]=useState<ReturnType<typeof parsePromiseCapacity>>(null);
  const [vowFeedback, setVowFeedback] = useState<Record<string, VowCheckinUiFeedback>>({});
  const currentDay=useRef(today);currentDay.current=today;
  const [ending,setEnding]=useState<{id:string;text:string}|null>(null);
  const [inputFocused,setInputFocused]=useState(false),[correctionReview,setCorrectionReview]=useState<string|null>(null);
  const [proofFocusId,setProofFocusId]=useState<string|null>(null);
  const lockedReview=proofFocusId??correctionReview;
  useEffect(()=>{setProofFocusId(null);proofReturnY.current=null;},[ownerId]);
  const [historicalReview,setHistoricalReview]=useState<string|null>(null),[historyRevision,setHistoryRevision]=useState<Record<string,number>>({});
  const creating=draft.busy;
  const quiet= inputFocused||laterPicker||!!ending||!!lockedReview||!!historicalReview||!!draft.review||!!leaveReview;
  useEffect(()=>{onEditingChange?.(quiet);return()=>onEditingChange?.(false);},[quiet]);
  useEffect(()=>{setVowFeedback({});setEnding(null);setCorrectionReview(null);setHistoricalReview(null);setHistoryRevision({});setInputFocused(false);setSelectedTask('');setTaskSearch('');setTaskPage(0);setLaterChoice(null);setLaterPicker(false);setReviewedTargetDetail(null);},[ownerId,today,zone]);
  useEffect(()=>{if(ending&&!promises.some(p=>p.id===ending.id&&p.status==='active'&&p.text===ending.text)){setEnding(null);}},[promises,ending]);

  async function handleVowCheckin(promiseId: string, kept: boolean) {
    const reviewedDay=today;
    const res = await onVowCheckin(promiseId, kept);
    if(currentDay.current!==reviewedDay)return;
    const feedback = formatVowCheckinFeedback(res.data, res.error);
    setVowFeedback((prev) => ({ ...prev, [promiseId]: feedback }));
  }

  const activePromises = promises.filter((p) => p.status === 'active');
  const focusedProof=activePromises.find(p=>p.id===proofFocusId&&p.check_type==='proof');
  const activeScroll=useRef<ComponentRef<typeof ScrollView>>(null),activeScrollY=useRef(0),proofReturnY=useRef<number|null>(null);
  useEffect(()=>{
    if(section!=='active')return;
    if(focusedProof){const frame=requestAnimationFrame(()=>activeScroll.current?.scrollTo({y:0,animated:false}));return()=>cancelAnimationFrame(frame);}
    if(proofReturnY.current!==null){const target=proofReturnY.current;proofReturnY.current=null;const frame=requestAnimationFrame(()=>activeScroll.current?.scrollTo({y:target,animated:false}));return()=>cancelAnimationFrame(frame);}
  },[focusedProof?.id,section]);
  const recentPast=promises.filter(p=>p.status!=='active');
  const archiveScope=JSON.stringify([ownerId,today,zone,archiveBefore?.createdAt??null,archiveBefore?.id??null]);
  const scopeRef=useRef(archiveScope);scopeRef.current=archiveScope;
  const [archive,setArchive]=useState<{scope:string;rows:PromiseItem[];next:PromiseArchiveCursor|null;start:number;error:string;busy:boolean}>({scope:archiveScope,rows:[],next:archiveBefore??null,start:0,error:'',busy:false});
  const archiveLock=useRef<symbol|null>(null);
  useEffect(()=>{archiveLock.current=null;setArchive({scope:archiveScope,rows:[],next:archiveBefore??null,start:0,error:'',busy:false});return()=>{archiveLock.current=null;};},[archiveScope]);
  const scoped=archive.scope===archiveScope;
  const archivedRows=scoped?archive.rows.filter(row=>!promises.some(p=>p.id===row.id)):[];
  const pastPromises=[...recentPast,...archivedRows];
  const archiveNext=scoped?archive.next:archiveBefore??null;
  const start=scoped?Math.min(archive.start,Math.max(0,Math.floor((pastPromises.length-1)/10)*10)):0;
  const shownPast=pastPromises.slice(start,start+10);
  const hasOlder=start+10<pastPromises.length||!!archiveNext;
  const pastScroll=useRef<ComponentRef<typeof ScrollView>>(null),newScroll=useRef<ComponentRef<typeof ScrollView>>(null),newScrollY=useRef(0),returnPickerY=useRef<number|null>(null);
  useEffect(()=>{
   if(section!=='new'){returnPickerY.current=null;return;}
   if(laterPicker){const frame=requestAnimationFrame(()=>newScroll.current?.scrollTo({y:0,animated:false}));return()=>cancelAnimationFrame(frame);}
   if(returnPickerY.current!==null){const previous=returnPickerY.current;returnPickerY.current=null;const frame=requestAnimationFrame(()=>newScroll.current?.scrollTo({y:previous,animated:false}));return()=>cancelAnimationFrame(frame);}
  },[laterPicker,section]);
  const archiveBlocked=!!(archive.busy||busy||loading||error||lockedReview||historicalReview||ending||draft.review);
  const goArchiveStart=(next:number)=>{setArchive(prev=>({...prev,start:next,error:''}));pastScroll.current?.scrollTo({y:0,animated:false});};
  const revealOlder=async()=>{
    if(archiveLock.current||!scoped||loading||error||lockedReview||historicalReview||ending||draft.review)return;
    if(start+10<pastPromises.length){goArchiveStart(start+10);return;}
    if(!supabase||!archiveNext)return;
    const filter=promiseArchiveFilter(archiveNext);
    if(!filter){setArchive(prev=>({...prev,error:'Could not verify the saved archive boundary. Refresh and try again.'}));return;}
    const token=Symbol();archiveLock.current=token;setArchive(prev=>({...prev,busy:true,error:''}));
    const current=()=>scopeRef.current===archiveScope&&archiveLock.current===token;
    try{
      const before=await supabase.auth.getSession();
      if(!current())return;
      if(before.error||before.data.session?.user.id!==ownerId)throw Error('owner');
      const res=await supabase.from('promises').select('id, user_id, text, check_type, weight, status, starts_at, ends_at, created_at, params')
        .eq('user_id',ownerId).in('status',['kept','broken','ended']).or(filter)
        .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(PROMISE_ARCHIVE_PAGE+1);
      const after=await supabase.auth.getSession();
      if(!current())return;
      const page=!res.error&&!after.error&&after.data.session?.user.id===ownerId?parsePromiseArchivePage(res.data,ownerId,archiveNext):null;
      if(!page||page.rows.some(row=>pastPromises.some(saved=>saved.id===row.id)||promises.some(saved=>saved.id===row.id)))throw Error('archive');
      setArchive(prev=>({...prev,rows:[...prev.rows,...page.rows],next:page.next,start:shownPast.length===10&&page.rows.length?start+10:start,busy:false,error:''}));pastScroll.current?.scrollTo({y:0,animated:false});
    }catch{if(current())setArchive(prev=>({...prev,busy:false,error:'Could not verify older saved promises. Nothing changed. Try again.'}));}
    finally{if(archiveLock.current===token)archiveLock.current=null;}
  };
  const pendingVows=activePromises.filter(p=>p.check_type==='vow'&&p.today_result===null&&!vowFeedback[p.id]?.checkedInToday).length;
  useEffect(()=>{
    if(loading||!promiseListReady||initialViewReady.current)return;
    initialViewReady.current=true;
    // The first promise entry should open creation, not an empty list.
    if(!promises.length&&!userSelected.current)setSection('new');
  },[loading,promiseListReady,promises.length]);
  useEffect(()=>{
    if(!draft.ready||restoredReview.current)return;
    restoredReview.current=true;if(draft.review)setSection('new');
  },[draft.ready,draft.review]);
  const selectSection=(next:PromiseView)=>{userSelected.current=true;setInputFocused(false);if(next!=='new')setLaterPicker(false);if(Platform.OS!=='web')Keyboard.dismiss();setSection(next);};
  type TabKeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
  const tabKeys=(event:TabKeyEvent)=>{if(!('key' in event)||creating||leaveReview)return;const at=PROMISE_VIEWS.findIndex(v=>v.id===section),key=event.key;const next=key==='ArrowRight'?(at+1)%PROMISE_VIEWS.length:key==='ArrowLeft'?(at+PROMISE_VIEWS.length-1)%PROMISE_VIEWS.length:key==='Home'?0:key==='End'?PROMISE_VIEWS.length-1:-1;if(next<0)return;event.preventDefault();event.stopPropagation();const id=PROMISE_VIEWS[next].id;selectSection(id);requestAnimationFrame(()=>{(tabs.current[id] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});};
  const requestLeave=(action:()=>void,label:string)=>{
    if(creating)return;
    // No reviewed/sent recovery copy is erased here; the existing recovery
    // hook owns that data. Protect only the unsaved form or unsent review.
    if((!draft.frozen&&(!!draft.review||!!text.trim()))||(!!pendingChatSeed.current&&!!text.trim())){leaveAction.current=action;setLeaveReview(label);setInputFocused(false);if(Platform.OS!=='web')Keyboard.dismiss();return;}
    action();
  };
  const keepEditing=()=>{leaveAction.current=null;setLeaveReview(null);selectSection('new');};
  const discardAndLeave=()=>{const action=leaveAction.current;leaveAction.current=null;setLeaveReview(null);if(action)action();};
  const safeAgendaHistory=onAgendaHistory?(date:string)=>requestLeave(()=>onAgendaHistory(date),'open the saved Agenda date'):undefined;
  const safeOpenProofShelf=onOpenProofShelf?()=>requestLeave(onOpenProofShelf,'open personal achievements'):undefined;
  const reviewSection:PromiseView|null=draft.review?'new':ending||historicalReview?'active':lockedReview?(activePromises.some(p=>p.id===lockedReview)?'active':'past'):null;


  useEffect(()=>{
    let live=true;setCapacity(null);
    if(!supabase||loading)return;
    void (async()=>{try{
      const before=await supabase!.auth.getSession();if(!live||before.error||before.data.session?.user.id!==ownerId)return;
      const {data,error}=await supabase!.rpc('get_lifequest_promise_capacity',{expected_owner:ownerId});
      const after=await supabase!.auth.getSession();if(live&&!error&&!after.error&&after.data.session?.user.id===ownerId)setCapacity(parsePromiseCapacity(data,ownerId));
    }catch{}})();
    return()=>{live=false};
  },[ownerId,loading,activePromises.length,userState?.title_level_reached]);
  function handleSubmit(){
    if(!promiseListReady||!text.trim()||busy||ending||lockedReview||historicalReview||draft.review||!draft.ready||laterPicker)return;
    if(checkType==='prayer_linked'&&prayerGoal==='selected'&&(!chosenPrayer||!prayersEnabled)){setInputError(!prayersEnabled?'Enable prayer tracking in Settings before choosing this check.':'Choose the prayer you want to check.');return;}
    const prayerRule:PrayerPromiseRule|undefined=checkType==='prayer_linked'&&prayerGoal==='selected'&&chosenPrayer?{prayer_goal:'selected',prayer:chosenPrayer,timing:prayerTiming}:undefined;
    const result=prepareReviewedPromise(ownerId,zone,today,Crypto.randomUUID(),text,checkType,taskGoal,taskGoal==='weekly'?weeklyCount:taskCount,loading||error?undefined:pickedTask,prayerRule,deadlineClock,taskGoal==='weekly'?{days:weeklyDays,start:weeklyStart}:undefined,streakTarget);
    if('error'in result){setInputError(result.error);return;}
    setInputError('');pendingChatSeed.current=null;setReviewedTargetDetail(checkType==='task_linked'&&pickedTask&&['selected','deadline','weekly'].includes(taskGoal)?{requestId:result.request.requestId,detail:pickedDetail}:null);draft.start(result.request);setInputFocused(false);
  }
  async function confirmPromise(){
    const result=await draft.confirm();
    if(result==='saved'){const next=pendingChatSeed.current;setText(next??'');if(next)setCheckType('vow');pendingChatSeed.current=null;setInputFocused(false);setSelectedTask('');setTaskSearch('');setTaskPage(0);setLaterChoice(null);setLaterPicker(false);setReviewedTargetDetail(null);setSection(next?'new':'active');}
  }
  const formLocked=!promiseListReady||busy||creating||!!lockedReview||!!historicalReview||!!ending||!!draft.review;

  const panel=(id:PromiseView,children:ReactNode)=><ScrollView key={id} ref={id==='past'?pastScroll:id==='new'?newScroll:activeScroll} onScroll={id==='new'?e=>{newScrollY.current=e.nativeEvent.contentOffset.y;}:id==='active'?e=>{activeScrollY.current=e.nativeEvent.contentOffset.y;}:undefined} scrollEventThrottle={32} testID={section===id&&!leaveReview?'promises-scroll':'promises-'+id+'-scroll'} style={[styles.historyScroll,styles.panel, (section!==id||!!leaveReview)&&styles.hiddenPanel]} contentContainerStyle={styles.listContent}
    pointerEvents={section===id&&!leaveReview?'auto':'none'} accessibilityElementsHidden={section!==id||!!leaveReview} importantForAccessibility={section!==id||leaveReview?'no-hide-descendants':'auto'} aria-hidden={section!==id||!!leaveReview}
    keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>;
  return (
    <View style={styles.root}>
      <BlueHourHeader title="Promises" back={{label:backLabel,onPress:()=>requestLeave(onBackHome,backLabel==='Chat'?'return to chat':'return Home'),disabled:creating}}
        aside={<Text style={styles.trustPill}>Trust {userState?.trust ?? '—'}</Text>} />
      <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Promise views" {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
        {PROMISE_VIEWS.map(item=><Pressable key={item.id} ref={node=>{tabs.current[item.id]=node;}} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{selected:section===item.id,disabled:creating||!!leaveReview}} aria-selected={section===item.id}
          disabled={creating||!!leaveReview} {...(Platform.OS==='web'?{tabIndex:section===item.id?0:-1}:{})} onPress={()=>selectSection(item.id)} style={({pressed})=>[styles.tab,section===item.id&&buttonArt.selected,pressed&&buttonArt.pressed]}>
          <Text style={section===item.id?styles.selectedTabText:styles.tabText}>{item.id==='active'?(promiseListReady?'Active · '+activePromises.length:'Active'):item.id==='past'?(promiseListReady&&!archiveNext?'Past · '+pastPromises.length:'Past'):'New promise'}</Text>
        </Pressable>)}
      </View>
        {section!=='past'&&!(section==='active'&&focusedProof)&&<View style={styles.capacityStrip} testID="promise-capacity"><Text style={styles.capacityTitle}>{capacity?capacity.activeCount+' / '+capacity.maxActive+' active promises':'Promise slots not loaded'}</Text><Text style={styles.capacityNote}>{capacity?(capacity.nextLevel?'Next slot: level '+capacity.nextLevel+'. No need to fill every slot.':'All current slots unlocked. No need to fill them.'):'Saved capacity will appear here.'}</Text></View>}
      {!!error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={onClearError}>
            <Text style={styles.errorDismiss}>✕</Text>
          </Pressable>
        </View>
      )}

      {!leaveReview&&reviewSection&&reviewSection!==section&&<View style={styles.pendingReview}><Text style={styles.pendingReviewText}>You have an open promise review. Nothing was discarded.</Text><Pressable accessibilityRole="button" accessibilityLabel="Return to promise review" style={styles.pendingReviewAction} onPress={()=>selectSection(reviewSection)}><Text style={styles.pendingReviewText}>Return to review</Text></Pressable></View>}
      {!leaveReview&&!reviewSection&&section!=='new'&&!!text.trim()&&<View style={styles.pendingReview}><Text style={styles.pendingReviewText}>Your unsent promise is still here.</Text><Pressable accessibilityRole="button" accessibilityLabel="Return to promise draft" style={styles.pendingReviewAction} onPress={()=>selectSection('new')}><Text style={styles.pendingReviewText}>Continue draft</Text></Pressable></View>}
      {!leaveReview&&section!=='new'&&!!draft.notice&&<Text accessibilityLiveRegion="polite" style={styles.globalNotice}>{draft.notice}</Text>}
      <View style={styles.stage}>
        {panel('active',<>
      {!focusedProof&&<View style={styles.summaryRow}>
        <View style={styles.summaryHead}><QuestArtBadge id="promises" tone={semantic.care} inset compact/><View style={styles.summaryInfo}>
          <Text accessibilityRole="header" style={styles.summaryTitle}>Today’s promises</Text>
          <Text style={styles.summaryText}>Today: {taskSummary??tasksDoneToday+'/'+tasksTotalToday+' tasks'} · {prayerSummary??prayersDoneToday+'/5 prayers'}</Text>
        </View></View>
        {!loading&&pendingVows>0&&<Text style={styles.summaryNote}>{pendingVows} personal {pendingVows===1?'check-in':'check-ins'} to record today. Be honest, not perfect.</Text>}
        {!loading&&promiseListReady&&activePromises.length===0&&<Text style={styles.summaryNote}>Make a promise you actually want to keep.</Text>}

      </View>}

          {loading?<ActivityIndicator color={theme.colors.primary}/>:!promiseListReady?<View style={styles.promiseCard}><Text style={styles.meta}>Saved promises could not be verified.</Text><Pressable accessibilityRole="button" onPress={()=>onReloadPromises?.()} style={styles.typeBtn}><Text style={styles.typeText}>Retry saved promises</Text></Pressable></View>:<>
            {!focusedProof&&<Text accessibilityRole="header" style={styles.sectionTitle}>Active ({activePromises.length})</Text>}
            {activePromises.length === 0 ? (
              <Text style={styles.emptyText}>No active promises yet.</Text>
            ) : (
              (focusedProof?[focusedProof]:activePromises).map((p) => {
                const feedback = vowFeedback[p.id];
                const taskRule=taskPromiseRule(p.params);
                const isVow = p.check_type === 'vow';
                const checkedToday=!!p.today_result||feedback?.checkedInToday===true;
                return (
                  <View key={p.id} style={[styles.promiseCard,styles.typedCard,{borderLeftColor:promiseTone(p.check_type).ink}]} testID={'active-promise-'+p.id}>
                    <View style={styles.promiseRowInner}>
                      <View style={styles.promiseInfo}>
                        <Text style={styles.promiseText}>{p.text}</Text>
                        <Text style={[styles.typeBadge,{color:promiseTone(p.check_type).ink,backgroundColor:promiseTone(p.check_type).surface}]}>
                          {PROMISE_CHECK_TYPE_LABELS[p.check_type]??p.check_type} · Weight {p.weight}
                        </Text>
                        {!!promiseRuleLabel(p.check_type,p.params)&&<Text style={styles.meta}>{promiseRuleLabel(p.check_type,p.params)}</Text>}
                        {p.check_type==='task_linked'&&taskRule.task_goal==='weekly'&&<Text style={styles.meta}>Starts {formatProjectDate(taskRule.start_day)} · {routineDaysLabel(taskRule.week_days)} · {taskRule.week_zone}</Text>}
                        {p.check_type==='task_linked'&&taskRule.task_goal==='deadline'&&taskRule.deadline_zone!==zone&&<Text style={styles.meta}>Paused after a profile time-zone change. End and review a new clock when ready.</Text>}
                      </View>
                      {!focusedProof&&<Pressable
                        accessibilityRole="button"
                        disabled={busy||!!lockedReview||!!historicalReview||!!draft.review}
                        accessibilityLabel={'Review end promise: '+p.text}
                        onPress={() => {setEnding({id:p.id,text:p.text});}}
                        style={({pressed})=>[styles.endReviewLink,(busy||!!lockedReview||!!historicalReview||!!draft.review)&&styles.disabled,pressed&&styles.secondaryPressed]}
                      >
                        <Text style={styles.endReviewText}>End</Text>
                      </Pressable>}
                    </View>
                    {p.check_type==='task_linked'&&taskRule.task_goal==='weekly'&&<WeeklyPromiseProgress owner={ownerId} id={p.id} day={today} zone={zone} rule={taskRule} refreshKey={String(tasksDoneToday)+'/'+String(tasksTotalToday)+'/'+String(loading)}/>}
                    {ending?.id===p.id&&<View style={styles.reviewBox}>
                      <Text style={styles.meta}>End this promise? Future checks stop; past results and trust changes stay recorded.</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel="Confirm end promise" disabled={busy} onPress={()=>onEndPromise(p.id)} style={styles.endBtn}><Text style={styles.endBtnText}>Confirm end</Text></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel="Keep promise active" disabled={busy} onPress={()=>{setEnding(null);}} style={styles.typeBtn}><Text style={styles.typeText}>Keep active</Text></Pressable>
                    </View>}
                    {!!p.today_result&&<Text style={[styles.resultBadge,p.today_result==='kept'?styles.keptResult:styles.brokenResult]}>{p.today_corrected?'Corrected':'Saved'} result today: {p.today_result==='kept'?'Kept':'Broken'}</Text>}
                    {p.today_result===undefined&&<Text style={[styles.resultBadge,styles.pendingResult]}>Today's result couldn't be checked.</Text>}
                    {isVow && (
                      <View style={styles.vowCheckin}>
                      {!checkedToday&&p.today_result!==undefined&&<Text style={styles.vowPrompt}>How did today go?</Text>}
                      <View style={styles.vowActionsRow}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || checkedToday || p.today_result===undefined||!!lockedReview||!!historicalReview||!!ending||!!draft.review}
                          onPress={() => void handleVowCheckin(p.id, true)}
                          style={[
                            styles.vowKeptBtn,
                            (busy || checkedToday || p.today_result===undefined || !!lockedReview || !!historicalReview || !!ending || !!draft.review) && styles.disabled,
                          ]}
                        >
                          <Text style={styles.vowKeptText}>Kept today</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || checkedToday || p.today_result===undefined||!!lockedReview||!!historicalReview||!!ending||!!draft.review}
                          onPress={() => void handleVowCheckin(p.id, false)}
                          style={[
                            styles.vowBrokeBtn,
                            (busy || checkedToday || p.today_result===undefined || !!lockedReview || !!historicalReview || !!ending || !!draft.review) && styles.disabled,
                          ]}
                        >
                          <Text style={styles.vowBrokeText}>Broke it</Text>
                        </Pressable>
                      </View>
                      </View>
                    )}
                    {p.check_type==='streak'&&streakPromiseRule(p.params)&&<StreakPromiseProgress owner={ownerId} id={p.id} day={today} zone={zone} rule={streakPromiseRule(p.params)!} refreshKey={String(userState?.streak_current)+'/'+String(loading)}/>}
                    {p.check_type==='proof'&&<ProofPromisePanel owner={ownerId} promiseId={p.id} startsAt={p.starts_at} day={today} zone={zone} disabled={busy||!!ending||!!draft.review||!!historicalReview||!!(lockedReview&&lockedReview!==p.id)} onReviewChange={active=>{if(active)proofReturnY.current=activeScrollY.current;setProofFocusId(before=>active?p.id:before===p.id?null:before);}} onOpenShelf={safeOpenProofShelf} onSaved={onReloadPromises}/>}
                    {p.check_type==='task_linked'&&(taskRule.task_goal==='selected'||taskRule.task_goal==='deadline')&&taskRule.task_kind==='one_off'&&<HistoricalOneOffPromisePanel owner={ownerId} promiseId={p.id} day={today} zone={zone} disabled={busy||!!ending||!!draft.review||!!lockedReview||!!(historicalReview&&historicalReview!==p.id)} onReviewChange={active=>setHistoricalReview(before=>active?p.id:before===p.id?null:before)} onSaved={onReloadPromises}/>}
                    {(p.check_type==='prayer_linked'||p.check_type==='task_linked'&&!(('task_kind' in taskRule)&&taskRule.task_kind==='one_off'))&&<HistoricalRepeatingPromisePanel prayer={p.check_type==='prayer_linked'} owner={ownerId} promiseId={p.id} day={today} zone={zone} disabled={busy||!!ending||!!draft.review||!!lockedReview||!!(historicalReview&&historicalReview!==p.id)} onReviewChange={active=>setHistoricalReview(before=>active?p.id:before===p.id?null:before)} onSaved={()=>{setHistoryRevision(prev=>({...prev,[p.id]:(prev[p.id]??0)+1}));onReloadPromises?.();}}/>}
                    {!focusedProof&&<PromiseHistoryPanel secondaryTrigger refreshVersion={historyRevision[p.id]??0} owner={ownerId} promiseId={p.id} title={p.text} day={today} zone={zone} recentEvidence={['task_linked','prayer_linked','vow'].includes(p.check_type)} weekly={p.check_type==='task_linked'&&taskRule.task_goal==='weekly'} dailyStart={dailyPromiseHistory(p.check_type,p.params)?p.starts_at:undefined} canCorrect={isVow&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} canCorrectPastVow={p.check_type==='vow'&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} taskEvidence={p.check_type==='task_linked'} canReviewTask={p.check_type==='task_linked'&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} onAgendaHistory={safeAgendaHistory} prayerEvidence={p.check_type==='prayer_linked'} canReviewPrayer={p.check_type==='prayer_linked'&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} onReviewChange={active=>setCorrectionReview(before=>active?p.id:before===p.id?null:before)} onCorrected={onReloadPromises}/>}
                    {!!feedback && !p.today_corrected && (
                      <Text
                        style={[
                          styles.vowFeedbackText,
                          feedback.tone === 'success' && styles.vowFeedbackSuccess,
                          feedback.tone === 'error' && styles.vowFeedbackError,
                        ]}
                      >
                        {feedback.message}
                      </Text>
                    )}
                  </View>
                );
              })
            )}


          </>}
          {!loading&&promiseListReady&&!activePromises.length&&<Pressable accessibilityRole="button" accessibilityLabel="Make a new promise" style={styles.submitBtn} onPress={()=>selectSection('new')}><Text style={styles.submitText}>Make a promise</Text></Pressable>}
        </>)}
        {panel('new',laterPicker?<PromiseLaterTaskPicker owner={ownerId} today={today} zone={zone} ready={!formLocked&&!loading&&!error} initialTerm={taskSearch} onClose={()=>setLaterPicker(false)} onChoose={(row,description)=>{if(formLocked||!eligiblePromiseOneOff(row,today)||profileDayKey(new Date(),zone)!==today)return;setLaterChoice({owner:ownerId,day:today,zone,row,description});setSelectedTask('');setLaterPicker(false);setInputError('');}}/>:<>
      <View style={styles.formCard}>
        {!draft.review&&<Text accessibilityRole="header" style={styles.cardTitle}>Make a Promise</Text>}
        {!draft.review&&<><Text style={styles.meta}>{cameFromChat?'Review the words from chat and choose how X checks them. Nothing is saved yet.':'Choose how X checks it.'}</Text>
        <TextInput
          accessibilityLabel="Promise text"
          onChangeText={setText}
          onFocus={()=>setInputFocused(true)} onBlur={()=>setInputFocused(false)} editable={!formLocked}
          placeholder="e.g. Finish two tasks"
          placeholderTextColor={blue.secondary}
          style={styles.input}
          value={text}
        />
        <View style={styles.goalChoices}>
          {CHECK_TYPES.map((opt) => (
            <Pressable
              key={opt.value}
              accessibilityRole="radio" accessibilityLabel={opt.label} accessibilityState={{checked:checkType===opt.value}} aria-checked={checkType===opt.value}
              disabled={formLocked}
              onPress={() => {setCheckType(opt.value);setInputError('');setLaterPicker(false);}}
              style={[styles.typeBtn,styles.goalChoice,styles.typedChoice,{backgroundColor:promiseTone(opt.value).surface,borderColor:checkType===opt.value?promiseTone(opt.value).ink:promiseTone(opt.value).border,borderBottomColor:checkType===opt.value?promiseTone(opt.value).ink:promiseTone(opt.value).border},(busy||creating||!!lockedReview||!!historicalReview||!!ending)&&styles.disabled]}
            >
              <Text style={[styles.typeText,{color:promiseTone(opt.value).ink,fontWeight:checkType===opt.value?'800':'700'}]}>
                {checkType===opt.value?'✓ ':''}{opt.label}
              </Text>
            </Pressable>
          ))}
        </View></>}
        {(draft.review?.checkType??checkType)==='task_linked'&&!draft.review&&<View style={styles.reviewBox}>
          <Text style={styles.meta}>What should X check each day?</Text>
          <View style={styles.goalChoices}>
            {([{id:'all',label:'All saved tasks'},{id:'count',label:'At least a number'},{id:'selected',label:'One saved task'},{id:'deadline',label:'Finish by a time'},{id:'weekly',label:'Times each week'}] as const).map(rule=><Pressable key={rule.id} accessibilityRole="radio" accessibilityLabel={rule.label} accessibilityState={{checked:taskGoal===rule.id}} aria-checked={taskGoal===rule.id} disabled={formLocked}
              onPress={()=>{setTaskGoal(rule.id);setSelectedTask('');setTaskSearch('');setTaskPage(0);setLaterChoice(null);setLaterPicker(false);setInputError('');}} style={[styles.typeBtn,styles.goalChoice,styles.ruleOption,taskGoal===rule.id&&styles.typeBtnActive]}><Text style={[styles.ruleText,taskGoal===rule.id&&styles.typeTextActive]}>{taskGoal===rule.id?'✓ ':''}{rule.label}</Text></Pressable>)}
          </View>
          {(taskGoal==='selected'||taskGoal==='deadline'||taskGoal==='weekly')&&<View style={styles.reviewBox}>
            <Text style={styles.meta}>{taskGoal==='weekly'?'Choose an active routine with saved repeat days. X checks that routine, not another task with the same name.':'Pick the actual task or routine from Agenda. The promise follows that task if its date changes, not another task with the same name.'}</Text>
            {loading||error?<Text style={styles.meta}>Refresh Agenda before choosing a task.</Text>:<>
                         <TextInput accessibilityLabel="Find a saved task" value={taskSearch} onChangeText={value=>{setTaskSearch(value);setTaskPage(0);}} editable={!formLocked} placeholder="Find by name" placeholderTextColor={blue.secondary} style={styles.input}/>
             {taskGoal!=='weekly'&&<Pressable accessibilityRole="button" accessibilityLabel="Find a later one-off" disabled={formLocked} onPress={()=>{returnPickerY.current=newScrollY.current;Keyboard.dismiss();setLaterPicker(true);setInputError('');}} style={[styles.typeBtn,styles.pickerAction]}><Text style={styles.pickerActionText}>Find a later one-off</Text><Text style={styles.meta}>Search saved dates up to one year ahead</Text></Pressable>}
             {pickedTask&&<View style={styles.pickerSelection}><Text style={styles.pickerActionText}>Selected: {pickedTask.task_title}</Text><Text style={styles.meta}>{pickedDetail}</Text></View>}
             {taskPages>1&&<View style={styles.pickerPager}><Pressable accessibilityRole="button" accessibilityLabel="Previous saved task page" disabled={formLocked||taskPageIndex===0} onPress={()=>setTaskPage(taskPageIndex-1)} style={[styles.pickerArrow,(formLocked||taskPageIndex===0)&&styles.disabled]}><Text style={styles.pickerArrowText}>‹</Text></Pressable><Text accessibilityLiveRegion="polite" style={styles.pickerCount}>Showing {taskPageIndex*6+1===Math.min((taskPageIndex+1)*6,matchingChoices.length)?String(taskPageIndex*6+1):(taskPageIndex*6+1)+'–'+Math.min((taskPageIndex+1)*6,matchingChoices.length)} of {matchingChoices.length}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next saved task page" disabled={formLocked||taskPageIndex+1>=taskPages} onPress={()=>setTaskPage(taskPageIndex+1)} style={[styles.pickerArrow,(formLocked||taskPageIndex+1>=taskPages)&&styles.disabled]}><Text style={styles.pickerArrowText}>›</Text></Pressable></View>}
             {shownChoices.map(item=>{const selected=!far&&item.task_id===selectedTask,suffix=suffixFor(item);return <Pressable key={item.task_id} accessibilityRole="radio" accessibilityLabel={item.task_title+' · '+item.detail+suffix} accessibilityState={{checked:selected}} aria-checked={selected} disabled={formLocked} onPress={()=>{setSelectedTask(item.task_id);setLaterChoice(null);setInputError('');}} style={[styles.typeBtn,selected&&styles.typeBtnActive]}><Text style={[styles.typeText,selected&&styles.typeTextActive]}>{selected?'✓ ':''}{item.task_title}</Text><Text style={[styles.typeText,selected&&styles.typeTextActive]}>{item.detail}{suffix}</Text></Pressable>;})}
             {matchingChoices.length===0&&<Text style={styles.meta}>{taskGoal==='weekly'?'No matching active routines. Add a routine in Agenda first.':'No matching tasks or routines in the loaded dates. Search later saved one-offs if needed.'}</Text>}
            </>}
          </View>}
          {taskGoal==='weekly'&&<View style={styles.reviewBox}>
            <Text style={styles.meta}>Choose how many saved repeat days to complete in each Monday–Sunday week.</Text>
            <View style={styles.typeRow}>{([{id:'today',label:'Start today'},{id:'next_week',label:'Next Monday'}] as const).map(option=><Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{checked:weeklyStart===option.id}} aria-checked={weeklyStart===option.id} disabled={formLocked} onPress={()=>{setWeeklyStart(option.id);setInputError('');}} style={[styles.typeBtn,weeklyStart===option.id&&styles.typeBtnActive]}><Text style={[styles.typeText,weeklyStart===option.id&&styles.typeTextActive]}>{option.label}</Text></Pressable>)}</View>
            <Text style={styles.meta}>{pickedTask&&weekStarts?'Starts '+formatProjectDate(weekStarts)+' · '+weeklyAvailable+' reviewed repeat days in the first week.':'Choose a routine to see the available repeat days.'}</Text>
            <TextInput accessibilityLabel="Minimum routine completions per week" keyboardType="number-pad" maxLength={1} editable={!formLocked} value={weeklyCount} onChangeText={setWeeklyCount} style={styles.input}/>
          </View>}
          {taskGoal==='deadline'&&<View style={styles.reviewBox}>
            <Text style={styles.meta}>Deadline in your LifeQuest time zone ({zone}). A missing or ambiguous clock does not count as a failure.</Text>
            <TextInput accessibilityLabel="Task promise deadline" placeholder="18:30" placeholderTextColor={blue.secondary} autoCapitalize="none" maxLength={5} value={deadlineClock} editable={!formLocked} onChangeText={setDeadlineClock} style={styles.input}/>
          </View>}
          {taskGoal==='count'&&<TextInput accessibilityLabel="Minimum tasks per day" keyboardType="number-pad" maxLength={2} editable={!formLocked} value={taskCount} onChangeText={setTaskCount} style={styles.input}/>}
        </View>}
        {checkType==='prayer_linked'&&!draft.review&&<View style={styles.reviewBox}>
          <Text style={styles.meta}>Which saved prayer marks should X check?</Text>
          <View style={styles.typeRow}>{([{id:'all',label:'All five'},{id:'selected',label:'One prayer'}] as const).map(rule=><Pressable key={rule.id} accessibilityRole="radio" accessibilityLabel={rule.label} accessibilityState={{checked:prayerGoal===rule.id}} aria-checked={prayerGoal===rule.id} disabled={formLocked} onPress={()=>{setPrayerGoal(rule.id);setInputError('');}} style={[styles.typeBtn,prayerGoal===rule.id&&styles.prayerSelected]}><Text style={[styles.typeText,prayerGoal===rule.id&&styles.prayerSelectedText]}>{rule.label}</Text></Pressable>)}</View>
          {prayerGoal==='selected'&&<>{!prayersEnabled&&<Text style={styles.meta}>Prayer tracking is off. Enable it in Settings to use this check.</Text>}
          <View style={styles.prayerChoices}>{PRAYER_ORDER.map(prayer=><Pressable key={prayer} accessibilityRole="radio" accessibilityLabel={PRAYER_LABELS[prayer]} accessibilityState={{checked:chosenPrayer===prayer}} aria-checked={chosenPrayer===prayer} disabled={formLocked||!prayersEnabled} onPress={()=>{setChosenPrayer(prayer);setInputError('');}} style={[styles.prayerChoice,chosenPrayer===prayer&&styles.prayerSelected]}><Text style={[styles.typeText,chosenPrayer===prayer&&styles.prayerSelectedText]}>{chosenPrayer===prayer?'✓ ':''}{PRAYER_LABELS[prayer]}</Text></Pressable>)}</View>
          <View style={styles.typeRow}>{([{id:'marked',label:'Saved mark'},{id:'in_window',label:'Within window'}] as const).map(mode=><Pressable key={mode.id} accessibilityRole="radio" accessibilityLabel={mode.label} accessibilityState={{checked:prayerTiming===mode.id}} aria-checked={prayerTiming===mode.id} disabled={formLocked||!prayersEnabled} onPress={()=>setPrayerTiming(mode.id)} style={[styles.typeBtn,prayerTiming===mode.id&&styles.prayerSelected]}><Text style={[styles.typeText,prayerTiming===mode.id&&styles.prayerSelectedText]}>{mode.label}</Text></Pressable>)}</View>
          <Text style={styles.meta}>This checks the record in LifeQuest, not whether or how you prayed. A missing schedule or an already-open window is not a failed promise.</Text></>}
        </View>}
        {checkType==='streak'&&!draft.review&&<View style={styles.reviewBox}>
          <Text style={styles.cardTitle}>Make a good-day streak</Text>
          <Text style={styles.meta}>Pick a goal starting tomorrow in your LifeQuest time zone. A good day meets the app’s saved task completion target.</Text>
          <View style={styles.typeRow}>{STREAK_PROMISE_TARGETS.map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={n+' good days'} accessibilityState={{checked:streakTarget===n}} aria-checked={streakTarget===n} disabled={formLocked} onPress={()=>{setStreakTarget(n);setInputError('');}} style={[styles.typeBtn,streakTarget===n&&styles.streakSelected]}><Text style={[styles.typeText,streakTarget===n&&styles.streakSelectedText]}>{n} days</Text></Pressable>)}</View>
          <Text style={styles.meta}>Only consecutive, settled good days count. A gap starts a new run without extra punishment. A grace pass does not count as a good day.</Text>
        </View>}
        {!draft.review&&<Text style={styles.meta}>{checkType==='task_linked'?'Based on saved task records at the end of the profile day. Only completions after this promise was made count; an undone tick does not earn Trust.':checkType==='prayer_linked'?(prayerGoal==='selected'?'Checks a saved prayer record after its profile day and window have ended.':'Checks all five saved prayer marks after the prayer windows end.'):checkType==='streak'?'X checks your saved record, not your worth. The promise finishes once the chosen streak is reached.':checkType==='proof'?'Choose one saved personal achievement photo and note after making the promise. This does not automatically verify the activity or grant Trust.':'You decide whether you kept this personal vow and record it yourself.'}</Text>}
        {(!draft.ready||/reload/i.test(draft.notice))&&<Pressable accessibilityRole="button" onPress={draft.reload} style={styles.typeBtn}><Text style={styles.typeText}>Reload promise review</Text></Pressable>}
        {draft.review?<View style={styles.reviewBox} testID="promise-creation-review">
          <Text accessibilityRole="header" style={styles.cardTitle}>{draft.frozen?'Saved review':'Review your promise'}</Text>
          <Text style={styles.promiseText}>{draft.review.text}</Text>
          <Text style={styles.meta}>{promiseRuleLabel(draft.review.checkType,draft.review.params)}</Text>
          {reviewedTargetDetail?.requestId===draft.review.requestId&&!!reviewedTargetDetail.detail&&<View style={styles.pickerSelection}><Text style={styles.pickerActionText}>Saved target you chose</Text><Text style={styles.meta}>{reviewedTargetDetail.detail}</Text><Text style={styles.meta}>The promise follows this exact task if its date changes.</Text></View>}
          <Text style={styles.meta}>{draft.review.checkType==='task_linked'?(taskPromiseRule(draft.review.params).task_goal==='weekly'?'Checks the selected routine once each completed Monday–Sunday week. Starts '+formatProjectDate((taskPromiseRule(draft.review.params) as import('@foundation/core').WeeklyPromiseRule).start_day)+'. Missing records do not count against you. Changing repeat days or your time zone pauses the check.':taskPromiseRule(draft.review.params).task_goal==='deadline'?'Checks only the selected task’s final saved completion before or at the reviewed deadline. If the deadline has passed before creation, or its clock cannot be resolved, no result is saved. Changing your profile time zone pauses this check.':taskPromiseRule(draft.review.params).task_goal==='selected'?'Only the selected task’s saved occurrences are checked after their day ends. Missing evidence is not a failure. A one-off ends after its result; a routine continues on saved repeat days.':'Checks after the day ends. Only tasks finished after this promise count. No eligible tasks means no result.'):draft.review.checkType==='prayer_linked'?(selectedPrayerPromiseRule(draft.review.params)?'Checks settled prayer records only, starting with the next full selected window. Missing or disabled tracking is not a failure.':'Only the saved prayer records are checked, not your intention.'):draft.review.checkType==='streak'?'Counts only consecutive good days beginning on the reviewed date, after they close. Past streaks and grace passes do not count. Gaps reset the run without a separate penalty; one kept result is saved at the goal.':draft.review.checkType==='proof'?'One reviewed photo-and-note memory closes this promise. Use a local memory or an existing private account copy. No photo upload or automatic reward.':'A voluntary daily check-in, not automatic proof.'}</Text>
        </View>:null}
      </View>
        {!!onOpenSelectedUsage&&!draft.review&&<View style={styles.promiseCard}>
          <Text accessibilityRole="header" style={styles.cardTitle}>App-use promise</Text>
          <Text style={styles.meta}>Optional private Android activity review. No automatic Trust changes.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open app-use promise" disabled={busy||creating||!!ending||!!lockedReview||!!historicalReview||!!draft.review} onPress={()=>requestLeave(onOpenSelectedUsage,'review a selected app')} style={[styles.submitBtn,(busy||creating||!!ending||!!lockedReview||!!historicalReview||!!draft.review)&&styles.disabled]}>
            <Text style={styles.submitText}>Review a selected app</Text>
          </Pressable>
        </View>}

        </>)}
        {panel('past',<>
          {loading?<ActivityIndicator color={theme.colors.primary}/>:!promiseListReady?<View style={styles.promiseCard}><Text style={styles.meta}>Saved promises could not be verified.</Text><Pressable accessibilityRole="button" onPress={()=>onReloadPromises?.()} style={styles.typeBtn}><Text style={styles.typeText}>Retry saved promises</Text></Pressable></View>:<>
            {pastPromises.length===0&&!archiveNext&&<View style={styles.promiseCard}><Text accessibilityRole="header" style={styles.cardTitle}>Past promises</Text><Text style={styles.meta}>Your saved history will appear here when a promise ends.</Text></View>}
            {(pastPromises.length > 0||archiveNext) && (
              <>
                <Text accessibilityRole="header" style={[styles.sectionTitle, { marginTop: 12 }]}>
                  Past ({pastPromises.length}{archiveNext?' loaded':''})
                </Text>
                {(start>0||hasOlder)&&<View testID="promise-archive-pager" style={styles.archivePager}>
                  <Text accessibilityLiveRegion="polite" style={styles.archiveNotice}>{shownPast.length?'Showing '+(start+1)+'–'+(start+shownPast.length)+' of '+pastPromises.length+(archiveNext?' loaded':' saved')+' promises':'No past promises loaded'}</Text>
                  {!!archiveNext&&<Text style={styles.archiveNotice}>Older saved history hasn’t been checked yet.</Text>}
                  {!!archive.error&&scoped&&<Text accessibilityRole="alert" style={styles.archiveNotice}>{archive.error}</Text>}
                  <View style={styles.archiveActions}>
                    <Pressable accessibilityRole="button" accessibilityLabel="Newer promises" accessibilityState={{disabled:start===0||archiveBlocked}} disabled={start===0||archiveBlocked} onPress={()=>goArchiveStart(Math.max(0,start-10))} style={({pressed})=>[styles.typeBtn,styles.archiveAction,(start===0||archiveBlocked)&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.typeText}>‹ Newer</Text></Pressable>
                    <Pressable testID="promise-older-page" accessibilityRole="button" accessibilityLabel={archive.error?'Retry older promises':'Older promises'} accessibilityState={{disabled:!hasOlder||archiveBlocked}} disabled={!hasOlder||archiveBlocked} onPress={()=>void revealOlder()} style={({pressed})=>[styles.typeBtn,styles.archiveAction,(!hasOlder||archiveBlocked)&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.typeText}>{archive.busy?'Checking…':archive.error?'Retry':'Older ›'}</Text></Pressable>
                  </View>
                </View>}
                {shownPast.map((p) => (
                  <View key={p.id} style={[styles.promiseRow,styles.typedCard,styles.pastRow,{borderLeftColor:p.status==='kept'?semantic.done.ink:p.status==='broken'?semantic.deadline.ink:semantic.muted.ink}]} testID={'past-promise-'+p.id}>
                    <View style={styles.promiseInfo}>
                      <Text style={styles.promiseText}>{p.text}</Text>
                      <Text style={[styles.typeBadge,p.status==='kept'?styles.keptResult:p.status==='broken'?styles.brokenResult:styles.endedResult]}>
                        {PROMISE_CHECK_TYPE_LABELS[p.check_type]??p.check_type} · {p.status}
                      </Text>
                      {!!promiseRuleLabel(p.check_type,p.params)&&<Text style={styles.meta}>{promiseRuleLabel(p.check_type,p.params)}</Text>}
                      {!!savedPromiseDate(p.created_at,zone)&&<Text style={styles.meta}>Saved {savedPromiseDate(p.created_at,zone)}{savedPromiseDate(p.ends_at,zone)?' · End date '+savedPromiseDate(p.ends_at,zone):''}</Text>}
                      {p.check_type==='proof'&&<ProofPromiseReceipt owner={ownerId} promiseId={p.id}/>}
                      <PromiseHistoryPanel owner={ownerId} promiseId={p.id} title={p.text} day={today} zone={zone} recentEvidence={['task_linked','prayer_linked','vow'].includes(p.check_type)} weekly={p.check_type==='task_linked'&&taskPromiseRule(p.params).task_goal==='weekly'} canCorrectPastVow={p.check_type==='vow'&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} taskEvidence={p.check_type==='task_linked'} canReviewTask={p.check_type==='task_linked'&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} onAgendaHistory={safeAgendaHistory} prayerEvidence={p.check_type==='prayer_linked'} canReviewPrayer={p.check_type==='prayer_linked'&&!ending&&!historicalReview&&!draft.review&&(!lockedReview||lockedReview===p.id)} onReviewChange={active=>setCorrectionReview(before=>active?p.id:before===p.id?null:before)} onCorrected={onReloadPromises}/>
                    </View>
                  </View>
                ))}

              </>
            )}

          </>}
        </>)}
        {!!leaveReview&&<View style={styles.leavePanel} testID="promise-unsaved-leave"><Text accessibilityRole="header" style={styles.cardTitle}>Leave this unsaved promise?</Text><Text style={styles.meta}>You are about to {leaveReview}. Your unsent words have not been saved. Any saved recovery copy remains on this device.</Text><Pressable accessibilityRole="button" style={styles.submitBtn} onPress={keepEditing}><Text style={styles.submitText}>Keep editing</Text></Pressable><Pressable accessibilityRole="button" style={styles.typeBtn} onPress={discardAndLeave}><Text style={styles.typeText}>Discard and continue</Text></Pressable></View>}
      </View>
      {section==='new'&&!leaveReview&&!laterPicker&&<View style={styles.formDock}>
        {!!inputError&&<Text accessibilityRole="alert" style={styles.formError}>{inputError}</Text>}
        {!!draft.notice&&<Text accessibilityLiveRegion="polite" style={styles.meta}>{draft.notice}</Text>}

        {draft.review?<>
          <Pressable accessibilityRole="button" disabled={busy||creating||loading||!draft.ready} onPress={()=>void confirmPromise()} style={[styles.submitBtn,(busy||creating||loading||!draft.ready)&&styles.disabled]}><Text style={styles.submitText}>{creating?'Saving…':draft.frozen?'Retry exact promise':'Confirm promise'}</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy||creating} onPress={()=>void draft.cancel()} style={styles.typeBtn}><Text style={styles.typeText}>{draft.discardReview?'Close recovery copy':draft.frozen?'Review closing recovery copy':'Cancel promise review'}</Text></Pressable>
        </>:<Pressable accessibilityRole="button" disabled={formLocked||laterPicker||!draft.ready||!text.trim()} onPress={handleSubmit} style={({pressed})=>[styles.submitBtn,(formLocked||laterPicker||!draft.ready||!text.trim())&&styles.disabledSubmit,pressed&&buttonArt.pressed]}><Text style={[styles.submitText,(formLocked||laterPicker||!draft.ready||!text.trim())&&styles.disabledSubmitText]}>Log Promise</Text></Pressable>}
      </View>}
      <XCompanion placement="inline" bubbles={bubbles} onDismissBubbles={onDismissBubbles} onPoke={onPokeX} />
    </View>
  );
}

const styles = StyleSheet.create({
  pickerAction:{minHeight:48,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:7,padding:8,gap:4},
  pickerActionText:{color:semantic.plan.ink,fontSize:14,fontWeight:'800'},
  pickerSelection:{borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,borderRadius:7,padding:9,gap:4},
  pickerPager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
  pickerArrow:{...buttonArt.tile,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center'},
  pickerArrowText:{...buttonArt.label,fontSize:22},pickerCount:{flex:1,textAlign:'center',fontSize:13,fontWeight:'800',color:blue.ink},

  tabs:{flexDirection:'row',gap:6,paddingHorizontal:12,paddingVertical:7,borderBottomWidth:1,borderColor:blue.tileBorder},tab:{...buttonArt.tile,flex:1,minWidth:0,minHeight:44,justifyContent:'center',alignItems:'center',padding:5},tabText:{...buttonArt.label,fontSize:12,textAlign:'center'},selectedTabText:{...buttonArt.selectedLabel,fontSize:12,textAlign:'center'},
  capacityStrip:{backgroundColor:semantic.prayer.surface,marginHorizontal:12,marginTop:7,paddingHorizontal:10,paddingVertical:6,borderRadius:7,gap:2},
  stage:{flex:1,minHeight:0,position:'relative'},panel:{position:'absolute',top:0,right:0,bottom:0,left:0},// Native ScrollView's outer hit target can remain over its sibling even
  // when its contents are transparent. Remove hidden native panels from
  // layout/hit testing without unmounting their editor state. Web keeps
  // its independent scroll geometry and uses actual visibility instead.
  hiddenPanel:{opacity:0,...(Platform.OS==='web'?{visibility:'hidden' as const}:{display:'none' as const})},
  pendingReview:{marginHorizontal:12,marginTop:6,padding:7,borderWidth:1,borderColor:blue.tileBorder,borderRadius:7,backgroundColor:blue.tile,gap:3},pendingReviewText:{color:blue.cream,fontSize:12,lineHeight:16,fontWeight:'700'},pendingReviewAction:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:7},
  globalNotice:{marginHorizontal:12,marginTop:4,color:blue.gold,fontSize:12,fontWeight:'700'},leavePanel:{backgroundColor:blue.paper,margin:12,padding:12,borderRadius:10,gap:10},formDock:{paddingHorizontal:12,paddingVertical:7,backgroundColor:blue.paper,borderTopWidth:1,borderColor:blue.paperBorder,gap:5},
  formError:{color:blue.ember,fontWeight:'700',fontSize:13,lineHeight:18},
  capacity:{minHeight:76,backgroundColor:blue.paper,borderRadius:8,padding:8,gap:4},capacityTitle:{fontWeight:'800',fontSize:14,color:blue.ink},capacityNote:{fontSize:12,lineHeight:18,color:blue.secondary},
  reviewBox:{gap:8,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:8},typedChoice:{borderWidth:2,borderBottomWidth:3},ruleOption:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder},ruleText:{color:blue.ink,fontSize:12,fontWeight:'700',textAlign:'center'},typedCard:{borderLeftWidth:4},typeBadge:{alignSelf:'flex-start',borderRadius:5,paddingHorizontal:6,paddingVertical:4,fontWeight:'700',fontSize:12},resultBadge:{alignSelf:'stretch',borderRadius:6,padding:7,fontWeight:'700',fontSize:13,lineHeight:18},keptResult:{backgroundColor:semantic.done.surface,color:semantic.done.ink},brokenResult:{backgroundColor:semantic.deadline.surface,color:semantic.deadline.ink},pendingResult:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink},endedResult:{backgroundColor:semantic.muted.surface,color:semantic.muted.ink},
  root: {
    flex: 1,
    backgroundColor: blue.night,
    paddingBottom: 6,
  },
  trustPill: {
    color: semantic.care.ink,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: semantic.care.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#3a1d22',
    borderWidth: 1,
    borderColor: '#803842',
    padding: 8,
    borderRadius: 8,
  },
  errorText: { color: '#ffc2c8', fontSize: 12, flex: 1 },
  errorDismiss: { color: '#ffc2c8', fontWeight: '700', paddingLeft: 8 },
  summaryRow: { backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10,padding:10,gap:4 },
  eyebrow:{color:blue.gold,fontSize:11,letterSpacing:1.2,fontWeight:'800'},
  summaryHead:{flexDirection:'row',alignItems:'center',gap:8},summaryInfo:{flex:1,minWidth:0,gap:2},summaryTitle:{color:semantic.care.ink,fontSize:18,fontWeight:'800'},
  summaryText: { color: semantic.care.ink, fontSize: 13,fontWeight:'700' },
  summaryNote:{color:semantic.care.ink,fontSize:12,lineHeight:17},
  archiveNotice:{color:blue.cream,fontSize:13,lineHeight:18},
  archivePager:{gap:6,paddingBottom:4},archiveActions:{flexDirection:'row',gap:8},archiveAction:{flex:1,minHeight:44},
  formCard: {
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  sectionTitle: { color: blue.cream, fontSize: 17, fontWeight: '800',marginTop:4 },
  cardTitle:{color:blue.ink,fontSize:18,fontWeight:'800'},
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 8,
    backgroundColor: '#fffbf0',
    color: blue.ink,
    paddingHorizontal: 10,
    fontSize: 14,
  },
  typeRow: { flexDirection: 'row', gap: 6 },
  goalChoices:{flexDirection:'row',flexWrap:'wrap',gap:6},goalChoice:{flexBasis:'46%',minWidth:95,paddingHorizontal:6},
  prayerChoices:{flexDirection:'row',flexWrap:'wrap',gap:6},
  prayerChoice:{...buttonArt.tile,minWidth:75,flexGrow:1,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:6},
  typeBtn: { ...buttonArt.tile,
    flex: 1,
    minHeight:44,
    justifyContent:'center',
    paddingVertical: 7,

    alignItems: 'center',
  },
  typeBtnActive: { backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink },
  typeText: { ...buttonArt.label, fontSize: 12,textAlign:'center' },
  typeTextActive: { color:semantic.plan.ink,fontWeight:'800' },prayerSelected:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.ink,borderBottomColor:semantic.prayer.ink},prayerSelectedText:{color:semantic.prayer.ink,fontWeight:'800'},streakSelected:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.ink,borderBottomColor:semantic.pending.ink},streakSelectedText:{color:semantic.pending.ink,fontWeight:'800'},
  submitBtn: { ...buttonArt.primary,minHeight:44,justifyContent:'center',
    paddingVertical: 10,
    alignItems: 'center',
  },
  submitText: { ...buttonArt.label, fontSize: 14 },
  disabled: { opacity: 0.45 },disabledSubmit:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},disabledSubmitText:{color:semantic.muted.ink},
  historyScroll:{flex:1,minHeight:0},
  listContent: { gap: 10,paddingHorizontal:12,paddingTop:12,paddingBottom:16 },
  emptyText: { color: '#e1d6e7', fontSize: 13 },
  promiseCard: {
    gap: 8,
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 12,
    padding: 12,
  },
  promiseRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  vowCheckin:{gap:5,backgroundColor:'#fffbf0',borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:7},
  vowPrompt:{fontSize:13,fontWeight:'700',color:blue.ink},
  vowActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  vowKeptBtn: { ...buttonArt.tile,backgroundColor:semantic.done.surface,borderColor:semantic.done.border,borderBottomColor:semantic.done.ink,
    flex: 1,
    minHeight:44,
    justifyContent:'center',
    paddingVertical: 7,


    alignItems: 'center',
  },
  vowKeptText: { color:semantic.done.ink,fontWeight:'700', fontSize: 12 },
  vowBrokeBtn: { ...buttonArt.tile,backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border,borderBottomColor:semantic.deadline.ink,
    flex: 1,
    minHeight:44,
    justifyContent:'center',
    paddingVertical: 7,


    alignItems: 'center',
  },
  vowBrokeText: { color:semantic.deadline.ink,fontWeight:'700',fontSize:12 },
  vowFeedbackText: { color: blue.secondary, fontSize: 12 },
  vowFeedbackSuccess: { color: '#24634e', fontWeight: '600' },
  vowFeedbackError: { color: blue.ember, fontWeight: '600' },
  promiseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 12,
    padding: 12,
  },
  pastRow: { borderColor: blue.paperBorder },
  promiseInfo: { flex: 1, gap: 2 },
  promiseText: { color: blue.ink, fontSize: 16, fontWeight: '800' },
  meta: { color: blue.secondary, fontSize: 13,lineHeight:18 },
  endReviewLink:{minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:8,borderRadius:6},
  endReviewText:{color:semantic.deadline.ink,fontWeight:'700',fontSize:12,textDecorationLine:'underline'},
  secondaryPressed:{backgroundColor:semantic.deadline.surface},
  endBtn: { ...buttonArt.danger,minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  endBtnText: { ...buttonArt.dangerLabel, fontSize: 12 },
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
