import {fetchNagReceiptReview} from './src/lib/nagReceiptReview';
import ChatWrittenMemoriesScreen from './src/components/ChatWrittenMemoriesScreen';
import type {ChatAchievementMemoryIntent,AchievementNoteReview} from '@foundation/core';
import AgendaWeekScreen from './src/components/AgendaWeekScreen';
import {useInAppQuietPause} from './src/lib/useInAppQuietPause';
import {InAppQuietPauseStrip,type QuietPauseEntry} from './src/components/InAppQuietPauseControls';
import {taskSpotlightRows,taskSpotlightScopeCurrent,taskSpotlightSelection,type TaskSpotlightSeed} from '@foundation/core';
import {homeCardDatePreview,sameHomeCardDate,type HomeCardDatePreview,homeScheduleSelection,homeWindowTimelineEntry,sameHomeWindowTarget,sameHomeWindowEntry,type HomeWindowTarget,type HomePublicWindowTarget,type TimelineEntry,checkInAdviceMatches,checkInSnapshotTasks,checkInAdviceTimelineEntry,type CheckInAdviceSeed} from '@foundation/core';
import {type MemoryManagementSeed} from '@foundation/core';
import MemoryManagementReview from './src/components/MemoryManagementReview';
import {type ProtectedDateSeed,type ProtectedDateChoice} from '@foundation/core';
import ProtectedDateReview from './src/components/ProtectedDateReview';
import {applyStudyStatusReview,applyLearningStatusReview,applyLearningDateReview,applyChapterUpdateReview,applyStudyReminderEdit,type StudyReminderClockPatch} from '@foundation/core';
import {applyProgressBatchReview,applyCardReferenceCapture} from '@foundation/core';
import StudyRecallScreen from './src/components/StudyRecallScreen';
import {verifyStudyRecallSeed,verifyNamedRecallSeed,type StudyRecallSeed,type NamedRecallSeed} from '@foundation/core';
import type {NamedRevisionSeed} from '@foundation/core';
import {verifyLearningScheduleSeed,verifyCardNextTaskSeed,makeSelectedLearningScheduleSeed,selectedLearningTaskReceipt,type LearningScheduleSeed,type SelectedLearningTaskReceipt,type ProjectCard} from '@foundation/core';
import {readLearningDay} from './src/lib/readLearningDay';
import {makeMixedPlanningWindow,keepMixedPlanningWindows,mixedPlanningStudyWindow,mixedPlanningWindowStatus,type MixedPlanningWindow,type MixedDayPriority,type MixedPlanningWindowScope} from '@foundation/core';
import {useMixedPlanningWindows} from './src/lib/useMixedPlanningWindows';
import type {ResumePlanningKind} from './src/components/MixedPlanningWindowsPanel';
import {resolvePlannerReminder,type PlannerReminderTarget,type TaskReminderTarget} from '@foundation/core';
import PlannerReminderReview from './src/components/PlannerReminderReview';
import {studySlotDay} from '@foundation/core';
import {offlineMoveRecoveryMatches} from '@foundation/core';
import {editableRoutineSource,routineStopStillMatches,type ReviewedRoutineStop,type ChatRoutineSeed,type ChatMoveSeed} from '@foundation/core';
import {equippedPlayerCompanion} from '@foundation/core';
import {PlayerPaletteProvider} from './src/theme/PlayerPalette';
import { SafeAreaProvider, initialWindowMetrics, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { BlueHourReveal } from './src/components/BlueHourMotion';
import XPortrait from './src/components/XPortrait';
import {visualSemantics as semantic} from './src/theme/visualSemantics';
import { blueHourButtons as buttonArt } from './src/theme/blueHourButtons';
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { plannerRestPreference, activeStudyBlocks, checkAgendaSuggestion, type AgendaSuggestion, type AgendaPlanningWindow, formatProjectDate, type ChatTaskMoveDraft, type MemoryCaptureReview, type MemoryRecallSeed, applyStudyCatchUp, applyReviewedCards, applyChapterImport, type ChapterImportOutcome, type ReviewedCardResult, ROOM_SULK_MS, recordRoomExit, type RoomExitMemory, type EditableTask, type HomeTaskItem, oneOffEditPrivateCheck,oneOffEditScheduleChanged,creationPrivateReview,routineEditPrivateReview,type ReviewedOneOffEdit, type ChatTaskCreationDraft,type ReviewedTaskCreation,type StudySlotWindow,type StudySlotDayWindow,type ChatAgendaWindowSeed,type LaterAgendaSeed, type ChatCardReviewSeed, type ChatArchiveSeed,verifyChatArchiveSeed, type ChatLearningRoadmapSeed, type ChatRevisionBatchSeed, type RecallNavigationSeed, isRecallWeekSeed,isMissedRecallSeed, unresolvedStudySessions,type ProtectedReminderTarget } from '@foundation/core';
import * as Crypto from 'expo-crypto';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';
import {initialRecoveryLaunch,passwordRecoveryRedirect,requestPasswordRecovery} from './src/lib/passwordRecovery';
import PasswordRecoveryScreen from './src/components/PasswordRecoveryScreen';
import { flushEventQueue, logEvent } from './src/lib/events';
import { clearDeletedAccountAlerts, listenForMedicationNotificationOpens, listenForProtectedReminderOpens, listenForPlannerReminderOpens, initNotifications, setAppForeground,
  type MedicationNotificationTarget } from './src/lib/notifications';
import { useLifeQuestData,localDateForTimezone } from './src/lib/useLifeQuestData';
import {useStarterPlan} from './src/lib/useStarterPlan';
import StarterPlanScreen,{StarterInvite} from './src/components/StarterPlanScreen';
import { useGuestPlanner, type GuestPlannerState } from './src/lib/useGuestPlanner';
import PhoneFrame from './src/components/PhoneFrame';
import CardPreviewHarness from './src/components/CardPreviewHarness';
import StudyCardsQAHarness from './src/components/StudyCardsQAHarness';
import RoomPreviewHarness from './src/components/RoomPreviewHarness';
import AgendaPreviewHarness,{OfflineGuestQAEntry} from './src/components/AgendaPreviewHarness';
import DayCheckInHarness from './src/components/DayCheckInHarness';
import { useStudyReminders } from './src/lib/useStudyReminders';
import { useProjectCards } from './src/lib/useProjectCards';
import ProjectCardsScreen from './src/components/ProjectCardsScreen';
import RewardsScreen, { type RewardsPage } from './src/components/RewardsScreen';
import StudyFocusScreen from './src/components/StudyFocusScreen';
import {namedFocusWindowBlocker,namedFocusAgendaBlocker,parseAgendaPlanSnapshot,type NamedFocusSeed} from '@foundation/core';
import type {StudyFocusSeed,ProgressWindow,ProgressRange} from '@foundation/core';
import FocusRewardScreen from './src/components/FocusRewardScreen';
import MemoryScreen,{type MemoryLeaveGuard} from './src/components/MemoryScreen';
import { usePlannerMemory } from './src/lib/usePlannerMemory';
import { useMedicationLog } from './src/lib/useMedicationLog';
import XChatScreen,{type DeviceChatPrivacyStatus} from './src/components/XChatScreen';
import {useLocalAISettings} from './src/lib/useLocalAISettings';
import XNagStrip from './src/components/XNagStrip';
import HomeScreen from './src/components/HomeScreen';
import ProgressJournalScreen from './src/components/ProgressJournalScreen';
import PrayerHistoryScreen from './src/components/PrayerHistoryScreen';
import RoutineCalendarLookupScreen from './src/components/RoutineCalendarLookupScreen';
import type {RoutineCalendarSeed} from '@foundation/core';
import PlayerProfileScreen from './src/components/PlayerProfileScreen';
import MedicationScreen from './src/components/MedicationScreen';
import HelpScreen from './src/components/HelpScreen';
import AgendaScreen from './src/components/AgendaScreen';
import type {ReminderReviewReturn} from './src/components/TaskReminderReview';
import AgendaBatchPlannerScreen,{type SingleDayPlannerSeed} from './src/components/AgendaBatchPlannerScreen';
import AgendaSavedTaskFinder from './src/components/AgendaSavedTaskFinder';
import {readProjectAgendaLinks,readProjectAgendaRecord,readRoutineAgendaReference,readRoutineAgendaRecord} from './src/lib/projectTaskLinkReads';
import {makeProjectTaskOpenSeed,makeSavedTaskRecordOpenSeed,verifyAgendaRecordOpenSeed,sameProjectTaskRead,agendaRecordReadStillMatches,historyDays,type AgendaRecordOpenSeed,type SavedTaskRow,type ProjectTaskRead,type ProjectTaskRecord,selectTaskReminderRecord,taskReminderRecordStillMatches,type TaskReminderRecordSelection,type TaskContext} from '@foundation/core';
import LaterAgendaScreen from './src/components/LaterAgendaScreen';
import ReviewedOneOffEditor from './src/components/ReviewedOneOffEditor';
import TaskMoveForm from './src/components/TaskMoveForm';
import PromisesScreen from './src/components/PromisesScreen';
import SelectedUsageScreen from './src/components/SelectedUsageScreen';
import SelectedUsagePreviewHarness from './src/components/SelectedUsagePreviewHarness';
import PhoneQueuePreviewHarness from './src/components/PhoneQueuePreviewHarness';
import MedicationQueuePreviewHarness from './src/components/MedicationQueuePreviewHarness';
import {bindSelectedUsageOwner} from './modules/selected-usage';
import AddTaskModal from './src/components/AddTaskModal';
import OnboardingModal from './src/components/OnboardingModal';
import OnboardingPreviewHarness from './src/components/OnboardingPreviewHarness';
import GuestPlannerScreen from './src/components/GuestPlannerScreen';
import GuestImportModal from './src/components/GuestImportModal';
import ProfileSettingsModal,{type SettingsSection} from './src/components/ProfileSettingsModal';
import ProfileTimezoneReviewScreen from './src/components/ProfileTimezoneReviewScreen';
import {decodeCloudTimezoneReview} from '@foundation/core';
import PrayerLocationModal from './src/components/PrayerLocationModal';
import DailyCareScreen from './src/components/DailyCareScreen';
import AccountPrivacyScreen from './src/components/AccountPrivacyScreen';
import PrivacyCheckupScreen from './src/components/PrivacyCheckupScreen';
import PrivacyDeviceControlScreen from './src/components/PrivacyDeviceControlScreen';
import ProtectedTimeScreen from './src/components/ProtectedTimeScreen';
import ProtectedBatchReview from './src/components/ProtectedBatchReview';
import {useTomorrowPrayerReview} from './src/lib/useTomorrowPrayerReview';
import {usePrayerPhoneAlerts} from './src/lib/usePrayerPhoneAlerts';
import {useProtectedReminders} from './src/lib/useProtectedReminders';
import {useDeviceAlertPreferences} from './src/lib/useDeviceAlertPreferences';
import PrayerBreakReview from './src/components/PrayerBreakReview';
import {capturePrayerBreak,prayerProgressLabel,parseStudySlotSnapshot,samePrayerBreakWindow,type PrayerBreakDraft,type PrayerOccurrenceItem} from '@foundation/core';
import OfflineAgendaScreen from './src/components/OfflineAgendaScreen';
import OfflineReconnectBanner from './src/components/OfflineReconnectBanner';
import {offlineWorkGroups} from '@foundation/core';
import {useOfflineAgendaDraft} from './src/lib/useOfflineAgendaDraft';
import {useOfflineTaskStatus} from './src/lib/useOfflineTaskStatus';
import {useOfflineMoveIntent} from './src/lib/useOfflineMoveIntent';
import {profileDayKey,weeklyOverviewContainsDate,reopenDatedTimelineFocus,laterAgendaOffset,appendOfflineAgendaDraft,type DatedTimelineFocus,type ChatTaskBatch} from '@foundation/core';
import {useProtectedTime} from './src/lib/useProtectedTime';
import {protectedTimeBlocks,unresolvedProtectedTimes,privateReminderPlanning,laterPrivateReminderPlanning,upcomingPrivateReminderBlocks,overlapsPrivateReminder,type ChatProtectedTimeDraft,type ProtectedBatchSeed,type ChatProtectedEditSeed,type EarlyDepartureSeed,applyReviewedEarlyDeparture,type ChatPrivateReminderSeed,type ChatDailyCareSeed,type ChatDailyCareReadSeed,validCareReadTarget,blankChatCareInput} from '@foundation/core';
import {accountIsDeleted,accountStorageUnavailable,confirmLocalAccountDeletion,restoreDeletedAccountCleanup} from './src/lib/accountStorage';
import {requestAccountDeletion} from './src/lib/deleteAccount';
import CooldownLockoutOverlay, {CooldownNotice} from './src/components/CooldownLockoutOverlay';
import DeveloperHome from './src/components/DeveloperHome';
import { theme } from './src/theme/theme';
import {blueHourHome as blue} from './src/theme/blueHourHome';

type MoveDraft = ChatTaskMoveDraft & { suggestion?: AgendaSuggestion };

type AuthMode = 'sign-in' | 'sign-up';
const EMPTY_PRIVATE_REMINDERS:ReturnType<typeof privateReminderPlanning>['points']=[];
type AppRoute = 'home' | 'player' | 'agenda-batch' | 'agenda-week' | 'agenda-find' | 'agenda-later' | 'study-focus' | 'study-recall' | 'focus-earn' | 'prayer-break' | 'prayer-history' | 'routine-records' | 'offline-plan' | 'agenda' | 'promises' | 'usage' | 'timezone-review' | 'chat' | 'written-memories' | 'cards' | 'memory' | 'medications' | 'care' | 'privacy' | 'privacy-checkup' | 'privacy-chat' | 'privacy-memory' | 'privacy-usage' | 'privacy-ai' | 'privacy-phone' | 'privacy-categories' | 'protected' | 'progress' | 'help' | 'starter' | 'starter-protected' | 'dev' | RewardsPage;

function readInitialWebRoute(): AppRoute {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'home';
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  if (hash === '#/dev' || path === '/dev' || path.endsWith('/dev')) return process.env.EXPO_PUBLIC_DEV_TOOLS==='true'?'dev':'home';
  for (const page of ['gift', 'shop', 'room', 'achievements'] as const) if (hash === '#/' + page) return page;
  if (hash === '#/agenda-batch') return 'agenda-batch';
  if (hash === '#/agenda-week') return 'agenda-week';
  if (hash === '#/agenda-find') return 'agenda-find';
  if (hash === '#/agenda-later') return 'agenda-later';
  if (hash === '#/focus-earn') return 'focus-earn';
  if (hash === '#/study-focus') return 'study-focus';
  if (hash === '#/study-recall') return 'study-recall';
  if (hash === '#/prayer-break') return 'prayer-break';
  if (hash === '#/prayer-history') return 'prayer-history';
  if (hash === '#/routine-records') return 'routine-records';
  if (hash === '#/offline-plan') return 'offline-plan';
  if (hash === '#/memory') return 'memory';
  if (hash === '#/written-memories') return 'written-memories';
  if (hash === '#/medications') return 'medications';
  if (hash === '#/care') return 'care';
  if (hash === '#/privacy') return 'privacy';
  if (hash === '#/privacy-checkup') return 'privacy-checkup';
  if (hash === '#/privacy-chat') return 'privacy-chat';
  if (hash === '#/privacy-memory') return 'privacy-memory';
  if (hash === '#/privacy-usage') return 'privacy-usage';
  if (hash === '#/privacy-ai') return 'privacy-ai';
  if (hash === '#/privacy-phone') return 'privacy-phone';
  if (hash === '#/privacy-categories') return 'privacy-categories';
  if (hash === '#/protected') return 'protected';
  if (hash === '#/progress') return 'progress';
  if (hash === '#/player') return 'player';
  if (hash === '#/help') return 'help';
  if (hash === '#/starter') return 'starter';
  if (hash === '#/starter-protected') return 'starter-protected';
  if (hash === '#/cards' || path === '/cards') return 'cards';
  if (hash === '#/chat' || path === '/chat') return 'chat';
  if (hash === '#/agenda' || path === '/agenda') return 'agenda';
  if (hash === '#/promises' || path === '/promises') return 'promises';
  if (hash === '#/usage') return 'usage';
  if (hash === '#/timezone-review') return 'timezone-review';
  return 'home';
}

function syncWebHash(route: AppRoute) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const targetHash = route === 'home' ? '' : `#/${route}`;
  if (window.location.hash !== targetHash) {
    if (targetHash) {
      window.location.hash = targetHash;
    } else if (window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
}

function SignedInShell({
  session,
  onSignOut,onLocalSignOut,
  onDeleteAccount,
  guest,
}: {
  session: Session;
  onSignOut: () => void;onLocalSignOut:()=>void;
  onDeleteAccount:(password:string,confirmation:string)=>Promise<void>;
  guest: GuestPlannerState;
}) {
  const [route, setRouteRaw] = useState<AppRoute>(readInitialWebRoute);
  const routeRef=useRef(route);routeRef.current=route;
  const memoryLeave=useRef<MemoryLeaveGuard|null>(null);
  const registerMemoryLeave=useCallback((guard:MemoryLeaveGuard|null)=>{memoryLeave.current=guard;},[]);
  const achievementLeave=useRef<MemoryLeaveGuard|null>(null);
  const registerAchievementLeave=useCallback((guard:MemoryLeaveGuard|null)=>{achievementLeave.current=guard;},[]);
  const starterLeave=useRef<MemoryLeaveGuard|null>(null);
  const registerStarterLeave=useCallback((guard:MemoryLeaveGuard|null)=>{starterLeave.current=guard;},[]);
  const studyFocusLeave=useRef<MemoryLeaveGuard|null>(null);
  const registerStudyFocusLeave=useCallback((guard:MemoryLeaveGuard|null)=>{studyFocusLeave.current=guard;},[]);
  const studyRecallLeave=useRef<MemoryLeaveGuard|null>(null);
  const registerStudyRecallLeave=useCallback((guard:MemoryLeaveGuard|null)=>{studyRecallLeave.current=guard;},[]);
  const guardedRoute=useCallback((next:AppRoute,transition:()=>void)=>{
    if((routeRef.current==='memory'||routeRef.current==='privacy-memory')&&next!==routeRef.current&&memoryLeave.current?.(transition))return false;
    if((routeRef.current==='achievements'||routeRef.current==='written-memories')&&next!==routeRef.current&&achievementLeave.current?.(transition))return false;
    if(routeRef.current==='starter'&&next!=='starter'&&starterLeave.current?.(transition))return false;
    if(routeRef.current==='study-focus'&&next!=='study-focus'&&studyFocusLeave.current?.(transition))return false;
    if(routeRef.current==='study-recall'&&next!=='study-recall'&&studyRecallLeave.current?.(transition))return false;
    transition();return true;
  },[]);
  const setRoute=useCallback((next:AppRoute)=>guardedRoute(next,()=>setRouteRaw(next)),[guardedRoute]);
  const [agendaEntryVersion,setAgendaEntryVersion]=useState(0);
  const [agendaTaskSpotlight,setAgendaTaskSpotlight]=useState<TaskSpotlightSeed|undefined>();
  useEffect(()=>{if(route!=='agenda')setAgendaTaskSpotlight(undefined);},[route]);
  const [agendaBatchOffset,setAgendaBatchOffset]=useState(0);
  const [returnToUpcoming,setReturnToUpcoming]=useState(false);
  const [relatedAgendaReturn,setRelatedAgendaReturn]=useState<'Today'|'Coming up'|undefined>();
  useEffect(()=>{if(route!=='cards')setRelatedAgendaReturn(undefined);},[route]);
  useEffect(()=>{if(route!=='agenda')setReturnToUpcoming(false);},[route]);
  const [finderOrigin,setFinderOrigin]=useState<'Today'|'Coming up'>('Today');
  const [linkedTaskRecord,setLinkedTaskRecord]=useState<{seed:AgendaRecordOpenSeed;back:'chat'|'cards'|'finder'|'reminders';reminder?:{selection:TaskReminderRecordSelection;returnState:ReminderReviewReturn};cardBackToChat:boolean;agendaReturn?:'Today'|'Coming up';laterReturn?:LaterAgendaSeed}>();
  const [linkedRecordDayOpen,setLinkedRecordDayOpen]=useState(false);
  const [reminderReviewReturn,setReminderReviewReturn]=useState<{owner:string;today:string;zone:string;state:ReminderReviewReturn}>();
  useEffect(()=>{if(route!=='agenda')setReminderReviewReturn(undefined);},[route]);
  const [returnRelatedCard,setReturnRelatedCard]=useState<string|undefined>();
  useEffect(()=>{
    if(route==='agenda-find'&&linkedRecordDayOpen)setLinkedRecordDayOpen(false);
    else if(route!=='agenda-find'&&!(linkedRecordDayOpen&&(route==='agenda'||route==='agenda-later'))){setLinkedTaskRecord(undefined);setLinkedRecordDayOpen(false);}
    if(route!=='cards')setReturnRelatedCard(undefined);
  },[route]);

  const [laterAgendaBack,setLaterAgendaBack]=useState<'agenda'|'chat'|'agenda-find'|'cards'>('agenda');
  const [laterAgendaSeed,setLaterAgendaSeed]=useState<LaterAgendaSeed|undefined>();
  const [laterCardReturn,setLaterCardReturn]=useState<LaterAgendaSeed|undefined>();
  useEffect(()=>{if(route!=='cards')setLaterCardReturn(undefined);},[route]);
  const openLaterAgenda=(back:'agenda'|'chat'|'agenda-find'|'cards'='agenda',date?:string,includeCards=false)=>{setLaterAgendaBack(back);setLaterAgendaSeed(date?{owner:session.user.id,today:data.todayDate,zone:data.timezone,date,includeCards}:undefined);setRoute('agenda-later');};
  useEffect(()=>{if(route!=='agenda-later')setLaterAgendaSeed(undefined);},[route]);
  const [agendaBatchBack,setAgendaBatchBack]=useState<'agenda'|'chat'>('agenda');
  const [agendaBatchSeed,setAgendaBatchSeed]=useState<ChatAgendaWindowSeed|undefined>();
  const [agendaBatchMixed,setAgendaBatchMixed]=useState(false);
  const [agendaBatchAvailability,setAgendaBatchAvailability]=useState(false);
  const [agendaBatchWeeklyConflicts,setAgendaBatchWeeklyConflicts]=useState(false);
  const [agendaBatchSingle,setAgendaBatchSingle]=useState<SingleDayPlannerSeed|undefined>();
  const [mixedStudyReturn,setMixedStudyReturn]=useState<SingleDayPlannerSeed|undefined>();
  const openAgendaBatch=(offset=0,back:'agenda'|'chat'='agenda',windows?:StudySlotDayWindow[],mixed=false,single?:SingleDayPlannerSeed,availability=false,weeklyConflicts=false)=>{
    setAgendaBatchOffset(offset);setAgendaBatchBack(back);setAgendaBatchMixed(mixed);setAgendaBatchSingle(single);setAgendaBatchAvailability(availability);setAgendaBatchWeeklyConflicts(weeklyConflicts);
    setAgendaBatchSeed(windows?{owner:session.user.id,day:data.todayDate,zone:data.timezone,windows}:undefined);setRoute('agenda-batch');
  };
  useEffect(()=>{if(route!=='agenda-batch'){setAgendaBatchSeed(undefined);setAgendaBatchSingle(undefined);setAgendaBatchMixed(false);setAgendaBatchAvailability(false);setAgendaBatchWeeklyConflicts(false);}if(route!=='agenda')setMixedStudyReturn(undefined);},[route]);
  const [focusBack,setFocusBack]=useState<'home'|'chat'|'player'|'help'|RewardsPage>('home');
  const openFocus=(back:'home'|'chat'|'player'|'help'|RewardsPage)=>{setFocusBack(back);setRoute('focus-earn');};
  const [dailyReviewRequest,setDailyReviewRequest]=useState<{owner:string;day:string;zone:string;id:string;mode:'morning'|'history'}|null>(null);
  useEffect(()=>{if(route!=='chat')setDailyReviewRequest(null);},[route]);
  const [roomSulkEndsAt, setRoomSulkEndsAt] = useState(0);
  const [roomExitMemory, setRoomExitMemory] = useState<RoomExitMemory | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [agendaDateTaskSeed,setAgendaDateTaskSeed]=useState<{owner:string;day:string;zone:string;date:string;source:'agenda'|'later'}>();
  const [agendaDateTaskNotice,setAgendaDateTaskNotice]=useState<{owner:string;day:string;zone:string;date:string;message:string}>();
  useEffect(()=>{if(route!=='agenda')setAgendaDateTaskNotice(undefined);},[route]);
  const [laterDateTaskNotice,setLaterDateTaskNotice]=useState<{owner:string;day:string;zone:string;date:string;message:string}>();
  useEffect(()=>{if(route!=='agenda-later')setLaterDateTaskNotice(undefined);},[route]);
  const [editedTask, setEditedTask] = useState<EditableTask | null>(null);
  const [oneOffEditor,setOneOffEditor]=useState<{id:string|null;archive?:boolean;chatSeed?:ChatMoveSeed;offlineMoveId?:string;reply?:(notice:string)=>void}|null>(null);
  const [laterRevision,setLaterRevision]=useState(0);
  const [routineCalendarSeed,setRoutineCalendarSeed]=useState<RoutineCalendarSeed>();
  useEffect(()=>{if(route!=='routine-records')setRoutineCalendarSeed(undefined);},[route]);
  const [chatRoutineEdit,setChatRoutineEdit]=useState<{seed:ChatRoutineSeed;reply:(saved:ReviewedTaskCreation)=>void}|null>(null);
  const [agendaRoutineStop,setAgendaRoutineStop]=useState<ReviewedRoutineStop>();
  const chatRoutineStopReply=useRef<{review:ReviewedRoutineStop;reply:()=>void}|null>(null);
  useEffect(()=>()=>{chatRoutineStopReply.current=null;},[]);
  const [chatTaskCreation,setChatTaskCreation]=useState<{draft:ChatTaskCreationDraft;day:string;zone:string;reply:(saved:ReviewedTaskCreation)=>void}|null>(null);
  const [initialRecovery,setInitialRecovery]=useState(false);
  const [initialRecoveryDay,setInitialRecoveryDay]=useState<string|undefined>();
  const [initialRecoveryFocus,setInitialRecoveryFocus]=useState<import('@foundation/core').HistoricalTaskFocus>();
  const [initialRecoveryOverview,setInitialRecoveryOverview]=useState<import('@foundation/core').RecentRecoveryScope>();
  const [recoveryOrigin,setRecoveryOrigin]=useState<'promises'|'chat'|'progress'|'agenda-find'|'cards'|'agenda-week'|null>(null);
  const [weekSelected,setWeekSelected]=useState<{owner:string;day:string;zone:string;date?:string}>();
  useEffect(()=>{if(route!=='agenda'&&route!=='agenda-week')setWeekSelected(undefined);},[route]);
  const [progressReturnDay,setProgressReturnDay]=useState<string|undefined>();
  const [progressReturnRange,setProgressReturnRange]=useState<{owner:string;day:string;zone:string;window:ProgressRange;view:'overview'|'days'}>();
  useEffect(()=>{if(route!=='progress'&&route!=='agenda')setProgressReturnRange(undefined);},[route]);
  const [progressPlayerEntry,setProgressPlayerEntry]=useState<'overview'|'coins'|null>(null);
  useEffect(()=>{if(route!=='progress'&&route!=='agenda')setProgressPlayerEntry(null);},[route]);
  const [progressChatSeed,setProgressChatSeed]=useState<{owner:string;day:string;zone:string;window:ProgressRange;view?:'coins'|'trust'}>();
  const [prayerHistoryOrigin,setPrayerHistoryOrigin]=useState<{back:'home'|'progress'|'chat'|'help';window:ProgressWindow;exact?:{anchor:string;owner:string;today:string;zone:string}}>({back:'home',window:7});
  useEffect(()=>{if(route!=='progress'&&route!=='agenda')setProgressChatSeed(undefined);},[route]);
  useEffect(()=>{if(route!=='agenda')setRecoveryOrigin(null);},[route]);
  useEffect(()=>{if(route!=='progress')setProgressReturnDay(undefined);},[route]);
  const [recoveryQuiet,setRecoveryQuiet]=useState(false);
  const [routineStopQuiet,setRoutineStopQuiet]=useState(false);
  const [studySlotsDraft,setStudySlotsDraft]=useState<{window?:StudySlotWindow;windows?:StudySlotDayWindow[];day?:string;zone?:string;delay?:boolean;owner?:string;revision?:NamedRevisionSeed}|undefined>();
  const [studySlotsQuiet,setStudySlotsQuiet]=useState(false);
  const [dayWindowDraft,setDayWindowDraft]=useState<AgendaPlanningWindow|undefined>();
  const [dayWindowQuiet,setDayWindowQuiet]=useState(false);
  const onDayWindowActive=useCallback((active:boolean)=>setDayWindowQuiet(active),[]);
  const onStudySlotsActive=useCallback((active:boolean)=>{setStudySlotsQuiet(active);if(!active)setStudySlotsDraft(undefined);},[]);
  const onRecoveryActive=useCallback((active:boolean)=>{setRecoveryQuiet(active);if(!active){setInitialRecovery(false);setInitialRecoveryDay(undefined);setInitialRecoveryFocus(undefined);setInitialRecoveryOverview(undefined);}},[]);
  const [returnToStudy, setReturnToStudy] = useState(false);
  const [studyFocusSeed,setStudyFocusSeed]=useState<StudyFocusSeed|undefined>();
  const [namedFocusSeed,setNamedFocusSeed]=useState<NamedFocusSeed|undefined>();
  useEffect(()=>{if(route!=='study-focus'){setStudyFocusSeed(undefined);setNamedFocusSeed(undefined);}},[route]);
  const [studyRecallSeed,setStudyRecallSeed]=useState<StudyRecallSeed|NamedRecallSeed|undefined>();
  const [studyRecallReturn,setStudyRecallReturn]=useState<{owner:string;day:string;zone:string;cardId:string;sessionId:string}|undefined>();
  useEffect(()=>{if(route!=='study-recall')setStudyRecallSeed(undefined);if(route!=='study-recall'&&route!=='agenda')setStudyRecallReturn(undefined);},[route]);
  const [folderReviewRequested,setFolderReviewRequested]=useState(false);
  const [timelineCardId,setTimelineCardId] = useState<string|undefined>();
  const [checkinCardReturn,setCheckinCardReturn]=useState(false);
  const [cardOverviewRequested,setCardOverviewRequested]=useState(false);
  const [cardLearningRequested,setCardLearningRequested]=useState(false);
  const [cardLearningStep,setCardLearningStep]=useState<{id:string;stepId:string;back:'chat'|'agenda'|'cards';origin?:'target-review'|'agenda-task'}>();
  useEffect(()=>{if(route!=='cards'){setCheckinCardReturn(false);setCardOverviewRequested(false);setCardLearningRequested(false);setCardLearningStep(undefined);}},[route]);
  const [learningTaskReceipt,setLearningTaskReceipt]=useState<SelectedLearningTaskReceipt|undefined>();
  const learningTaskReturn=useRef<SelectedLearningTaskReceipt|null>(null);
  const selectedLearningRequest=useRef<{seed:LearningScheduleSeed;requestId:string|null}|null>(null);
  const [cardDeadlineSeed,setCardDeadlineSeed]=useState<ChatCardReviewSeed|undefined>();
  const [cardArchiveSeed,setCardArchiveSeed]=useState<ChatArchiveSeed|undefined>();
  const archiveChatReply=useRef<((seed:ChatArchiveSeed)=>void)|null>(null);
  const [learningRoadmapSeed,setLearningRoadmapSeed]=useState<ChatLearningRoadmapSeed|undefined>();
  const [revisionBatchSeed,setRevisionBatchSeed]=useState<ChatRevisionBatchSeed|undefined>();
  const [dueRecallSeed,setDueRecallSeed]=useState<RecallNavigationSeed|undefined>();
  useEffect(()=>{if(route!=='cards'){setCardArchiveSeed(undefined);archiveChatReply.current=null;setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);}},[route]);
  const [returnToTimeline,setReturnToTimeline] = useState(false);
  const [timelineChatFocus,setTimelineChatFocus]=useState<DatedTimelineFocus>();
  const [homeWindowFocus,setHomeWindowFocus]=useState<{owner:string;day:string;zone:string;entry:TimelineEntry}&({target:HomePublicWindowTarget;checkIn?:never}|{checkIn:CheckInAdviceSeed;target?:never})>();
  useEffect(()=>{if(route!=='agenda'||!returnToTimeline)setHomeWindowFocus(undefined);},[route,returnToTimeline]);
  useEffect(()=>{if(!returnToTimeline)setTimelineChatFocus(undefined);},[returnToTimeline]);
  const [returnToProofPromise,setReturnToProofPromise]=useState(false);
  const [helpRecordOrigin,setHelpRecordOrigin]=useState<'memory'|'written-memories'|null>(null);
  useEffect(()=>{if(helpRecordOrigin&&route!==helpRecordOrigin)setHelpRecordOrigin(null);},[route,helpRecordOrigin]);
  const [writtenMemoryIntent,setWrittenMemoryIntent]=useState<{owner:string;intent:Exclude<ChatAchievementMemoryIntent,{kind:'clarify'}>}|undefined>();
  const writtenMemoryReply=useRef<((mode:AchievementNoteReview['mode'])=>void)|null>(null);
  useEffect(()=>{if(route!=='written-memories'){setWrittenMemoryIntent(undefined);writtenMemoryReply.current=null;}},[route]);
  useEffect(()=>{if(route!=='achievements')setReturnToProofPromise(false);},[route]);
  const [selectedPrayerId,setSelectedPrayerId] = useState<string|undefined>();
  const [prayerBreakDraft,setPrayerBreakDraft]=useState<PrayerBreakDraft|null>(null);
  useEffect(()=>{if(route!=='prayer-break')setPrayerBreakDraft(null);else if(!prayerBreakDraft){setReturnToTimeline(true);setRoute('agenda');}},[route,prayerBreakDraft]);
  const [medicationFromAgenda,setMedicationFromAgenda]=useState(false);
  const [medicationFromChat,setMedicationFromChat]=useState(false);
  const [medicationChatSeed,setMedicationChatSeed]=useState<ChatPrivateReminderSeed|undefined>();
  const medicationChatReply=useRef<(()=>void)|null>(null);
  const [careFromChat,setCareFromChat]=useState(false);
  const [careFromHelp,setCareFromHelp]=useState(false);
  const [careChatSeed,setCareChatSeed]=useState<ChatDailyCareSeed|undefined>();
  const [careReadSeed,setCareReadSeed]=useState<ChatDailyCareReadSeed|undefined>();
  const careChatReply=useRef<(()=>void)|null>(null);
  useEffect(()=>{if(route!=='care'){setCareFromHelp(false);setCareFromChat(false);setCareChatSeed(undefined);setCareReadSeed(undefined);careChatReply.current=null;}},[route]);
  const [medicationTarget,setMedicationTarget] = useState<MedicationNotificationTarget|undefined>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsEntry,setSettingsEntry]=useState<SettingsSection>('profile');
  const [timezoneSettingsOrigin,setTimezoneSettingsOrigin]=useState<'home'|'help'>('home');
  const [privacyBack,setPrivacyBack]=useState<'home'|'offline-plan'|'settings'>('settings');
  const [chatPrivacyStatus,setChatPrivacyStatus]=useState<DeviceChatPrivacyStatus|null>(null);
  useEffect(()=>{if(route!=='privacy-checkup'&&route!=='privacy-chat')setChatPrivacyStatus(null);},[route]);
  const [quietPauseEntry,setQuietPauseEntry]=useState<QuietPauseEntry|undefined>();
  const [plannerAlert,setPlannerAlert]=useState<PlannerReminderTarget|null>(null);
  const [agendaAlert,setAgendaAlert]=useState<TaskReminderTarget|null>(null);
  useEffect(()=>{if(route!=='agenda'||agendaAlert||recoveryOrigin!=='chat'){setAgendaRoutineStop(undefined);chatRoutineStopReply.current=null;}},[route,agendaAlert,recoveryOrigin]);
  const [alertCheck,setAlertCheck]=useState<{target:PlannerReminderTarget;ok:boolean;cards?:readonly unknown[]}|null>(null);
  const [alertRetry,setAlertRetry]=useState(0);
  useEffect(()=>listenForPlannerReminderOpens(session.user.id,target=>{setPlannerAlert(target);setAlertCheck(null);}),[session.user.id]);
  useEffect(()=>{if(route!=='agenda')setAgendaAlert(null);},[route]);
  const [prayerLocationOpen,setPrayerLocationOpen]=useState(false);
  const [memoryManageSeed,setMemoryManageSeed]=useState<MemoryManagementSeed|undefined>();
  const memoryManageReply=useRef<(()=>void)|null>(null);
  const [memoryDraft,setMemoryDraft] = useState<MemoryCaptureReview|undefined>();
  const [memoryRecallSeed,setMemoryRecallSeed]=useState<MemoryRecallSeed|undefined>();
  useEffect(()=>{if(route!=='memory'){setMemoryManageSeed(undefined);memoryManageReply.current=null;setMemoryDraft(undefined);setMemoryRecallSeed(undefined);}},[route]);
  const [moving,setMoving] = useState<{draft:MoveDraft; reply:(notice:string|null)=>void;reviewZone:string;reviewDay:string}|null>(null);
  const [guestImportOpen,setGuestImportOpen]=useState(false);
  const [promiseFromChat,setPromiseFromChat]=useState(false);
  const [promiseChatDraft,setPromiseChatDraft]=useState<string|undefined>();
  useEffect(()=>{if(!['promises','usage','achievements'].includes(route)){setPromiseFromChat(false);setPromiseChatDraft(undefined);}},[route]);
  const [promiseEditingSince,setPromiseEditingSince]=useState<number|null>(null);
  const promiseQuiet=route==='promises'&&promiseEditingSince!==null&&Date.now()-promiseEditingSince<15*60*1000;
  const suspendNags=!!plannerAlert||route==='agenda-batch'||route==='agenda-week'||route==='agenda-find'||route==='agenda-later'||route==='study-focus'||route==='study-recall'||route==='focus-earn'||route==='prayer-break'||route==='prayer-history'||route==='routine-records'||route==='offline-plan'||route==='starter'||route==='starter-protected'||route==='usage'||route==='timezone-review'||route==='privacy'||route==='privacy-checkup'||route==='privacy-chat'||route==='privacy-memory'||route==='privacy-usage'||route==='privacy-ai'||route==='privacy-phone'||route==='privacy-categories'||route==='memory'||route==='written-memories'||route==='protected'||route==='care'||route==='progress'||route==='player'||settingsOpen||prayerLocationOpen||addModalOpen||!!editedTask||!!oneOffEditor||!!moving||guestImportOpen||promiseQuiet||recoveryQuiet||studySlotsQuiet||dayWindowQuiet||routineStopQuiet||!!agendaRoutineStop;
  const protectedPlan=useProtectedTime(session.user.id);
  const deviceAlerts=useDeviceAlertPreferences(session.user.id);
  const quietPause=useInAppQuietPause(session.user.id);
  const data = useLifeQuestData(session, route==='written-memories'?'achievements':route,suspendNags,{rows:protectedPlan.rows,ready:protectedPlan.ready&&!protectedPlan.saving&&!protectedPlan.error,verifyCurrent:protectedPlan.verifyCurrent},deviceAlerts.effective?.task??null,quietPause.suppress);
  const offlineDrafts=useOfflineAgendaDraft(session.user.id);
  const savedWindows=useMixedPlanningWindows(session.user.id);
  const draftZone=data.agendaUnavailable||!data.profile?(data.lastConfirmedAgenda?.zone??data.profile?.timezone??null):(data.profile?.timezone??null);
  const draftDay=draftZone?profileDayKey(data.now,draftZone):null;
  const timelineCalendar={owner:session.user.id,today:data.todayDate,zone:data.timezone,ready:data.calendarSnapshotReady};
  const liveTimeline=useRef({focus:timelineChatFocus,calendar:timelineCalendar,route,returnToTimeline});
  liveTimeline.current={focus:timelineChatFocus,calendar:timelineCalendar,route,returnToTimeline};
  const timelineReopen=returnToTimeline?reopenDatedTimelineFocus(timelineChatFocus,timelineCalendar,new Date()):null;
  const reopenTimelineDate=()=>{
    const latest=liveTimeline.current;
    if(latest.route!=='agenda'||!latest.returnToTimeline||latest.focus!==timelineChatFocus||!data.reminderTaskSourceReady())return;
    const next=reopenDatedTimelineFocus(latest.focus,latest.calendar,new Date());
    if(!next)return;
    setTimelineChatFocus(current=>current===latest.focus?next:current);
    setAgendaDateTaskNotice(undefined);
  };
  const draftOnline=!!data.profile?.onboarded_at&&!data.agendaUnavailable&&!data.loading&&!data.calendarChanging;
  const offlineStatus=useOfflineTaskStatus({owner:session.user.id,online:draftOnline,today:draftDay,zone:draftZone,snapshot:data.lastConfirmedAgenda,onConfirmed:()=>void data.refreshData({silent:true})});
  const offlineMoves=useOfflineMoveIntent({owner:session.user.id,online:draftOnline,today:draftDay,zone:draftZone,snapshot:data.lastConfirmedAgenda,onReview:(seed,note)=>setOneOffEditor({id:seed.source.id,chatSeed:seed,offlineMoveId:note.id}),onRecover:note=>setOneOffEditor({id:null,offlineMoveId:note.id})});
  const offlineGroups=offlineWorkGroups({
        drafts:{count:offlineDrafts.record?.batch.rows.length??0,unreadable:!!offlineDrafts.error,uncertain:offlineDrafts.record?.stage==='uncertain'},
        checks:{count:offlineStatus.items.length,unreadable:offlineStatus.damaged||!offlineStatus.ready&&!!offlineStatus.notice,uncertain:offlineStatus.items.some(item=>item.stage==='uncertain')},
        edits:{count:offlineMoves.items.length,unreadable:offlineMoves.damaged||!offlineMoves.ready&&!!offlineMoves.notice},
       });
  const parkScope=JSON.stringify([session.user.id,draftDay,draftZone]);
  const latestParkScope=useRef(parkScope);latestParkScope.current=parkScope;
  async function parkChatDraft(batch:ChatTaskBatch){
    if(!offlineDrafts.ready||offlineDrafts.saving||data.calendarChanging)return false;
    const next=appendOfflineAgendaDraft(offlineDrafts.record,session.user.id,draftDay,draftZone,batch);
    if(!next)return false;
    const guard=()=>latestParkScope.current===parkScope;
    return offlineDrafts.write(next,guard,offlineDrafts.record?.batch.id);
  }


  const trustHistory=useRef<number|null>(null);
  useEffect(()=>{if(route!=='cards')setFolderReviewRequested(false);},[route]);
  useEffect(()=>{if(route!=='agenda'){setRecoveryQuiet(false);setInitialRecovery(false);setInitialRecoveryFocus(undefined);setInitialRecoveryOverview(undefined);setStudySlotsQuiet(false);setStudySlotsDraft(undefined);setDayWindowDraft(undefined);setDayWindowQuiet(false);}},[route]);
  useEffect(()=>{if(route!=='promises')setPromiseEditingSince(null);},[route]);
  const cooldownActive = data.cooldownRemainingMs > 0;
  // A game character can step away from its room/chat, never from the user's
  // agenda, medication records, settings, prayers or other core tools.
  const appLocked = cooldownActive && (route==='room'||route==='chat');
  const savedProjects = useProjectCards(session.user.id, data.timezone);
  const localAI=useLocalAISettings(session.user.id);
  const reminderStatus = useStudyReminders(session.user.id, savedProjects, data.calendarChanging?null:data.profile,{companion:equippedPlayerCompanion(data.userState?.equipped_companion,data.userState?.title_level_reached)?.id??null,ready:!!data.userState},deviceAlerts.effective?.study??null);
  const projects = { ...savedProjects, reminderStatus };
  // A notification is a navigation request, not evidence that a task was
  // done. Load the authoritative source before even showing its title.
  const alertProfileReady=!!data.profile?.onboarded_at&&!data.calendarChanging;
  const studyAlertReady=savedProjects.ready&&!savedProjects.saving&&!savedProjects.error;
  useEffect(()=>{
    if(!plannerAlert||!alertProfileReady)return;
    if(plannerAlert.kind==='study-reminder'&&!studyAlertReady)return;
    let active=true;const target=plannerAlert,cards=savedProjects.cards;
    if(target.kind==='task-reminder'){
      void data.refreshData().then(()=>{if(active)setAlertCheck({target,ok:data.reminderTaskSourceReady()});}).catch(()=>{if(active)setAlertCheck({target,ok:false});});
    }else{
      void savedProjects.verifyCurrent(cards).then(ok=>{if(active)setAlertCheck({target,ok,cards});}).catch(()=>{if(active)setAlertCheck({target,ok:false,cards});});
    }
    return()=>{active=false;};
  },[plannerAlert,alertProfileReady,alertRetry,plannerAlert?.kind==='study-reminder'?studyAlertReady:null,plannerAlert?.kind==='study-reminder'?savedProjects.cards:null]);
  const alertApiReady=alertProfileReady&&!data.loading&&!data.agendaUnavailable&&data.reminderTaskSourceReady();
  const alertUnavailable=!!plannerAlert&&((!alertProfileReady&&!data.loading)||(plannerAlert.kind==='task-reminder'?(data.agendaUnavailable||(!data.loading&&alertCheck?.target===plannerAlert&&!alertCheck.ok)):!!savedProjects.error||(!savedProjects.saving&&alertCheck?.target===plannerAlert&&!alertCheck.ok)));
  const alertVerified=!!plannerAlert&&alertCheck?.target===plannerAlert&&alertCheck.ok&&
    (plannerAlert.kind==='task-reminder'?alertApiReady:studyAlertReady&&alertCheck.cards===savedProjects.cards);
  const alertReview=plannerAlert&&alertVerified?resolvePlannerReminder(plannerAlert,session.user.id,data.todayDate,data.timezone,new Date(),data.occurrences,savedProjects.cards):null;
  const alertFocus=agendaAlert&&alertApiReady?resolvePlannerReminder(agendaAlert,session.user.id,data.todayDate,data.timezone,new Date(),data.occurrences,[]):null;
  const closePlannerAlert=()=>{setPlannerAlert(null);setAlertCheck(null);};
  const retryPlannerAlert=()=>{setAlertCheck(null);if(!alertProfileReady)void data.refreshData();if(plannerAlert?.kind==='study-reminder'&&savedProjects.error)savedProjects.retryLoad();setAlertRetry(k=>k+1);};
  const liveAlert=useRef({target:plannerAlert,owner:session.user.id,day:data.todayDate,zone:data.timezone,tasks:data.occurrences,cards:savedProjects.cards,taskReady:alertApiReady,studyReady:studyAlertReady&&alertProfileReady,verify:savedProjects.verifyCurrent});
  liveAlert.current={target:plannerAlert,owner:session.user.id,day:data.todayDate,zone:data.timezone,tasks:data.occurrences,cards:savedProjects.cards,taskReady:alertApiReady,studyReady:studyAlertReady&&alertProfileReady,verify:savedProjects.verifyCurrent};
  const openingAlert=useRef(false);
  const openPlannerAlert=async()=>{
    const target=plannerAlert;
    if(!target||!alertVerified||openingAlert.current)return;
    openingAlert.current=true;
    try{
      const before=liveAlert.current;
      if(target.kind==='study-reminder'&&!await before.verify(before.cards)){
        if(liveAlert.current.target===target)setAlertCheck({target,ok:false,cards:before.cards});
        return;
      }
      const latest=liveAlert.current;
      if(latest.target!==target||(target.kind==='study-reminder'&&latest.cards!==before.cards))return;
      const current=resolvePlannerReminder(target,latest.owner,latest.day,latest.zone,new Date(),latest.tasks,latest.cards);
      if(!current)return;
      const next:AppRoute=current.kind==='task'?'agenda':current.focus?'study-focus':'cards';
      closePlannerAlert();
      // If an existing editor needs a discard decision, defer the actual
      // selection until that decision. Cancel must not leave a hidden focus
      // seed that unexpectedly takes over the person's next ordinary visit.
      const transition=()=>{
        const live=liveAlert.current;
        if(live.target&&live.target!==target)return;
        const fresh=(target.kind==='task-reminder'?live.taskReady:live.studyReady)&&resolvePlannerReminder(target,live.owner,live.day,live.zone,new Date(),live.tasks,live.cards);
        if(!fresh||(fresh.kind==='study'&&(fresh.focus?'study-focus':'cards')!==next)){
          setPlannerAlert(target);setAlertCheck(null);return;
        }
        if(fresh.kind==='task'&&target.kind==='task-reminder'){
          setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(false);setRecoveryOrigin(null);setInitialRecovery(false);setStudySlotsDraft(undefined);setDayWindowDraft(undefined);setAgendaAlert(target);
        }else if(fresh.kind==='study'){
          setReturnToTimeline(false);setReturnToStudy(true);
          if(fresh.focus){setNamedFocusSeed(undefined);setStudyFocusSeed(fresh.focus);}
          else{setTimelineCardId(fresh.card.id);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);}
        }
        setRouteRaw(next);
      };
      if(routeRef.current==='study-focus'&&next==='study-focus'&&studyFocusLeave.current?.(transition))return;
      guardedRoute(next,transition);
    }finally{openingAlert.current=false;}
  };


  const memory = usePlannerMemory(session.user.id,data.todayDate,data.timezone);
  const medications = useMedicationLog(session.user.id, data.profile?.timezone??data.timezone, !!data.profile, data.profile?.legacy_medication_zone??data.profile?.timezone??data.timezone);
  const starter=useStarterPlan(session.user.id);
  const prayerPhoneEnabled=!!data.profile?.onboarded_at&&data.profile.nags_enabled!==false&&data.prayersEnabled&&data.hasPrayerLocation;
  const tomorrowPrayerContext={owner:session.user.id,today:data.todayDate,zone:data.timezone,location:data.profile?.prayer_location??null,
    quietStart:data.profile?.quiet_hours_start?.slice(0,5),quietEnd:data.profile?.quiet_hours_end?.slice(0,5)};
  const tomorrowPrayer=useTomorrowPrayerReview({...tomorrowPrayerContext,ready:data.prayerReminderSourceReady,enabled:prayerPhoneEnabled,selection:deviceAlerts.effective?.prayer??null});
  const prayerPhoneStatus=usePrayerPhoneAlerts({owner:session.user.id,rows:data.prayerOccurrences,day:data.todayDate,zone:data.timezone,
    selection:deviceAlerts.effective?.prayer??null,enabled:prayerPhoneEnabled,
    verified:data.prayerReminderSourceReady,quietStart:data.profile?.quiet_hours_start?.slice(0,5),quietEnd:data.profile?.quiet_hours_end?.slice(0,5),advanceReady:tomorrowPrayer.ready,advance:tomorrowPrayer.approved?{receipt:tomorrowPrayer.approved,context:tomorrowPrayerContext}:undefined});
  const protectedAlertStatus=useProtectedReminders(session.user.id,protectedPlan,data.calendarChanging?null:data.profile,deviceAlerts.effective?.care??null);
  const medicationPlan=useMemo(()=>privateReminderPlanning(medications.store,data.todayDate,data.timezone),[medications.store,data.todayDate,data.timezone]);
  const medicationPlanReady=medications.ready&&!medications.error&&!medications.saving&&!medicationPlan.needsReview;
  const privateReminders=medications.ready&&!medications.error&&!medications.saving?medicationPlan.points:EMPTY_PRIVATE_REMINDERS;
  const protectedBlocks=useMemo(()=>[...protectedTimeBlocks(protectedPlan.rows,data.now,data.timezone),...upcomingPrivateReminderBlocks(privateReminders,data.now)],[protectedPlan.rows,data.now,data.timezone,privateReminders]);
  // The local record snapshot is rechecked immediately before saving a reviewed
  // plan; never send private reminder times or contents with a task RPC.
  const verifyPrivatePlan=()=>medicationPlanReady&&medications.verifyCurrent(medications.store);
  const currentPlan=useRef({owner:session.user.id,day:data.todayDate,zone:data.timezone,medicationPlanReady,store:medications.store,protectedPlan:protectedPlan.rows,cards:savedProjects.cards});
  currentPlan.current={owner:session.user.id,day:data.todayDate,zone:data.timezone,medicationPlanReady,store:medications.store,protectedPlan:protectedPlan.rows,cards:savedProjects.cards};
  const samePlanSnapshot=(origin:typeof currentPlan.current)=>{
    const fresh=currentPlan.current;
    return origin.owner===fresh.owner&&origin.day===fresh.day&&origin.zone===fresh.zone&&origin.store===fresh.store&&origin.protectedPlan===fresh.protectedPlan&&origin.cards===fresh.cards&&fresh.medicationPlanReady;
  };
  // This is a read-only exact-card shortcut, independent of private care
  // or study scheduling. Never follow a stale selected card after hydration,
  // a peer edit, profile rollover, or leaving Home while its bytes are checked.
  const deadlineReady=!!data.profile?.onboarded_at&&!data.loading&&!data.calendarChanging&&!data.agendaUnavailable&&projects.ready&&!projects.saving&&!projects.error&&profileDayKey(new Date(),data.timezone)===data.todayDate;
  const agendaRecordReady=!!data.profile?.onboarded_at&&!data.loading&&!data.calendarChanging&&!data.agendaUnavailable&&!data.busy&&!data.error&&!settingsOpen&&!appLocked&&!addModalOpen&&!editedTask&&!oneOffEditor&&!moving&&!prayerLocationOpen&&profileDayKey(new Date(),data.timezone)===data.todayDate;
  const linkedRecordReady=agendaRecordReady&&deadlineReady;
  const linkedRecordLive=useRef({owner:session.user.id,today:data.todayDate,zone:data.timezone,cards:savedProjects.cards,ready:linkedRecordReady,agendaReady:agendaRecordReady,route,nav:linkedTaskRecord,verify:savedProjects.verifyCurrent});
  linkedRecordLive.current={owner:session.user.id,today:data.todayDate,zone:data.timezone,cards:savedProjects.cards,ready:linkedRecordReady,agendaReady:agendaRecordReady,route,nav:linkedTaskRecord,verify:savedProjects.verifyCurrent};
  const linkedRecordOpening=useRef(false);
  const navigateAgendaRecord=async(seed:AgendaRecordOpenSeed,childGuard:()=>boolean,reminder?:{selection:TaskReminderRecordSelection;returnState:ReminderReviewReturn}):Promise<boolean>=>{
    const before=linkedRecordLive.current,from=before.route,cardScoped='original'in seed;
    const back=reminder&&from==='agenda'?'reminders':!reminder&&from==='agenda-find'?'finder':!reminder&&from==='cards'?'cards':!reminder&&from==='chat'?'chat':null;
    if(linkedRecordOpening.current||!back||reminder&&reminder.selection.seed!==seed||(cardScoped?(back==='finder'||!before.ready):(back==='cards'||!before.agendaReady)))return false;
    const controller=new AbortController();
    const current=()=>{const live=linkedRecordLive.current;return childGuard()&&!controller.signal.aborted&&live.route===from&&live.agendaReady&&live.owner===before.owner&&live.today===before.today&&live.zone===before.zone&&(!cardScoped||live.ready&&live.cards===before.cards)&&profileDayKey(new Date(),live.zone)===live.today&&verifyAgendaRecordOpenSeed(seed,live.owner,live.today,live.zone,live.cards);};
    linkedRecordOpening.current=true;const timer=setTimeout(()=>controller.abort(),10000);
    try{
      if(!current()||cardScoped&&!await before.verify(before.cards)||!current())return false;
      const scope={owner:seed.owner,today:seed.today,zone:seed.zone};
      if(reminder){
        const reader=reminder.selection.seed.row.kind==='routine'?readRoutineAgendaRecord:readProjectAgendaRecord;
        const record=await reader(scope,seed.selected.link,current,controller.signal);
        if(!current()||!taskReminderRecordStillMatches(reminder.selection,record,seed.owner))return false;
      }else{
        const reads='source'in seed&&seed.row.kind==='routine'?[await readRoutineAgendaReference(scope,seed.selected.link,current,controller.signal)]:await readProjectAgendaLinks(scope,[seed.selected.link],current,controller.signal);
        if(!current()||reads.length!==1||!sameProjectTaskRead(seed.selected,reads[0],seed.owner)||cardScoped&&!await before.verify(before.cards)||!current())return false;
      }
      return guardedRoute('agenda-find',()=>{setLinkedTaskRecord({seed,back,reminder,cardBackToChat:checkinCardReturn||!!cardDeadlineSeed||!!learningRoadmapSeed||!!revisionBatchSeed||!!dueRecallSeed,agendaReturn:relatedAgendaReturn,laterReturn:laterCardReturn});setLinkedRecordDayOpen(false);setRouteRaw('agenda-find');});
    }catch{return false;}
    finally{clearTimeout(timer);linkedRecordOpening.current=false;}
  };
  const openLinkedTaskRecord=(card:ProjectCard,row:ProjectTaskRead,guard:()=>boolean)=>{
    const before=linkedRecordLive.current,seed=makeProjectTaskOpenSeed(card,row,before.owner,before.today,before.zone);
    return seed?navigateAgendaRecord(seed,guard):Promise.resolve(false);
  };
  const openSavedTaskRecord=(row:SavedTaskRow,guard:()=>boolean)=>{
    const before=linkedRecordLive.current,seed=makeSavedTaskRecordOpenSeed(row,before.owner,before.today,before.zone);
    return seed?navigateAgendaRecord(seed,guard):Promise.resolve(false);
  };
  const reminderRecordSource=useRef({source:data.taskReminderReviewSource,tasks:[...data.occurrences,...data.upcomingOccurrences],ready:data.calendarSnapshotReady&&!data.error});
  reminderRecordSource.current={source:data.taskReminderReviewSource,tasks:[...data.occurrences,...data.upcomingOccurrences],ready:data.calendarSnapshotReady&&!data.error};
  const openReminderRecord=(task:TaskContext,returnState:ReminderReviewReturn,guard:()=>boolean)=>{
    const before=linkedRecordLive.current,scope=reminderRecordSource.current;
    if(!scope.ready||scope.source?.state.user_id!==before.owner||before.route!=='agenda'||!before.agendaReady||task.occurrence_id!==returnState.occurrenceId)return Promise.resolve(false);
    const selection=selectTaskReminderRecord(task,scope.tasks,before.owner,before.today,before.zone,new Date());
    if(!selection)return Promise.resolve(false);
    const matches=()=>{
      const live=linkedRecordLive.current,fresh=reminderRecordSource.current;
      if(!guard()||!fresh.ready||fresh.source?.state.user_id!==before.owner||live.route!=='agenda'||live.owner!==before.owner||live.today!==before.today||live.zone!==before.zone)return false;
      const rows=fresh.source.tasks.filter(row=>row.occurrence_id===task.occurrence_id);
      return rows.length===1&&JSON.stringify(rows[0])===JSON.stringify(task)&&JSON.stringify(selectTaskReminderRecord(rows[0],fresh.tasks,before.owner,before.today,before.zone,new Date()))===JSON.stringify(selection);
    };
    return matches()?navigateAgendaRecord(selection.seed,matches,{selection,returnState}):Promise.resolve(false);
  };
  const loadLinkedTaskRecord=async(seed:AgendaRecordOpenSeed,signal:AbortSignal,childGuard:()=>boolean)=>{
    const before=linkedRecordLive.current,cardScoped='original'in seed;
    const current=()=>{const live=linkedRecordLive.current;return childGuard()&&!signal.aborted&&live.route==='agenda-find'&&live.nav?.seed===seed&&live.agendaReady&&live.owner===before.owner&&live.today===before.today&&live.zone===before.zone&&(!cardScoped||live.ready&&live.cards===before.cards)&&profileDayKey(new Date(),live.zone)===live.today&&verifyAgendaRecordOpenSeed(seed,live.owner,live.today,live.zone,live.cards);};
    if(!current()||cardScoped&&!await before.verify(before.cards)||!current())throw Error('Card or calendar changed');
    const scope={owner:seed.owner,today:seed.today,zone:seed.zone};
    const reader='source'in seed&&seed.row.kind==='routine'?readRoutineAgendaRecord:readProjectAgendaRecord;
    const record=await reader(scope,seed.selected.link,current,signal);
    if(!current()||!agendaRecordReadStillMatches(seed,record,seed.owner)||before.nav?.reminder&&!taskReminderRecordStillMatches(before.nav.reminder.selection,record,seed.owner)||cardScoped&&!await before.verify(before.cards)||!current())throw Error('Record changed');
    return record;
  };
  const returnFromLinkedTaskRecord=()=>{
    const nav=linkedRecordLive.current.nav;if(!nav){setRoute('agenda');return;}
    setLinkedTaskRecord(undefined);setLinkedRecordDayOpen(false);
    if(nav.back==='chat'){setRoute('chat');return;}
    if(nav.back==='finder'){setRoute('agenda-find');return;}
    if(nav.back==='reminders'){
      const live=linkedRecordLive.current;
      setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(true);setRecoveryOrigin(null);setInitialRecovery(false);setAgendaAlert(null);
      if(nav.reminder&&live.owner===nav.seed.owner&&live.today===nav.seed.today&&live.zone===nav.seed.zone&&profileDayKey(new Date(),live.zone)===live.today)setReminderReviewReturn({owner:live.owner,today:live.today,zone:live.zone,state:nav.reminder.returnState});
      setRoute('agenda');return;
    }
    const live=linkedRecordLive.current;
    const original='original'in nav.seed?nav.seed.original:null;
    const id=original&&live.owner===nav.seed.owner&&live.cards.some(card=>card.id===original.id&&!card.archived)?original.id:undefined;
    setTimelineCardId(id);setReturnRelatedCard(id);setCardOverviewRequested(true);setCardLearningRequested(false);setCardLearningStep(undefined);
    setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);setCardArchiveSeed(undefined);
    setCheckinCardReturn(nav.cardBackToChat);setRelatedAgendaReturn(nav.agendaReturn);setLaterCardReturn(nav.laterReturn);
    setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');
  };
  const openFinderDay=(day:string)=>{
    if(!data.profile?.onboarded_at||data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||data.error||profileDayKey(new Date(),data.timezone)!==data.todayDate)return false;
    setAgendaAlert(null);setReturnToStudy(false);setReturnToUpcoming(false);setInitialRecovery(false);setInitialRecoveryDay(undefined);setInitialRecoveryFocus(undefined);setInitialRecoveryOverview(undefined);
    if(day<data.todayDate&&historyDays(data.todayDate).includes(day)){setReturnToTimeline(false);setInitialRecoveryDay(day);setInitialRecovery(true);setRecoveryOrigin('agenda-find');setRoute('agenda');return true;}
    if(weeklyOverviewContainsDate(data.todayDate,day)){setReturnToTimeline(true);setTimelineChatFocus({owner:session.user.id,today:data.todayDate,zone:data.timezone,date:day,back:'home'});setRecoveryOrigin('agenda-find');setRoute('agenda');return true;}
    if(laterAgendaOffset(data.todayDate,day)!==null){setReturnToTimeline(false);openLaterAgenda('agenda-find',day,true);return true;}
    return false;
  };
  const openLinkedRecordDay=async(record:ProjectTaskRecord,guard:()=>boolean)=>{
    const seed=linkedRecordLive.current.nav?.seed,controller=new AbortController();
    if(!seed||!record.read.current||!guard())return false;
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const verified=await loadLinkedTaskRecord(seed,controller.signal,guard);
      if(!guard()||controller.signal.aborted||JSON.stringify(record)!==JSON.stringify(verified))return false;
      setLinkedRecordDayOpen(true);
      if(openFinderDay(verified.read.current!.day))return true;
      setLinkedRecordDayOpen(false);return false;
    }catch{return false;}
    finally{clearTimeout(timer);}
  };
  const learningPlanLive=useRef({ready:false,epoch:0,route});
  const learningOpening=useRef(false);
  learningPlanLive.current={ready:deadlineReady&&!data.busy&&!addModalOpen&&!editedTask&&!settingsOpen&&!prayerLocationOpen&&route==='cards',epoch:learningPlanLive.current.route===route?learningPlanLive.current.epoch:learningPlanLive.current.epoch+1,route};
  useEffect(()=>{setLearningTaskReceipt(undefined);learningTaskReturn.current=null;selectedLearningRequest.current=null;},[session.user.id,data.todayDate,data.timezone]);
  const openSelectedLearningTask=async(card:ProjectCard,stepId:string):Promise<{ok:boolean;message?:string}>=>{
    if(learningOpening.current||!learningPlanLive.current.ready)return {ok:false,message:'Agenda or Cards is not ready. Reload before planning this step.'};
    const origin=currentPlan.current,epoch=learningPlanLive.current.epoch,seed=makeSelectedLearningScheduleSeed(card,origin.owner,origin.day,origin.zone,stepId);
    if(!seed?.step)return {ok:false,message:'That step is no longer ready. Check its prerequisites and reload Cards.'};
    const valid=()=>{const live=currentPlan.current;return routeRef.current==='cards'&&learningPlanLive.current.ready&&learningPlanLive.current.epoch===epoch&&live.cards===origin.cards&&profileDayKey(new Date(),live.zone)===live.day&&verifyLearningScheduleSeed(seed,live.owner,live.day,live.zone,live.cards);};
    learningOpening.current=true;
    try{
      if(!valid()||!await savedProjects.verifyCurrent(origin.cards)||!valid())return {ok:false,message:'The saved learning path changed. Reload Cards and open the step again.'};
      selectedLearningRequest.current={seed,requestId:null};
      data.clearError();
      setChatTaskCreation({draft:{title:seed.step.title,kind:'one_off',clock:null,durationMinutes:seed.step.minutes,targetDay:seed.targetDay,routineDays:null,learningSource:seed},day:seed.day,zone:seed.zone,reply:request=>{
        const receipt=selectedLearningTaskReceipt(seed,request),review=selectedLearningRequest.current,fresh=currentPlan.current;
        if(receipt&&review?.seed===seed&&review.requestId===request.id&&fresh.owner===receipt.owner&&fresh.day===receipt.day&&fresh.zone===receipt.zone&&routeRef.current==='cards')setLearningTaskReceipt(receipt);
      }});
      setAddModalOpen(true);return {ok:true};
    }catch{return {ok:false,message:'Could not open the saved learning step. Nothing was added.'};}
    finally{learningOpening.current=false;}
  };
  const openSelectedLearningDate=(receipt:SelectedLearningTaskReceipt)=>{
    const origin=currentPlan.current;
    if(learningTaskReceipt!==receipt||routeRef.current!=='cards'||!learningPlanLive.current.ready||origin.owner!==receipt.owner||origin.day!==receipt.day||origin.zone!==receipt.zone||profileDayKey(new Date(),origin.zone)!==origin.day)return false;
    learningTaskReturn.current=receipt;
    setInitialRecovery(false);setInitialRecoveryDay(undefined);setInitialRecoveryFocus(undefined);setInitialRecoveryOverview(undefined);setReturnToStudy(false);setReturnToUpcoming(false);setAgendaAlert(null);setStudySlotsDraft(undefined);setDayWindowDraft(undefined);
    if(weeklyOverviewContainsDate(origin.day,receipt.date)){
      setRecoveryOrigin('cards');setReturnToTimeline(true);setTimelineChatFocus({owner:receipt.owner,today:receipt.day,zone:receipt.zone,date:receipt.date,back:'home'});setRoute('agenda');return true;
    }else if(laterAgendaOffset(origin.day,receipt.date)!==null){setRecoveryOrigin(null);setReturnToTimeline(false);openLaterAgenda('cards',receipt.date,false);return true;}
    return false;
  };
  const returnToSelectedLearningPath=()=>{
    const receipt=learningTaskReturn.current,live=currentPlan.current;
    learningTaskReturn.current=null;setRecoveryOrigin(null);setReturnToStudy(false);setReturnToTimeline(false);setReturnToUpcoming(false);setCheckinCardReturn(false);setLaterCardReturn(undefined);
    const card=receipt&&receipt.owner===live.owner&&receipt.day===live.day&&receipt.zone===live.zone&&profileDayKey(new Date(),live.zone)===live.day?live.cards.find(c=>c.id===receipt.cardId&&!c.archived):undefined;
    setTimelineCardId(card?.id);setCardLearningRequested(!!card);
    setCardLearningStep(card&&receipt&&card.learningPath?.some(s=>s.id===receipt.stepId)?{id:card.id,stepId:receipt.stepId,back:'cards',origin:'agenda-task'}:undefined);
    setRoute('cards');
  };
  const homeCardDate=useMemo(()=>homeCardDatePreview(projects.cards,data.todayDate,deadlineReady),[projects.cards,data.todayDate,deadlineReady]);
  const deadlineRouteEpoch=useRef({route,epoch:0});
  if(deadlineRouteEpoch.current.route!==route)deadlineRouteEpoch.current={route,epoch:deadlineRouteEpoch.current.epoch+1};
  const homeCardDateLive=useRef({owner:session.user.id,day:data.todayDate,zone:data.timezone,cards:projects.cards,preview:homeCardDate,ready:deadlineReady,epoch:deadlineRouteEpoch.current.epoch});
  homeCardDateLive.current={owner:session.user.id,day:data.todayDate,zone:data.timezone,cards:projects.cards,preview:homeCardDate,ready:deadlineReady&&!data.busy&&!settingsOpen&&!addModalOpen&&!prayerLocationOpen,epoch:deadlineRouteEpoch.current.epoch};
  const openHomeCardDate=async(expected:HomeCardDatePreview)=>{
    const before=homeCardDateLive.current;
    const current=()=>{const now=homeCardDateLive.current;return routeRef.current==='home'&&now.ready&&now.epoch===before.epoch&&now.owner===before.owner&&now.day===before.day&&now.zone===before.zone&&now.cards===before.cards&&profileDayKey(new Date(),now.zone)===now.day&&sameHomeCardDate(now.preview,expected);};
    if(!current()||!await projects.verifyCurrent(before.cards)||!current())return false;
    setTimelineCardId(expected.id);setReturnToTimeline(false);setReturnToStudy(false);setCheckinCardReturn(false);setCardOverviewRequested(expected.source==='check-in');setLaterCardReturn(undefined);
    setCardLearningRequested(expected.source==='roadmap');setCardLearningStep(expected.source==='roadmap'?{id:expected.id,stepId:expected.target.stepId,back:'cards',origin:'target-review'}:undefined);
    setCardDeadlineSeed(undefined);setCardArchiveSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);setFolderReviewRequested(false);
    return setRoute('cards');
  };
  const weekTasks=useMemo(()=>data.agendaUnavailable?[]:[...data.occurrences,...data.upcomingOccurrences],[data.agendaUnavailable,data.occurrences,data.upcomingOccurrences]);
  const verifyPlanSnapshot=async()=>{
    const origin=currentPlan.current;
    if(origin.owner!==session.user.id||origin.day!==data.todayDate||origin.zone!==data.timezone||
      origin.store!==medications.store||origin.protectedPlan!==protectedPlan.rows||origin.cards!==savedProjects.cards||!medicationPlanReady)return false;
    const checks=await Promise.all([verifyPrivatePlan(),protectedPlan.verifyCurrent(origin.protectedPlan),savedProjects.verifyCurrent(origin.cards)]);
    return checks.every(Boolean)&&samePlanSnapshot(origin);
  };

  // Only a version token leaves the private local store context. A change
  // outside the near seven days also invalidates an open advice result.
  const laterAdviceEpoch=useRef({store:medications.store,version:0});
  if(laterAdviceEpoch.current.store!==medications.store)laterAdviceEpoch.current={store:medications.store,version:laterAdviceEpoch.current.version+1};
  const readLaterAdvicePrivate=async(days:readonly string[])=>{
    const origin=currentPlan.current;
    if(!await verifyPlanSnapshot()||!samePlanSnapshot(origin))return null;
    const result=new Map<string,ReturnType<typeof privateReminderPlanning>['points']>();
    for(const date of days){
      const plan=laterPrivateReminderPlanning(origin.store,origin.day,date,origin.zone);
      if(plan&&!plan.needsReview)result.set(date,plan.points);
    }
    return samePlanSnapshot(origin)?result:null;
  };

  const protectedUnresolved=useMemo(()=>unresolvedProtectedTimes(protectedPlan.rows,data.todayDate,data.timezone),[protectedPlan.rows,data.todayDate,data.timezone]);
  const studyClockIssues=useMemo(()=>unresolvedStudySessions(projects.cards,data.todayDate,data.timezone),[projects.cards,data.todayDate,data.timezone]);
  const protectedReady=protectedPlan.ready&&!protectedPlan.error&&!protectedPlan.saving&&!protectedUnresolved.length&&!studyClockIssues.length&&!data.calendarChanging&&medicationPlanReady;
  const homeWindowReady=protectedReady&&projects.ready&&!projects.saving&&!projects.error&&!data.agendaUnavailable&&!data.loading&&!data.error&&profileDayKey(data.now,data.timezone)===data.todayDate;
  const homeWindowSelection=useMemo(()=>homeScheduleSelection(activeStudyBlocks(projects.cards,data.now,data.timezone),protectedBlocks,data.now,data.timezone,homeWindowReady,protectedPlan.rows),[projects.cards,protectedBlocks,data.now,data.timezone,homeWindowReady,protectedPlan.rows]);
  const homeWindowLive=useRef({ready:homeWindowReady,epoch:deadlineRouteEpoch.current.epoch});
  homeWindowLive.current={ready:homeWindowReady&&!data.busy&&!settingsOpen&&!addModalOpen&&!prayerLocationOpen&&!appLocked,epoch:deadlineRouteEpoch.current.epoch};
  const openHomeWindow=async(expected:HomeWindowTarget)=>{
    const origin=currentPlan.current,epoch=homeWindowLive.current.epoch;
    const current=()=>{
      const fresh=currentPlan.current,at=new Date();
      if(routeRef.current!=='home'||!homeWindowLive.current.ready||homeWindowLive.current.epoch!==epoch||!samePlanSnapshot(origin)||profileDayKey(at,fresh.zone)!==fresh.day)return false;
      const privatePlan=privateReminderPlanning(fresh.store,fresh.day,fresh.zone);
      if(privatePlan.needsReview)return false;
      const selection=homeScheduleSelection(activeStudyBlocks(fresh.cards,at,fresh.zone),[...protectedTimeBlocks(fresh.protectedPlan,at,fresh.zone),...upcomingPrivateReminderBlocks(privatePlan.points,at)],at,fresh.zone,true,fresh.protectedPlan);
      return sameHomeWindowTarget(selection.target,expected);
    };
    if(!current()||!await verifyPlanSnapshot()||!current())return false;
    if(expected.source==='private'){
      setMedicationTarget(undefined);setMedicationFromAgenda(false);setMedicationFromChat(false);setMedicationChatSeed(undefined);setHomeWindowFocus(undefined);return setRoute('medications');
    }
    const entry=homeWindowTimelineEntry(expected,origin.cards,origin.protectedPlan,origin.day,origin.zone);
    if(!entry)return false;
    return guardedRoute('agenda',()=>{
      setHomeWindowFocus({owner:origin.owner,day:origin.day,zone:origin.zone,target:expected,entry});
      setReturnToTimeline(true);setReturnToStudy(false);setReturnToUpcoming(false);setTimelineChatFocus(undefined);setInitialRecovery(false);setRecoveryOrigin(null);setAgendaAlert(null);setStudySlotsDraft(undefined);setDayWindowDraft(undefined);setSelectedPrayerId(undefined);setRouteRaw('agenda');
    });
  };
  const checkInAdviceLive=useRef({tasks:data.occurrences,blocks:protectedBlocks,ready:false,epoch:deadlineRouteEpoch.current.epoch});
  checkInAdviceLive.current={tasks:data.occurrences,blocks:protectedBlocks,ready:homeWindowLive.current.ready&&data.calendarSnapshotReady,epoch:deadlineRouteEpoch.current.epoch};
  const verifyCheckInAdviceSource=async(seed:CheckInAdviceSeed,guard:()=>boolean)=>{
    const origin=currentPlan.current,epoch=checkInAdviceLive.current.epoch;
    const current=()=>{const live=checkInAdviceLive.current;return guard()&&live.ready&&epoch===live.epoch&&samePlanSnapshot(origin)&&checkInAdviceMatches(seed,origin.owner,origin.day,origin.zone,new Date(),live.tasks,origin.cards,live.blocks);};
    if(!supabase||!current()||!await verifyPlanSnapshot()||!current())return false;
    const auth=await supabase.auth.getSession();
    if(auth.error||auth.data.session?.user.id!==seed.owner||!current())return false;
    // An owner/day-only read. No estimates, card, health or private plan
    // details leave the device. New commitments or completed/scheduled
    // work from another client cannot silently use the old suggestion.
    const result=await supabase.rpc('reviewed_agenda_plan_snapshot',{expected_owner:seed.owner,expected_zone:seed.zone,expected_today:seed.day,target_day:seed.day});
    const authenticated=await supabase.auth.getSession();
    if(result.error||authenticated.error||authenticated.data.session?.user.id!==seed.owner||!current()||!await verifyPlanSnapshot()||!current())return false;
    const snapshot=parseAgendaPlanSnapshot(result.data,seed.owner,seed.day,seed.day,seed.zone);
    if(!snapshot)return false;
    const remote=checkInSnapshotTasks(snapshot.rows,checkInAdviceLive.current.tasks);
    return checkInAdviceMatches(seed,origin.owner,origin.day,origin.zone,new Date(Math.max(Date.now(),Date.parse(snapshot.at))),remote.tasks,origin.cards,checkInAdviceLive.current.blocks,remote.excluded)&&current();
  };
  const openCheckInAdvice=async(seed:CheckInAdviceSeed,guard:()=>boolean,from:'chat'|'agenda'='chat')=>{
    const stillCurrent=()=>routeRef.current===from&&guard();
    if(!await verifyCheckInAdviceSource(seed,stillCurrent)||!stillCurrent())return false;
    const target=seed.advice.target;
    if(target.kind==='learning'){
      return guardedRoute('cards',()=>{
        setCardLearningStep({id:target.cardId,stepId:target.step.id,back:'chat'});setCardLearningRequested(true);setCheckinCardReturn(true);setCardOverviewRequested(false);
        setDueRecallSeed(undefined);setRevisionBatchSeed(undefined);setLearningRoadmapSeed(undefined);setCardDeadlineSeed(undefined);setTimelineCardId(target.cardId);setReturnToTimeline(false);setReturnToStudy(false);setRouteRaw('cards');
      });
    }
    const entry=checkInAdviceTimelineEntry(seed,checkInAdviceLive.current.tasks,currentPlan.current.cards);
    if(!entry)return false;
    return guardedRoute('agenda',()=>{
      setHomeWindowFocus({owner:seed.owner,day:seed.day,zone:seed.zone,checkIn:seed,entry});
      setReturnToTimeline(true);setReturnToStudy(false);setReturnToUpcoming(false);setTimelineChatFocus(undefined);setInitialRecovery(false);setRecoveryOrigin(from==='chat'?'chat':null);setAgendaAlert(null);setStudySlotsDraft(undefined);setDayWindowDraft(undefined);setSelectedPrayerId(undefined);setAgendaEntryVersion(n=>n+1);setRouteRaw('agenda');
    });
  };
  const scopeMatches=homeWindowFocus&&homeWindowReady&&homeWindowFocus.owner===session.user.id&&homeWindowFocus.day===data.todayDate&&homeWindowFocus.zone===data.timezone&&profileDayKey(new Date(),data.timezone)===data.todayDate;
  const openWindowEntry=scopeMatches&&homeWindowFocus?(homeWindowFocus.checkIn?
    (checkInAdviceMatches(homeWindowFocus.checkIn,session.user.id,data.todayDate,data.timezone,new Date(),data.occurrences,projects.cards,protectedBlocks)?checkInAdviceTimelineEntry(homeWindowFocus.checkIn,data.occurrences,projects.cards):null):
    homeWindowTimelineEntry(homeWindowFocus.target,projects.cards,protectedPlan.rows,data.todayDate,data.timezone)):null;
  const homeFocusedTimeline=homeWindowFocus?{entry:homeWindowFocus.checkIn?(openWindowEntry&&JSON.stringify(openWindowEntry)===JSON.stringify(homeWindowFocus.entry)?openWindowEntry:null):sameHomeWindowEntry(homeWindowFocus.entry,openWindowEntry)?openWindowEntry:null,
    checking:!homeWindowReady&&!data.error&&!protectedPlan.error&&!projects.error,origin:homeWindowFocus.checkIn?'check-in' as const:'home' as const}:undefined;
  const activeHomeFocus=useRef({focus:homeWindowFocus,entry:homeFocusedTimeline?.entry});
  activeHomeFocus.current={focus:homeWindowFocus,entry:homeFocusedTimeline?.entry};
  const verifyHomeFocusedEntry=async(entry:TimelineEntry)=>{
    const before=activeHomeFocus.current,origin=currentPlan.current;
    const current=()=>{const live=activeHomeFocus.current;return routeRef.current==='agenda'&&live.focus===before.focus&&!!live.focus&&live.focus.owner===origin.owner&&live.focus.day===origin.day&&live.focus.zone===origin.zone&&profileDayKey(new Date(),origin.zone)===origin.day&&samePlanSnapshot(origin)&&!!live.entry&&JSON.stringify(live.entry)===JSON.stringify(entry);};
    if(before.focus?.checkIn)return verifyCheckInAdviceSource(before.focus.checkIn,current);
    return current()&&await verifyPlanSnapshot()&&current();
  };
  const namedFocusLive=useRef({ready:false,tasks:weekTasks});
  namedFocusLive.current={ready:!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable&&protectedReady&&!projects.error,tasks:weekTasks};
  const checkNamedFocusWindow=(seed:NamedFocusSeed)=>{
    const live=currentPlan.current,now=new Date();
    if(routeRef.current!=='study-focus'||!namedFocusLive.current.ready||seed.owner!==live.owner||seed.day!==live.day||seed.zone!==live.zone)return 'Your saved calendar is not ready. Return to Chat and ask again.';
    const medication=privateReminderPlanning(live.store,live.day,live.zone);
    if(medication.needsReview)return 'A private reminder needs its time checked first.';
    return namedFocusWindowBlocker(seed.focusMinutes,now,live.day,live.zone,live.cards,[...protectedTimeBlocks(live.protectedPlan,now,live.zone),...upcomingPrivateReminderBlocks(medication.points,now)],namedFocusLive.current.tasks);
  };
  const verifyNamedFocusStart=async(seed:NamedFocusSeed):Promise<string|null>=>{
    const origin=currentPlan.current,unverified='Could not verify the saved commitments or card. Return to Chat and ask again.';
    const blocked=checkNamedFocusWindow(seed);if(blocked)return blocked;
    if(!supabase||!await verifyPlanSnapshot()||!samePlanSnapshot(origin))return unverified;
    const before=await supabase.auth.getSession();
    if(before.error||before.data.session?.user.id!==seed.owner||!samePlanSnapshot(origin))return unverified;
    const result=await supabase.rpc('reviewed_agenda_plan_snapshot',{expected_owner:seed.owner,expected_zone:seed.zone,expected_today:seed.day,target_day:seed.day});
    const after=await supabase.auth.getSession();
    if(result.error||after.error||after.data.session?.user.id!==seed.owner||!samePlanSnapshot(origin)||!await verifyPlanSnapshot()||!samePlanSnapshot(origin))return unverified;
    const snapshot=parseAgendaPlanSnapshot(result.data,seed.owner,seed.day,seed.day,seed.zone);
    if(!snapshot)return unverified;
    return checkNamedFocusWindow(seed)||namedFocusAgendaBlocker(seed.focusMinutes,new Date(Math.max(Date.now(),Date.parse(snapshot.at))),seed.day,seed.zone,snapshot.rows);
  };
  const windowScope:MixedPlanningWindowScope={owner:session.user.id,today:data.todayDate,zone:data.timezone,now:new Date()};
  const windowReady=!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable&&protectedReady&&projects.ready&&!projects.error&&!projects.saving;
  const liveWindows=useRef({scope:windowScope,ready:windowReady,store:savedWindows});liveWindows.current={scope:windowScope,ready:windowReady,store:savedWindows};
  const keepPlanningWindows=async(seeds:readonly SingleDayPlannerSeed[],priority:MixedDayPriority,reviewGuard:()=>boolean=()=>true)=>{
    const origin=liveWindows.current,scope={...origin.scope,now:new Date()};
    if(!origin.ready||!origin.store.ready||!seeds.length||seeds.some(seed=>seed.owner!==scope.owner||seed.today!==scope.today||seed.zone!==scope.zone)||!reviewGuard())return false;
    const records=seeds.map(seed=>makeMixedPlanningWindow(seed,priority,Crypto.randomUUID(),scope));
    if(records.some(record=>!record))return false;
    const verified=records as MixedPlanningWindow[];
    const next=keepMixedPlanningWindows(origin.store.windows,verified,scope.owner);
    if(!next)return false;
    const guard=()=>{const live=liveWindows.current;return live.ready&&live.scope.owner===scope.owner&&live.scope.today===scope.today&&live.scope.zone===scope.zone&&verified.every(record=>mixedPlanningWindowStatus(record,{...live.scope,now:new Date()})==='available')&&reviewGuard();};
    return origin.store.write(next,origin.store.windows,guard);
  };
  const keepPlanningWindow=(seed:SingleDayPlannerSeed,priority:MixedDayPriority)=>keepPlanningWindows([seed],priority);
  const resumePlanningWindow=async(window:MixedPlanningWindow,kind:ResumePlanningKind)=>{
    const before=liveWindows.current;
    const reopenable=(scope:MixedPlanningWindowScope)=>{const status=mixedPlanningWindowStatus(window,scope);return status==='available'||kind==='mixed'&&status==='started';};
    if(!before.ready||!reopenable({...before.scope,now:new Date()})||!await before.store.verify(window))return false;
    const live=liveWindows.current,scope={...live.scope,now:new Date()};
    if(!live.ready||live.scope.owner!==before.scope.owner||live.scope.today!==before.scope.today||live.scope.zone!==before.scope.zone||live.store.windows!==before.store.windows||!reopenable(scope))return false;
    const offset=Array.from({length:7},(_,n)=>studySlotDay(scope.today,n)).indexOf(window.day);
    if(offset<0)return false;
    const seed={owner:scope.owner,today:scope.today,zone:scope.zone,day:window.day,start:window.start,end:window.end,rest:window.rest,priority:window.first};
    if(kind==='study'){
      const free=mixedPlanningStudyWindow(window,scope);if(!free)return false;
      setMixedStudyReturn(undefined);setInitialRecovery(false);setDayWindowDraft(undefined);setReturnToTimeline(false);setReturnToStudy(true);setReturnToUpcoming(false);setAgendaAlert(null);
      setStudySlotsDraft({window:free,day:scope.today,zone:scope.zone,owner:scope.owner});setAgendaEntryVersion(n=>n+1);setRoute('agenda');
    }else openAgendaBatch(offset,'agenda',undefined,kind==='mixed',seed);
    return true;
  };
  const removePlanningWindow=async(window:MixedPlanningWindow)=>{
    const before=liveWindows.current;if(!before.store.ready||!await before.store.verify(window))return false;
    const live=liveWindows.current;if(before.scope.owner!==live.scope.owner||before.store.windows!==live.store.windows)return false;
    return live.store.write(live.store.windows.filter(w=>w.id!==window.id),live.store.windows,()=>liveWindows.current.scope.owner===before.scope.owner);
  };
  const prayerSummary=data.agendaUnavailable&&data.prayersEnabled&&data.hasPrayerLocation?'Prayer times not verified':prayerProgressLabel(data.prayerOccurrences,data.todayDate,data.timezone,data.prayersEnabled,data.hasPrayerLocation,data.loading||data.calendarChanging);
  const prayerCandidate=(id:string)=>{
    const row=data.prayerOccurrences.find(row=>row.id===id);
    if(!row||!data.profile||!data.prayersEnabled||!data.hasPrayerLocation||data.agendaUnavailable||data.loading||data.calendarChanging||protectedPlan.rows.some(item=>item.prayerWindow?.id===id))return null;
    return capturePrayerBreak(row,session.user.id,data.todayDate,data.timezone,data.now);
  };
  const openPrayerBreak=(id:string)=>{
    const draft=prayerCandidate(id);if(!draft)return;
    setPrayerBreakDraft(draft);setReturnToTimeline(true);setReturnToStudy(false);setRoute('prayer-break');
  };
  const verifyPrayerBreak=async(targetDay:string)=>{
    if(!supabase||!prayerBreakDraft||!protectedReady||data.agendaUnavailable||!await verifyPlanSnapshot())return null;
    const client=supabase,owner=session.user.id,zone=data.timezone,today=data.todayDate,draft=prayerBreakDraft;
    if(draft.owner!==owner||draft.reviewedDay!==today||draft.window.zone!==zone)return null;
    try{
      const before=await client.auth.getSession();
      if(before.error||before.data.session?.user.id!==owner)return null;
      const [profileResult,prayerResult,taskResult]=await Promise.all([
        client.from('profiles').select('user_id,timezone,prayer_location').eq('user_id',owner).single(),
        client.from('prayer_occurrences').select('user_id,id,prayer,occurrence_date,window_start,window_end,status,marked_at,within_window,xp_awarded,coins_awarded').eq('user_id',owner).eq('id',draft.window.id).maybeSingle(),
        targetDay===today?client.rpc('study_slot_snapshot',{expected_owner:owner,expected_zone:zone,expected_day:today}):
          client.rpc('future_study_slot_snapshot',{expected_owner:owner,expected_zone:zone,expected_day:today,target_day:targetDay})
      ]);
      const after=await client.auth.getSession();
      if(after.error||after.data.session?.user.id!==owner||profileResult.error||prayerResult.error||taskResult.error||
        profileResult.data?.user_id!==owner||profileResult.data?.timezone!==zone||profileResult.data?.prayer_location?.enabled===false||
        !profileResult.data?.prayer_location||typeof profileResult.data.prayer_location.lat!=='number'||typeof profileResult.data.prayer_location.lng!=='number'||!Number.isFinite(profileResult.data.prayer_location.lat)||!Number.isFinite(profileResult.data.prayer_location.lng)||Math.abs(profileResult.data.prayer_location.lat)>90||Math.abs(profileResult.data.prayer_location.lng)>180||
        prayerResult.data?.user_id!==owner||!await verifyPlanSnapshot())return null;
      const row=prayerResult.data as PrayerOccurrenceItem;
      const snapshot=parseStudySlotSnapshot(taskResult.data,owner,targetDay,zone,today);
      if(!row||!snapshot||!samePrayerBreakWindow(draft.window,row))return null;
      return {row,tasks:snapshot.tasks};
    }catch{return null;}
  };
  const [protectedId,setProtectedId]=useState<string|undefined>();
  const [chatProtectedDate,setChatProtectedDate]=useState<ProtectedDateSeed|undefined>();
  const protectedDateReply=useRef<((choice:ProtectedDateChoice)=>void)|null>(null);
  const protectedEditReply=useRef<((title:string)=>void)|null>(null);
  const [chatProtectedEdit,setChatProtectedEdit]=useState<ChatProtectedEditSeed|undefined>();
  const [chatProtectedDraft,setChatProtectedDraft]=useState<ChatProtectedTimeDraft|ProtectedBatchSeed|undefined>();
  const [protectedTarget,setProtectedTarget]=useState<ProtectedReminderTarget|undefined>();
  useEffect(()=>listenForProtectedReminderOpens(session.user.id,target=>{setChatProtectedDate(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(undefined);setProtectedTarget(target);setProtectedId(undefined);setReturnToTimeline(false);setRoute('protected');}),[session.user.id]);
  useEffect(()=>{if(route!=='protected'){setChatProtectedDate(undefined);protectedDateReply.current=null;protectedEditReply.current=null;setProtectedTarget(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(undefined);}},[route]);
  const restPreference = plannerRestPreference(memory.entries,data.todayDate);
  const openMorningCheckIn=()=>{
    if(!data.bubbles.some(b=>b.ruleId==='B6_morning_review')||cooldownActive)return;
    setDailyReviewRequest({owner:session.user.id,day:data.todayDate,zone:data.timezone,id:Crypto.randomUUID(),mode:'morning'});
    data.dismissBubbles();setRoute('chat');
  };
  const previewMove = (draft:MoveDraft, reply:(notice:string|null)=>void) => {
    if(data.isTaskLocked(draft.task.task_id)){reply('This task is temporarily locked. Wait for it to unlock.');return;}
    setMoving({draft,reply,reviewZone:data.timezone,reviewDay:data.todayDate});
  };

  useEffect(()=>listenForMedicationNotificationOpens(target=>{
    if(target.owner&&target.owner!==session.user.id)return;
    setMedicationFromAgenda(false);setMedicationFromChat(false);setMedicationChatSeed(undefined);medicationChatReply.current=null;setMedicationTarget(target);setRoute('medications');
  }),[session.user.id]);

  useEffect(()=>{if(route!=='medications'){setMedicationTarget(undefined);setMedicationChatSeed(undefined);}if(route!=='medications'&&route!=='care'){setMedicationFromChat(false);medicationChatReply.current=null;}},[route]);

  useEffect(()=>{if(route!=='home')setSelectedPrayerId(undefined);},[route]);
  useEffect(()=>{if(guest.ready&&guest.tasks.length>0)setGuestImportOpen(true);},[guest.ready]);

  useEffect(() => {
    syncWebHash(route);
  }, [route,session.user.id]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onHashOrPop = () => {
      const next=readInitialWebRoute();
      if(next!==route){
        setTimelineCardId(undefined);setReturnToTimeline(false);setReturnToStudy((route==='study-focus'||route==='study-recall')&&next==='agenda');
        if(!setRoute(next)){
          // A browser Back/hash change must not unmount an unfinished private note.
          // Replace the URL rather than inserting a new history entry.
          window.history.replaceState(null,'',window.location.pathname+window.location.search+'#/'+route);
        }
      }
    };
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, [route]);

  if (route === 'dev' && !appLocked && process.env.EXPO_PUBLIC_DEV_TOOLS==='true') {
    return (
      <View style={styles.devWrapper}>
        {!!data.devClockBanner && (
          <View style={styles.devClockBanner}>
            <Text style={styles.devClockBannerText}>{data.devClockBanner}</Text>
          </View>
        )}
        <DeveloperHome
          session={session}
          onSignOut={onSignOut}
          userStateLive={data.userState}
          profileLive={data.profile}
          onRefreshAppData={() => data.refreshData({silent:true})}
          promisesLive={data.promises}
          prayersLive={data.prayerOccurrences}
          cooldownRemainingMs={data.cooldownRemainingMs}
          bubblesLive={data.bubbles}
          taskDueDebug={data.taskDueDebug}
          devClockOffsetMinutes={data.devClockOffsetMinutes}
          devClockBanner={data.devClockBanner}
          onSetDevClockOffset={data.setDevClockOffset}
          onSimulateEarlyPrayer={() => {
            data.simulateEarlyPrayer();
          }}
          onDevUnlockPrayers={() => {
            void data.devUnlockPrayers();
          }}
          onTriggerShutdownTest={() => {
            void data.triggerShutdownTest();
          }}
          onSeedThreeTasks={() => {
            void data.seedThreeTasks();
          }}
          onAddScheduledTaskOffset={async (offsetMin, title) => {
            return data.addScheduledTaskOffset(offsetMin, title);
          }}
          onBurstPokeX={(count) => {
            void data.burstPokeX(count);
          }}
          onResetOnboarding={async () => {
            return data.resetOnboarding();
          }}
          onSeedSamplePromises={async () => {
            await data.seedSamplePromises();
          }}
          onEvaluatePromises={data.evaluatePromisesNow}
          onCloseToday={data.closeTodayNow}
          onRecordPromiseResult={data.recordPromiseResult}
          onEndPromise={data.endPromise}
          onOpenPromises={() => setRoute('promises')}
          onOpenAgenda={() => {setReturnToTimeline(false);setReturnToStudy(false);setRoute('agenda');}}
          onBackHome={() => {
            setRoute('home');
            void data.refreshData({ silent: true });
          }}
        />
      </View>
    );
  }

  // The setup and reconnect cards are ordinary content, not fixed chrome.
  // They must not shrink the route's reading/scroll space when several appear.
  const visibleOfflineGroups=draftOnline?offlineGroups:[];
  const offlineInbox=!appLocked&&!data.needsOnboarding&&!data.agendaUnavailable&&(visibleOfflineGroups.length>0||guest.tasks.length>0)?
    <OfflineReconnectBanner groups={visibleOfflineGroups} guestCount={guest.tasks.length} onReview={()=>setRoute('offline-plan')} onImport={()=>setGuestImportOpen(true)}/>:null;
  const firstPlanInbox=!appLocked&&!data.needsOnboarding&&!data.agendaUnavailable&&!!data.profile?.onboarded_at&&starter.ready&&starter.state&&['draft','review','pending'].includes(starter.state.stage)?
    <StarterInvite pending={starter.state.stage==='pending'} onFirstPromise={!data.loading&&!data.error&&data.promises.length===0?()=>setRoute('promises'):undefined} onOpen={()=>setRoute('starter')} onSkip={()=>{if(starter.state&&starter.state.stage!=='pending')
      void starter.save({...starter.state,stage:'skipped'},starter.state.stage);}}/>:null;
  return (
    <PlayerPaletteProvider id={data.userState?.equipped_theme} level={data.userState?.title_level_reached} owned={data.userState?.player_style_owned}>
    <PhoneFrame>
      <View style={appLocked ? styles.lockedContent : styles.signedInContent}>
      {!!data.devClockBanner && (
        <View style={styles.devClockBanner}>
          <Text style={styles.devClockBannerText}>{data.devClockBanner}</Text>
        </View>
      )}
      {!!data.nagHistoryNotice&&!appLocked&&<View style={styles.devClockBanner}><Text accessibilityLiveRegion="polite" style={styles.devClockBannerText}>{data.nagHistoryNotice}</Text></View>}
      {!data.agendaUnavailable&&!appLocked&&!suspendNags&&!['home','agenda','promises','help','dev'].includes(route)&&<XNagStrip bubbles={data.bubbles} onDismiss={data.dismissBubbles}/>}
      <BlueHourReveal trigger={route} style={styles.routeStage} still={appLocked || route === 'room'} testID="lifequest-route-stage">
      <View style={{ flex: 1, display: route === 'chat'||route==='privacy-chat' ? 'flex' : 'none' }}>
        <XChatScreen key={session.user.id} linkedRecordOpen={linkedTaskRecord?.back==='chat'&&(route==='agenda-find'||linkedRecordDayOpen&&(route==='agenda'||route==='agenda-later'))} onOpenLinkedRecord={openLinkedTaskRecord} onOpenSavedRecord={openSavedTaskRecord} privacyHistoryView={route==='privacy-chat'} onPrivacyBack={()=>setRoute('privacy-checkup')} onHistoryPrivacyStatus={route==='privacy-checkup'||route==='privacy-chat'?setChatPrivacyStatus:undefined} onRefreshRestPlan={()=>data.refreshData({silent:true})} restCheckInAllowed={!data.agendaUnavailable&&!!data.profile?.nags_enabled&&!suspendNags&&!cooldownActive&&!quietPause.suppress} restQuietHours={data.profile?.quiet_hours_start&&data.profile?.quiet_hours_end?{start:data.profile.quiet_hours_start,end:data.profile.quiet_hours_end}:undefined} dailyReviewRequest={dailyReviewRequest} onDailyReviewRequestHandled={()=>setDailyReviewRequest(null)} localAI={localAI.config} active={route==='chat' && !appLocked && !settingsOpen} voice={{trust:data.userState?.trust??20,intensity:data.profile?.intensity??2}} tasks={data.agendaUnavailable?[]:data.occurrences} protectedBlocks={protectedBlocks} privateReminders={privateReminders} protectedTimes={protectedPlan.rows} prayerSummary={prayerSummary} protectedReady={!data.agendaUnavailable&&protectedReady} protectedReadReady={protectedPlan.ready&&!protectedPlan.saving&&!protectedPlan.error&&!data.calendarChanging} onVerifyProtectedRead={protectedPlan.verifyCurrent} upcomingTasks={data.agendaUnavailable?[]:data.upcomingOccurrences} onPreviewReviewedMove={(seed,reply)=>setOneOffEditor({id:seed.source.id,chatSeed:seed,archive:seed.archive,reply})} routines={data.agendaUnavailable?[]:data.routines} onRoutineCalendar={seed=>{if(seed.owner!==session.user.id||seed.day!==data.todayDate||seed.zone!==data.timezone||!data.profile?.onboarded_at)return false;return guardedRoute('routine-records',()=>{setRoutineCalendarSeed(seed);setRouteRaw('routine-records');});}} onPreviewRoutineEdit={(seed,reply)=>{if(seed.owner!==session.user.id||seed.today!==data.todayDate||seed.zone!==data.timezone)return false;data.clearError();setChatRoutineEdit({seed,reply});setEditedTask(editableRoutineSource(seed.source));return true;}} onPreviewRoutineStop={(review,reply)=>{
            if(routeRef.current!=='chat'||!data.profile?.onboarded_at||data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||data.error||profileDayKey(new Date(),data.timezone)!==data.todayDate)return false;
            const exact=data.routines.filter(row=>row.task_id===review.source.id);
            if(exact.length!==1||!routineStopStillMatches(review,exact[0],session.user.id,data.todayDate,data.timezone))return false;
            return guardedRoute('agenda',()=>{
              setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(true);setInitialRecovery(false);setInitialRecoveryDay(undefined);setInitialRecoveryFocus(undefined);setInitialRecoveryOverview(undefined);setRecoveryOrigin('chat');setAgendaAlert(null);setAgendaTaskSpotlight(undefined);
              setStudySlotsDraft(undefined);setDayWindowDraft(undefined);setAgendaRoutineStop(review);chatRoutineStopReply.current={review,reply};setAgendaEntryVersion(n=>n+1);setRouteRaw('agenda');
            });
          }} restPreference={restPreference} memories={memory.entries} memoryReady={memory.ready&&!memory.error&&!memory.busy} onVerifyMemory={memory.verifyCurrent}
          onMemory={note=>{setMemoryManageSeed(undefined);setMemoryDraft(undefined);setMemoryRecallSeed(note?{owner:session.user.id,day:data.todayDate,zone:data.timezone,note}:undefined);setRoute('memory');}}
          onManageMemory={(seed,reply)=>{memoryManageReply.current=reply;setMemoryDraft(undefined);setMemoryRecallSeed(undefined);setMemoryManageSeed(seed);setRoute('memory');}} onDraftMemory={draft=>{setMemoryManageSeed(undefined);setMemoryRecallSeed(undefined);setMemoryDraft(draft);setRoute('memory');}} projects={projects.cards} historyProjects={projects.allCards} onVerifyCards={projects.verifyCurrent} projectsReady={projects.ready&&!projects.error} projectsSaving={projects.saving} agendaLoading={data.loading} weekCalendarReady={data.calendarSnapshotReady} laterAdviceRevision={laterAdviceEpoch.current.version} onLaterAdvicePrivate={readLaterAdvicePrivate} today={data.agendaUnavailable&&draftDay?draftDay:data.todayDate} timeZone={data.agendaUnavailable&&draftZone?draftZone:data.timezone} now={data.now} busy={data.busy} taskError={data.agendaUnavailable?'Live Agenda is unavailable.':data.error} offlineAgenda={data.agendaUnavailable} onOfflineDrafts={()=>setRoute('offline-plan')} onParkDraft={parkChatDraft} onPromises={draft=>{setPromiseFromChat(true);setPromiseChatDraft(draft);setRoute('promises');}}
          onHome={() => setRoute('home')} onAgenda={() => {setReturnToTimeline(false);setReturnToStudy(false);setRoute('agenda');}} onQuietPause={minutes=>{
            if(!data.profile?.onboarded_at||settingsOpen||appLocked)return false;
            data.clearError();setQuietPauseEntry({minutes});setSettingsEntry('reminders');setSettingsOpen(true);return true;
          }} onTaskSpotlight={seed=>{
            if(!data.profile?.onboarded_at||data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||data.error||!data.calendarSnapshotReady||!taskSpotlightScopeCurrent(seed,session.user.id,data.todayDate,data.timezone,new Date())||taskSpotlightRows(data.occurrences,data.todayDate,seed.kind,new Date())===null)return false;
            setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(false);setInitialRecovery(false);setRecoveryOrigin(null);setAgendaAlert(null);
            setStudySlotsDraft(undefined);setDayWindowDraft(undefined);setAgendaTaskSpotlight(seed);setAgendaEntryVersion(n=>n+1);setRoute('agenda');return true;
          }} onRecovery={(day,recent,focus)=>{setReturnToTimeline(false);setReturnToStudy(false);setInitialRecoveryFocus(focus);setInitialRecoveryDay(day);setInitialRecoveryOverview(recent?{owner:session.user.id,today:data.todayDate,zone:data.timezone}:undefined);setInitialRecovery(true);setRecoveryOrigin('chat');setRoute('agenda');}} onDayWindow={(start,end)=>{setReturnToTimeline(false);setReturnToStudy(false);setDayWindowDraft({day:data.todayDate,zone:data.timezone,start,end});setRoute('agenda');}} onVerifyStudyOffer={verifyPlanSnapshot} onVerifyDirectGap={(seed,guard)=>verifyCheckInAdviceSource(seed,()=>routeRef.current==='chat'&&guard())} onOpenCheckInAdvice={openCheckInAdvice} onNamedFocus={seed=>{setStudyFocusSeed(undefined);setNamedFocusSeed(seed);setReturnToStudy(false);setReturnToTimeline(false);setRoute('study-focus');}} onFocusStudy={seed=>{setNamedFocusSeed(undefined);setStudyFocusSeed(seed);setReturnToStudy(true);setReturnToTimeline(false);setRoute('study-focus');}} onStudySlots={(window,windows,delay,revision)=>{setReturnToTimeline(false);setReturnToStudy(true);setStudySlotsDraft({window,windows,day:data.todayDate,zone:data.timezone,delay,owner:session.user.id,revision});setRoute('agenda');}} onProgress={window=>{if(window&&(!data.profile?.onboarded_at||data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||profileDayKey(new Date(Date.now()),data.timezone)!==data.todayDate))return;setProgressChatSeed(window?{owner:session.user.id,day:data.todayDate,zone:data.timezone,window}:undefined);setRoute('progress');}} prayerTodayReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&data.profile.timezone===data.timezone} onPrayerTracker={(row,settings)=>{
            if(routeRef.current!=='chat'||data.calendarChanging||data.profile?.timezone!==data.timezone||profileDayKey(new Date(),data.timezone)!==data.todayDate)return false;
            if(settings){if(!data.profile||settingsOpen||appLocked)return false;data.clearError();setQuietPauseEntry(undefined);setSettingsEntry('calendar');setSettingsOpen(true);return true;}
            if(row&&!data.prayerOccurrences.some(p=>p.id===row.id&&p.occurrence_date===row.day&&p.prayer===row.prayer&&Date.parse(p.window_start)===Date.parse(row.start)&&Date.parse(p.window_end)===Date.parse(row.end)))return false;
            setSelectedPrayerId(row?.id);setReturnToTimeline(false);setRoute('home');return true;
          }} onPrayerHistory={(window,anchor)=>{setPrayerHistoryOrigin({back:'chat',window,...(anchor?{exact:{anchor,owner:session.user.id,today:data.todayDate,zone:data.timezone}}:{})});setRoute('prayer-history');}} onFocusEarn={()=>openFocus('chat')} reminderReadSource={data.calendarSnapshotReady&&!data.error?data.taskReminderReviewSource:undefined} studyReminderReadSource={data.calendarSnapshotReady&&!data.error&&data.profile?.onboarded_at&&data.profile.timezone===data.timezone&&projects.ownerId===session.user.id&&projects.ready&&!projects.saving&&!projects.error?{owner:session.user.id,day:data.todayDate,zone:data.timezone,accountEnabled:data.profile.nags_enabled!==false,deviceAlert:deviceAlerts.ready&&!deviceAlerts.error&&!deviceAlerts.saving?deviceAlerts.preferences?.study??null:null,quietStart:data.profile.quiet_hours_start?.slice(0,5)||null,quietEnd:data.profile.quiet_hours_end?.slice(0,5)||null}:undefined} onTaskReminderSettings={()=>{if(!data.profile?.onboarded_at||settingsOpen||appLocked||data.calendarChanging)return false;data.clearError();setQuietPauseEntry(undefined);setSettingsEntry('reminders');setSettingsOpen(true);return true;}} rewardRules={data.loading||data.busy||data.agendaUnavailable||data.calendarChanging||data.error||!data.userState?null:data.progressionRules} onCoinHistory={()=>{
            if(!data.profile?.onboarded_at||data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||data.error||!data.userState||profileDayKey(new Date(),data.timezone)!==data.todayDate)return false;
            setProgressPlayerEntry(null);setProgressReturnDay(undefined);setProgressReturnRange(undefined);setProgressChatSeed({owner:session.user.id,day:data.todayDate,zone:data.timezone,window:7,view:'coins'});setRoute('progress');return true;
          }} onTrustHistory={()=>{
            if(!data.profile?.onboarded_at||data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||data.error||profileDayKey(new Date(),data.timezone)!==data.todayDate)return false;
            setProgressPlayerEntry(null);setProgressReturnDay(undefined);setProgressReturnRange(undefined);setProgressChatSeed({owner:session.user.id,day:data.todayDate,zone:data.timezone,window:7,view:'trust'});setRoute('progress');return true;
          }} onAgendaBatch={(offset,windows,mixed)=>openAgendaBatch(offset,'chat',windows,mixed,!windows?{owner:session.user.id,today:data.todayDate,zone:data.timezone,day:studySlotDay(data.todayDate,offset)??data.todayDate,start:'',end:'',rest:restPreference}:undefined)} onAvailability={(offset,window,weeklyConflicts)=>openAgendaBatch(offset,'chat',undefined,false,{owner:session.user.id,today:data.todayDate,zone:data.timezone,day:studySlotDay(data.todayDate,offset)??data.todayDate,start:window?.start??'',end:window?.end??'',rest:restPreference},true,!!weeklyConflicts)} onLaterAgenda={(date,includeCards)=>openLaterAgenda('chat',date,includeCards)} onWeeklyTimeline={date=>{if(date&&!weeklyOverviewContainsDate(data.todayDate,date))return;setTimelineChatFocus(date?{owner:session.user.id,today:data.todayDate,zone:data.timezone,date}:undefined);setReturnToTimeline(true);setReturnToStudy(false);setRoute('agenda');}} onFolderReview={()=>{setTimelineCardId(undefined);setReturnToTimeline(false);setReturnToStudy(false);setFolderReviewRequested(true);setRoute('cards');}} onPrivateReminder={(intent,reply)=>{
            if(!data.profile||data.calendarChanging||profileDayKey(new Date(),data.timezone)!==data.todayDate)return false;
            if(intent.kind==='clarify_history'||intent.kind==='clarify_outcome')return false;
            if(intent.kind!=='open'&&intent.kind!=='history'&&(!medications.ready||medications.saving||medications.error))return false;
            setMedicationTarget(undefined);setMedicationFromAgenda(false);setMedicationFromChat(true);medicationChatReply.current=intent.kind==='history'?null:reply;
            setMedicationChatSeed(intent.kind==='open'?undefined:{owner:session.user.id,day:data.todayDate,zone:data.timezone,store:medications.store,intent});setRoute('medications');return true;
          }} onWrittenMemory={(intent,reply)=>{
            if(routeRef.current!=='chat'||appLocked||settingsOpen||!session.user.id)return false;
            return guardedRoute('written-memories',()=>{setWrittenMemoryIntent({owner:session.user.id,intent});writtenMemoryReply.current=reply;setRouteRaw('written-memories');});
          }} onCareReview={(intent,reply)=>{
            if(!data.profile||data.calendarChanging||profileDayKey(new Date(),data.timezone)!==data.todayDate||intent.kind==='clarify_read')return false;
            const scope={owner:session.user.id,day:data.todayDate,zone:data.timezone};
            if(intent.kind==='read'&&!validCareReadTarget(intent.target,scope.day))return false;
            setCareFromChat(true);setCareFromHelp(false);careChatReply.current=intent.kind==='draft'||intent.kind==='blank'?reply:null;
            setCareReadSeed(intent.kind==='read'?{...scope,target:intent.target}:undefined);
            setCareChatSeed(intent.kind==='draft'||intent.kind==='blank'?{...scope,input:intent.kind==='draft'?intent.input:blankChatCareInput(intent.recordKind)}:undefined);
            setRoute('care');return true;
          }} onEarlyDeparture={async(seed:EarlyDepartureSeed,guard)=>{
            const current=()=>guard()&&currentPlan.current.owner===seed.owner&&currentPlan.current.day===seed.day&&currentPlan.current.zone===seed.zone&&currentPlan.current.protectedPlan===seed.rows&&profileDayKey(new Date(),seed.zone)===seed.day;
            if(!protectedReady||!current()||!await protectedPlan.verifyCurrent(seed.rows)||!current())return false;
            let changed=false;
            const ok=await protectedPlan.write(rows=>{const next=applyReviewedEarlyDeparture(rows,seed,session.user.id,data.todayDate,data.timezone,Date.now());if(!next)return rows;changed=true;return next;},current);
            return ok&&changed;
          }} onProtectedDate={(seed,reply)=>{protectedDateReply.current=reply;setProtectedTarget(undefined);setProtectedId(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(undefined);setChatProtectedDate(seed);setReturnToTimeline(false);setRoute('protected');}} onProtectedEdit={(seed,reply)=>{setChatProtectedDate(undefined);protectedEditReply.current=reply;setProtectedTarget(undefined);setProtectedId(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(seed);setReturnToTimeline(false);setRoute('protected');}} onProtectedBatch={drafts=>{setChatProtectedDate(undefined);setChatProtectedEdit(undefined);setProtectedTarget(undefined);setProtectedId(undefined);setChatProtectedDraft({owner:session.user.id,reviewedDay:data.todayDate,zone:data.timezone,drafts,rows:protectedPlan.rows});setReturnToTimeline(false);setRoute('protected');}} onProtectedDraft={draft=>{setChatProtectedDate(undefined);setChatProtectedEdit(undefined);setProtectedTarget(undefined);setProtectedId(undefined);setChatProtectedDraft(draft);setReturnToTimeline(false);setRoute('protected');}} ownerId={session.user.id} onTaskCreationDraft={(draft,reply)=>{setChatTaskCreation({draft,day:data.todayDate,zone:data.timezone,reply});setAddModalOpen(true);}} onCreateBatch={data.submitReviewedTaskBatch} onToggleTask={data.toggleOccurrence}
          onCards={(cardId,returnToCheckin,overview,learningPath,learningStepId,learningStepOrigin) => {setCardLearningStep(cardId&&learningStepId?{id:cardId,stepId:learningStepId,back:'chat',origin:learningStepOrigin}:undefined);setCardLearningRequested(!!learningPath);setCheckinCardReturn(!!returnToCheckin);setCardOverviewRequested(!!overview);setDueRecallSeed(undefined);setRevisionBatchSeed(undefined);setLearningRoadmapSeed(undefined);setCardDeadlineSeed(undefined);setTimelineCardId(cardId);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}}
          onCardArchive={(seed,reply)=>{
            if(!projects.ready||projects.saving||!data.profile?.onboarded_at||data.calendarChanging||data.loading||profileDayKey(new Date(),data.timezone)!==data.todayDate||
              !verifyChatArchiveSeed(seed,session.user.id,data.todayDate,data.timezone,projects.allCards))return false;
            return guardedRoute('cards',()=>{setCheckinCardReturn(true);setDueRecallSeed(undefined);setRevisionBatchSeed(undefined);setLearningRoadmapSeed(undefined);setCardDeadlineSeed(undefined);setCardArchiveSeed(seed);archiveChatReply.current=reply;setTimelineCardId(seed.original.id);setReturnToTimeline(false);setReturnToStudy(false);setRouteRaw('cards');});
          }}
          onCardDeadline={seed=>{setDueRecallSeed(undefined);setRevisionBatchSeed(undefined);setLearningRoadmapSeed(undefined);setCardDeadlineSeed(seed);setTimelineCardId(seed.original.id);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}} onLearningRoadmap={seed=>{setDueRecallSeed(undefined);setRevisionBatchSeed(undefined);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(seed);setTimelineCardId(seed.original.id);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}} onRevisionBatch={seed=>{setDueRecallSeed(undefined);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(seed);setTimelineCardId(seed.original.id);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}} onNamedRecall={seed=>{if(!verifyNamedRecallSeed(seed,session.user.id,data.todayDate,data.timezone,projects.cards)||!projects.ready||projects.saving||data.calendarChanging||profileDayKey(new Date(),data.timezone)!==data.todayDate)return;setStudyRecallReturn(undefined);setStudyRecallSeed(seed);setReturnToTimeline(false);setReturnToStudy(false);setRoute('study-recall');}} onDueRecall={seed=>{setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(seed);setTimelineCardId(isRecallWeekSeed(seed)||isMissedRecallSeed(seed)?undefined:seed.original.id);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}} onSaveCatchUp={async (availability,moves,horizon) => {
            if(!protectedReady)return 'protected';
            const origin=currentPlan.current;
            if(!await verifyPlanSnapshot()||!samePlanSnapshot(origin))return 'changed';
            // A catch-up move is date-only: applyStudyCatchUp explicitly clears
            // its old clock and reminder. Checking the old clock against the
            // destination date invents a reservation that will not be saved.
            // Preserve exact private-plan verification; the owner supplied
            // spare minutes after existing commitments.
            let applied = false;
            const ok = await projects.write(before => {
              if(!samePlanSnapshot(origin))return before;
              const next = applyStudyCatchUp(before,data.todayDate,availability,moves,horizon);
              if (next) applied = true;
              return next ?? before;
            },()=>samePlanSnapshot(origin));
            return !ok ? 'error' : applied ? 'saved' : 'changed';
          }} onCaptureSyllabus={async batch=>{
            let outcome: ChapterImportOutcome='invalid';
            const ok=await projects.write(before=>{
              const applied=applyChapterImport(before,batch);
              outcome=applied.outcome;
              return applied.cards;
            });
            return ok?outcome:'unconfirmed';
          }} onCaptureChapterUpdate={async(review,choice,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {error:'Saved chapters or your calendar changed. Reopen Cards before trying again.'};
            let outcome:{saved:true}|{error:string}={error:'Could not confirm the chapter update.'};
            const ok=await projects.write(before=>{
              const result=applyChapterUpdateReview(review,choice,before,review.owner,review.day,review.zone);
              if('error'in result){outcome=result;return before;}
              outcome={saved:true};return result.cards;
            },current);
            return ok?outcome:{error:'Could not confirm the save. Check Cards before trying again.'};
          }} onCaptureLearningStatus={async(review,choice,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {error:'Saved learning or your calendar changed. Reopen Cards before trying again.'};
            let outcome:{complete:boolean}|{error:string}={error:'Could not confirm the learning check.'};
            const ok=await projects.write(before=>{
              const result=applyLearningStatusReview(review,choice,before,review.owner,review.day,review.zone);
              if('error'in result){outcome=result;return before;}
              outcome={complete:result.complete};return result.cards;
            },current);
            return ok?outcome:{error:'Could not confirm the save. Check Cards before trying again.'};
          }} onCaptureLearningDate={async(review,choice,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return routeRef.current==='chat'&&guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {error:'Saved learning or your calendar changed. Reload Cards before trying again.'};
            let outcome:{targetDate:string|null}|{error:string}={error:'Could not confirm the roadmap date.'};
            const ok=await projects.write(before=>{
              const result=applyLearningDateReview(review,choice,before,review.owner,review.day,review.zone);
              if('error'in result){outcome=result;return before;}
              outcome={targetDate:result.targetDate};return result.cards;
            },current);
            return ok?outcome:{error:'Could not confirm the save. Check Cards before trying again.'};
          }} onReadNagReceipts={async(scope,guard)=>{
            const current=()=>{const live=currentPlan.current;return routeRef.current==='chat'&&guard()&&live.owner===scope.owner&&live.day===scope.day&&live.zone===scope.zone&&profileDayKey(new Date(),scope.zone)===scope.day;};
            if(!supabase||!data.profile?.onboarded_at||data.profile.timezone!==scope.zone||data.calendarChanging||!current())return null;
            return fetchNagReceiptReview(supabase,scope,current);
          }} onSaveStudyReminder={async(review,change,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return routeRef.current==='chat'&&guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {error:'Saved study or your calendar changed. Reopen Cards before trying again.'};
            let outcome:{patch:StudyReminderClockPatch}|{error:string}={error:'Could not confirm the reminder change.'};
            const ok=await projects.write(before=>{
              const result=applyStudyReminderEdit(before,review.request,review.choice,change,review.day,review.zone,new Date());
              if('error'in result){outcome=result;return before;}
              outcome={patch:result.patch};return result.cards;
            },current);
            return ok?outcome:{error:'Could not confirm the save. Check Cards before trying again.'};
          }} onCaptureStudyStatus={async(review,choice,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {error:'Saved study or your calendar changed. Reopen Cards before trying again.'};
            let outcome:{complete:boolean;minutes:number}|{error:string}={error:'Could not confirm the study check.'};
            const ok=await projects.write(before=>{
              const result=applyStudyStatusReview(review,choice,before,review.owner,review.day,review.zone);
              if('error'in result){outcome=result;return before;}
              outcome={complete:result.session.complete,minutes:result.session.minutes};return result.cards;
            },current);
            return ok?outcome:{error:'Could not confirm the save. Check Cards before trying again.'};
          }} onCaptureProgressBatch={async(review,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {error:'Saved cards or your calendar changed. Reload Cards before trying again.'};
            let outcome:{count:number}|{error:string}={error:'Could not confirm the note review.'};
            const ok=await projects.write(before=>{
              const result=applyProgressBatchReview(review,review.owner,review.day,review.zone,before);
              if('error'in result){outcome=result;return before;}
              outcome={count:result.count};return result.cards;
            },current);
            return ok?outcome:{error:'Could not confirm the save. Check Cards before trying again.'};
          }} onCaptureReference={async(review,guard)=>{
            const origin=currentPlan.current;
            const current=()=>{const live=currentPlan.current;return guard()&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&live.cards===origin.cards&&profileDayKey(new Date(),review.zone)===review.day;};
            if(!projects.ready||projects.saving||!current()||!await projects.verifyCurrent(origin.cards)||!current())return {ok:false,error:'Saved cards changed. Reload Cards before trying again.'};
            let changed=false,blocker='';
            const ok=await projects.write(before=>{
              const result=applyCardReferenceCapture(review,review.owner,review.day,review.zone,before);
              if('error'in result){blocker=result.error;return before;}
              changed=true;return result.cards;
            },current);
            return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the save. Check Cards before trying again.':undefined)};
          }} onCaptureCards={async (items,guard,strictNewBatch)=>{
            let result: ReviewedCardResult|null = {added:0,dated:0,skipped:0};
            const ok = await projects.write(before=>{
              const applied=applyReviewedCards(before,items,()=>Crypto.randomUUID());
              if(strictNewBatch&&(applied.result.skipped||applied.result.dated||applied.result.added!==items.length)){
                result=null;return before;
              }
              result=applied.result;
              return applied.cards;
            },guard);
            return ok ? result : null;
          }} />
      </View>
      {route === 'chat' || route==='privacy-chat' || appLocked ? null : route==='offline-plan'||data.agendaUnavailable&&(route==='home'||route==='agenda')?(
        <OfflineAgendaScreen owner={session.user.id} online={draftOnline} refreshing={data.loading||data.busy}
          adviceContext={{tasks:data.agendaUnavailable?[]:[...data.occurrences,...data.upcomingOccurrences],weekReady:data.calendarSnapshotReady,laterRevision:laterAdviceEpoch.current.version,laterPrivate:readLaterAdvicePrivate,protectedTimes:protectedPlan.rows,cards:projects.cards,privateReminders,ready:windowReady&&!data.busy,verify:verifyPlanSnapshot}}
          groups={offlineGroups} snapshot={data.lastConfirmedAgenda} today={draftDay} zone={draftZone} drafts={offlineDrafts} statusIntent={offlineStatus} moveIntent={offlineMoves} explicit={route==='offline-plan'}
          onHome={()=>setRoute('home')} onOpen={()=>setRoute('offline-plan')} onRetry={()=>void data.refreshData()}
          onChat={()=>setRoute('chat')} onCards={()=>setRoute('cards')} onAgenda={()=>setRoute('agenda')} onSignOut={onLocalSignOut}
          onHealth={data.profile?()=>{setMedicationFromAgenda(false);setRoute('medications');}:undefined}
          onSettings={data.profile?()=>setSettingsOpen(true):undefined} onPrivacy={()=>{setPrivacyBack(route==='offline-plan'?'offline-plan':'home');setRoute('privacy');}} onSubmit={data.submitReviewedTaskBatch}/>
      ) : route==='prayer-break'&&prayerBreakDraft?(
        <PrayerBreakReview draft={prayerBreakDraft} owner={session.user.id} today={data.todayDate} zone={data.timezone} now={data.now}
          row={data.prayerOccurrences.find(row=>row.id===prayerBreakDraft.window.id)??null}
          ready={!!data.profile&&data.prayersEnabled&&data.hasPrayerLocation&&protectedPlan.ready&&!protectedPlan.error&&!protectedUnresolved.length&&!studyClockIssues.length&&!data.calendarChanging&&medicationPlanReady&&projects.ready&&!projects.error&&!projects.saving&&!data.agendaUnavailable&&!data.loading&&!data.busy}
          plan={protectedPlan} blocks={[...activeStudyBlocks(projects.cards,data.now,data.timezone),...protectedBlocks]}
          tasks={[...data.occurrences,...data.upcomingOccurrences].filter(task=>task.status==='pending').map(task=>({id:task.id,day:task.occurrence_date,clock:task.schedule_time?.slice(0,5)??null,at:task.scheduled_at??null,minutes:task.duration_min??null}))}
          onVerify={verifyPrayerBreak} onBack={()=>{setReturnToTimeline(true);setRoute('agenda');}}/>
      ) : route === 'memory'||route==='privacy-memory' ? (
        route==='memory'&&memoryManageSeed?<MemoryManagementReview key={session.user.id} seed={memoryManageSeed} memory={memory} owner={session.user.id} day={data.todayDate} zone={data.timezone} registerLeave={registerMemoryLeave} onSaved={()=>memoryManageReply.current?.()} onBack={()=>{setMemoryManageSeed(undefined);setRouteRaw('chat');}}/>:
        <MemoryScreen key={session.user.id} memory={memory} today={data.todayDate} zone={data.timezone} draft={route==='memory'?memoryDraft:undefined} initialRecall={route==='memory'?memoryRecallSeed:undefined} ownerId={session.user.id} registerLeave={registerMemoryLeave} backLabel={route==='privacy-memory'?'Privacy':helpRecordOrigin==='memory'?'Help':'Chat'}
          onHome={() => {setMemoryDraft(undefined);setMemoryRecallSeed(undefined);setRouteRaw(route==='privacy-memory'?'privacy-checkup':helpRecordOrigin==='memory'?'help':'chat');}} />
      ) : route === 'starter-protected' ? (
        <ProtectedTimeScreen key={'starter-protected/'+session.user.id} firstPlan plan={protectedPlan} today={data.todayDate} timeZone={data.timezone} owner={session.user.id}
          profileReady={!!data.profile} dateReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable}
          onBack={()=>setRoute('starter')}/>
      ) : route === 'protected' ? (
        chatProtectedDate?<ProtectedDateReview seed={chatProtectedDate} plan={protectedPlan} owner={session.user.id} today={data.todayDate} zone={data.timezone} ready={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable&&protectedPlan.ready&&!protectedPlan.error} fromChat onSaved={choice=>protectedDateReply.current?.(choice)} onBack={()=>{setChatProtectedDate(undefined);setRoute('chat');}}/>:
        chatProtectedDraft&&'drafts'in chatProtectedDraft?<ProtectedBatchReview seed={chatProtectedDraft} owner={session.user.id} today={data.todayDate} zone={data.timezone} plan={protectedPlan} ready={!!data.profile&&!data.calendarChanging&&!data.agendaUnavailable&&protectedPlan.ready&&!protectedPlan.error} onBack={()=>{setChatProtectedDraft(undefined);setRoute('chat');}}/>:
        <ProtectedTimeScreen key={chatProtectedEdit?'chat-edit':chatProtectedDraft?'chat-draft':protectedId??'all'} chatDraft={chatProtectedDraft} chatEdit={chatProtectedEdit} onEditSaved={title=>protectedEditReply.current?.(title)} plan={protectedPlan} today={data.todayDate} timeZone={data.timezone} initialId={protectedId} owner={session.user.id} notificationTarget={protectedTarget} alertStatus={protectedAlertStatus} profileReady={!!data.profile} dateReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable} onBack={()=>{setProtectedId(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(undefined);setRoute(chatProtectedDraft||chatProtectedEdit?'chat':'agenda');}}/>
      ) : route === 'timezone-review' ? (
        <ProfileTimezoneReviewScreen key={session.user.id} owner={session.user.id} currentZone={data.profile?.timezone??data.timezone} eveningReviewTime={data.profile?.evening_review_time} morningReviewTime={data.profile?.morning_review_time}
          projects={projects.cards} protectedTimes={protectedPlan.rows} medication={medications.store} transitioning={data.calendarChanging}
          localReady={!!data.profile&&projects.ready&&!projects.error&&!projects.saving&&protectedPlan.ready&&!protectedPlan.error&&!protectedPlan.saving&&medications.ready&&!medications.error&&!medications.saving}
          onBack={()=>{setRoute(timezoneSettingsOrigin);setSettingsEntry(timezoneSettingsOrigin==='help'?'calendar':'profile');setSettingsOpen(true);}}
          onApply={data.applyProfileTimezone}
          onReview={async zone=>{
            if(!supabase||!data.profile?.timezone)throw Error('Connect to LifeQuest to review the saved profile.');
            const {data:result,error}=await supabase.rpc('review_profile_timezone',{p_target_zone:zone});
            if(error)throw Error('Could not review the saved schedule. Nothing changed.');
            return decodeCloudTimezoneReview(result,session.user.id,data.profile.timezone,zone);
          }}/>
      ) : route === 'privacy' ? (
        <AccountPrivacyScreen key={session.user.id} owner={session.user.id} onDeleteAccount={onDeleteAccount} onCheckup={()=>setRoute('privacy-checkup')} backLabel={privacyBack!=='settings'||data.agendaUnavailable||!data.profile?'Plan':'Settings'} onBack={()=>{if(privacyBack==='offline-plan'){setRoute('offline-plan');return;}setRoute('home');if(privacyBack==='settings'&&!data.agendaUnavailable&&data.profile)setSettingsOpen(true);}}/>
      ) : route==='privacy-checkup'? (
        <PrivacyCheckupScreen owner={session.user.id} today={data.todayDate} calendarReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable} memory={memory} localAI={localAI} chat={chatPrivacyStatus} onBack={()=>setRoute('privacy')} onMemory={()=>{setMemoryManageSeed(undefined);setMemoryDraft(undefined);setMemoryRecallSeed(undefined);setRoute('privacy-memory');}} onChat={()=>setRoute('privacy-chat')} onAI={()=>{if(!data.profile||data.agendaUnavailable||data.calendarChanging){setRoute('privacy-ai');return;}data.clearError();setSettingsEntry('localAI');setSettingsOpen(true);}} alerts={deviceAlerts} accountReminders={data.calendarSnapshotReady&&!data.error?data.profile?.nags_enabled??null:null} onReminderSettings={()=>{if(!data.profile||data.agendaUnavailable||data.calendarChanging){setRoute('privacy-phone');return;}data.clearError();setQuietPauseEntry(undefined);setSettingsEntry('reminders');setSettingsOpen(true);}} onAlertCategories={()=>{if(!data.profile||data.agendaUnavailable||data.calendarChanging){setRoute('privacy-categories');return;}data.clearError();setSettingsEntry('categories');setSettingsOpen(true);}} onUsage={()=>setRoute('privacy-usage')}/>
      ) : route==='privacy-ai'||route==='privacy-phone'||route==='privacy-categories'?(
        <PrivacyDeviceControlScreen key={session.user.id+':'+route} mode={route==='privacy-ai'?'ai':route==='privacy-phone'?'phone':'categories'} alerts={deviceAlerts} localAI={localAI} accountReminders={data.calendarSnapshotReady&&!data.error?data.profile?.nags_enabled??null:null} onBack={()=>setRoute('privacy-checkup')}/>
      ) : route === 'medications' ? (
        <MedicationScreen key={session.user.id+':'+(medicationChatSeed?'chat-reminder':'reminders')} owner={session.user.id} chatSeed={medicationChatSeed} onChatSaved={()=>{medicationChatReply.current?.();setMedicationChatSeed(undefined);setRoute('chat');}} log={medications} today={data.todayDate} timeZone={data.timezone} target={medicationTarget} profileReady={!!data.profile&&!data.calendarChanging} onShowToday={()=>setMedicationTarget(undefined)}
          onOpenCare={()=>{setCareFromChat(false);setCareChatSeed(undefined);setCareReadSeed(undefined);careChatReply.current=null;setRoute('care');}} backLabel={medicationFromChat?'Chat':medicationFromAgenda?'Agenda':'Home'} onHome={()=>{setMedicationTarget(undefined);setMedicationChatSeed(undefined);setMedicationFromAgenda(false);setRoute(medicationFromChat?'chat':medicationFromAgenda?'agenda':'home');}}/>
      ) : route==='written-memories'? (
        <ChatWrittenMemoriesScreen key={session.user.id} owner={session.user.id} initialIntent={writtenMemoryIntent?.owner===session.user.id?writtenMemoryIntent.intent:undefined} registerLeave={registerAchievementLeave} backLabel={helpRecordOrigin==='written-memories'?'Help':'Chat'} onBack={()=>setRoute(helpRecordOrigin==='written-memories'?'help':'chat')} onSaved={mode=>{writtenMemoryReply.current?.(mode);setWrittenMemoryIntent(undefined);}}/>
      ) : route==='care'? (
        <DailyCareScreen key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone} profileReady={!!data.profile&&!data.calendarChanging&&!data.loading} chatSeed={careChatSeed} readSeed={careReadSeed} backLabel={careFromChat?'Chat':careFromHelp?'Help':'Health log'} onChatSaved={()=>{careChatReply.current?.();careChatReply.current=null;setCareChatSeed(undefined);}} onBack={()=>setRoute(careFromChat?'chat':careFromHelp?'help':'medications')}/>
      ) : route==='study-recall' ? (
        <StudyRecallScreen key={session.user.id} projects={projects} today={data.todayDate} seed={studyRecallSeed} registerLeave={registerStudyRecallLeave} onBack={()=>{const named=!!studyRecallSeed&&'kind'in studyRecallSeed;setReturnToTimeline(false);setReturnToStudy(!named);setRoute(named?'chat':'agenda');}}/>
      ) : route==='study-focus' ? (
        <StudyFocusScreen key={session.user.id+':'+(namedFocusSeed?'named:'+namedFocusSeed.original.id+':'+namedFocusSeed.focusMinutes:'planned')} projects={projects} today={data.todayDate} seed={studyFocusSeed} namedSeed={namedFocusSeed} namedStartBlocker={namedFocusSeed?()=>checkNamedFocusWindow(namedFocusSeed):undefined} verifyNamedStart={namedFocusSeed?()=>verifyNamedFocusStart(namedFocusSeed):undefined} registerLeave={registerStudyFocusLeave} onBack={()=>{setReturnToTimeline(false);setReturnToStudy(!namedFocusSeed);setRoute(namedFocusSeed?'chat':'agenda');}} onOpenCard={cardId=>{setTimelineCardId(cardId);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);setCheckinCardReturn(!!namedFocusSeed);setReturnToTimeline(false);setReturnToStudy(!namedFocusSeed);setRoute('cards');}}/>
      ) : route==='focus-earn' ? (
        <FocusRewardScreen key={session.user.id} owner={session.user.id} coins={data.userState?.coins} level={data.userState?.level}
          backLabel={focusBack==='home'?'Home':focusBack==='chat'?'Chat':focusBack==='player'?'Player':focusBack==='help'?'Help':focusBack==='shop'?'Shop':focusBack==='gift'?'Gift':focusBack==='achievements'?'Achievements':'Room'}
          onBack={()=>setRoute(focusBack)} onWalletChanged={()=>void data.refreshData({silent:true})}/>
      ) : route === 'gift' || route === 'shop' || route === 'room' || route === 'achievements' ? (
        <RewardsScreen page={route} achievementEntry={route==='achievements'&&returnToProofPromise?{section:'memories'}:undefined} registerAchievementLeave={registerAchievementLeave} playerState={data.userState} roomNoteRecipient={data.displayName} roomTrust={data.userState?.trust ?? null} roomIntensity={data.profile?.intensity} roomNoteKey={session.user.id + '/' + data.todayDate}
          onRoomQuiet={() => { data.endRoomPokeVisit(); setRoomSulkEndsAt(Date.now() + ROOM_SULK_MS); }}
          roomSulkEndsAt={roomSulkEndsAt} roomExitMemory={roomExitMemory} onRoomExit={() => { setRoomExitMemory(before=>recordRoomExit(before,Date.now())); data.endRoomPokeVisit(); setRoomSulkEndsAt(Date.now() + ROOM_SULK_MS); data.dismissBubbles(); setRoute('home'); }} onHome={() => setRoute(route==='achievements'&&returnToProofPromise?'promises':'home')} backLabel={route==='achievements'&&returnToProofPromise?'Promises':'Home'} profileZone={data.timezone} profileReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading} onOpenProgress={()=>setRoute('progress')} onFocusEarn={()=>openFocus(route)} onPage={setRoute}
          onChat={() => setRoute('chat')} onPoke={() => void data.pokeX()}
          onDismiss={data.dismissBubbles} onWalletChanged={() => void data.refreshData({ silent: true })} />
      ) : route==='starter' ? (
        <StarterPlanScreen registerLeave={registerStarterLeave} onFirstPromise={!data.loading&&!data.error&&data.promises.length===0?()=>setRoute('promises'):undefined} plan={starter} today={data.todayDate} owner={session.user.id} zone={data.timezone} projects={projects} onSubmit={data.submitReviewedTaskBatch}
          protectedCount={protectedPlan.ready&&!protectedPlan.error?protectedPlan.rows.length:null} onProtected={()=>setRoute('starter-protected')}
          taskError={data.error} dataReady={!!data.profile?.onboarded_at&&!data.loading} onHome={()=>setRoute('home')}
          onAgenda={()=>{setReturnToTimeline(false);setReturnToStudy(false);setRoute('agenda');}}
          onCards={()=>{setTimelineCardId(undefined);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}}/>
      ) : route === 'help' ? (
        <HelpScreen onHome={() => setRoute('home')} onOpen={page=>{
          setTimelineCardId(undefined);setReturnToTimeline(false);setReturnToStudy(false);
          if(page==='focus-earn'){openFocus('help');return;}
          if(page==='prayer-history'){setPrayerHistoryOrigin({back:'help',window:7});setRoute('prayer-history');return;}
          if(page==='written-memories'){setHelpRecordOrigin('written-memories');setWrittenMemoryIntent(undefined);writtenMemoryReply.current=null;setRoute('written-memories');return;}
          if(page==='memory'){setHelpRecordOrigin('memory');setMemoryManageSeed(undefined);setMemoryDraft(undefined);setMemoryRecallSeed(undefined);}
          if(page==='care'){setCareFromHelp(true);setCareFromChat(false);setCareChatSeed(undefined);setCareReadSeed(undefined);careChatReply.current=null;}
          if(page==='medications'){setMedicationTarget(undefined);setMedicationFromAgenda(false);setMedicationFromChat(false);setMedicationChatSeed(undefined);}
          if(page==='protected'){setChatProtectedDate(undefined);setProtectedId(undefined);setProtectedTarget(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(undefined);}
          if(page==='promises'){setPromiseFromChat(false);setPromiseChatDraft(undefined);}
          setRoute(page);
        }} onSettings={section => { data.clearError();setSettingsEntry(section);setQuietPauseEntry(undefined);setSettingsOpen(true); }} />
      ) : route==='player'? (
        <PlayerProfileScreen key={session.user.id} name={data.displayName} state={data.userState} rules={data.progressionRules} ready={!!data.profile?.onboarded_at&&!data.loading&&!data.calendarChanging} refreshing={data.loading||data.busy} onBack={()=>setRoute('home')} onRefresh={()=>void data.refreshData()} onFocus={()=>openFocus('player')} onJournal={view=>{setProgressChatSeed(undefined);setProgressReturnDay(undefined);setProgressReturnRange(undefined);setProgressPlayerEntry(view);setRoute('progress');}}/>
      ) : route==='routine-records'?(
        routineCalendarSeed?<RoutineCalendarLookupScreen key={JSON.stringify(routineCalendarSeed)} seed={routineCalendarSeed} owner={session.user.id} today={data.todayDate} zone={data.timezone}
          routines={data.routines} ready={data.calendarSnapshotReady&&!data.error} blocked={data.agendaUnavailable||!!data.error}
          onClose={()=>setRoute('chat')}/>:<View style={{flex:1,padding:24,gap:16}}><Text style={{color:blue.cream}}>Ask X for the exact saved routine first.</Text><Pressable accessibilityRole="button" accessibilityLabel="Back to Chat" style={{minHeight:44,justifyContent:'center'}} onPress={()=>setRoute('chat')}><Text style={{color:blue.cream}}>Back to Chat</Text></Pressable></View>
      ) : route==='prayer-history'?(
        <PrayerHistoryScreen key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone}
          ready={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading} initialWindow={prayerHistoryOrigin.window} initialAnchor={prayerHistoryOrigin.exact?.owner===session.user.id&&prayerHistoryOrigin.exact.today===data.todayDate&&prayerHistoryOrigin.exact.zone===data.timezone?prayerHistoryOrigin.exact.anchor:undefined}
          backLabel={prayerHistoryOrigin.back==='progress'?'Journal':prayerHistoryOrigin.back==='chat'?'Chat':prayerHistoryOrigin.back==='help'?'Help':'Home'} onBack={()=>setRoute(prayerHistoryOrigin.back)}/>
      ) : route === 'progress' ? (
        progressChatSeed&&(progressChatSeed.owner!==session.user.id||progressChatSeed.day!==data.todayDate||progressChatSeed.zone!==data.timezone)?
          <View style={{flex:1,padding:24,gap:16}}><Text style={{color:blue.cream}}>Your profile calendar changed. Open progress again for the current dates.</Text><Pressable accessibilityRole="button" accessibilityLabel="Back to Chat" style={{minHeight:44,justifyContent:'center'}} onPress={()=>setRoute('chat')}><Text style={{color:blue.cream}}>Back to Chat</Text></Pressable></View>:
        <ProgressJournalScreen key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone}
          profileReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading} userState={data.userState} cards={projects.allCards} studyReady={projects.ready&&!projects.error}
          onHome={()=>setRoute(progressChatSeed?'chat':progressPlayerEntry?'player':'home')} backLabel={progressChatSeed?'Chat':progressPlayerEntry?'Player':'Home'} onCards={()=>{setTimelineCardId(undefined);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}}
          onPrayerHistory={()=>{setPrayerHistoryOrigin({back:'progress',window:7});setRoute('prayer-history');}}
          onCheckinHistory={()=>{if(!data.profile?.onboarded_at||data.calendarChanging||profileDayKey(new Date(),data.timezone)!==data.todayDate)return;setDailyReviewRequest({owner:session.user.id,day:data.todayDate,zone:data.timezone,id:Crypto.randomUUID(),mode:'history'});setRoute('chat');}}
          initialDay={progressReturnDay&&progressReturnRange?.owner===session.user.id&&progressReturnRange.day===data.todayDate&&progressReturnRange.zone===data.timezone?progressReturnDay:undefined} initialWindow={progressReturnDay&&progressReturnRange?.owner===session.user.id&&progressReturnRange.day===data.todayDate&&progressReturnRange.zone===data.timezone?progressReturnRange.window:progressChatSeed?.window} initialView={progressReturnDay&&progressReturnRange?.owner===session.user.id&&progressReturnRange.day===data.todayDate&&progressReturnRange.zone===data.timezone?progressReturnRange.view:progressChatSeed?.view??progressPlayerEntry??undefined} onRecovery={(day,window,view)=>{if(window)setProgressReturnRange({owner:session.user.id,day:data.todayDate,zone:data.timezone,window,view:view??'days'});if(progressChatSeed&&window)setProgressChatSeed({...progressChatSeed,window});setReturnToTimeline(false);setReturnToStudy(false);setInitialRecoveryDay(day);setInitialRecoveryOverview(undefined);setInitialRecovery(true);setRecoveryOrigin('progress');setRoute('agenda');}}/>
      ) : route === 'cards' ? (
        <ProjectCardsScreen key={session.user.id} projects={projects} today={data.todayDate} initialRelatedAgenda={!!returnRelatedCard&&timelineCardId===returnRelatedCard} onOpenLinkedRecord={openLinkedTaskRecord} onPlanLearningStep={openSelectedLearningTask} learningTaskReceipt={learningTaskReceipt} onOpenLearningDate={openSelectedLearningDate} learningPlanActionsReady={learningPlanLive.current.ready} libraryHydrating={data.loading||data.calendarChanging} profileReady={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading} initialFolderReview={folderReviewRequested} selectedCardId={timelineCardId} initialCardOverview={cardOverviewRequested} initialLearningPath={cardLearningRequested} initialLearningStepId={cardLearningStep?.id===timelineCardId?cardLearningStep?.stepId:undefined} initialLearningStepOrigin={cardLearningStep?.id===timelineCardId?cardLearningStep?.origin:undefined} returnToFreeAgenda={cardLearningStep?.back==='agenda'} initialDeadlineSeed={cardDeadlineSeed} initialArchiveSeed={cardArchiveSeed} onArchiveSaved={seed=>{const reply=archiveChatReply.current;archiveChatReply.current=null;reply?.(seed);}} initialRoadmapSeed={learningRoadmapSeed} initialRevisionSeed={revisionBatchSeed} initialDueRecallSeed={dueRecallSeed} returnToTimeline={returnToTimeline} returnToLater={!!laterCardReturn} returnToCheckin={checkinCardReturn} onHome={() => {setCheckinCardReturn(false);setReturnToStudy(false);setReturnToTimeline(false);setTimelineCardId(undefined);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);if(laterCardReturn){setLaterAgendaSeed(laterCardReturn);setRoute('agenda-later');}else setRoute(checkinCardReturn||cardDeadlineSeed||learningRoadmapSeed||revisionBatchSeed||dueRecallSeed?'chat':'home');}} onAgenda={() => {setCheckinCardReturn(false);setTimelineCardId(undefined);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);if(laterCardReturn){setLaterAgendaSeed(laterCardReturn);setRoute('agenda-later');}else{if(relatedAgendaReturn){setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(relatedAgendaReturn==='Coming up');}setRoute('agenda');}}} />
      ) : route==='agenda-week' ? (
        <AgendaWeekScreen key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone}
          ready={data.calendarSnapshotReady&&!data.error&&protectedReady&&projects.ready&&!projects.saving&&!projects.error}
          tasks={weekTasks} cards={projects.cards} protectedTimes={protectedPlan.rows} privateReminders={privateReminders}
          initialExpanded={weekSelected?.owner===session.user.id&&weekSelected.day===data.todayDate&&weekSelected.zone===data.timezone?weekSelected.date:undefined}
          verify={verifyPlanSnapshot} onReload={async()=>{protectedPlan.retry();savedProjects.retryLoad();medications.retry();await data.refreshData({silent:true});}}
          onClose={()=>{setWeekSelected(undefined);setTimelineChatFocus(undefined);setRecoveryOrigin(null);setReturnToStudy(false);setReturnToTimeline(true);setRoute('agenda');}}
          onDate={date=>{
            if(!data.calendarSnapshotReady||data.error||!protectedReady||!projects.ready||projects.saving||projects.error||profileDayKey(new Date(),data.timezone)!==data.todayDate||date&&!weeklyOverviewContainsDate(data.todayDate,date))return;
            setWeekSelected({owner:session.user.id,day:data.todayDate,zone:data.timezone,date});setRecoveryOrigin('agenda-week');setReturnToTimeline(true);setReturnToStudy(false);setReturnToUpcoming(false);
            setTimelineChatFocus(date?{owner:session.user.id,today:data.todayDate,zone:data.timezone,date,back:'home'}:undefined);setRoute('agenda');
          }}/>
      ) : route==='agenda-batch' ? (
        <AgendaBatchPlannerScreen key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone} now={data.now}
          initialOffset={agendaBatchOffset} initialSeed={agendaBatchSeed} initialMixed={agendaBatchMixed} initialAvailability={agendaBatchAvailability} initialWeeklyConflicts={agendaBatchWeeklyConflicts} initialSingle={agendaBatchSingle} defaultRest={restPreference} ready={!!data.profile?.onboarded_at&&!data.agendaUnavailable&&!data.calendarChanging&&!data.loading&&!data.busy&&projects.ready&&!projects.error&&!projects.saving&&protectedReady}
          blocks={[...activeStudyBlocks(projects.cards,data.now,data.timezone),...protectedBlocks]} cards={projects.cards} privateBlocks={protectedBlocks}
          mixedWindowReady={savedWindows.ready&&!savedWindows.saving} onKeepMixedWindow={keepPlanningWindow} onKeepMixedWindows={keepPlanningWindows} onStudyReview={(seed,window,returnToTasks)=>{
            const offset=Array.from({length:7},(_,n)=>studySlotDay(data.todayDate,n)).indexOf(seed.day);
            if(seed.owner!==session.user.id||seed.today!==data.todayDate||seed.zone!==data.timezone||profileDayKey(new Date(),data.timezone)!==data.todayDate||offset<0||data.calendarChanging||data.agendaUnavailable)return;
            setMixedStudyReturn(returnToTasks?seed:undefined);setReturnToTimeline(false);setReturnToStudy(true);
            setStudySlotsDraft({window:{...window,dayOffset:offset as 0|1|2|3|4|5|6},day:data.todayDate,zone:data.timezone,owner:session.user.id});setRoute('agenda');
          }}
          verify={verifyPlanSnapshot} onSaved={()=>void data.refreshData({silent:true})} onReload={()=>{protectedPlan.retry();savedProjects.retryLoad();medications.retry();void data.refreshData({silent:true});}}
          onOpenConflictDate={date=>{if(data.calendarChanging||data.agendaUnavailable||data.loading||data.busy||profileDayKey(new Date(),data.timezone)!==data.todayDate||!weeklyOverviewContainsDate(data.todayDate,date))return;setTimelineChatFocus({owner:session.user.id,today:data.todayDate,zone:data.timezone,date,back:agendaBatchBack==='chat'?'chat':'home'});setReturnToTimeline(true);setReturnToStudy(false);setRoute('agenda');}}
          backLabel={agendaBatchBack==='chat'?'Chat':'Agenda'} onBack={(day,openAgenda)=>{setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(!!day&&day>data.todayDate);setRoute(openAgenda?'agenda':agendaBatchBack);}}/>
      ) : route==='agenda-later' ? (
        <LaterAgendaScreen key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone}
          ready={!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.loading&&!data.agendaUnavailable} initialSeed={laterAgendaSeed}
          backLabel={laterAgendaBack==='chat'?'Chat':laterAgendaBack==='agenda-find'?(linkedTaskRecord?'Agenda record':'Find task'):laterAgendaBack==='cards'?'Cards':'Agenda'} onBack={()=>{if(laterAgendaBack==='cards'){returnToSelectedLearningPath();return;}setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(laterAgendaBack==='agenda');setRoute(laterAgendaBack);}}
          cardSource={{owner:projects.ownerId,cards:projects.cards,ready:projects.ready&&!projects.error,verify:projects.verifyCurrent,retry:projects.retryLoad}}
          protectedSource={{owner:session.user.id,rows:protectedPlan.rows,ready:protectedPlan.ready&&!protectedPlan.error&&!protectedPlan.saving,verify:protectedPlan.verifyCurrent,retry:protectedPlan.retry}}
          privateReminderSource={{owner:session.user.id,store:medications.store,ready:medications.ready&&!medications.error&&!medications.saving,verify:medications.verifyCurrent,retry:medications.retry}}
          prayerSource={{owner:session.user.id,location:data.profile?.prayer_location??null,onLocation:()=>setPrayerLocationOpen(true)}}
          onOpenCard={(id,date,overview,stepId)=>{setCardLearningRequested(!!stepId);setCardLearningStep(stepId?{id,stepId,back:'cards',origin:'target-review'}:undefined);setCardOverviewRequested(!!overview);setLaterCardReturn({owner:session.user.id,today:data.todayDate,zone:data.timezone,date,includeCards:true});setTimelineCardId(id);setReturnToTimeline(false);setReturnToStudy(false);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);setRoute('cards');}}
          onCreateTask={date=>{
            if(!data.profile?.onboarded_at||data.calendarChanging||data.loading||data.agendaUnavailable||profileDayKey(new Date(),data.timezone)!==data.todayDate||laterAgendaOffset(data.todayDate,date)===null)return;
            setAgendaDateTaskSeed({owner:session.user.id,day:data.todayDate,zone:data.timezone,date,source:'later'});setLaterDateTaskNotice(undefined);setAddModalOpen(true);
          }}
          creationNotice={laterDateTaskNotice&&laterDateTaskNotice.owner===session.user.id&&laterDateTaskNotice.day===data.todayDate&&laterDateTaskNotice.zone===data.timezone?laterDateTaskNotice:undefined}
          onDismissCreation={()=>setLaterDateTaskNotice(undefined)}
          onRefreshProfile={()=>void data.refreshData({silent:true})} revision={laterRevision} onReviewTask={id=>setOneOffEditor({id})} onReviewRecovery={()=>setOneOffEditor({id:null})}/>
      ) : route==='agenda-find' ? (
        <AgendaSavedTaskFinder key={session.user.id} owner={session.user.id} today={data.todayDate} zone={data.timezone}
          ready={linkedTaskRecord?('original'in linkedTaskRecord.seed?linkedRecordReady:agendaRecordReady):!!data.profile?.onboarded_at&&!data.calendarChanging&&!data.agendaUnavailable&&!data.loading&&!data.busy&&!data.error}
          linkedRecord={linkedTaskRecord?{seed:linkedTaskRecord.seed,backLabel:linkedTaskRecord.back==='chat'?'Chat':linkedTaskRecord.back==='finder'?'Search':linkedTaskRecord.back==='reminders'?'Reminders':'Card',read:loadLinkedTaskRecord,onOpenDay:openLinkedRecordDay}:undefined}
          onBack={()=>{if(linkedTaskRecord){returnFromLinkedTaskRecord();return;}setReturnToTimeline(false);setReturnToStudy(false);setReturnToUpcoming(finderOrigin==='Coming up');setRoute('agenda');}}
          canOpen={day=>historyDays(data.todayDate).includes(day)||weeklyOverviewContainsDate(data.todayDate,day)||laterAgendaOffset(data.todayDate,day)!==null}
          onOpenRecord={openSavedTaskRecord} onOpen={day=>{openFinderDay(day);}}/>
      ) : route === 'agenda' ? (
        <AgendaScreen key={session.user.id+':'+agendaEntryVersion}
          recoveryNotice={offlineInbox}
          savedPlanningWindows={{scope:windowScope,windows:savedWindows.windows,ready:savedWindows.ready,busy:savedWindows.saving,error:savedWindows.error,canResume:windowReady,damaged:savedWindows.damaged,onDiscardDamaged:()=>savedWindows.discardDamaged(()=>liveWindows.current.scope.owner===session.user.id),onResume:resumePlanningWindow,onRemove:removePlanningWindow,onReload:savedWindows.retry}}
          recoveryOwner={session.user.id} initialRecovery={initialRecovery} initialRecoveryDay={initialRecoveryDay} initialRecoveryFocus={initialRecoveryFocus} initialRecoveryOverview={initialRecoveryOverview} onRecoveryActive={onRecoveryActive} onRecoveredTask={()=>data.refreshData({silent:true})}
          blueHourReview
          initialSection={returnToTimeline ? 'Timeline' : returnToStudy ? 'Study' : returnToUpcoming?'Coming up':'Today'}
          initialRoutineStop={!agendaAlert&&recoveryOrigin==='chat'?agendaRoutineStop:undefined}
          onInitialRoutineStopConsumed={id=>setAgendaRoutineStop(current=>current?.requestId===id?undefined:current)}
          initialTaskFilter={!agendaAlert&&agendaTaskSpotlight&&taskSpotlightScopeCurrent(agendaTaskSpotlight,session.user.id,data.todayDate,data.timezone,new Date())?taskSpotlightSelection(agendaTaskSpotlight.kind):undefined}
          initialSelectedStudy={returnToStudy&&studyRecallReturn?.owner===session.user.id&&studyRecallReturn.day===data.todayDate&&studyRecallReturn.zone===data.timezone?{cardId:studyRecallReturn.cardId,sessionId:studyRecallReturn.sessionId}:undefined}
          onOpenRecall={seed=>{if(!verifyStudyRecallSeed(seed,session.user.id,data.todayDate,data.timezone,projects.cards)||!projects.ready||projects.saving||data.calendarChanging||profileDayKey(new Date(),data.timezone)!==data.todayDate)return;setStudyRecallSeed(seed);setStudyRecallReturn({owner:seed.owner,day:seed.day,zone:seed.zone,cardId:seed.original.id,sessionId:seed.session.id});setReturnToTimeline(false);setReturnToStudy(true);setRoute('study-recall');}}
          reminderFocus={agendaAlert?{key:JSON.stringify(agendaAlert),taskId:alertFocus?.kind==='task'?alertFocus.task.id:null,checking:data.loading}:undefined} onClearReminderFocus={()=>setAgendaAlert(null)}
          timelineFocus={returnToTimeline&&timelineChatFocus?.date?{date:timelineChatFocus.date,calendarReady:data.calendarSnapshotReady,valid:timelineChatFocus.owner===session.user.id&&timelineChatFocus.today===data.todayDate&&timelineChatFocus.zone===data.timezone&&!data.calendarChanging&&profileDayKey(new Date(),data.timezone)===data.todayDate&&weeklyOverviewContainsDate(data.todayDate,timelineChatFocus.date)}:undefined}
          homeWindowFocus={returnToTimeline?homeFocusedTimeline:undefined} onClearHomeWindowFocus={()=>setHomeWindowFocus(undefined)} onVerifyHomeWindowFocus={verifyHomeFocusedEntry} onOpenFreeTask={(seed,guard)=>openCheckInAdvice(seed,guard,'agenda')} verifyDirectGap={(seed,guard)=>verifyCheckInAdviceSource(seed,()=>routeRef.current==='agenda'&&guard())}
          onClearTimelineFocus={()=>{setTimelineChatFocus(current=>current?{...current,date:undefined}:undefined);setAgendaDateTaskNotice(undefined);}}
          onReopenTimelineFocus={timelineReopen?reopenTimelineDate:undefined}
          dateCreationNotice={agendaDateTaskNotice&&agendaDateTaskNotice.owner===session.user.id&&agendaDateTaskNotice.day===data.todayDate&&agendaDateTaskNotice.zone===data.timezone?{message:agendaDateTaskNotice.message,date:agendaDateTaskNotice.date,canOpen:weeklyOverviewContainsDate(data.todayDate,agendaDateTaskNotice.date)}:undefined}
          onOpenCreatedDay={date=>{if(agendaDateTaskNotice?.owner===session.user.id&&agendaDateTaskNotice.day===data.todayDate&&agendaDateTaskNotice.zone===data.timezone&&agendaDateTaskNotice.date===date&&weeklyOverviewContainsDate(data.todayDate,date)&&profileDayKey(new Date(),data.timezone)===data.todayDate&&!data.calendarChanging)setTimelineChatFocus({owner:session.user.id,today:data.todayDate,zone:data.timezone,date});}}
          onDismissDateCreation={()=>setAgendaDateTaskNotice(undefined)} initialStudySlots={studySlotsDraft} onStudySlotsActive={onStudySlotsActive} initialDayWindow={dayWindowDraft} onDayWindowActive={onDayWindowActive}
          timeZone={data.timezone}
          restPreference={restPreference}
          protectedTimes={protectedPlan.rows} protectedBlocks={protectedBlocks} protectedReady={protectedReady}
          privateReminders={privateReminders} privateReminderIssue={!!medications.error||medications.ready&&medicationPlan.needsReview} verifyPrivatePlan={verifyPlanSnapshot}
          onPrivateReminders={(fromTimeline)=>{setMedicationTarget(undefined);setMedicationFromAgenda(true);setReturnToStudy(false);setReturnToTimeline(fromTimeline);setRoute('medications');}}
          onProtectedTime={(id,fromTimeline)=>{setChatProtectedDate(undefined);setChatProtectedDraft(undefined);setChatProtectedEdit(undefined);setProtectedTarget(undefined);setProtectedId(id);setReturnToTimeline(!!id||!!fromTimeline);setRoute('protected');}}
          onOpenBatchPlanner={offset=>openAgendaBatch(offset,'agenda')}
          onResumeMixedTaskPlan={mixedStudyReturn&&mixedStudyReturn.owner===session.user.id&&mixedStudyReturn.today===data.todayDate&&mixedStudyReturn.zone===data.timezone&&!data.calendarChanging&&!data.agendaUnavailable?()=>{
            const seed=mixedStudyReturn,offset=Array.from({length:7},(_,n)=>studySlotDay(data.todayDate,n)).indexOf(seed.day);
            if(offset<0||profileDayKey(new Date(),data.timezone)!==data.todayDate)return;
            setMixedStudyReturn(undefined);openAgendaBatch(offset,'agenda',undefined,false,seed);
          }:undefined} onOpenLaterAgenda={()=>openLaterAgenda('agenda')} onOpenWeek={!recoveryOrigin&&(!timelineChatFocus||timelineChatFocus.back==='home')?()=>{setWeekSelected(undefined);setRoute('agenda-week');}:undefined} onFindSavedTask={section=>{setLinkedTaskRecord(undefined);setLinkedRecordDayOpen(false);setFinderOrigin(section);setReturnToTimeline(false);setReturnToStudy(false);setRoute('agenda-find');}} onPreviewMove={(task,reply)=>previewMove({task},reply)}
          onReviewSuggestion={(suggestion,reply)=>previewMove({
            task:suggestion.task,initialDay:suggestion.day,initialTime:suggestion.time,suggestion,
          },reply)}
          upcomingOccurrences={data.upcomingOccurrences}
          reminderReviewSource={data.taskReminderReviewSource}
          onOpenReminderRecord={openReminderRecord} initialReminderReview={reminderReviewReturn?.owner===session.user.id&&reminderReviewReturn.today===data.todayDate&&reminderReviewReturn.zone===data.timezone?reminderReviewReturn.state:undefined} onReminderReviewConsumed={()=>setReminderReviewReturn(undefined)}
          onReminderSettings={()=>{data.clearError();setSettingsEntry('reminders');setSettingsOpen(true);}}
          routines={data.routines}
          prayers={data.prayerOccurrences}
          onOpenPrayer={id=>{setSelectedPrayerId(id);setRoute('home');}} onPlanPrayer={openPrayerBreak} canPlanPrayer={id=>!!prayerCandidate(id)}
          todayDate={data.todayDate}
          projects={projects}
          onFocusStudy={seed=>{setNamedFocusSeed(undefined);setStudyFocusSeed(seed);setReturnToStudy(true);setReturnToTimeline(false);setRoute('study-focus');}}
          onOpenCards={(cardId,overview,source,learningStepId,learningStepOrigin) => {setCardLearningRequested(!!learningStepId);setCardLearningStep(cardId&&learningStepId?{id:cardId,stepId:learningStepId,back:'agenda',origin:learningStepOrigin}:undefined);setCardOverviewRequested(!!overview);setReturnToStudy(!cardId);setReturnToTimeline(!!cardId&&!source);if(source){setRelatedAgendaReturn(source);setCheckinCardReturn(false);setCardDeadlineSeed(undefined);setLearningRoadmapSeed(undefined);setRevisionBatchSeed(undefined);setDueRecallSeed(undefined);}setTimelineCardId(cardId);setRoute('cards');}}
          userState={data.userState}
          occurrences={data.occurrences}
          now={data.now}
          loading={data.loading}
          busy={data.busy}
          error={data.error}
          bubbles={data.bubbles}
          isTaskLocked={data.isTaskLocked}
          getTaskLockRemainingMs={data.getTaskLockRemainingMs}
          onClearError={data.clearError}
          onRefresh={() => void data.refreshData()}
          backLabel={recoveryOrigin==='agenda-week'?'← Week':recoveryOrigin==='cards'?'← Cards':recoveryOrigin==='agenda-find'?(linkedTaskRecord?'← Agenda record':'← Find task'):recoveryOrigin==='promises'?'← Promises':recoveryOrigin==='progress'?'← Journal':recoveryOrigin==='chat'||!agendaAlert&&agendaTaskSpotlight?.owner===session.user.id||returnToTimeline&&timelineChatFocus&&timelineChatFocus.back!=='home'?'← Chat':undefined} onBackHome={() => {if(recoveryOrigin==='agenda-week'){setReturnToStudy(false);setReturnToTimeline(false);setRoute('agenda-week');return;}if(recoveryOrigin==='cards'){returnToSelectedLearningPath();return;}setReturnToStudy(false);setReturnToTimeline(false);setTimelineCardId(undefined);if(recoveryOrigin==='progress')setProgressReturnDay(initialRecoveryDay??data.todayDate);setRoute(recoveryOrigin??(!agendaAlert&&agendaTaskSpotlight?.owner===session.user.id?'chat':returnToTimeline&&timelineChatFocus?timelineChatFocus.back??'chat':'home'));}}
          onToggleTask={(task) => void data.toggleOccurrence(task)}
          onStopRoutine={async review=>{
            const outcome=await data.stopReviewedRoutine(review),pending=chatRoutineStopReply.current;
            if(outcome==='stopped'&&pending&&routeRef.current==='agenda'&&pending.review.requestId===review.requestId&&pending.review.owner===review.owner&&pending.review.source.id===review.source.id){
              chatRoutineStopReply.current=null;try{pending.reply();}catch{/* Agenda already has the verified result. */}
            }
            return outcome;
          }} onRoutineStopActive={setRoutineStopQuiet}
          onDeleteTask={(taskId) => {const task=data.occurrences.find(t=>t.task_id===taskId);if(task?.kind==='routine'||data.routines.some(r=>r.task_id===taskId))return;if(task?.kind==='one_off'&&task.status==='pending')setOneOffEditor({id:task.id,archive:true});else if(task?.kind==='one_off')void data.deleteTask(taskId);}}
          onEditTask={(task) => {data.clearError();const occurrence=task as HomeTaskItem;if(occurrence.kind==='one_off'&&occurrence.id)setOneOffEditor({id:occurrence.id});else setEditedTask(task);}}
          onReviewEditRecovery={()=>setOneOffEditor({id:null})}
          onOpenAddTask={date=>{
            if(date){if(!timelineChatFocus||timelineChatFocus.owner!==session.user.id||timelineChatFocus.today!==data.todayDate||timelineChatFocus.zone!==data.timezone||timelineChatFocus.date!==date||!weeklyOverviewContainsDate(data.todayDate,date)||data.calendarChanging||data.agendaUnavailable||profileDayKey(new Date(),data.timezone)!==data.todayDate)return;
              setAgendaDateTaskSeed({owner:session.user.id,day:data.todayDate,zone:data.timezone,date,source:'agenda'});
            }else setAgendaDateTaskSeed(undefined);
            setAgendaDateTaskNotice(undefined);setAddModalOpen(true);
          }}
          onPokeX={cooldownActive?undefined:()=>void data.pokeX()}
          onDismissBubbles={data.dismissBubbles} onOpenMorningCheckIn={openMorningCheckIn}
        />
      ) : route === 'usage' || route === 'privacy-usage' ? (
        <SelectedUsageScreen key={session.user.id} owner={session.user.id} backLabel={route==='privacy-usage'?'Privacy':'Promises'} onBack={()=>setRoute(route==='privacy-usage'?'privacy-checkup':'promises')} />
      ) : route === 'promises' ? (
        <PromisesScreen key={session.user.id}
          ownerId={session.user.id} today={data.todayDate} zone={data.timezone} initialChatDraft={promiseChatDraft} onChatDraftConsumed={()=>setPromiseChatDraft(undefined)} backLabel={promiseFromChat?'Chat':'Home'} onReloadPromises={()=>void data.refreshData({silent:true})} onAgendaHistory={date=>{setReturnToTimeline(false);setReturnToStudy(false);setInitialRecoveryDay(date);setInitialRecoveryOverview(undefined);setInitialRecovery(true);setRecoveryOrigin('promises');setRoute('agenda');}}
          userState={data.userState}
          routines={data.routines} taskOccurrences={[...data.occurrences,...data.upcomingOccurrences]} prayersEnabled={data.prayersEnabled}
          promises={data.promises} archiveBefore={data.promiseArchiveBefore} promiseListReady={data.promiseListReady}
          tasksDoneToday={data.occurrences.filter((o) => o.status === 'done').length}
          tasksTotalToday={data.occurrences.length}
          prayersDoneToday={data.prayerOccurrences.filter((p) => p.status === 'done'&&p.occurrence_date===data.todayDate).length} prayerSummary={prayerSummary} taskSummary={data.agendaUnavailable?'Tasks not verified':data.loading?'Checking tasks':undefined}
          loading={data.loading}
          busy={data.busy}
          error={data.error}
          bubbles={data.bubbles}
          onClearError={data.clearError}
          onBackHome={() => setRoute(promiseFromChat?'chat':'home')}
          onCreatePromise={data.submitReviewedPromise}
          onOpenSelectedUsage={()=>setRoute('usage')} onOpenProofShelf={()=>{setReturnToProofPromise(true);setRoute('achievements');}}
          onEditingChange={editing=>setPromiseEditingSince(old=>editing?old??Date.now():null)}
          onVowCheckin={data.checkInVow}
          onEndPromise={(id) => void data.endPromise(id)}
          onPokeX={cooldownActive?undefined:()=>void data.pokeX()}
          onDismissBubbles={data.dismissBubbles}
        />
      ) : (
        <HomeScreen
          notices={offlineInbox||firstPlanInbox?<View style={{gap:6}} testID="home-review-notices">{offlineInbox}{firstPlanInbox}</View>:null}
          displayName={data.displayName}
          userState={data.userState}
          occurrences={data.occurrences}
          savedWindow={homeWindowSelection}
          cardDate={homeCardDate} onOpenCardDate={openHomeCardDate}
          prayerOccurrences={data.prayerOccurrences}
          prayerTimeZone={data.timezone}
          selectedPrayerId={selectedPrayerId}
          prayerDayLocked={data.prayerDayLocked}
          prayerEarlyAttempts={data.prayerEarlyAttempts}
          hasPrayerLocation={data.hasPrayerLocation}
          prayersEnabled={!!data.profile&&data.prayersEnabled}
          prayerSetupReady={!!data.profile&&!data.loading&&!data.calendarChanging&&!data.needsOnboarding&&!data.agendaUnavailable}
          now={data.now}
          loading={data.loading}
          busy={data.busy}
          error={settingsOpen||prayerLocationOpen ? null : data.error}
          bubbles={data.bubbles}
          trustHistory={trustHistory}
          isTaskLocked={data.isTaskLocked}
          getTaskLockRemainingMs={data.getTaskLockRemainingMs}
          onClearError={data.clearError}
          onRefresh={() => void data.refreshData()}
          onToggleTask={(task) => void data.toggleOccurrence(task)}
          onTogglePrayer={(item) => void data.togglePrayer(item)}
          onOpenAgenda={() => {setReturnToTimeline(!!selectedPrayerId);setReturnToStudy(false);setSelectedPrayerId(undefined);setRoute('agenda');}}
          onOpenTimeline={openHomeWindow}
          onOpenChat={() => setRoute('chat')}
          onOpenCards={() => {setTimelineCardId(undefined);setReturnToTimeline(false);setReturnToStudy(false);setRoute('cards');}}
          onOpenHelp={() => setRoute('help')}
          onOpenMedication={() => {setMedicationFromAgenda(false);setRoute('medications');}}
          onOpenProgress={() => {setProgressPlayerEntry(null);setRoute('progress');}}
          onOpenPlayer={()=>setRoute('player')}
          onOpenFocusEarn={()=>openFocus('home')}
          onOpenGift={() => setRoute('gift')}
          onOpenShop={() => setRoute('shop')}
          onOpenRoom={() => setRoute('room')}
          onOpenAchievements={() => setRoute('achievements')}
          onOpenPromises={() => setRoute('promises')}
          onOpenAddTask={() => {setAgendaDateTaskSeed(undefined);setAddModalOpen(true);}}
          onOpenSettings={() => { data.clearError(); setSettingsOpen(true); }}
          onOpenDev={() => setRoute('dev')}
          onOpenPrayerHistory={()=>{setPrayerHistoryOrigin({back:'home',window:7});setRoute('prayer-history');}}
          onOpenPrayerLocation={()=>{if(!data.profile||data.loading||data.calendarChanging||data.needsOnboarding||data.agendaUnavailable)return;data.clearError();setPrayerLocationOpen(true);}}
          onPokeX={cooldownActive?undefined:()=>void data.pokeX()}
          onDismissBubbles={data.dismissBubbles} onOpenMorningCheckIn={openMorningCheckIn}
        />
      )}

      </BlueHourReveal>

      {/* A delayed server cooldown must not move the existing route header
          underneath a touch. Keep this status at the stable bottom edge. */}
      {cooldownActive&&!appLocked&&<CooldownNotice remainingMs={data.cooldownRemainingMs}/> }
      {!appLocked&&!settingsOpen&&['home','agenda','chat'].includes(route)&&<InAppQuietPauseStrip quiet={quietPause} busy={data.busy}
        onReview={()=>{if(data.profile?.onboarded_at){data.clearError();setQuietPauseEntry({});setSettingsEntry('reminders');setSettingsOpen(true);}}}/>}

      {!appLocked && moving && <TaskMoveForm blueHourReview={route === 'agenda'} key={moving.draft.task.id} task={moving.draft.task}
        today={moving.reviewDay} timezone={moving.reviewZone} busy={data.busy}
        reviewOnly={!!moving.draft.suggestion} initialDay={moving.draft.initialDay} initialTime={moving.draft.initialTime}
        onClose={()=>{setMoving(null);moving.reply(null);}}
        onSave={async (day,time)=>{
          if(data.timezone!==moving.reviewZone||data.todayDate!==moving.reviewDay)return 'Your calendar changed. Close this review and choose a time again.';
          if (!projects.ready||!protectedReady||!await verifyPlanSnapshot()) return 'Study or protected-time plans aren’t available. Try again after they open.';
          const now=new Date();
          const localStudy=[...activeStudyBlocks(projects.cards,now,data.timezone),...protectedTimeBlocks(protectedPlan.rows,now,data.timezone)];
          const privatePrayer=localStudy.filter(block=>block.domain==='prayer');
          const study=localStudy.filter(block=>block.domain!=='prayer');
          if(overlapsPrivateReminder(privatePrayer,day,time,data.timezone,moving.draft.task.duration_min))return 'That time overlaps a private prayer break. Pick another time.';
          const privateBlocks=upcomingPrivateReminderBlocks(privateReminders,now);
          if(overlapsPrivateReminder(privateBlocks,day,time,data.timezone,moving.draft.task.duration_min))return 'That time overlaps a private reminder. Pick another time.';
          if(moving.draft.suggestion){
            const stale=checkAgendaSuggestion(moving.draft.suggestion,data.occurrences,now,data.timezone,[...localStudy,...privateBlocks]);
            if(stale) return stale;
          }
          const error=await data.moveTask(moving.draft.task,day,time,study);
          if(!error){
            setMoving(null);
            moving.reply(`“${moving.draft.task.title}” is scheduled for ${time} ${day===data.todayDate?'today':'on '+formatProjectDate(day)}.${moving.draft.task.kind==='routine'?' Only this entry changed.':''}`);
          }
          return error;
        }}/>}
      {!appLocked&&!!data.profile&&oneOffEditor&&<ReviewedOneOffEditor
        key={session.user.id+':'+(oneOffEditor.id??'recovery')}
        owner={session.user.id} today={data.todayDate} zone={data.timezone} occurrenceId={oneOffEditor.id} initialArchive={oneOffEditor.archive} chatSeed={oneOffEditor.chatSeed} fromOfflineNote={!!oneOffEditor.offlineMoveId}
        verify={async(request:ReviewedOneOffEdit)=>{
          const origin=currentPlan.current;
          if(origin.owner!==request.owner||origin.day!==request.day||origin.zone!==request.zone||data.calendarChanging)return 'Your account calendar changed. Open a fresh review.';
          if(request.change.action==='archive'||!oneOffEditScheduleChanged(request)||request.change.clock===null)return null;
          if(!await verifyPlanSnapshot())return 'Saved private commitments could not be verified. Refresh your plans first.';
          const problem=oneOffEditPrivateCheck(request,origin.cards,origin.protectedPlan,origin.store);
          return samePlanSnapshot(origin)?problem:'Your private plan changed. Review the time again.';
        }}
        onClose={()=>{oneOffEditor.reply?.('Review closed. You can check any unfinished edit in Agenda.');setOneOffEditor(null);}}
        onSaved={(outcome,request)=>{const change=request.change;if(outcome==='saved'&&oneOffEditor.offlineMoveId&&offlineMoves.items.some(note=>note.id===oneOffEditor.offlineMoveId&&offlineMoveRecoveryMatches(note,request)))void offlineMoves.remove(oneOffEditor.offlineMoveId,true);oneOffEditor.reply?.(outcome==='archived'||change.action==='archive'?`“${request.source.title}” was archived.`:`“${change.title}” is saved for ${formatProjectDate(change.day)}${change.clock?' at '+change.clock.slice(0,5):' (no fixed time)'}.`);setOneOffEditor(null);setLaterRevision(n=>n+1);void data.refreshData({silent:true});}}/>}

      {!appLocked && !!data.profile && (addModalOpen || !!editedTask) && <AddTaskModal
        key={editedTask?.task_id ?? 'new'}
        task={editedTask}
        remindersEnabled={data.profile.nags_enabled}
        owner={session.user.id}
        adviceContext={{tasks:data.agendaUnavailable?[]:[...data.occurrences,...data.upcomingOccurrences],weekReady:data.calendarSnapshotReady,laterRevision:laterAdviceEpoch.current.version,laterPrivate:readLaterAdvicePrivate,protectedTimes:protectedPlan.rows,cards:projects.cards,privateReminders,ready:windowReady&&!data.busy,verify:verifyPlanSnapshot}}
        onReviewedSubmit={data.submitReviewedTaskCreation}
        onPrepareSeries={data.reviewRoutineProjection}
        onConflictMessage={data.reviewedTaskConflictMessage}
        onReviewedStatus={data.checkReviewedTaskCreation}
        onReviewedCancel={data.cancelReviewedTaskCreation}
        onVerifyDraftSource={async()=>{
          const source=chatTaskCreation?.draft.learningSource,cardNext=chatTaskCreation?.draft.cardNextSource;
          const label=cardNext?'next step':'learning path',origin=currentPlan.current;
          const exact=()=>{const live=currentPlan.current;return !!chatTaskCreation&&live.owner===origin.owner&&live.day===origin.day&&live.zone===origin.zone&&live.cards===origin.cards&&profileDayKey(new Date(),live.zone)===live.day&&
            (cardNext?verifyCardNextTaskSeed(cardNext,live.owner,live.day,live.zone,live.cards):!!source&&verifyLearningScheduleSeed(source,live.owner,live.day,live.zone,live.cards));};
          return exact()&&await savedProjects.verifyCurrent(origin.cards)&&exact()?null:'The saved '+label+' changed. Close this draft and '+(source?.selectedStepId?'open the step again':'ask X again')+'. Nothing was added.';
        }}
        onVerifyCreation={async (request,phase)=>{
          const origin=currentPlan.current;
          if(origin.owner!==request.owner||origin.day!==request.day||origin.zone!==request.zone||data.calendarChanging)return {kind:'unavailable',message:'Your account calendar changed. Open a fresh review.'};
          if(request.task.distinct_title&&phase==='first'){
            const source=chatTaskCreation?.draft.learningSource, cardNext=chatTaskCreation?.draft.cardNextSource;
            const sourceLabel=cardNext?'next step':'learning path';
            const exact=()=>{const live=currentPlan.current;return request.task.kind==='one_off'&&live.owner===origin.owner&&live.day===origin.day&&live.zone===origin.zone&&live.cards===origin.cards&&profileDayKey(new Date(),live.zone)===live.day&&(cardNext?!!cardNext.nextTaskTitle&&request.task.title===cardNext.nextTaskTitle&&verifyCardNextTaskSeed(cardNext,live.owner,live.day,live.zone,live.cards):!!source?.step&&request.task.title===source.step.title&&verifyLearningScheduleSeed(source,live.owner,live.day,live.zone,live.cards));};
            if(!exact()||!await savedProjects.verifyCurrent(origin.cards)||!exact())return {kind:'unavailable',message:'The saved '+sourceLabel+' changed. Close this draft and '+(source?.selectedStepId?'open the step again':'ask X again')+'. Nothing was added.'};
            const checked=await readLearningDay(request.owner,request.day,request.zone,request.task.target_day??request.day,request.task.title,exact);
            if(!checked||!exact())return {kind:'unavailable',message:'That date could not be verified. Try again when Agenda is ready.'};
            if(checked.outcome==='duplicate')return {kind:'unavailable',message:'That '+(cardNext?'next step':'learning step')+' already has a saved entry or routine on this date. Choose another day.'};
            if(!await savedProjects.verifyCurrent(origin.cards)||!exact())return {kind:'unavailable',message:'The saved '+sourceLabel+' changed. Close this draft and '+(source?.selectedStepId?'open the step again':'ask X again')+'.'};
            if(source?.selectedStepId&&selectedLearningRequest.current?.seed===source)selectedLearningRequest.current.requestId=request.id;
          }
          if(request.task.series){
            if(!request.task.projection_token)return {kind:'unavailable',message:'This older routine review must be closed before reviewing its current schedule.'};
            const projection=await data.reviewRoutineProjection(request);
            if(!projection||projection.token!==request.task.projection_token||!samePlanSnapshot(origin))return {kind:'unavailable',message:'This routine or an individual occurrence changed. Close the form and review it again.'};
            if(!projection.rows.some(row=>row.at))return null;
            if(!await verifyPlanSnapshot())return {kind:'unavailable',message:'Saved private commitments could not be verified. Refresh your plans first.'};
            const ackToken=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,JSON.stringify([request.task.projection_token,origin.cards,origin.protectedPlan,origin.store]));
            if(request.private_overlap_ack&&request.private_ack_token!==ackToken)return {kind:'unavailable',message:'Your private commitments changed. Close this review or choose the time again.'};
            const problem=routineEditPrivateReview(request,projection.rows,origin.cards,origin.protectedPlan,origin.store);
            return samePlanSnapshot(origin)?problem?.kind==='conflict'?{...problem,ackToken}:problem:{kind:'unavailable',message:'Your private plan changed. Review the time again.'};
          }
          if(!request.task.clock)return null;
          if(!await verifyPlanSnapshot())return {kind:'unavailable',message:'Saved private commitments could not be verified. Refresh your plans first.'};
          const problem=creationPrivateReview(request,origin.cards,origin.protectedPlan,origin.store);
          return samePlanSnapshot(origin)?problem:{kind:'unavailable',message:'Your private plan changed. Review the time again.'};
        }}
        initialDraft={chatTaskCreation?.draft}
        initialAgendaDate={agendaDateTaskSeed?.owner===session.user.id?agendaDateTaskSeed.date:undefined}
        initialRoutineProposal={chatRoutineEdit?.seed.proposal}
        initialCalendarReview={chatRoutineEdit?{day:chatRoutineEdit.seed.today,timeZone:chatRoutineEdit.seed.zone}:chatTaskCreation?{day:chatTaskCreation.day,timeZone:chatTaskCreation.zone}:agendaDateTaskSeed?{day:agendaDateTaskSeed.day,timeZone:agendaDateTaskSeed.zone}:undefined}
        onReviewedSeriesSaved={request=>{if(chatRoutineEdit&&request.owner===chatRoutineEdit.seed.owner&&request.task.series?.id===chatRoutineEdit.seed.source.id)chatRoutineEdit.reply(request);}}
        onReviewedSaved={request=>{
          chatTaskCreation?.reply(request);
          const seed=agendaDateTaskSeed;
          if(seed&&seed.owner===request.owner&&seed.day===request.day&&seed.zone===request.zone&&seed.owner===session.user.id){
            const date=request.task.target_day??request.day;
            const message='Saved “'+request.task.title+'” '+(request.task.kind==='routine'?'starting ':'for ')+formatProjectDate(date)+'.';
            if(seed.source==='later'){
              setLaterDateTaskNotice({...seed,date,message:message+(laterAgendaOffset(request.day,date)===null?' Open Agenda to view near dates.':request.task.kind==='routine'?' View the routine under Coming up → Routines.':'')});
              setLaterRevision(n=>n+1);
            }else setAgendaDateTaskNotice({...seed,date,message:message+(weeklyOverviewContainsDate(request.day,date)?'':' Open Coming up → Later tasks to view it.')});
          }
        }}
        timeZone={data.timezone}
        today={data.todayDate}
        visible
        busy={data.busy}
        error={data.error}
        onClose={() => { selectedLearningRequest.current=null;setAddModalOpen(false); setEditedTask(null); setChatTaskCreation(null); setChatRoutineEdit(null); setAgendaDateTaskSeed(undefined); }}
        onSubmit={editedTask ? (input) => data.editTask(editedTask, input) : data.createTask}
      />}

      {data.needsOnboarding && <OnboardingModal
        key={session.user.id}
        visible={!appLocked}
        initialName={data.profile?.display_name ?? ''}
        initialGender={data.profile?.gender ?? 'unset'}
        initialTimezone={data.profile?.timezone}
        draftOwner={session.user.id}
        busy={data.busy}
        error={data.error}
        onSubmit={async input=>{
          // This marker is account-local and harmless if profile save is
          // interrupted: the invitation is only shown after confirmed setup.
          await starter.invite(localDateForTimezone(input.timezone,data.now));
          return data.completeOnboarding(input);
        }}
      />}

      <GuestImportModal visible={!appLocked&&guestImportOpen&&!data.needsOnboarding&&!!data.profile?.onboarded_at&&!data.calendarChanging} guest={guest} accountId={session.user.id} today={data.todayDate} zone={data.timezone} busy={data.busy} onClose={()=>setGuestImportOpen(false)} onImport={data.importGuestTask} onCheck={data.checkGuestImport}/>

      {!appLocked && settingsOpen && data.profile && <ProfileSettingsModal
        profile={data.profile}
        owner={session.user.id}
        trust={data.userState?.trust??null}
        initialSection={settingsEntry}
        localAI={localAI}
        deviceAlerts={deviceAlerts} prayerPhoneStatus={prayerPhoneStatus} tomorrowPrayer={tomorrowPrayer}
        quietPause={quietPause} quietPauseEntry={quietPauseEntry}
        visible={!prayerLocationOpen}
        prayersEnabled={data.prayersEnabled}
        busy={data.busy}
        error={data.error}
        onClose={() => { data.clearError(); setSettingsOpen(false);setSettingsEntry('profile');setQuietPauseEntry(undefined); }}
        onSave={data.updateProfileSettings}
        onReadCurrentSettings={data.readCurrentProfileSettings} onAdoptCurrentSettings={data.adoptCurrentProfileSettings} onClearError={data.clearError}
        onSignOut={onSignOut}
        onOpenPrivacy={()=>{setPrivacyBack('settings');setSettingsOpen(false);setSettingsEntry('profile');setQuietPauseEntry(undefined);setRoute('privacy');}}
        onOpenPrayerLocation={()=>{data.clearError();setPrayerLocationOpen(true);}}
        onOpenTimezoneReview={()=>{setTimezoneSettingsOrigin(route==='help'?'help':'home');setSettingsOpen(false);setSettingsEntry('profile');setQuietPauseEntry(undefined);setRoute('timezone-review');}}
        onOpenDev={() => setRoute('dev')}
      />}

      {!appLocked&&prayerLocationOpen&&data.profile&&<PrayerLocationModal location={data.profile.prayer_location} timezone={data.timezone}
        onClose={()=>setPrayerLocationOpen(false)} onPreview={data.previewPrayerLocation} onSave={data.savePrayerLocation}/>}
      </View>

      {!!plannerAlert&&(alertProfileReady||alertUnavailable)&&!settingsOpen&&!prayerLocationOpen&&!addModalOpen&&!editedTask&&!oneOffEditor&&!moving&&!guestImportOpen&&!data.needsOnboarding&&route!=='dev'&&<PlannerReminderReview
        target={plannerAlert} review={alertReview} checking={!alertUnavailable&&!alertVerified} unavailable={alertUnavailable}
        onRetry={retryPlannerAlert} onClose={closePlannerAlert} onOpen={()=>void openPlannerAlert()}/>}

      {appLocked&&<CooldownLockoutOverlay
        remainingMs={data.cooldownRemainingMs}
        shutdownsToday={data.shutdownsToday}
        onHome={()=>setRoute('home')}
        onAgenda={()=>{setReturnToTimeline(false);setReturnToStudy(false);setRoute('agenda');}}
        onHealth={()=>{setMedicationTarget(undefined);setMedicationFromAgenda(false);setRoute('medications');}}
      />}
    </PhoneFrame>
    </PlayerPaletteProvider>
  );
}

function AuthenticatedApp() {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [recovering,setRecovering]=useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const ownerRef=useRef<string|null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Explicit, momentary visibility only; never persisted or sent as a preference.
  const [passwordVisible,setPasswordVisible]=useState(false);
  useEffect(()=>{
    if(Platform.OS!=='web'||typeof document==='undefined')return;
    const hide=()=>{if(document.visibilityState!=='visible')setPasswordVisible(false);};
    document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  const authFields=useRef({email:'',password:''});
  const authSubmitLock=useRef(false);
  const passwordInput=useRef<ComponentRef<typeof TextInput>|null>(null);
  const authScroll=useRef<ComponentRef<typeof ScrollView>|null>(null);
  const authFieldY=useRef({email:0,password:0});
  const activeAuthField=useRef<'email'|'password'|null>(null);
  const authInsets=useContext(SafeAreaInsetsContext);
  const revealAuthField=(field:'email'|'password')=>{
    if(Platform.OS!=='android')return;
    // Native keyboard insets can arrive after the focused field. Scroll the
    // actual measured field, not a hard-coded screen coordinate.
    authScroll.current?.scrollTo({y:Math.max(0,authFieldY.current[field]+6),animated:false});
  };
  useEffect(()=>{
    if(Platform.OS!=='android')return;
    const shown=Keyboard.addListener('keyboardDidShow',()=>{if(activeAuthField.current)revealAuthField(activeAuthField.current);});
    return()=>shown.remove();
  },[]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const guest=useGuestPlanner();

  useEffect(() => {
    // Configure channels without asking for notification permission before consent.
    void initNotifications().catch(()=>{});

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        setAppForeground(true);
        const owner=ownerRef.current;
        if(owner){void logEvent(owner,'app_opened',{resumed:true},'app').catch(()=>{});void flushEventQueue(owner).catch(()=>{});}
      } else if (nextState === 'background' || nextState === 'inactive') {
        setPasswordVisible(false);
        setAppForeground(false);
        const owner=ownerRef.current;
        if(owner)void logEvent(owner,'app_closed',{},'app').catch(()=>{});
      }
    });

    if (!supabase) {
      setReady(true);
      return () => subscription.remove();
    }

    let active = true;
    let observedAuth=false;let restoredPrivacy=false;let latestObserved:Session|null=null;
    const acceptSession=(nextSession:Session|null)=>{
      if(!active)return;
      if(nextSession&&accountIsDeleted(nextSession.user.id)){
        const retired=nextSession.user.id;
        ownerRef.current=null;bindSelectedUsageOwner(null);syncWebHash('home');setSession(null);setBusy(true);
        setMessage('This account was deleted. Sign in to a different account or create a new one.');
        // Hold the normal sign-in controls until the old token is removed.
        // Do not launch an unguarded sign-out after a new account is accepted.
        setTimeout(()=>{void supabase!.auth.getSession().then(async({data})=>{
          if(data.session?.user.id===retired&&ownerRef.current===null)await supabase!.auth.signOut({scope:'local'});
        }).catch(()=>{}).finally(()=>{if(active)setBusy(false);});},0);
        return;
      }
      if(nextSession&&accountStorageUnavailable(nextSession.user.id)){
        ownerRef.current=null;bindSelectedUsageOwner(null);setSession(null);
        setMessage('Could not verify local privacy cleanup. Reopen LifeQuest to retry before using this account.');
        return;
      }
      const previous=ownerRef.current;
      ownerRef.current=nextSession?.user.id??null;
      if(!bindSelectedUsageOwner(ownerRef.current))setMessage('Private app-use session could not be bound. Usage checks remain disabled.');
      setSession(nextSession);
      if(nextSession&&previous!==nextSession.user.id){
        // The secure input belongs to the signed-out form, not the session.
        // Never restore the previous account password after sign-out.
        authFields.current.password='';setPassword('');setPasswordVisible(false);
        // A successful registration is no longer a pending signup form.
        // Keep the next signed-out route on sign-in even without a reload.
        setMode('sign-in');setRecovering(false);
        // Queue auth calls must happen outside the auth callback.
        const owner=nextSession.user.id;
        setTimeout(()=>{
          if(active&&ownerRef.current===owner)void logEvent(owner,'app_opened',{platform:Platform.OS},'app').catch(()=>{});
        },0);
      }
    };
    // Restore confirmed deletion receipts before exposing an old saved session.
    // A failed local cleanup stays visible and is retried on the next launch.
    void restoreDeletedAccountCleanup().then(result=>{
      if(active&&result.failed)setMessage('A deleted account still has local cleanup pending. This app will retry on the next launch.');
    }).catch(()=>{if(active)setMessage('Could not check deleted-account cleanup. Reopen LifeQuest to retry.');})
      .then(()=>supabase!.auth.getSession()).then(({data,error})=>{
      if(!active)return;
      restoredPrivacy=true;
      acceptSession(observedAuth?latestObserved:data.session);
      if(error)setMessage(error.message);
      setReady(true);
    });
    const {data}=supabase.auth.onAuthStateChange((_event,nextSession)=>{
      observedAuth=true;latestObserved=nextSession;
      if(restoredPrivacy)acceptSession(nextSession);
    });

    return () => {
      active = false;
      ownerRef.current=null;
      subscription.remove();
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (ready && !session) {
      const stillSignedOut=()=>ownerRef.current===null;
      void clearDeletedAccountAlerts(stillSignedOut).catch(()=>false);
    }
  }, [ready, session]);

  async function submitAuth(submittedPassword?:string) {
    if (!supabase || busy || authSubmitLock.current) return;
    // Native IME submission can precede the next React render. Use the
    // exact event value when supplied, otherwise the latest input callback.
    const exactPassword=submittedPassword??authFields.current.password;
    const exactEmail=authFields.current.email.trim();
    setPasswordVisible(false);
    if(!exactEmail||exactPassword.length<6){
      setMessage(!exactEmail?'Enter your email.':'Enter a password with at least 6 characters.');
      return;
    }
    authFields.current.password=exactPassword;
    setPassword(exactPassword);
    authSubmitLock.current=true;
    setBusy(true);
    setMessage('');
    try{
      const result = mode === 'sign-up'
        ? await supabase.auth.signUp({ email:exactEmail, password:exactPassword })
        : await supabase.auth.signInWithPassword({ email:exactEmail, password:exactPassword });
      if (result.error) {
        setMessage(result.error.message);
      } else if (mode === 'sign-up' && !result.data.session) {
        setMessage('Check your email to confirm your account.');
      }
    }catch{
      setMessage('Could not connect to sign-in. Try again.');
    }finally{
      authSubmitLock.current=false;
      setBusy(false);
    }
  }

  async function submitRecovery(){
    if(!supabase||!passwordRecoveryRedirect||busy||authSubmitLock.current)return;
    const exactEmail=authFields.current.email.trim();
    if(!/^\S+@\S+\.\S+$/.test(exactEmail)||exactEmail.length>254){setMessage('Enter a valid email address.');return;}
    authSubmitLock.current=true;setBusy(true);setMessage('');Keyboard.dismiss();
    try{
      const ok=await requestPasswordRecovery(supabase,exactEmail);
      setMessage(ok?'If an account exists for that email, check your inbox for a recovery link. Open it in your browser.':'Could not confirm the recovery request. Check your connection and try again later.');
    }finally{authSubmitLock.current=false;setBusy(false);}
  }
  function openRecovery(){
    passwordInput.current?.clear();authFields.current.password='';setPassword('');setPasswordVisible(false);setRecovering(true);setMessage('');Keyboard.dismiss();
  }
  function closeRecovery(){setRecovering(false);setMessage('');}
  async function signOut(localOnly=false) {
    if (!supabase) return;
    setBusy(true);
    try{
      const { error } = await supabase.auth.signOut(localOnly?{scope:'local'}:undefined);
      setMessage(localOnly&&ownerRef.current===null&&error?'Signed out on this device. Server token revocation could not be confirmed.':error?.message??'You are signed out.');
    }catch{setMessage(ownerRef.current===null?'Signed out on this device. Server token revocation could not be confirmed.':'Sign-out could not be confirmed. Try again.');}
    finally{setBusy(false);}
  }

  async function deleteSignedInAccount(owner:string,password:string,confirmation:string){
    if(!supabase||ownerRef.current!==owner)throw Error('Your account changed. Nothing was deleted.');
    setBusy(true);setMessage('');
    try{
      await requestAccountDeletion(owner,password,confirmation);
      // This synchronous retirement blocks even writes already queued by X.
      const localCleanup=confirmLocalAccountDeletion(owner);
      const wasCurrent=ownerRef.current===owner;
      const usageCleanup=wasCurrent?bindSelectedUsageOwner(null):true;
      if(wasCurrent){ownerRef.current=null;syncWebHash('home');setSession(null);}
      const result=await localCleanup;
      if(wasCurrent&&ownerRef.current===null){
        // Never clear a different account's OS alarms or sign it out.
        const cleanup=await clearDeletedAccountAlerts(()=>ownerRef.current===null).catch(()=>false);
        let signOutFailed=false;
        try{
          const auth=await supabase.auth.getSession();
          if(auth.error)signOutFailed=true;
          if(auth.data.session?.user.id===owner&&ownerRef.current===null){
            const {error}=await supabase.auth.signOut({scope:'local'});signOutFailed=!!error;
          }
        }catch{signOutFailed=true;}
        const incomplete=result.failed||!cleanup||signOutFailed||!usageCleanup;
        if(ownerRef.current===null)setMessage(incomplete
          ?'Account deletion confirmed. Some device cleanup could not finish. Reopen LifeQuest to retry; if needed, clear the app’s local data.'
          :'Account deleted. Its saved data on this device was removed. Exported files and copies on other devices are not automatically removed.');
      }
    }finally{setBusy(false);}
  }

  if (!ready || !guest.ready) {
    return (
      <PhoneFrame>
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      </PhoneFrame>
    );
  }

  if(session)return <SignedInShell key={session.user.id} session={session} guest={guest} onSignOut={()=>void signOut()} onLocalSignOut={()=>void signOut(true)} onDeleteAccount={(password,confirmation)=>deleteSignedInAccount(session.user.id,password,confirmation)}/>;
  if(guest.guestMode)return <PhoneFrame><GuestPlannerScreen guest={guest} onAccount={()=>void guest.leaveGuest()}/></PhoneFrame>;

  return (
    <PhoneFrame>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS==='android'?'height':undefined}
        keyboardVerticalOffset={Platform.OS==='android'?(authInsets?.top??0):0}
        style={styles.screen}
      >
        <View style={styles.topRule} />
        <ScrollView ref={authScroll} style={styles.authScroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" testID="auth-scroll">
          <View style={styles.panel}>
            <View style={styles.authWelcome} testID="auth-welcome">
              <XPortrait size={52} testID="auth-x-portrait"/>
              <View style={styles.authWelcomeCopy}><Text style={styles.eyebrow}>LIFEQUEST</Text><Text style={styles.authGreeting}>A little better, every day.</Text><Text style={styles.authCaption}>Plan your day, at your pace.</Text></View>
            </View>
            {!supabase ? <>
              <Text accessibilityRole="header" style={styles.title}>Sign-in is unavailable</Text>
              <Text accessibilityLiveRegion="polite" style={styles.body}>LifeQuest can’t connect to sign-in in this build. If you’re using a preview, go back to the latest shared LifeQuest link.</Text>
            </> : <>
              <Text accessibilityRole="header" style={styles.title}>{recovering?'Reset your password':mode === 'sign-in' ? 'Sign in' : 'Create account'}</Text>
              <Text style={styles.body}>{recovering?'Request a private recovery link for your account. You will choose a new password in your browser.':'Use your email and password to continue.'}</Text>

              <View onLayout={e=>{authFieldY.current.email=e.nativeEvent.layout.y;}}><Text style={styles.label}>Email</Text>
              <TextInput
                accessibilityLabel="Email"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType={recovering?'go':'next'}
                submitBehavior="submit"
                onSubmitEditing={()=>recovering?void submitRecovery():passwordInput.current?.focus()}
                onFocus={()=>{activeAuthField.current='email';if(Platform.OS==='android'&&Keyboard.isVisible())revealAuthField('email');}}
                onBlur={()=>{if(activeAuthField.current==='email')activeAuthField.current=null;}}
                onChangeText={value=>{authFields.current.email=value;setEmail(value);}}
                placeholder="you@example.com"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.input}
                textContentType="emailAddress"
                value={email}
                editable={!busy}
              /></View>

              {!recovering&&<View onLayout={e=>{authFieldY.current.password=e.nativeEvent.layout.y;}}><Text style={styles.label}>Password</Text>
              <View style={styles.authPasswordRow}><TextInput ref={passwordInput}
                accessibilityLabel="Password"
                autoCapitalize="none"
                autoComplete={mode === 'sign-up' ? 'new-password' : 'password'}
                autoCorrect={false}
                spellCheck={false}
                onChangeText={value=>{authFields.current.password=value;setPassword(value);}}
                returnKeyType="go"
                onFocus={()=>{activeAuthField.current='password';if(Platform.OS==='android'&&Keyboard.isVisible())revealAuthField('password');}}
                onBlur={()=>{if(activeAuthField.current==='password')activeAuthField.current=null;}}
                onSubmitEditing={event=>void submitAuth(typeof event.nativeEvent.text==='string'?event.nativeEvent.text:undefined)}
                placeholder="At least 6 characters"
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry={!passwordVisible}
                style={[styles.input,styles.authPasswordInput]}
                textContentType={mode === 'sign-up' ? 'newPassword' : 'password'}
                // Keep native editing authoritative: React renders must not
                // replay a stale controlled password into an active IME.
                defaultValue=""
                editable={!busy}
              /><Pressable accessibilityRole="button" accessibilityLabel={passwordVisible?'Hide password':'Show password'}
                accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>setPasswordVisible(v=>!v)}
                style={({pressed})=>[styles.authPasswordToggle,pressed&&styles.pressed]}>
                <Text style={styles.authPasswordToggleText}>{passwordVisible?'Hide':'Show'}</Text>
              </Pressable></View></View>}

              {!!message && (
                <Text accessibilityLiveRegion="polite" style={styles.message}>
                  {message}
                </Text>
              )}

              {recovering?<><Text style={styles.body}>{passwordRecoveryRedirect?'Nothing changes until you open the link and explicitly save a new password.':'Password recovery is not configured for this build. You can return to sign-in.'}</Text>
                <Pressable accessibilityRole="button" disabled={busy||!email.trim()||!passwordRecoveryRedirect} onPress={()=>void submitRecovery()} style={[styles.primaryButton,(busy||!email.trim()||!passwordRecoveryRedirect)&&styles.disabled]}><Text style={styles.primaryButtonText}>{busy?'Requesting link…':'Send recovery link'}</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={busy} onPress={closeRecovery} style={styles.modeButton}><Text style={styles.modeButtonText}>Back to sign in</Text></Pressable></>:<>
              <Pressable
                accessibilityRole="button"
                disabled={busy || !email.trim() || password.length < 6}
                onPress={()=>void submitAuth()}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (busy || !email.trim() || password.length < 6) && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.primaryButtonText,(busy||!email.trim()||password.length<6)&&styles.disabledText]}>
                  {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
                </Text>
              </Pressable>

              <View testID="auth-secondary-actions" style={styles.authSecondaryRow}>
              {mode==='sign-in'&&<Pressable accessibilityRole="button" disabled={busy} onPress={openRecovery} style={[styles.modeButton,styles.authSecondaryAction]}><Text style={styles.modeButtonText}>Forgot password?</Text></Pressable>}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setPasswordVisible(false);setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                  setMessage('');
                }}
                style={[styles.modeButton,styles.authSecondaryAction]}
              >
                <Text style={styles.modeButtonText}>
                  {mode === 'sign-in' ? 'Create an account' : 'Already registered? Sign in'}
                </Text>
              </Pressable></View></>}
            </>}
            {!recovering&&<><Pressable accessibilityRole="button" disabled={busy} onPress={()=>{setPasswordVisible(false);passwordInput.current?.clear();authFields.current.password='';setPassword('');void guest.enterGuest();}} style={styles.guestButton}><Text style={styles.guestButtonText}>Plan offline as guest</Text></Pressable>
            <Text style={styles.guestNote}>Your offline plan stays on this device until you choose to import it. Local checks don’t earn Coins.</Text></>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </PhoneFrame>
  );
}

const styles = StyleSheet.create({
  routeStage:{flex:1,minHeight:0},
  signedInContent: { flex: 1, minHeight: 0 },
  lockedContent: { display: 'none' },
  devWrapper: {
    flex: 1,
    backgroundColor: theme.colors.sceneByTime.morning,
  },
  screen: { flex: 1, backgroundColor:blue.night },
  topRule: { height: 5, backgroundColor: blue.gold },
  authScroll:{flex:1},
  content: {
    flexGrow: 1,
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  panel: { width: '100%', backgroundColor:blue.paper, borderColor:blue.paperBorder, borderWidth:1, borderRadius:16, padding:16 },
  authWelcome:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:12,padding:10,marginBottom:12,flexDirection:'row',alignItems:'center',gap:10},
  authWelcomeCopy:{flex:1,minWidth:0},
  authGreeting:{color:semantic.care.ink,fontSize:16,fontWeight:'800',lineHeight:20},
  authCaption:{color:semantic.care.ink,fontSize:12,lineHeight:16},
  eyebrow: {
    color: semantic.care.ink,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.xxl,
    fontWeight: theme.typography.weight.bold,
    marginBottom: theme.spacing.xs,
  },
  body: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.base,
    lineHeight: theme.typography.lineHeight.relaxed,
    marginBottom: 4,
  },
  label: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
    marginBottom: theme.spacing.xs,
    marginTop: theme.spacing.md,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surface,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    paddingHorizontal: theme.spacing.md,
  },
  authPasswordRow:{flexDirection:'row',alignItems:'center',gap:7},
  authPasswordInput:{flex:1,minWidth:0},
  authPasswordToggle:{...buttonArt.tile,minHeight:48,minWidth:60,paddingHorizontal:10,justifyContent:'center',alignItems:'center'},
  authPasswordToggleText:{...buttonArt.label,fontSize:13},
  message: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.md,
    lineHeight: theme.typography.lineHeight.normal,
    marginTop: theme.spacing.md,
  },
  primaryButton: { ...buttonArt.primary,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',

    marginTop: theme.spacing.lg,
    paddingHorizontal: theme.spacing.md,
  },
  primaryButtonText: { ...buttonArt.label,
    fontSize: theme.typography.size.base,
  },
  disabled: { backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border },
  disabledText:{color:semantic.muted.ink},
  pressed: { opacity: 0.8 },
  modeButton: { ...buttonArt.tile, backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder, minHeight:44,alignSelf: 'center', padding:12,marginTop:6,justifyContent:'center' },
  authSecondaryRow:{flexDirection:'row',gap:6,marginTop:6},authSecondaryAction:{flex:1,minWidth:0,minHeight:44,alignSelf:'stretch',padding:7,marginTop:0,alignItems:'center'},
  modeButtonText: { color:blue.ink,fontWeight:'800',textAlign:'center',
    fontSize: theme.typography.size.md,
  },
  guestButton:{...buttonArt.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,minHeight:48,alignItems:'center',justifyContent:'center',marginTop:10},guestButtonText:{color:semantic.plan.ink,fontWeight:'800',fontSize:theme.typography.size.base},guestNote:{color:theme.colors.textSecondary,fontSize:12,lineHeight:17,textAlign:'center',marginTop:6},
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devClockBanner: {
    backgroundColor: '#9c3622',
    paddingVertical: 5,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devClockBannerText: {
    color: '#fff6f0',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});

/**
 * Deliberately inaccessible in real account builds: only the explicit offline
 * visual-QA build with a .invalid backend can open these fixtures without auth.
 */
function AppContent(){
  if(initialRecoveryLaunch)return <PasswordRecoveryScreen launch={initialRecoveryLaunch}/>;
  const offlineTest = process.env.EXPO_PUBLIC_LIFEQUEST_TEST_MODE === '1' &&
    process.env.EXPO_PUBLIC_SUPABASE_URL === 'https://lifequest-demo.invalid';
  if (Platform.OS === 'android' && offlineTest && process.env.EXPO_PUBLIC_LIFEQUEST_AGENDA_QA === '1')
    return <AgendaPreviewHarness blueHourReview androidReminderQA/>;
  const preview = Platform.OS === 'web' && process.env.EXPO_PUBLIC_LIFEQUEST_ROOM_PREVIEW === '1' && offlineTest;
  if (!preview) return <AuthenticatedApp/>;
  const fixture = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('fixture') : null;
  if (fixture === 'agenda') return <AgendaPreviewHarness/>;
  if (fixture === 'offline-guest-qa') return <PhoneFrame><OfflineGuestQAEntry onBack={()=>{window.location.search='?fixture=agenda-ui-review';}}/></PhoneFrame>;
  if (fixture === 'planner-reminder-review') return <AgendaPreviewHarness blueHourReview plannerReminderQA/>;
  if (fixture === 'agenda-ui-review') return <AgendaPreviewHarness blueHourReview/>;
  if (fixture === 'onboarding') return <OnboardingPreviewHarness/>;
  if (fixture === 'day-check-in') return <DayCheckInHarness/>;
  if (fixture === 'usage-review') return <SelectedUsagePreviewHarness/>;
  if (fixture === 'phone-queue-review') return <PhoneQueuePreviewHarness/>;
  if (fixture === 'medication-queue-review') return <MedicationQueuePreviewHarness/>;
  if (fixture === 'study-cards-qa') return <StudyCardsQAHarness onBack={()=>{window.location.search='?fixture=agenda-ui-review';}}/>;
  if (fixture === 'cards') return <CardPreviewHarness/>;
  if (fixture === 'room-photos-earned') return <RoomPreviewHarness photoReview="earned"/>;
  if (fixture === 'room-photos-locked') return <RoomPreviewHarness photoReview="locked"/>;
  if (fixture === 'room-photos-other') return <RoomPreviewHarness photoReview="other"/>;
  return <RoomPreviewHarness/>;
}

export default function App(){
  if (Platform.OS === 'web') return <AppContent/>;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><AppContent/></SafeAreaProvider>;
}
