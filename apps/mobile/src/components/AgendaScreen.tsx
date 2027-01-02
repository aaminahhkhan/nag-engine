import LargeAgendaRows,{useLargeAgendaRows} from './LargeAgendaRows';
import RoutineHistoryScreen from './RoutineHistoryScreen';
import RoutineCalendarLookupScreen from './RoutineCalendarLookupScreen';
import type {RoutineCalendarSeed} from '@foundation/core';
import {routineScheduleSource,type RoutineScheduleSource} from '@foundation/core';
import type {StudyRecallSeed} from '@foundation/core';
import type {NamedRevisionSeed} from '@foundation/core';
import MixedPlanningWindowsPanel,{type MixedPlanningWindowsPanelProps} from './MixedPlanningWindowsPanel';
import * as Crypto from 'expo-crypto';
import {makeReviewedRoutineStop,routineStopStillMatches,type ReviewedRoutineStop,type RoutineStopOutcome} from '@foundation/core';
import type {StudyAlertStatus} from '../lib/studyReminderReconciliation';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {usePaletteStyles} from '../theme/PlayerPalette';
import type {ProtectedTime,NamedStudyBlock,StudySlotWindow,StudySlotDayWindow,StudyFocusSeed} from '@foundation/core';
import { BlueHourProgress, BlueHourReveal } from './BlueHourMotion';
import HomeQuestGlyph from './HomeQuestGlyph';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef,type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatProjectDate, profileDayKey, currentCardOnlyStudyEntry, currentRoadmapTimelineEntry, type TimelineEntry, savedProjectCheckIns, sortTasksUrgentFirst, unresolvedStudySessions, studyAgendaPresentation, taskClockNeedsReview, taskPlannedPhase, taskPlannedPhaseLabel, verifiedTaskPlannedStart, scopedUniqueWallTimeResolver, type AgendaSuggestion, type AgendaPlanningWindow, type HomeTaskItem, type EditableTask, routineDaysLabel, type PrayerOccurrenceItem, type StudySessionRef } from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import XCompanion,{XMessageStack} from './XCompanion';
import FreeTimeCard from './FreeTimeCard';
import AgendaStudySection from './AgendaStudySection';
import StudySlotPlanner from './StudySlotPlanner';
import AgendaTimeline from './AgendaTimeline';
import AgendaTaskFilter from './AgendaTaskFilter';
import UpcomingCatalogFilter from './UpcomingCatalogFilter';
import {emptyUpcomingCatalog,upcomingScheduledCatalog,upcomingRoutineCatalog,UPCOMING_CATALOG_PAGE,type UpcomingCatalogSelection} from '@foundation/core';
import FocusedSectionTabs from './FocusedSectionTabs';
import {filterAgendaTasks,agendaTaskDisplayLabels,taskMissingPlanDetails,type AgendaTaskView,type AgendaWorkFilter} from '@foundation/core';
import PreviousDayRecovery from './PreviousDayRecovery';
import BlueHourHeader from './BlueHourHeader';
import TaskPlannedBadge from './TaskPlannedBadge';
import TaskReminderReview,{type ReminderReviewReturn} from './TaskReminderReview';
import TaskRelatedCards from './TaskRelatedCards';
import {projectCardsForAgendaTask} from '@foundation/core';
import type {TaskContext,UserState} from '@foundation/core';
import type { useProjectCards } from '../lib/useProjectCards';

type AgendaScreenProps = {
  recoveryNotice?:ReactNode;
  blueHourReview?: boolean;
  recoveryOwner?:string;initialRecovery?:boolean;initialRecoveryDay?:string;initialRecoveryFocus?:import('@foundation/core').HistoricalTaskFocus;initialRecoveryOverview?:import('@foundation/core').RecentRecoveryScope;onRecoveredTask?:()=>Promise<void>|void;onRecoveryActive?:(active:boolean)=>void;
  reminderFocus?:{key:string;taskId:string|null;checking:boolean};onClearReminderFocus?:()=>void;
  homeWindowFocus?:{entry:import('@foundation/core').TimelineEntry|null;checking:boolean;origin?:'home'|'check-in'};onClearHomeWindowFocus?:()=>void;onVerifyHomeWindowFocus?:(entry:TimelineEntry)=>Promise<boolean>;onOpenFreeTask?:(seed:import('@foundation/core').CheckInAdviceSeed,guard:()=>boolean)=>Promise<boolean>;verifyDirectGap?:(seed:import('@foundation/core').CheckInAdviceSeed,guard:()=>boolean)=>Promise<boolean>;
  initialSection?: AgendaSection;initialTaskFilter?:{view:AgendaTaskView;work:AgendaWorkFilter};initialSelectedStudy?:StudySessionRef;onOpenRecall?:(seed:StudyRecallSeed)=>void;timelineFocus?:{date:string;valid:boolean;calendarReady?:boolean};onClearTimelineFocus?:()=>void;onReopenTimelineFocus?:()=>void;dateCreationNotice?:{message:string;date:string;canOpen:boolean};onOpenCreatedDay?:(date:string)=>void;onDismissDateCreation?:()=>void;
  initialDayWindow?:AgendaPlanningWindow;onDayWindowActive?:(active:boolean)=>void;
  initialStudySlots?:{window?:StudySlotWindow;windows?:StudySlotDayWindow[];day?:string;zone?:string;delay?:boolean;owner?:string;revision?:NamedRevisionSeed};onStudySlotsActive?:(active:boolean)=>void;
  todayDate: string;
  timeZone: string;
  restPreference:number;
  protectedTimes?:ProtectedTime[];protectedBlocks?:NamedStudyBlock[];protectedReady?:boolean;
  privateReminders?:NamedStudyBlock[];privateReminderIssue?:boolean;verifyPrivatePlan?:()=>Promise<boolean>;onPrivateReminders?:(fromTimeline:boolean)=>void;onProtectedTime?:(id?:string,fromTimeline?:boolean)=>void;
  upcomingOccurrences: HomeTaskItem[];
  reminderReviewSource?:{tasks:readonly TaskContext[];state:UserState;deviceAlert?:boolean|null};
  onReminderSettings?:()=>void;
  onOpenReminderRecord?:(task:TaskContext,returnState:ReminderReviewReturn,guard:()=>boolean)=>Promise<boolean>;initialReminderReview?:ReminderReviewReturn;onReminderReviewConsumed?:()=>void;
  routines?: EditableTask[];
  prayers?: PrayerOccurrenceItem[];
  onOpenBatchPlanner?:(offset:number)=>void;
  onResumeMixedTaskPlan?:()=>void;
  savedPlanningWindows?:MixedPlanningWindowsPanelProps;
  onOpenLaterAgenda?:()=>void;onOpenWeek?:()=>void;
  onFindSavedTask?:(section:'Today'|'Coming up')=>void;
  onReviewEditRecovery?:()=>void;
  onReviewSuggestion: (suggestion:AgendaSuggestion, onResult:(notice:string|null)=>void)=>void;
  onPreviewMove: (task: HomeTaskItem, onResult:(notice:string|null)=>void) => void;
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?:StudyAlertStatus };
  onOpenCards: (cardId?: string,overview?:boolean,source?:'Today'|'Coming up',learningStepId?:string,learningStepOrigin?:'target-review') => void;
  onFocusStudy?:(seed:StudyFocusSeed)=>void;
  userState: UserStateData | null;
  occurrences: HomeTaskItem[];
  now: Date;
  loading: boolean;
  busy: boolean;
  error: string | null;
  bubbles: BubbleMessage[];
  isTaskLocked: (taskId: string) => boolean;
  getTaskLockRemainingMs: (taskId: string) => number;
  onClearError: () => void;
  onRefresh: () => void;
  onBackHome: () => void;backLabel?:string;
  onOpenPrayer?:(id:string)=>void;onPlanPrayer?:(id:string)=>void;canPlanPrayer?:(id:string)=>boolean;
  onToggleTask: (task: HomeTaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onStopRoutine?:(review:ReviewedRoutineStop)=>Promise<RoutineStopOutcome>;
  initialRoutineStop?:ReviewedRoutineStop;onInitialRoutineStopConsumed?:(requestId:string)=>void;
  onRoutineStopActive?:(active:boolean)=>void;
  onEditTask: (task: EditableTask) => void;
  onOpenAddTask: (date?:string) => void;
  onPokeX?: () => void;
  onDismissBubbles: () => void;
  onOpenMorningCheckIn?:()=>void;
};

const agendaSections = ['Today', 'Coming up', 'Study', 'Timeline'] as const;
type AgendaSection = typeof agendaSections[number];

function formatScheduleLabel(scheduleTime?: string | null): string | null {
  if (!scheduleTime) return null;
  return scheduleTime.slice(0, 5);
}

export default function AgendaScreen({
  recoveryNotice,blueHourReview = false,
  initialSection = 'Today',initialTaskFilter,initialSelectedStudy,onOpenRecall, reminderFocus,onClearReminderFocus,timelineFocus,onClearTimelineFocus,homeWindowFocus,onClearHomeWindowFocus,onVerifyHomeWindowFocus,onOpenFreeTask,verifyDirectGap,onReopenTimelineFocus,dateCreationNotice,onOpenCreatedDay,onDismissDateCreation,initialStudySlots,onStudySlotsActive,initialDayWindow,onDayWindowActive,
  recoveryOwner,initialRecovery=false,initialRecoveryDay,initialRecoveryFocus,initialRecoveryOverview,onRecoveryActive,onRecoveredTask,
  todayDate, timeZone, restPreference, onOpenBatchPlanner,onResumeMixedTaskPlan,savedPlanningWindows,onOpenLaterAgenda,onOpenWeek,onFindSavedTask,onReviewEditRecovery,onPreviewMove, onReviewSuggestion, upcomingOccurrences, routines = [], prayers = [],
  projects,reminderReviewSource,onReminderSettings,onOpenReminderRecord,initialReminderReview,onReminderReviewConsumed,
  protectedTimes=[],protectedBlocks=[],protectedReady=true,onProtectedTime,privateReminders=[],privateReminderIssue=false,verifyPrivatePlan,onPrivateReminders,
  onOpenCards,onFocusStudy,
  userState,
  occurrences,
  now,
  loading,
  busy,
  error,
  bubbles,
  isTaskLocked,
  getTaskLockRemainingMs,
  onClearError,
  onRefresh,
  onBackHome,backLabel='← Home',
  onOpenPrayer,onPlanPrayer,canPlanPrayer,
  onToggleTask,
  onDeleteTask,onStopRoutine,onRoutineStopActive,initialRoutineStop,onInitialRoutineStopConsumed,
  onEditTask,
  onOpenAddTask,
  onPokeX,
  onDismissBubbles,onOpenMorningCheckIn,
}: AgendaScreenProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const review=usePaletteStyles(paletteBase_review);
  const styles=usePaletteStyles(paletteBase_styles);

  // A chat handoff carries a single already-reviewed source, not just a
  // name/ID to look up again. If anything changes before this screen mounts,
  // display the refusal and never substitute another same-name routine.
  const initialStopCurrent=!!initialRoutineStop&&!!onStopRoutine&&!loading&&!busy&&!error&&profileDayKey(new Date(),timeZone)===todayDate&&
    routines.filter(row=>row.task_id===initialRoutineStop.source.id).length===1&&routineStopStillMatches(initialRoutineStop,routines.find(row=>row.task_id===initialRoutineStop.source.id),projects.ownerId,todayDate,timeZone);
  const [section,setSection] = useState<AgendaSection>(initialRoutineStop?'Coming up':initialSection);
  const [selectedStudy,setSelectedStudy] = useState<StudySessionRef|null>(initialSelectedStudy??null);
  const [plannerOpen,setPlannerOpen] = useState(initialRecovery||!!initialDayWindow);
  const [incomingWindow,setIncomingWindow]=useState(initialDayWindow);
  const [moveNotice,setMoveNotice] = useState(initialRoutineStop&&!initialStopCurrent?'That routine or calendar changed. Return to X or reopen the exact routine in Agenda. Nothing stopped.':'');
  const checkInSerial=useRef(0);
  const [focusRefused,setFocusRefused]=useState(false);
  useEffect(()=>{if(!homeWindowFocus)setFocusRefused(false);},[!!homeWindowFocus]);
  const checkInLive=useRef({projects,todayDate,timeZone,section,loading,busy,error,timelineFocus,homeWindowFocus});
  checkInLive.current={projects,todayDate,timeZone,section,loading,busy,error,timelineFocus,homeWindowFocus};
  useEffect(()=>{++checkInSerial.current;return()=>{++checkInSerial.current;};},[section]);
  async function openChosenCheckIn(id:string,day:string,serial:number){
    const start=checkInLive.current, cards=start.projects.cards;
    const exact=()=>{const current=checkInLive.current;return checkInSerial.current===serial&&current.section==='Timeline'&&current.timelineFocus?.date===start.timelineFocus?.date&&current.timelineFocus?.valid===start.timelineFocus?.valid&&(!current.timelineFocus||(current.timelineFocus.valid&&current.timelineFocus.date===day))&&!current.loading&&!current.busy&&!current.error&&current.projects.ready&&!current.projects.error&&!current.projects.saving&&current.projects.ownerId===start.projects.ownerId&&current.projects.cards===cards&&current.todayDate===start.todayDate&&current.timeZone===start.timeZone&&profileDayKey(new Date(),current.timeZone)===current.todayDate&&savedProjectCheckIns(cards,day).some(c=>c.id===id);};
    if(!exact()){setMoveNotice('That saved check-in or calendar changed. Reload before opening it. Nothing changed.');return;}
    const ok=await start.projects.verifyCurrent(cards).catch(()=>false);
    if(checkInSerial.current!==serial||checkInLive.current.section!=='Timeline')return;
    if(ok&&exact())onOpenCards(id,true);
    else setMoveNotice('That saved check-in or calendar changed. Reload before opening it. Nothing changed.');
  }

  async function openRoadmapTarget(entry:TimelineEntry,serial:number){
    const start=checkInLive.current,cards=start.projects.cards,ref=entry.roadmap;
    const exact=()=>{const current=checkInLive.current;return !!ref&&entry.source==='roadmap'&&checkInSerial.current===serial&&current.section==='Timeline'&&current.timelineFocus?.date===start.timelineFocus?.date&&current.timelineFocus?.valid===start.timelineFocus?.valid&&(!current.timelineFocus||(current.timelineFocus.valid&&current.timelineFocus.date===entry.day))&&!current.loading&&!current.busy&&!current.error&&current.projects.ready&&!current.projects.error&&!current.projects.saving&&current.projects.ownerId===start.projects.ownerId&&current.projects.cards===cards&&current.todayDate===start.todayDate&&current.timeZone===start.timeZone&&profileDayKey(new Date(),current.timeZone)===current.todayDate&&currentRoadmapTimelineEntry(cards,entry,current.todayDate);};
    const stale=()=>setMoveNotice('That roadmap target or calendar changed. Reload before opening its card. Nothing changed.');
    if(!exact()){stale();return;}
    const ok=await start.projects.verifyCurrent(cards).catch(()=>false);
    if(checkInSerial.current!==serial||checkInLive.current.section!=='Timeline')return;
    if(ok&&exact()&&ref){if(ref.canOpen)onOpenCards(ref.cardId,false,undefined,ref.stepId,'target-review');else onOpenCards();}
    else stale();
  }

  async function openCardOnlyStudy(entry:TimelineEntry,serial:number){
    const start=checkInLive.current,cards=start.projects.cards,ref=entry.studyRef;
    const exact=()=>{const current=checkInLive.current;return !!ref&&entry.cardOnlyStudy===true&&checkInSerial.current===serial&&
      current.section==='Timeline'&&current.timelineFocus?.date===start.timelineFocus?.date&&current.timelineFocus?.valid===start.timelineFocus?.valid&&
      (!current.timelineFocus||(current.timelineFocus.valid&&current.timelineFocus.date===entry.day))&&!current.loading&&!current.busy&&!current.error&&
      current.projects.ready&&!current.projects.error&&!current.projects.saving&&current.projects.ownerId===start.projects.ownerId&&current.projects.cards===cards&&
      current.todayDate===start.todayDate&&current.timeZone===start.timeZone&&profileDayKey(new Date(),current.timeZone)===current.todayDate&&
      (entry.day>=current.todayDate||!!current.homeWindowFocus?.entry&&JSON.stringify(current.homeWindowFocus.entry)===JSON.stringify(entry))&&
      currentCardOnlyStudyEntry(cards,entry,entry.day<current.todayDate?entry.day:current.todayDate,current.timeZone);};
    const stale=()=>setMoveNotice('That card-only study block or calendar changed. Reload before opening its card. Nothing changed.');
    if(!exact()){stale();return;}
    const valid=await start.projects.verifyCurrent(cards).catch(()=>false);
    if(checkInSerial.current!==serial||checkInLive.current.section!=='Timeline')return;
    if(valid&&exact()&&ref)onOpenCards(ref.cardId);
    else stale();
  }

  const relatedSerial=useRef(0),relatedLive=useRef({projects,todayDate,timeZone,section,loading,busy,error,occurrences,upcomingOccurrences});
  relatedLive.current={projects,todayDate,timeZone,section,loading,busy,error,occurrences,upcomingOccurrences};
  useEffect(()=>()=>{++relatedSerial.current;},[]);
  async function openRelatedCard(task:HomeTaskItem,id:string,source:'Today'|'Coming up'){
    const serial=++relatedSerial.current,start=relatedLive.current,cards=start.projects.cards;
    const exact=()=>{const live=relatedLive.current,list=source==='Today'?live.occurrences:live.upcomingOccurrences;
      return relatedSerial.current===serial&&live.section===source&&!live.loading&&!live.busy&&!live.error&&live.projects.ready&&!live.projects.error&&!live.projects.saving&&live.projects.ownerId===start.projects.ownerId&&live.projects.cards===cards&&live.todayDate===start.todayDate&&live.timeZone===start.timeZone&&profileDayKey(new Date(),live.timeZone)===live.todayDate&&list.filter(row=>row.id===task.id&&row.task_id===task.task_id).length===1&&list.some(row=>JSON.stringify(row)===JSON.stringify(task))&&projectCardsForAgendaTask(cards,live.projects.ownerId,task).some(choice=>choice.id===id);
    };
    if(!exact()){setMoveNotice('That related card or Agenda entry changed. Reload before opening it.');return;}
    const valid=await start.projects.verifyCurrent(cards).catch(()=>false);
    if(relatedSerial.current!==serial||relatedLive.current.section!==source)return;
    if(valid&&exact())onOpenCards(id,true,source);
    else setMoveNotice('That related card or Agenda entry changed. Reload before opening it.');
  }
  const relatedCards=(task:HomeTaskItem,source:'Today'|'Coming up')=><TaskRelatedCards key={task.id+'-related'} title={task.title} choices={projects.ready&&!projects.error?projectCardsForAgendaTask(projects.cards,projects.ownerId,task):[]} disabled={busy||loading||!!error||projects.saving} onOpen={id=>void openRelatedCard(task,id,source)}/>;

  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [deleteRoutine,setDeleteRoutine] = useState<{review:ReviewedRoutineStop;attempted:boolean;message:string;blocked:boolean}|null>(()=>initialRoutineStop&&initialStopCurrent?{review:initialRoutineStop,attempted:false,message:'',blocked:false}:null);
  useEffect(()=>{if(initialRoutineStop)onInitialRoutineStopConsumed?.(initialRoutineStop.requestId);},[initialRoutineStop,onInitialRoutineStopConsumed]);
  const [routineHistory,setRoutineHistory]=useState<{source:RoutineScheduleSource;owner:string;day:string;zone:string}|null>(null);
  const [routineOverview,setRoutineOverview]=useState<RoutineCalendarSeed|null>(null);
  const stopping=useRef(false);
  const stopOpen=!!deleteRoutine||!!routineHistory;
  useEffect(()=>{onRoutineStopActive?.(stopOpen);return()=>onRoutineStopActive?.(false);},[stopOpen,onRoutineStopActive]);
  const [upcomingView,setUpcomingView]=useState<'scheduled'|'routines'>(initialRoutineStop?'routines':'scheduled');
  const catalogScope=JSON.stringify([projects.ownerId,todayDate,timeZone,section,upcomingView]);
  const [catalogState,setCatalogState]=useState<{scope:string;selection:UpcomingCatalogSelection;expanded:boolean}>({scope:catalogScope,selection:emptyUpcomingCatalog(),expanded:false});
  const catalog=catalogState.scope===catalogScope?catalogState:{scope:catalogScope,selection:emptyUpcomingCatalog(),expanded:false};
  const updateCatalog=(selection:UpcomingCatalogSelection,expanded=catalog.expanded)=>setCatalogState({scope:catalogScope,selection,expanded});
  useEffect(()=>{setCatalogState({scope:catalogScope,selection:emptyUpcomingCatalog(),expanded:false});},[catalogScope]);

  const [taskActionsId,setTaskActionsId] = useState<string | null>(null);
  const sortedTasks = sortTasksUrgentFirst(occurrences, now);
  const resolvePlanClock=useMemo(()=>scopedUniqueWallTimeResolver(),[occurrences,upcomingOccurrences,timeZone]);
  const [taskView,setTaskView]=useState<AgendaTaskView>(initialTaskFilter?.view??'all'),[taskQuery,setTaskQuery]=useState(''),[taskSearchOpen,setTaskSearchOpen]=useState(false),[taskWorkFilter,setTaskWorkFilter]=useState<AgendaWorkFilter>(initialTaskFilter?.work??'any');
  const resetTaskFilters=()=>{setTaskView('all');setTaskWorkFilter('any');setTaskQuery('');setTaskSearchOpen(false);setTaskActionsId(null);};
  const taskFilterScope=useRef({day:todayDate,zone:timeZone});
  useEffect(()=>{const previous=taskFilterScope.current;if(previous.day!==todayDate||previous.zone!==timeZone){taskFilterScope.current={day:todayDate,zone:timeZone};resetTaskFilters();}},[todayDate,timeZone]);
  const focusedAlert=blueHourReview&&section==='Today'?reminderFocus:undefined;
  useEffect(()=>{
    if(!reminderFocus)return;
    setRoutineHistory(null);setSection('Today');setPlannerOpen(false);setIncomingWindow(undefined);setSelectedStudy(null);setDeleteRoutine(null);resetTaskFilters();
    // The normal canonical row and its controls are reused, not a second
    // completion implementation. Put this one occurrence first and alone.
    list.current?.scrollTo({y:0,animated:false});
  },[reminderFocus?.key]);
  const displayedTasks=focusedAlert?sortedTasks.filter(task=>task.id===focusedAlert.taskId):blueHourReview?filterAgendaTasks(sortedTasks,taskView,taskQuery,taskWorkFilter):sortedTasks;
  const renderedToday=useLargeAgendaRows(JSON.stringify([todayDate,timeZone,taskView,taskQuery,taskWorkFilter,focusedAlert?.key]),displayedTasks);
  const todayTaskLabels=agendaTaskDisplayLabels(sortedTasks);
  const filtering=taskView!=='all'||taskWorkFilter!=='any'||!!taskQuery.trim();

  const studyClockIssues=projects.ready?unresolvedStudySessions(projects.cards,todayDate,timeZone):[];

  const completedCount = sortedTasks.filter(task => task.status === 'done').length;
  const pendingCount = sortedTasks.filter(task => task.status === 'pending').length;
  const trackCount = completedCount + pendingCount;
  const showToday = !blueHourReview || section === 'Today';
  const showUpcoming = !blueHourReview || section === 'Coming up';
  const showStudy = !blueHourReview || section === 'Study';
  const studyOnly=blueHourReview&&section==='Study';
  const focusedTimeline=blueHourReview&&section==='Timeline'?timelineFocus:undefined;
  const dateAddDisabled=!!focusedTimeline&&(!focusedTimeline.valid||loading||!!error);
  const studyOverview=studyOnly&&projects.ready&&!projects.error?studyAgendaPresentation(projects.cards,todayDate,timeZone):null;
  const [studyPlannerOpen,setStudyPlannerOpen]=useState(!!initialStudySlots);
  const [studyEntryRequest,setStudyEntryRequest]=useState(0);
  const studyEntryRef=useRef<ComponentRef<typeof Pressable>>(null);
  const studyEntryOpening=useRef(false),studyEntryWasOpen=useRef(false);
  const requestStudyPlanner=()=>{studyEntryOpening.current=true;setStudyEntryRequest(n=>n+1);};

  const [studySaveNotice,setStudySaveNotice]=useState(false);
  const studySaveStatus=useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(()=>{
    if(Platform.OS==='web'&&studyOnly&&studySaveNotice&&!studyPlannerOpen)
      (studySaveStatus.current as unknown as {focus?:(options?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});
  },[studyOnly,studySaveNotice,studyPlannerOpen]);
  // A keyboard user who closes a planner opened from Study's heading
  // returns to that exact action, not to the bottom of the study list.
  useLayoutEffect(()=>{
    if(!studyOnly){studyEntryOpening.current=false;studyEntryWasOpen.current=false;return;}
    if(studyPlannerOpen&&studyEntryOpening.current){studyEntryWasOpen.current=true;return;}
    if(studyPlannerOpen||!studyEntryWasOpen.current)return;
    studyEntryOpening.current=false;studyEntryWasOpen.current=false;
    if(Platform.OS==='web'&&!studySaveNotice&&!selectedStudy){
      const frame=requestAnimationFrame(()=>
        (studyEntryRef.current as unknown as {focus?:(opts?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true}));
      return()=>cancelAnimationFrame(frame);
    }
  },[studyOnly,studyPlannerOpen,studySaveNotice,selectedStudy]);
  const onStudyTimesSaved=useCallback(()=>setStudySaveNotice(true),[]);
  const onStudyPlannerOpen=useCallback((open:boolean)=>{setStudyPlannerOpen(open);if(open)setStudySaveNotice(false);onStudySlotsActive?.(open);},[onStudySlotsActive]);
  // The planner is first only while a person is actively planning. After
  // saving/closing, today's actionable study is first again.
  useEffect(()=>{if(studyOnly)list.current?.scrollTo({y:0,animated:false});},[studyOnly,studyPlannerOpen]);
  const showScheduled=showUpcoming&&(!blueHourReview||upcomingView==='scheduled');
  const showRoutines=showUpcoming&&(!blueHourReview||upcomingView==='routines');
  // Only the current saved data is browsed; the routine map never creates rows.
  const catalogReady=blueHourReview&&!loading&&!error;
  const catalogSelection=catalogReady?catalog.selection:{...emptyUpcomingCatalog(),limit:Number.MAX_SAFE_INTEGER};
  const savedScheduled=upcomingScheduledCatalog(upcomingOccurrences,catalogSelection);
  const savedRoutines=upcomingRoutineCatalog(routines,catalogSelection);
  const currentCatalog=upcomingView==='routines'?savedRoutines:savedScheduled;
  const catalogFocused=catalogReady&&currentCatalog.total>0&&(catalog.expanded||catalog.selection.day!==null||!!catalog.selection.query.trim());
  const upcomingGroups = new Map<string,HomeTaskItem[]>();
  for(const task of savedScheduled.rows){
    const group=upcomingGroups.get(task.occurrence_date)??[];
    group.push(task);upcomingGroups.set(task.occurrence_date,group);
  }
  const switchUpcoming=(view:'scheduled'|'routines')=>{
    if(stopping.current)return;
    setUpcomingView(view);setDeleteRoutine(null);setMoveNotice('');
    list.current?.scrollTo({y:0,animated:false});
  };
  const requestRoutineStop=(taskId:string)=>{
    if(stopping.current||busy||loading||!onStopRoutine)return;
    const current=routines.find(row=>row.task_id===taskId);
    const captured=current&&!error?makeReviewedRoutineStop(current,projects.ownerId,todayDate,timeZone,Crypto.randomUUID()):null;
    setSection('Coming up');setUpcomingView('routines');setTaskActionsId(null);
    setMoveNotice(captured?'':'Refresh your routines before reviewing a stop.');
    setDeleteRoutine(captured?{review:captured,attempted:false,message:'',blocked:false}:null);
    list.current?.scrollTo({y:0,animated:false});
  };
  const currentStop=deleteRoutine?.review;
  const stopStillCurrent=!!currentStop&&profileDayKey(now,timeZone)===todayDate&&!error&&routineStopStillMatches(currentStop,routines.find(r=>r.task_id===currentStop.source.id),projects.ownerId,todayDate,timeZone);
  const confirmRoutineStop=async()=>{
    if(!deleteRoutine||deleteRoutine.blocked||stopping.current||busy||loading||!onStopRoutine||((!stopStillCurrent||profileDayKey(new Date(),timeZone)!==todayDate)&&!deleteRoutine.attempted))return;
    const captured=deleteRoutine.review;stopping.current=true;
    setDeleteRoutine(state=>state?.review===captured?{...state,attempted:true,message:'Checking the exact stop…'}:state);
    let outcome:RoutineStopOutcome='uncertain';
    try{outcome=await onStopRoutine(captured);}catch{/* same receipt may be retried */}
    finally{stopping.current=false;}
    if(outcome==='stopped'){
      setDeleteRoutine(state=>state?.review===captured?null:state);
      setMoveNotice('Routine stopped. Completed and closed history stays.');
    }else setDeleteRoutine(state=>state?.review===captured?{...state,blocked:outcome==='changed',
      message:outcome==='changed'?'The saved routine or calendar changed. Nothing was stopped by this request. Open a new review.':'The stop result could not be confirmed. Retry this exact request to check it safely.'}:state);
  };
  const showingPlan = blueHourReview && showToday && plannerOpen;
  useEffect(()=>{list.current?.scrollTo({y:0,animated:false});},[showingPlan]);
  useEffect(()=>{onDayWindowActive?.(showingPlan);return()=>onDayWindowActive?.(false);},[showingPlan,onDayWindowActive]);
  const nextCommitment = [...sortedTasks, ...upcomingOccurrences]
    .filter(task=>task.status==='pending' && (verifiedTaskPlannedStart(task,timeZone,resolvePlanClock)??-Infinity)>now.getTime())
    .sort((a,b)=>Date.parse(a.scheduled_at!)-Date.parse(b.scheduled_at!))[0];
  const nextTime = nextCommitment?.scheduled_at && new Intl.DateTimeFormat(undefined, {
    ...(nextCommitment.occurrence_date!==todayDate ? { weekday:'short' as const } : {}),
    hour:'2-digit', minute:'2-digit', timeZone,
  }).format(new Date(nextCommitment.scheduled_at));
  const displayDate = blueHourReview ? new Intl.DateTimeFormat(undefined, {weekday:'short',day:'numeric',month:'long',timeZone}).format(now) : todayDate;

  const freeTimeCard = <FreeTimeCard owner={recoveryOwner} onOpenTask={onOpenFreeTask} initialWindow={incomingWindow} blueHourReview={blueHourReview} tasks={sortedTasks} now={now} restPreference={restPreference} timeZone={timeZone} ready={projects.ready&&!projects.saving&&protectedReady&&!loading&&!busy&&!error&&!projects.error} protectedBlocks={protectedBlocks} onProtectedTime={onProtectedTime?()=>onProtectedTime():undefined}
            dayPlanner={projects.ready ? { timeZone, cards: projects.cards } : undefined}
            onReviewMissing={id=>{
              if(loading||busy||error)return;
              if(!id){resetTaskFilters();setTaskView('pending');setTaskWorkFilter('needs-details');setPlannerOpen(false);setIncomingWindow(undefined);return;}
              const task=sortedTasks.find(row=>row.id===id&&row.occurrence_date===todayDate&&row.status==='pending');
              if(!task||isTaskLocked(task.task_id))return;
              const missing=taskMissingPlanDetails(task);
              if(!missing.clock&&!missing.duration)return;
              if(missing.clock&&task.kind==='routine')onPreviewMove(task,notice=>{if(notice)setMoveNotice(notice);});
              else onEditTask(task);
            }}
            canReviewMissing={id=>!loading&&!busy&&!error&&sortedTasks.some(row=>row.id===id&&row.occurrence_date===todayDate&&row.status==='pending'&&!isTaskLocked(row.task_id))}
            onOpenStudy={ref=>{setSelectedStudy(ref);setSection('Study');setPlannerOpen(false);setIncomingWindow(undefined);}}
            verifyDirectGap={verifyDirectGap} onOpenLearning={(cardId,stepId)=>{setPlannerOpen(false);setIncomingWindow(undefined);onOpenCards(cardId,false,'Today',stepId);}}

            onReviewSuggestion={suggestion=>{
              setMoveNotice('');
              onReviewSuggestion(suggestion,notice=>{
                if (notice) {
                  setMoveNotice(notice);
                  setPlannerOpen(false);setIncomingWindow(undefined);
                }
              });
            }} />;

  const studyPlanner=recoveryOwner?<StudySlotPlanner key={'study-planner-'+recoveryOwner+todayDate+timeZone} owner={recoveryOwner} today={todayDate} zone={timeZone} now={now} ready={protectedReady&&projects.ready&&!loading&&!busy&&!error&&!projects.error} projects={projects} protectedBlocks={protectedBlocks} verifyPrivatePlan={verifyPrivatePlan} initialOpen={!!initialStudySlots} headerEntry={studyOnly&&!selectedStudy} entryRequest={studyEntryRequest} initialRevision={initialStudySlots?.revision} onBooked={ref=>setSelectedStudy(ref)} initialDelay={initialStudySlots?.delay} initialOwner={initialStudySlots?.owner} initialWindow={initialStudySlots?.window} initialWindows={initialStudySlots?.windows} initialDay={initialStudySlots?.day} initialZone={initialStudySlots?.zone} onActiveChange={onStudyPlannerOpen} onSaved={studyOnly?onStudyTimesSaved:undefined}/>:null;
  const studySection=<AgendaStudySection key="study-sessions" blueHourReview={blueHourReview} projects={projects} today={todayDate} onOpenCards={()=>onOpenCards()} onFocusStudy={onFocusStudy} onOpenRecall={onOpenRecall} selectedStudy={selectedStudy} onShowAll={()=>setSelectedStudy(null)} onPlanStudy={studyOnly&&!selectedStudy&&!studyPlannerOpen&&!!recoveryOwner?requestStudyPlanner:undefined} planEntryRef={studyEntryRef} />;

  const recoveryPanel=recoveryOwner?<PreviousDayRecovery key={recoveryOwner+'/'+todayDate+'/'+timeZone} owner={recoveryOwner} today={todayDate} zone={timeZone} cards={projects.allCards} studyReady={projects.ready&&!projects.error} initialOpen={initialRecovery} initialDay={initialRecoveryDay} initialFocus={initialRecoveryFocus} initialOverview={initialRecoveryOverview} onActiveChange={onRecoveryActive}
            onTodayPlan={()=>list.current?.scrollTo({y:0,animated:false})}
            onViewToday={()=>{setPlannerOpen(false);setIncomingWindow(undefined);list.current?.scrollTo({y:0,animated:false});}} onRecovered={onRecoveredTask}
            onStudy={s=>{if(s.linked){setSelectedStudy({cardId:s.cardId,sessionId:s.sessionId});setSection('Study');}else onOpenCards(s.cardId);}}/>:null;
  if(routineOverview&&recoveryOwner){return <RoutineCalendarLookupScreen key={JSON.stringify(routineOverview)} seed={routineOverview} owner={recoveryOwner} today={todayDate} zone={timeZone} routines={routines} ready={!loading&&!busy&&!error&&projects.ownerId===recoveryOwner} blocked={!!error} origin="routines" onClose={()=>setRoutineOverview(null)}/>;}
  if(routineHistory){
    const scope=routineHistory,live=routines.filter(r=>r.task_id===scope.source.id);
    const current=live.length===1?routineScheduleSource(live[0]):null;
    const ready=!loading&&!busy&&!error&&scope.owner===projects.ownerId&&scope.day===todayDate&&scope.zone===timeZone&&JSON.stringify(current)===JSON.stringify(scope.source);
    return <RoutineHistoryScreen owner={scope.owner} today={scope.day} zone={scope.zone} source={scope.source} ready={ready} onClose={()=>setRoutineHistory(null)}/>;
  }
  // A direct historical read from X, Journal or a saved promise is not a
  // task-editing screen. Render one actual record surface, without today's
  // metrics, Add task, unrelated tabs or the companion dock.
  if(initialRecovery&&showingPlan&&recoveryOwner){
    return <View testID="agenda-blue-hour-review" style={[styles.root,review.root]}>
      <BlueHourHeader title="Day history" back={{label:backLabel,onPress:onBackHome}}/>
      <ScrollView ref={list} contentContainerStyle={[styles.listContent,review.stream]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {recoveryPanel}
      </ScrollView>
    </View>;
  }
  return (
    <View testID={blueHourReview ? "agenda-blue-hour-review" : undefined} style={[styles.root, blueHourReview && review.root]}>
      {/* Header */}
      <View style={[styles.header, blueHourReview && review.header]}>
        <Pressable accessibilityRole="button" onPress={onBackHome} style={[styles.backBtn, blueHourReview && review.navButton]}>
          <Text style={[styles.backText, blueHourReview && review.navText]}>{backLabel}</Text>
        </Pressable>
        <View style={styles.headerCenter}>
          <Text accessibilityRole="header" style={[styles.title, blueHourReview && review.title]}>Agenda</Text>
          <Text style={[styles.subtitle, blueHourReview && review.date]}>{focusedTimeline?(focusedTimeline.valid?formatProjectDate(focusedTimeline.date)+' · Timeline':'Calendar changed'):displayDate}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onRefresh} style={[styles.refreshBtn, blueHourReview && review.navButton]}>
          <Text style={[styles.refreshText, blueHourReview && review.navText]}>Refresh</Text>
        </Pressable>
      </View>

      {/* Compact Stats Bar */}
      <View style={[styles.statsStrip, blueHourReview && review.vitals]}>
        <Text style={[styles.statText, blueHourReview && review.vitalText]}>Lv.{userState?.level ?? '—'}</Text>
        <Text style={styles.statDivider}>·</Text>
        <Text style={[styles.statText, blueHourReview && review.vitalText]}>{userState?.xp_total ?? '—'} XP</Text>
        <Text style={styles.statDivider}>·</Text>
        <Text style={[styles.statText, blueHourReview && review.vitalText]}>{userState?.coins ?? '—'} Coins</Text>
      </View>

      {blueHourReview && <View accessibilityRole="tablist" accessibilityLabel="Agenda sections" style={review.tabs}>
        {agendaSections.map(item => <Pressable key={item} accessibilityRole="tab" aria-selected={section===item}
          accessibilityState={{selected:section===item}} onPress={()=>{if(stopping.current)return;onClearReminderFocus?.();onClearHomeWindowFocus?.();setSection(item);setSelectedStudy(null);setStudySaveNotice(false);setMoveNotice('');setPlannerOpen(false);setIncomingWindow(undefined);setDeleteRoutine(null);resetTaskFilters();}}
          style={({pressed})=>[review.tab,section===item&&review.selectedTab,pressed&&buttonArt.pressed]}>
          <Text style={[review.tabText,section===item&&review.selectedTabText]}>{item}</Text>
        </Pressable>)}
      </View>}

      {blueHourReview&&showUpcoming&&<FocusedSectionTabs label="Coming up views" selected={upcomingView} onSelect={switchUpcoming} sections={[
            {id:'scheduled',label:'Scheduled ('+upcomingOccurrences.length+')',accessibleLabel:'Scheduled tasks'},
            {id:'routines',label:'Routines ('+routines.length+')',accessibleLabel:'Routines'},
          ]}/>}

      {/* Visible Error Banner */}
      {!!error && (
        <View style={styles.errorBanner}>
          <Text accessibilityLiveRegion="polite" style={styles.errorText}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClearError} style={styles.errorDismiss}>
            <Text style={styles.errorDismissText}>✕</Text>
          </Pressable>
        </View>
      )}

      {/* Full Task List */}
      <BlueHourReveal trigger={section} still={!blueHourReview} style={styles.listContainer} testID="agenda-panel-motion">
        <ScrollView ref={list} key={blueHourReview?section:'legacy'} contentContainerStyle={[styles.listContent, blueHourReview && review.stream]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {recoveryNotice}
          {focusedAlert&&<View style={review.panel} testID="agenda-reminder-focus"><Text accessibilityRole="header" style={review.heading}>From your reminder</Text><Text style={review.body}>{focusedAlert.checking?'Checking today’s saved task…':focusedAlert.taskId?'Only the matching task is shown. Check it when you actually finish.':'The original task or time no longer matches. No other task was selected.'}</Text><Pressable accessibilityRole="button" onPress={onClearReminderFocus} style={review.lightButton}><Text style={review.actionText}>Show all tasks</Text></Pressable></View>}
          {privateReminderIssue&&<View style={review.panel}>
            <Text accessibilityLiveRegion="polite" style={review.heading}>Private reminder needs review</Text>
            <Text style={review.body}>Saved reminder times could not be checked. Work suggestions are paused until the records are available and the times are clear.</Text>
            {!!onPrivateReminders&&<Pressable accessibilityRole="button" style={review.lightButton} onPress={()=>onPrivateReminders(section==='Timeline')}><Text style={review.actionText}>Review private reminders</Text></Pressable>}
          </View>}
          {!!studyClockIssues.length&&<View style={review.panel}>
            <Text accessibilityLiveRegion="polite" style={review.heading}>Study clock needs review</Text>
            <Text style={review.body}>I can’t safely plan around {studyClockIssues[0].title} yet. Choose a valid study time or leave it untimed.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Review study clock" style={review.lightButton} onPress={()=>{
              const item=studyClockIssues[0];
              const saved=projects.cards.find(c=>c.id===item.cardId)?.studyPlan?.sessions.find(s=>s.id===item.sessionId);
              if(saved?.onAgenda){setSection('Study');setSelectedStudy(item);setPlannerOpen(false);setIncomingWindow(undefined);}else onOpenCards(item.cardId);
            }}><Text style={review.actionText}>Review study clock</Text></Pressable>
          </View>}
          {!loading && !blueHourReview && freeTimeCard}
          {!loading && blueHourReview && showToday && !focusedAlert && <View style={[review.todayBanner,styles.focusSummary]}>
            <View style={[review.taskHeader,styles.summaryHeader]}>
              <View style={styles.summaryIcon}><HomeQuestGlyph id={showingPlan?'plan':'agenda'}/></View>
              <View style={styles.taskOverview}>
                <Text accessibilityRole="header" style={[review.streamHeading,styles.summaryHeading]}>{showingPlan ? (initialRecovery?'Saved day history':'Plan your day') : 'Today’s tasks'}</Text>
                {!showingPlan && <Text accessibilityLiveRegion="polite" style={[review.streamMeta,styles.summaryMeta]}>{completedCount} of {trackCount} done</Text>}
              </View>
              {showingPlan&&<Pressable testID="agenda-planner-toggle" accessibilityRole="button" accessibilityState={{expanded:true}}
                onPress={()=>{setIncomingWindow(undefined);setPlannerOpen(false);resetTaskFilters();}} style={({pressed})=>[review.plannerToggle,pressed&&buttonArt.pressed]}>
                <Text style={review.navText}>Back to tasks</Text>
              </Pressable>}
            </View>
            {!showingPlan && trackCount > 0 && <BlueHourProgress count={completedCount} total={trackCount}/>}
            {!showingPlan && nextCommitment && nextTime && <Text testID="agenda-next-commitment" style={[review.streamMeta,styles.nextScheduled]}>
              Next scheduled · {nextTime} {nextCommitment.title}
            </Text>}
            {!showingPlan&&<View style={styles.planningActions}>
              <Pressable testID="agenda-planner-toggle" accessibilityRole="button" accessibilityState={{expanded:false}}
                onPress={()=>{setPlannerOpen(true);resetTaskFilters();}} style={({pressed})=>[review.plannerToggle,buttonArt.primary,styles.planningAction,pressed&&buttonArt.pressed]}>
                <Text style={review.navText}>Plan or rest</Text>
              </Pressable>
              {!!onOpenBatchPlanner&&<Pressable accessibilityRole="button" accessibilityLabel="Plan several tasks" onPress={()=>onOpenBatchPlanner(0)}
                style={({pressed})=>[review.lightButton,styles.planningAction,pressed&&buttonArt.pressed]}><Text style={[review.actionText,styles.planningLabel]}>Plan several</Text></Pressable>}
            </View>}
            {!showingPlan&&onFindSavedTask&&<Pressable accessibilityRole="button" accessibilityLabel="Find saved task across dates" onPress={()=>onFindSavedTask('Today')} style={styles.findAcrossDates}><Text style={styles.findAcrossDatesText}>Find saved task across dates ›</Text></Pressable>}
          </View>}
          {!!savedPlanningWindows&&!deleteRoutine&&!loading&&!focusedAlert&&!showingPlan&&!studyPlannerOpen&&(section==='Today'||section==='Study'||section==='Coming up')&&<MixedPlanningWindowsPanel {...savedPlanningWindows}/>}
          {!loading && showingPlan && <>{!initialRecovery&&freeTimeCard}
          {recoveryPanel}
          </>}
          {!!moveNotice && <Text accessibilityLiveRegion="polite" style={[styles.metaText,blueHourReview&&review.streamMeta]}>{moveNotice}</Text>}
          {catalogReady&&showUpcoming&&!deleteRoutine&&currentCatalog.total>0&&<UpcomingCatalogFilter mode={upcomingView} selection={catalog.selection} days={currentCatalog.days} total={currentCatalog.total} matched={currentCatalog.matched} shown={currentCatalog.rows.length} expanded={catalog.expanded}
            onExpand={()=>updateCatalog(catalog.selection,!catalog.expanded)}
            onQuery={query=>updateCatalog({...catalog.selection,query,limit:UPCOMING_CATALOG_PAGE})}
            onDay={day=>updateCatalog({...catalog.selection,day,limit:UPCOMING_CATALOG_PAGE})}
            onClear={()=>updateCatalog(emptyUpcomingCatalog())}/>}
          {blueHourReview&&showScheduled&&!loading&&!catalogFocused&&(onOpenBatchPlanner||onOpenLaterAgenda||onReviewEditRecovery)&&<View style={[review.todayBanner,styles.planSummary]}>
            <View style={styles.summaryHeader}><View style={styles.summaryIcon}><HomeQuestGlyph id="plan"/></View><Text accessibilityRole="header" style={[review.streamHeading,styles.summaryHeading,styles.summaryFlexible]}>Plan ahead</Text></View>
            <View style={styles.planningActions}>
              {!!onOpenBatchPlanner&&<Pressable accessibilityRole="button" accessibilityLabel="Plan several tasks" onPress={()=>onOpenBatchPlanner(1)} style={[review.lightButton,buttonArt.primary,styles.planningAction]}><Text style={[review.actionText,styles.planningLabel]}>Plan several</Text></Pressable>}
              {!!onOpenLaterAgenda&&<Pressable accessibilityRole="button" accessibilityLabel="See later dates" onPress={onOpenLaterAgenda} style={[review.lightButton,styles.planningAction]}><Text style={review.actionText}>See later dates</Text></Pressable>}
            </View>
            {!!onReviewEditRecovery&&<Pressable accessibilityRole="button" onPress={onReviewEditRecovery} style={review.lightButton}><Text style={review.actionText}>Check unfinished edit</Text></Pressable>}
            {!!onFindSavedTask&&<Pressable accessibilityRole="button" accessibilityLabel="Find saved task across dates" onPress={()=>onFindSavedTask('Coming up')} style={styles.findAcrossDates}><Text style={styles.findAcrossDatesText}>Find saved task across dates ›</Text></Pressable>}
          </View>}
          {blueHourReview&&showScheduled&&!loading&&!catalogFocused&&onReminderSettings&&<TaskReminderReview source={reminderReviewSource} now={now} zone={timeZone} onSettings={onReminderSettings} onOpenRecord={onOpenReminderRecord} initialReview={initialReminderReview} onInitialReviewConsumed={onReminderReviewConsumed}/>}
          {showScheduled && !loading && savedScheduled.rows.length>0 && <View style={styles.upcomingGroups} testID="agenda-upcoming-scheduled">
            {[...upcomingGroups].map(([day,tasks])=><View key={day} testID={'agenda-upcoming-date-'+day} style={[styles.taskCard,styles.seriesPanel,blueHourReview&&review.panel]}>
              <Text accessibilityRole="header" style={[styles.taskTitle,blueHourReview&&review.heading]}>{formatProjectDate(day)}</Text>
              {tasks.map((task,index)=>(
                <View key={task.id} style={[styles.upcomingRow,index>0&&styles.upcomingDivider]}>
                  <View style={styles.taskInfo}>
                    <Text style={[styles.taskTitle, blueHourReview && review.ink]}>{task.title}</Text>
                    <Text style={[styles.metaText, blueHourReview && review.body]}>{taskClockNeedsReview(task)?'Time needs review · no alarm':formatScheduleLabel(task.schedule_time) ?? 'No time set'}</Text>
                  </View>
                  {task.kind==='one_off'&&task.status==='pending'&&<Pressable accessibilityRole="button" accessibilityLabel={`Edit upcoming ${task.title}`} disabled={busy||isTaskLocked(task.task_id)} onPress={()=>onEditTask(task)} style={[styles.editBtn,blueHourReview&&review.lightButton]}><Text style={[styles.editText,blueHourReview&&review.actionText]}>Edit</Text></Pressable>}
                  {(task.kind==='one_off'||task.kind==='routine'&&taskClockNeedsReview(task)) && task.status==='pending' && <Pressable accessibilityLabel={task.kind==='routine'?`Review upcoming time for ${task.title}`:`Move upcoming ${task.title}`} accessibilityRole="button"
                    disabled={busy||isTaskLocked(task.task_id)} style={({pressed})=>[styles.editBtn,blueHourReview&&review.lightButton,pressed&&buttonArt.pressed]}
                    onPress={()=>{setTaskActionsId(null);setMoveNotice('');onPreviewMove(task,notice=>{if(notice)setMoveNotice(notice);});}}>
                    <Text style={[styles.editText, blueHourReview && review.actionText]}>{task.kind==='routine'?'Review time':'Move'}</Text>
                  </Pressable>}
                  {blueHourReview&&relatedCards(task,'Coming up')}
                </View>
              ))}
            </View>)}
          </View>}
          {showRoutines&&deleteRoutine&&<View testID="routine-stop-review" style={[styles.taskCard,review.panel,styles.stopReview]}>
            <Text accessibilityRole="header" style={styles.stopHeading}>Stop this routine?</Text>
            <Text style={styles.stopTitle}>{deleteRoutine.review.source.title}</Text>
            <View style={styles.stopSummary}>
              <Text style={styles.stopSummaryText}>{routineDaysLabel(deleteRoutine.review.source.days)} · {formatScheduleLabel(deleteRoutine.review.source.clock)??'No time set'}</Text>
              <Text style={styles.stopSummaryText}>{deleteRoutine.review.source.duration===null?'No work length set':deleteRoutine.review.source.duration+' min per session'} · Effort {deleteRoutine.review.source.effort}/5</Text>
              {!!deleteRoutine.review.source.start&&<Text style={styles.stopSummaryText}>Starts {formatProjectDate(deleteRoutine.review.source.start)}</Text>}
            </View>
            <Text style={styles.stopCopy}>This stops repeating and removes unfinished open occurrences, including today if pending. Completed and closed history, XP and Coins stay.</Text>
            {(!stopStillCurrent&&!deleteRoutine.attempted||!!deleteRoutine.message)&&<Text accessibilityLiveRegion="polite" style={styles.stopWarning}>{deleteRoutine.message||'The current routine or calendar changed. Close this review and reopen it.'}</Text>}
            {!deleteRoutine.blocked&&(stopStillCurrent||deleteRoutine.attempted)&&<Pressable accessibilityRole="button" accessibilityLabel="Stop routine" disabled={busy||loading||stopping.current}
              style={[review.destructive,styles.stopPrimary]} onPress={()=>void confirmRoutineStop()}><Text style={[review.destructiveText,styles.stopPrimaryText]}>{deleteRoutine.attempted?'Check or retry stop':'Stop routine'}</Text></Pressable>}
            <Pressable accessibilityRole="button" disabled={busy||stopping.current} onPress={()=>setDeleteRoutine(null)} style={[review.lightButton,styles.stopKeep]}><Text style={review.actionText}>{deleteRoutine.blocked||deleteRoutine.attempted?'Close review':'Keep routine'}</Text></Pressable>
          </View>}
          {showRoutines&&!deleteRoutine && !loading && savedRoutines.rows.length>0 && <View testID="agenda-upcoming-routines" style={[styles.taskCard,styles.seriesPanel,blueHourReview&&review.panel]}>
            <Text accessibilityRole="header" style={[styles.taskTitle,blueHourReview&&review.heading]}>Your routines</Text>
            {blueHourReview&&!!recoveryOwner&&<Pressable accessibilityRole="button" accessibilityLabel="Review routine progress" disabled={busy||loading||!!error} onPress={()=>setRoutineOverview({owner:recoveryOwner,day:todayDate,zone:timeZone,query:{title:'',mode:'overview',window:7}})} style={[review.lightButton,{minHeight:44,justifyContent:'center',alignItems:'center'}]}><Text style={review.actionText}>Review routine progress</Text></Pressable>}
            {!catalogFocused&&<Text style={[styles.metaText,blueHourReview&&review.body]}>Manage repeat days and future reminder times, even on a day off.</Text>}
            {savedRoutines.rows.map(routine=><View key={routine.task_id} testID={'routine-card-'+routine.task_id} style={styles.routineCard}>
              <Text style={[styles.taskTitle,blueHourReview&&review.ink]}>{routine.title}</Text>
              <View style={styles.routineTiming}><Text style={styles.routineTimingText}>{routineDaysLabel(routine.routineDays??[])} · {formatScheduleLabel(routine.schedule_time)??'No time set'}</Text></View>
              {!!routine.routineStartDate&&routine.routineStartDate>todayDate&&<Text style={styles.routineFuture}>Starts {formatProjectDate(routine.routineStartDate)}</Text>}
              <Text style={[styles.metaText,blueHourReview&&review.body]}>{routine.duration_min==null?'No work length set':routine.duration_min+' min'} · Effort {routine.effort}/5</Text>
              <View style={styles.metaRow}>
                {blueHourReview&&!!recoveryOwner&&<Pressable accessibilityRole="button" accessibilityLabel={'Open routine calendar for '+routine.title} disabled={busy||loading||!!error||!routineScheduleSource(routine)} onPress={()=>{const source=routineScheduleSource(routine);if(source)setRoutineHistory({source,owner:recoveryOwner,day:todayDate,zone:timeZone});}} style={[styles.editBtn,review.lightButton]}><Text style={[styles.editText,review.actionText]}>Calendar</Text></Pressable>}
                <Pressable accessibilityRole="button" accessibilityLabel={'Edit routine '+routine.title} disabled={busy} onPress={()=>onEditTask(routine)} style={[styles.editBtn,blueHourReview&&review.lightButton]}><Text style={[styles.editText,blueHourReview&&review.actionText]}>Edit</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={'Stop routine '+routine.title} disabled={busy||!onStopRoutine} onPress={()=>requestRoutineStop(routine.task_id)} style={[styles.deleteBtn,blueHourReview&&review.destructive]}><Text style={[styles.deleteText,blueHourReview&&review.destructiveText]}>Review stop</Text></Pressable>
              </View>
            </View>)}
          </View>}
          {catalogReady&&showUpcoming&&!deleteRoutine&&currentCatalog.hasMore&&<Pressable accessibilityRole="button" accessibilityLabel="Show more saved tasks" onPress={()=>updateCatalog({...catalog.selection,limit:catalog.selection.limit+UPCOMING_CATALOG_PAGE})} style={review.lightButton}><Text style={review.actionText}>Show {Math.min(UPCOMING_CATALOG_PAGE,currentCatalog.matched-currentCatalog.rows.length)} more</Text></Pressable>}
          {blueHourReview && showScheduled && !loading && upcomingOccurrences.length===0 &&
            <View style={review.panel}><Text accessibilityRole="header" style={review.heading}>Nothing coming up</Text>
              <Text style={review.body}>Tasks scheduled for later will appear here.</Text></View>}
          {blueHourReview&&showRoutines&&!deleteRoutine&&!loading&&routines.length===0&&<View style={review.panel}>
            <Text accessibilityRole="header" style={review.heading}>No routines yet</Text>
            <Text style={review.body}>Create a repeating task from Add task. Your saved routine definitions will appear here.</Text>
            {!!recoveryOwner&&<Pressable accessibilityRole="button" accessibilityLabel="Review stopped routine history" disabled={busy||loading||!!error} onPress={()=>setRoutineOverview({owner:recoveryOwner,day:todayDate,zone:timeZone,query:{title:'',mode:'stopped',window:7}})} style={[review.lightButton,{minHeight:44,justifyContent:'center',alignItems:'center'}]}><Text style={review.actionText}>Review stopped routine history</Text></Pressable>}
          </View>}
          {blueHourReview&&section==='Timeline'&&focusedTimeline?.valid&&dateCreationNotice&&<View style={[review.panel,styles.dateSaveNotice]} testID="selected-date-task-saved">
            <Text accessibilityLiveRegion="polite" style={styles.dateSaveText}>{dateCreationNotice.message}</Text>
            <View style={styles.dateNoticeActions}>
              {dateCreationNotice.canOpen&&dateCreationNotice.date!==focusedTimeline.date&&onOpenCreatedDay&&<Pressable accessibilityRole="button" onPress={()=>onOpenCreatedDay(dateCreationNotice.date)} style={[review.lightButton,styles.dateNoticeButton]}><Text style={review.actionText}>Open saved date</Text></Pressable>}
              <Pressable accessibilityRole="button" onPress={onDismissDateCreation} accessibilityLabel="Dismiss saved task notice" style={[review.lightButton,styles.dateNoticeButton]}><Text style={review.actionText}>Dismiss</Text></Pressable>
            </View>
          </View>}
          {blueHourReview && section==='Timeline' && <AgendaTimeline key={JSON.stringify([projects.ownerId,timelineFocus?.date??'all'])}
            tasks={[...sortedTasks,...upcomingOccurrences]} cards={projects.cards} prayers={prayers} homeWindowFocus={homeWindowFocus&&focusRefused?{...homeWindowFocus,entry:null,checking:false}:homeWindowFocus} onClearHomeWindowFocus={()=>{++checkInSerial.current;onClearHomeWindowFocus?.();}} focus={timelineFocus} onClearFocus={onClearTimelineFocus} onReopenFocus={onReopenTimelineFocus} onOpenWeek={onOpenWeek} onCancelCardOnlyOpen={()=>{++checkInSerial.current;}}
            today={todayDate} timeZone={timeZone} ready={!loading && !error && projects.ready && !projects.error && protectedReady} protectedTimes={protectedTimes} privateReminders={privateReminders} onPrivateReminders={onPrivateReminders?()=>onPrivateReminders(true):undefined} onProtectedTime={onProtectedTime?()=>onProtectedTime(undefined,true):undefined}
            projectError={projects.error} onRetryProjects={projects.retryLoad} onPlanPrayer={onPlanPrayer} canPlanPrayer={canPlanPrayer}
            getToggle={entry=>{
              if(homeWindowFocus?.origin==='check-in'||entry.cardOnlyStudy||entry.day!==todayDate||entry.status==='skipped')return null;
              if(entry.source==='task'){
                const item=sortedTasks.find(row=>row.id===entry.taskId);
                if(!item)return null;
                return {disabled:loading||busy||!!error||isTaskLocked(item.task_id),onPress:()=>onToggleTask(item)};
              }
              if(entry.source==='study'&&entry.studyRef){
                const ref=entry.studyRef;
                return {disabled:!projects.ready||projects.saving||!!projects.error,onPress:()=>{if(!homeWindowFocus){void projects.changeStudy(ref,{kind:'complete',complete:entry.status!=='done'},todayDate);return;}const serial=++checkInSerial.current;void (async()=>{if(!await onVerifyHomeWindowFocus?.(entry).catch(()=>false)||checkInSerial.current!==serial)return;await projects.changeStudy(ref,{kind:'complete',complete:entry.status!=='done'},todayDate);})();}};
              }
              return null;
            }}
            onOpen={async entry=>{
              const serial=++checkInSerial.current;setMoveNotice('');
              if(homeWindowFocus){
                const verified=await onVerifyHomeWindowFocus?.(entry).catch(()=>false);
                if(checkInSerial.current!==serial)return;
                if(!verified){setFocusRefused(true);return;}
              }
              setPlannerOpen(false);setIncomingWindow(undefined);setTaskActionsId(null);
              if(!entry.cardOnlyStudy)onClearHomeWindowFocus?.();
              if(entry.source==='study'&&entry.studyRef){if(entry.cardOnlyStudy)void openCardOnlyStudy(entry,serial);else{setSelectedStudy(entry.studyRef);setSection('Study');}}
              else if(entry.source==='deadline'&&entry.cardId)onOpenCards(entry.cardId);
              else if(entry.source==='check-in'&&entry.cardId)void openChosenCheckIn(entry.cardId,entry.day,serial);
              else if(entry.source==='roadmap')void openRoadmapTarget(entry,serial);
              else if(entry.source==='private-reminder'){onPrivateReminders?.(true);}
              else if(entry.source==='personal'&&entry.protectedId){onProtectedTime?.(entry.protectedId,true);}
              else if(entry.source==='prayer'){if(entry.prayerId&&onOpenPrayer)onOpenPrayer(entry.prayerId);else onBackHome();}
              else {
                const item=[...sortedTasks,...upcomingOccurrences].find(row=>row.id===entry.taskId);
                if(item?.kind==='routine'&&taskClockNeedsReview(item)&&!busy&&!isTaskLocked(item.task_id))
                  onPreviewMove(item,notice=>{if(notice)setMoveNotice(notice);});
                else if(item?.occurrence_date===todayDate && !busy)onEditTask(item);
                else if(item?.kind==='routine'&&!busy)onEditTask(item);
                else if(item?.kind==='one_off'&&item.status==='pending'&&!busy&&!isTaskLocked(item.task_id))
                  onPreviewMove(item,notice=>{if(notice)setMoveNotice(notice);});
                else {setUpcomingView('scheduled');setDeleteRoutine(null);setSection('Coming up');}
              }
            }} />}
          {studyOnly&&studySaveNotice&&!studyPlannerOpen&&<View style={review.panel} testID="study-slot-save-status" ref={studySaveStatus} {...(Platform.OS==='web'?{tabIndex:-1}: {})}><Text accessibilityLiveRegion="polite" style={review.body}>Study times saved. No reminders were enabled.</Text>{onResumeMixedTaskPlan&&<Pressable accessibilityRole="button" accessibilityLabel="Review remaining tasks" onPress={onResumeMixedTaskPlan} style={[review.lightButton,buttonArt.primary,styles.planningAction]}><Text style={review.actionText}>Review remaining tasks</Text></Pressable>}</View>}
          {showStudy&&(studyOnly&&!studyPlannerOpen?[studySection,studyPlanner]:initialStudySlots?.revision&&studyPlannerOpen?[studyPlanner]:[studyPlanner,studySection])}

          {loading && (!blueHourReview || (section!=='Study' && section!=='Timeline')) ? <View style={styles.stateBox}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={[styles.stateText,blueHourReview&&review.streamMeta]}>Loading today’s tasks…</Text>
          </View> : showToday && !showingPlan && !loading && <>
            {!focusedAlert&&blueHourReview&&(sortedTasks.length>=2||filtering||taskSearchOpen)&&<AgendaTaskFilter
              view={taskView} work={taskWorkFilter} query={taskQuery} searchOpen={taskSearchOpen} total={sortedTasks.length} pending={pendingCount} done={completedCount}
              skipped={sortedTasks.length-trackCount} shown={displayedTasks.length}
              onView={value=>{setTaskView(value);setTaskActionsId(null);}}
              onWork={value=>{setTaskWorkFilter(value);setTaskActionsId(null);}}
              onQuery={value=>{setTaskQuery(value);setTaskActionsId(null);}}
              onSearch={()=>{setTaskSearchOpen(value=>!value);if(taskSearchOpen)setTaskQuery('');setTaskActionsId(null);}}
              onReset={resetTaskFilters}/>}
            {!focusedAlert&&sortedTasks.length===0&&!filtering&&(blueHourReview?<View style={review.panel}>
              <View style={styles.summaryHeader}><View style={[styles.summaryIcon,styles.restIcon]}><HomeQuestGlyph id="rest"/></View><View style={styles.summaryFlexible}><Text style={review.eyebrow}>A LITTLE BREATHING ROOM</Text>
              <Text accessibilityRole="header" style={review.heading}>No tasks today</Text></View></View>
              <Text style={review.body}>There’s room in your day. Add something if you want, or leave the time free.</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={()=>onOpenAddTask()} style={[review.lightButton,{alignSelf:'flex-start'},busy&&{opacity:.5}]}><Text style={review.actionText}>Add your first task</Text></Pressable>
            </View>:<View style={styles.stateBox}>
              <Text style={styles.emptyTitle}>No tasks today</Text>
              <Text style={styles.stateText}>Add a task to start your list.</Text>
            </View>)}
            {!focusedAlert&&blueHourReview&&filtering&&!displayedTasks.length&&<View style={review.panel}>
              <Text accessibilityRole="header" style={review.heading}>No matching tasks</Text>
              <Text style={review.body}>{taskView==='pending'&&taskWorkFilter==='any'&&!taskQuery.trim()?'Nothing open in this view. Switch to Done if you need to undo a check.':'Try another status, work filter or task name. Your saved list is still there.'}</Text>
            </View>}
            {renderedToday.visible.map((task) => {
              const displayTitle=todayTaskLabels.get(task.id)??task.title;
              const locked = isTaskLocked(task.task_id);
              const isDone = task.status === 'done',isSkipped=task.status==='skipped',isPending=task.status==='pending';
              const phase=loading||error?null:taskPlannedPhase(task,now,timeZone,resolvePlanClock);
              const timeLabel = taskClockNeedsReview(task)?'Time needs review · no alarm':phase==='review'?'Check saved time':formatScheduleLabel(task.schedule_time);

              const actions = <>
                  {task.kind==='one_off'&&task.status!=='pending'?<Text style={[styles.metaText,blueHourReview&&review.body]}>Settled records stay unchanged. Undo today’s completion to edit.</Text>:
                  <Pressable accessibilityLabel={`Edit ${displayTitle}`} accessibilityRole="button" disabled={busy}
                    onPress={() => {setTaskActionsId(null);onEditTask(task);}} style={[styles.editBtn, blueHourReview && review.lightButton]}>
                    <Text style={[styles.editText, blueHourReview && review.actionText]}>Edit</Text>
                  </Pressable>}
                  {(task.kind==='one_off'||task.kind==='routine'&&taskClockNeedsReview(task)) && task.status==='pending' && <Pressable
                    accessibilityLabel={task.kind==='routine'?`Review time for ${displayTitle}`:`Move ${displayTitle}`} accessibilityRole="button" disabled={busy||locked}
                    onPress={()=>{setTaskActionsId(null);setMoveNotice('');onPreviewMove(task,notice=>{if(notice)setMoveNotice(notice);});}}
                    style={[styles.editBtn, blueHourReview && review.lightButton]}>
                    <Text style={[styles.editText, blueHourReview && review.actionText]}>{task.kind==='routine'?'Review time':'Move'}</Text>
                  </Pressable>}
                  <Pressable accessibilityLabel={`Delete ${displayTitle}`} accessibilityRole="button" disabled={busy}
                    onPress={() => {setTaskActionsId(null);if(task.kind==='routine')requestRoutineStop(task.task_id);else onDeleteTask(task.task_id);}} style={({ pressed }) => [
                      styles.deleteBtn, blueHourReview && review.destructive, pressed && buttonArt.pressed]}>
                    <Text style={[styles.deleteText, blueHourReview && review.destructiveText]}>{task.kind==='routine'?'Review stop':'Delete'}</Text>
                  </Pressable>
                </>;
              return (
                <View
                  key={task.id} testID={'agenda-task-row-'+task.id}
                  style={[
                    styles.taskCard,
                    blueHourReview && review.taskCard,
                    isDone && styles.taskCardDone,
                    locked && styles.taskCardLocked,
                    blueHourReview && isDone && styles.semanticDone,
                    blueHourReview && isSkipped && styles.semanticSkipped,
                    blueHourReview && locked && isPending && review.locked,
                  ]}
                >
                  <View style={[styles.taskPrimaryRow,!blueHourReview&&styles.legacyPrimaryRow]}>
                  <Pressable
                    accessibilityRole="checkbox" aria-checked={isDone}
                    accessibilityLabel={[displayTitle, timeLabel, phase&&phase!=='review'&&taskPlannedPhaseLabel[phase],
                      isSkipped && 'Skipped', isPending && task.important && 'Urgent',
                      `Effort ${task.effort}`, task.duration_min && `${task.duration_min} min`,
                      locked && 'Locked',
                    ].filter(Boolean).join(' ')}
                    accessibilityState={{ checked: isDone, disabled: busy || locked || task.status === 'skipped' }}
                    disabled={busy || locked || task.status === 'skipped'}
                    onPress={() => onToggleTask(task)}
                    style={[styles.taskMainPress, blueHourReview && review.taskHit]}
                  >
                    <View style={[styles.checkCircle,isDone&&styles.checkCircleDone,blueHourReview&&review.check,blueHourReview&&isDone&&styles.semanticChecked,blueHourReview&&isSkipped&&styles.semanticSkippedCheck]}>
                      {isDone&&<Text style={[styles.checkMark,blueHourReview&&review.checkMark]}>✓</Text>}
                      {blueHourReview&&isSkipped&&<Text accessible={false} style={styles.semanticSkipMark}>—</Text>}
                    </View>
                    <View style={styles.taskInfo}>
                      <Text style={[styles.taskTitle, isDone && styles.taskTitleDone, blueHourReview && review.ink, blueHourReview && isDone && styles.semanticDoneText]}>
                        {displayTitle}
                      </Text>
                      <View style={styles.metaRow}>
                        <TaskPlannedBadge phase={phase}/>
                        {blueHourReview&&isSkipped&&<Text style={styles.semanticSkippedText}>Skipped</Text>}
                        {isPending&&task.important && <Text style={[styles.urgentTag, blueHourReview && review.urgent]}>Urgent</Text>}
                        {!!timeLabel && <Text style={[styles.metaText, blueHourReview && review.body]}>{timeLabel}</Text>}
                        <Text style={[styles.metaText, blueHourReview && review.body]}>Effort {task.effort}</Text>
                        {!!task.duration_min && <Text style={[styles.metaText, blueHourReview && review.body]}>{task.duration_min} min</Text>}
                        {locked && (
                          <Text style={styles.lockedTag}>
                            Locked · {Math.floor(Math.ceil(getTaskLockRemainingMs(task.task_id) / 1000) / 60)}:
                            {String(Math.ceil(getTaskLockRemainingMs(task.task_id) / 1000) % 60).padStart(2, '0')}
                          </Text>
                        )}
                        {isDone && (
                          <Text style={[styles.rewardText, blueHourReview && styles.semanticReward]}>
                            {task.xp_awarded===0&&task.coins_awarded===0?'Done · Progress recorded':`+${task.xp_awarded} XP · +${task.coins_awarded}c`}
                          </Text>
                        )}
                      </View>
                    </View>
                  </Pressable>
                  {blueHourReview && <Pressable accessibilityRole="button"
                    accessibilityLabel={`Actions for ${displayTitle}`} accessibilityState={{expanded:taskActionsId===task.id}}
                    testID={`agenda-task-actions-${task.id}`} disabled={busy}
                    onPress={()=>setTaskActionsId(open=>open===task.id?null:task.id)}
                    style={({pressed})=>[review.lightButton,styles.actionTrigger,pressed&&buttonArt.pressed]}>
                    <Text style={review.actionText}>{taskActionsId===task.id?'×':'⋯'}</Text>
                  </Pressable>}
                  </View>
                  {blueHourReview ? taskActionsId===task.id && <><View style={review.taskActions}>{actions}</View>{relatedCards(task,'Today')}</> : actions}
                </View>
              );
            })}
            <LargeAgendaRows shown={renderedToday.visible.length} total={renderedToday.total} long={renderedToday.long} showMore={renderedToday.showMore}/>
          </>}
        </ScrollView>
      </BlueHourReveal>

      {/* Speech occupies its own bounded row; it never covers actionable tasks. */}
      {!deleteRoutine&&blueHourReview&&bubbles.length>0&&<View testID="agenda-x-messages" style={styles.flowMessages}>
        <ScrollView style={styles.flowMessageScroll} contentContainerStyle={styles.flowMessageContent} keyboardShouldPersistTaps="handled">
          <XMessageStack bubbles={bubbles} onDismissBubbles={onDismissBubbles} onOpenMorningCheckIn={onOpenMorningCheckIn} fullWidth/>
        </ScrollView>
      </View>}
      {/* Dock the portrait outside the scroll region to keep study rows readable. */}
      {!deleteRoutine&&<View style={[styles.bottomBar, blueHourReview && review.bottom]}>
        <XCompanion
          placement="footer"
          bubbles={blueHourReview?[]:bubbles}
          onPoke={onPokeX}
          onDismissBubbles={onDismissBubbles} onOpenMorningCheckIn={onOpenMorningCheckIn}
        />
        <Text style={[styles.countText, blueHourReview && review.dockText]}>
          {studyOnly?(studyOverview?(studyOverview.pending.length?studyOverview.pendingMinutes+' min left today':studyOverview.completed.length?'Today’s study done':'No blocks today'):'Study plans'):focusedTimeline?(focusedTimeline.valid?formatProjectDate(focusedTimeline.date):'Select a date again'):(sortedTasks.length+' '+(sortedTasks.length===1?'task':'tasks')+' today')}
        </Text>
        <Pressable
          accessibilityLabel={studyOnly?"Open project cards":focusedTimeline?"Add task on selected date":"Add task"}
          accessibilityRole="button"
          disabled={studyOnly?projects.saving:busy||dateAddDisabled}
          onPress={studyOnly?()=>onOpenCards():()=>onOpenAddTask(focusedTimeline?.date)}
          style={({ pressed }) => [
            styles.addButton,
            blueHourReview && review.add,
            studyOnly&&buttonArt.tile,
            (studyOnly?projects.saving:busy||dateAddDisabled) && styles.disabled,
            pressed && buttonArt.pressed,
          ]}
        >
          <Text style={[styles.addButtonText, blueHourReview && review.addText]}>{studyOnly?"Project cards":focusedTimeline?"+ Add for date":"+ Add task"}</Text>
        </Pressable>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  findAcrossDates:{minHeight:44,justifyContent:"center",alignSelf:"flex-start",paddingHorizontal:4},
  findAcrossDatesText:{fontSize:13,lineHeight:18,fontWeight:"800",color:meaning.paperLink},
  routineCard:{gap:6,padding:10,borderWidth:1,borderRadius:9,borderColor:meaning.plan.border,backgroundColor:theme.colors.surface},
  routineTiming:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,borderRadius:6,padding:7},
  routineTimingText:{fontSize:13,fontWeight:'800',color:meaning.plan.ink},
  routineFuture:{fontSize:12,fontWeight:'700',color:meaning.pending.ink,backgroundColor:meaning.pending.surface,borderRadius:6,padding:6},
  stopReview:{flexDirection:'column',alignItems:'stretch',justifyContent:'flex-start',gap:10,borderColor:meaning.deadline.border,backgroundColor:theme.colors.surface},
  stopHeading:{fontSize:20,fontWeight:'800',color:meaning.deadline.ink},
  stopTitle:{fontSize:18,fontWeight:'800',color:theme.colors.textPrimary},
  stopSummary:{gap:4,borderWidth:1,borderRadius:8,borderColor:meaning.plan.border,backgroundColor:meaning.plan.surface,padding:10},
  stopSummaryText:{fontSize:13,fontWeight:'700',color:meaning.plan.ink},
  stopCopy:{fontSize:14,lineHeight:20,color:theme.colors.textSecondary},
  stopWarning:{fontSize:13,lineHeight:18,color:meaning.pending.ink,backgroundColor:meaning.pending.surface,padding:8,borderRadius:6},
  stopPrimary:{minHeight:48,justifyContent:'center',alignItems:'center',padding:10},
  stopPrimaryText:{fontSize:15,fontWeight:'800'},
  stopKeep:{minHeight:44,alignItems:'center',justifyContent:'center'},
  dateSaveNotice:{backgroundColor:meaning.done.surface,borderColor:meaning.done.border,gap:6},dateSaveText:{fontSize:14,lineHeight:20,fontWeight:'700',color:meaning.done.ink},dateNoticeActions:{flexDirection:'row',flexWrap:'wrap',gap:8},dateNoticeButton:{minHeight:44,justifyContent:'center'},
  flowMessages:{paddingHorizontal:theme.spacing.md,paddingVertical:4},
  flowMessageScroll:{maxHeight:132,flexGrow:0},
  flowMessageContent:{gap:5},
  planningLabel:{textAlign:"center",fontSize:13},
  planningActions:{flexDirection:"row",flexWrap:"wrap",gap:6},
  planningAction:{flex:1,minWidth:112,alignSelf:"stretch",alignItems:"center"},
  focusSummary:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomWidth:3,padding:10,gap:6},
  planSummary:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderBottomWidth:3,padding:10,gap:6},
  summaryHeader:{flexDirection:'row',alignItems:'center',gap:8},
  summaryIcon:{width:38,height:38,borderRadius:8,backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,alignItems:'center',justifyContent:'center',flexShrink:0},
  restIcon:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},
  summaryFlexible:{flex:1,minWidth:0},
  summaryHeading:{color:blue.ink,fontSize:19,fontWeight:'800'},
  summaryMeta:{color:blue.secondary,fontSize:13},
  nextScheduled:{color:meaning.plan.ink,backgroundColor:meaning.plan.surface,borderRadius:6,padding:6,fontSize:13},
  semanticDone:{backgroundColor:meaning.done.surface,borderColor:meaning.done.border},
  semanticDoneText:{color:meaning.done.ink},
  semanticReward:{color:meaning.done.ink,fontSize:13,fontWeight:'700'},
  semanticChecked:{backgroundColor:meaning.done.ink,borderColor:meaning.done.ink},
  semanticSkipped:{backgroundColor:meaning.muted.surface,borderColor:meaning.muted.border},
  semanticSkippedText:{color:meaning.muted.ink,fontSize:13,fontWeight:'700'},
  semanticSkippedCheck:{backgroundColor:meaning.muted.surface,borderColor:meaning.muted.ink},
  semanticSkipMark:{color:meaning.muted.ink,fontSize:13,fontWeight:'800'},
  root: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  backBtn: {
    paddingVertical: theme.spacing.xs,
    paddingRight: theme.spacing.sm,
  },
  backText: {
    color: theme.colors.primary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  headerCenter: {
    alignItems: 'center',
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.xs,
  },
  refreshBtn: {
    paddingVertical: theme.spacing.xs,
    paddingLeft: theme.spacing.sm,
  },
  refreshText: {
    color: theme.colors.primary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
  },
  statText: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  statDivider: {
    color: theme.colors.textMuted,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    backgroundColor: theme.colors.errorBg,
    borderColor: theme.colors.errorBorder,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    gap: theme.spacing.xs,
  },
  errorText: {
    flex: 1,
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
  },
  errorDismiss: {
    padding: theme.spacing.xxs,
  },
  errorDismissText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  listContainer: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: theme.spacing.md,
  },
  listContent: {
    gap: theme.spacing.xs,
    paddingBottom: theme.spacing.md,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xl * 2,
    gap: theme.spacing.xs,
  },
  emptyTitle: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.semibold,
  },
  stateText: {
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.sm,
  },
  taskOverview: {flex:1,gap:2},
  taskPrimaryRow: {flexDirection:'row',alignItems:'center',gap:6},
  legacyPrimaryRow: {flex:1},
  actionTrigger: {paddingHorizontal:0},
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    padding: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  upcomingGroups:{gap:8},
  upcomingRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,minHeight:48,paddingVertical:4},
  upcomingDivider:{borderTopWidth:1,borderTopColor:'#d4c4b9'},
  seriesPanel: {flexDirection:'column', alignItems:'stretch'},
  seriesRow: {gap:5,paddingTop:8,borderTopWidth:1,borderTopColor:theme.colors.border},
  taskCardDone: {
    backgroundColor: theme.colors.doneBg,
  },
  taskCardLocked: {
    backgroundColor: theme.colors.lockedBg,
    borderColor: theme.colors.errorBorder,
  },
  taskMainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: theme.radii.pill,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
  },
  checkCircleDone: {
    backgroundColor: theme.colors.primary,
  },
  checkMark: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  taskInfo: {
    flex: 1,
    gap: 3,
  },
  taskTitle: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.semibold,
  },
  taskTitleDone: {
    color: theme.colors.doneText,
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  urgentTag: {
    backgroundColor: theme.colors.urgentBg,
    color: theme.colors.urgentText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  lockedTag: {
    color: theme.colors.lockedText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  metaText: {
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.xs,
  },
  rewardText: {
    color: theme.colors.xpText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  editBtn: { ...buttonArt.tile, minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  editText: { ...buttonArt.label },
  deleteBtn: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceMuted,
  },
  deleteText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  bottomBar: {
    height: theme.layout.bottomBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  countText: {
    flex: 1,
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
  },
  addButton: {
    height: 44,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  disabled: { opacity: 0.45 },
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_review=review;
const paletteBase_styles=styles;
