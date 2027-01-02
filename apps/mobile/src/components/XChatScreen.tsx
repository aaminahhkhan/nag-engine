import NowPlanScreen from './NowPlanScreen';
import {nowPlanIntent,prayerTodayIntent,type PrayerTodayIntent,type SavedPrayerHistoryRow} from '@foundation/core';
import PrayerTodayScreen from './PrayerTodayScreen';
import ChatNagReceiptReview from './ChatNagReceiptReview';
import {chatNagReceiptIntent,makeNagReceiptScope,type NagReceiptReview,type NagReceiptScope} from '@foundation/core';
import ChatChapterPlanChoices from './ChatChapterPlanChoices';
import ChatStudyReminderReview from './ChatStudyReminderReview';
import StudySessionForm from './StudySessionForm';
import {chatStudyReminderEdit,type StudyReminderEditProposal,type StudyReminderClockPatch} from '@foundation/core';
import {chatStudyReminderRead,studyReminderRangeCurrent,studyReminderChoices,validStudyReminderReadSource,diagnoseStudyReminder,type StudyReminderRequest,type StudyReminderChoice,type StudyReminderReadSource,type StudyReminderPhoneStatus,type StudyReminderDiagnosis} from '@foundation/core';
import ChatChapterPracticeEvidence from './ChatChapterPracticeEvidence';
import {parseChapterPracticeRequest,chapterPracticeEvidence,makeNamedRecallSeedForChapter,type ChapterPracticeEvidence} from '@foundation/core';
import {parseChatNamedRecall,namedRecallChoices,verifyNamedRecallSeed,type NamedRecallSeed} from '@foundation/core';
import {parseChatChapterPlan,makeChatChapterPlanSeed,verifyChatChapterPlanSeed,chatChapterPlanChoices,type ChatChapterPlanSeed} from '@foundation/core';
import {chatTaskReminderRead,explainTaskReminder,isPrivateTaskReminderQuestion,type ChatTaskReminderSource} from '@foundation/core';
import {chatRewardRead,chatTrustHistoryIntent,chatRewardExplanation,type ProgressionRules} from '@foundation/core';
import MonthPlanPanel from './MonthPlanPanel';
import {monthPlanIntent} from '@foundation/core';
import {chatModeQuestion,chatModeReply} from '@foundation/core';
import ChatCapabilityGuide from './ChatCapabilityGuide';
import {parseChatAchievementMemory,isPrivateAchievementMemoryText,isAIWrappedAchievementMemory,type ChatAchievementMemoryIntent,type AchievementNoteReview} from '@foundation/core';
import {parseNamedFocus,isPrivateNamedFocusText,namedFocusMatches,verifyNamedFocusSeed,type NamedFocusRequest,type NamedFocusSeed} from '@foundation/core';
import {parseChatCardCompletion,isPrivateCardCompletionText,cardStatusTaskCollision,chatCardCompletionMatches,verifyChatCardCompletionSeed,type ChatCardCompletionRequest} from '@foundation/core';
import ProtectedScheduleReview from './ProtectedScheduleReview';
import {protectedScheduleIntent,readProtectedSchedule,type ProtectedScheduleRead,type ProtectedTime as ProtectedReadSource} from '@foundation/core';
import LearningTargetReviewScreen from './LearningTargetReviewScreen';
import {learningTargetReviewRows,type LearningTargetReviewRow,type LearningTargetFilter} from '@foundation/core';
import {prayerHistoryIntent,validPrayerHistoryAnchor} from '@foundation/core';
import NamedCardNotesScreen from './NamedCardNotesScreen';
import NamedStudyCreditScreen from './NamedStudyCreditScreen';
import DatedStudyHistoryScreen from './DatedStudyHistoryScreen';
import {historicalStudyDay,type HistoricalStudyDay} from '@foundation/core';
import ChatCardReferenceScreen from './ChatCardReferenceScreen';
import {parseCardReferenceIntent,isPrivateCardReferenceText,cardReferenceCandidates,type CardReferenceIntent,type CardReferenceCaptureReview} from '@foundation/core';
import {namedStudyCreditRead,namedStudyCreditCandidates,type NamedStudyCreditRequest} from '@foundation/core';
import {parseNamedCardNotes,namedNotesCandidates,type CardNotesReadRequest} from '@foundation/core';
import {chatQuietPauseIntent,type QuietPauseMinutes} from '@foundation/core';
import {taskSpotlightIntent,taskSpotlightRows,taskSpotlightScopeCurrent,taskSpotlightReply,validTodayTaskSource,type TaskSpotlightSeed} from '@foundation/core';
import TaskSpotlightPanel from './TaskSpotlightPanel';
import {todayListKind,todayListSignature,todayListFollowup,todayListReferenceCurrent,TODAY_LIST_LIFETIME,type TodayListReference} from '@foundation/core';
import {verifyTodayListReference} from '../lib/todayListFollowupReads';
import {parseMemoryManagement,makeMemoryManagementSeed,type MemoryManagementSeed} from '@foundation/core';
import {parseProtectedDateRequest,protectedDateChoices,type ProtectedDateSeed,type ProtectedDateChoice} from '@foundation/core';
import {parseChatStudyStatus,makeStudyStatusReview,verifyStudyStatusReview,type StudyStatusReview,type StudyStatusChoice} from '@foundation/core';
import ChatStudyStatusReview from './ChatStudyStatusReview';
import ChatLearningStatusReview from './ChatLearningStatusReview';
import ChatLearningDateReview from './ChatLearningDateReview';
import {parseChatLearningDate,makeLearningDateReview,verifyLearningDateReview,learningDateBlocker,type LearningDateReview,type LearningDateChoice} from '@foundation/core';
import {parseLearningRead,learningReadMatches,learningPathSummary} from '@foundation/core';
import ChatChapterUpdateReview from './ChatChapterUpdateReview';
import {parseChatChapterUpdate,makeChapterUpdateReview,verifyChapterUpdateReview,chapterUpdateLabel,chapterUpdateUnchanged,type ChapterUpdateReview,type ChapterUpdateChoice} from '@foundation/core';
import {parseChatLearningStatus,makeLearningStatusReview,verifyLearningStatusReview,learningStatusBlocker,type LearningStatusReview,type LearningStatusChoice} from '@foundation/core';
import {parseChatProgressBatch,makeProgressBatchReview,parseCardNotesRecap,recapCardNotes,type ProgressBatchReview,type ProgressBatchRow} from '@foundation/core';
import ChatProgressBatchReview from './ChatProgressBatchReview';
import {captureMixedPlan,type MixedPlanCapture} from '@foundation/core';
import MixedPlanHub,{type MixedGroup,type MixedReviewOutcome} from './MixedPlanHub';
import {makeSocialSeed,currentSocialTopic,socialReplyIntent,storyReplyIntent,type SocialSeed,type ConversationIntent} from '@foundation/core';
import {namedRevisionIntent,resolveNamedRevision,makeNamedRevisionSeed,verifyNamedRevisionSeed,studySlotDay,type NamedRevisionSeed} from '@foundation/core';
import {learningScheduleIntent,learningScheduleMatches,makeLearningScheduleSeed,verifyLearningScheduleSeed,type LearningScheduleSeed,type LearningScheduleRequest} from '@foundation/core';
import {cardNextTaskIntent,cardNextTaskMatches,makeCardNextTaskSeed,verifyCardNextTaskSeed,type CardNextTaskSeed,type CardNextTaskRequest} from '@foundation/core';
import {readLearningDay} from '../lib/readLearningDay';
import SavedChatBrowser from './SavedChatBrowser';
import {routineCalendarIntent,type RoutineCalendarSeed} from '@foundation/core';
import {parseChatRoutineEdit,parseChatRoutineStop,distinctRoutineStopChoices,makeReviewedRoutineStop,editableRoutineSource,type ReviewedRoutineStop,matchingRoutineSources,parseLiveRoutineSources,sameRoutineSources,type ChatRoutineRequest,type ChatRoutineSeed,type ReviewedRoutineSource,type EditableTask} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import PromiseRecapPanel from './PromiseRecapPanel';
import PromiseProgressPanel from './PromiseProgressPanel';
import {promiseChatIntent} from '@foundation/core';
import XNameEncounterPanel from './XNameEncounterPanel';
import {xNameIntent,breakGameIntent,startBreakGame,breakRound,breakGameAnswer,answerBreakGame,nextBreakGame,hasNextBreakRound,type BreakGame,type BreakGameKind} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import XPortrait from './XPortrait';
import HomeQuestGlyph from './HomeQuestGlyph';
import BlueHourSkyline from './BlueHourSkyline';
import ChatQuickTools,{type ChatToolGroup} from './ChatQuickTools';
import XListeningScreen from './XListeningScreen';
import {listeningRequest,listeningInlineDraft,LISTENING_MAX_TEXT} from '@foundation/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import AsyncStorage from '../lib/accountStorage';
import {supabase} from '../lib/supabase';
import * as Crypto from 'expo-crypto';
import ChatSyllabusReview from './ChatSyllabusReview';
import {useChatSyllabusReview} from '../lib/useChatSyllabusReview';
import {captureSyllabus,chapterConfidenceLabels,chapterStudyMethodLabels,syllabusStatusQuery,syllabusTargets,chapterStudySummary,type ChapterImport,type ChapterImportOutcome} from '@foundation/core';
import ChatTaskBatchReview, { type ChatTaskReviewRow } from './ChatTaskBatchReview';
import TaskListFilePicker,{taskListFilePickerAvailable} from './TaskListFilePicker';
import type {TaskFileDraft} from '@foundation/core';
import TaskPlanAdvicePanel from './TaskPlanAdvicePanel';
import {useTaskPlanAdvice,type LaterAdvicePrivateReader} from '../lib/useTaskPlanAdvice';
import DailyReviewPanel from './DailyReviewPanel';
import WeeklyOverviewPanel from './WeeklyOverviewPanel';
import ChatProjectArchivePanel from './ChatProjectArchivePanel';
import {parseChatArchive,chatArchiveMatches,verifyChatArchiveSeed,type ChatArchiveRequest,type ChatArchiveSeed} from '@foundation/core';
import ProjectBriefPanel from './ProjectBriefPanel';
import ProjectDeadlineFocusPanel from './ProjectDeadlineFocusPanel';
import {readProjectAgendaLinks} from '../lib/projectTaskLinkReads';
import type {ReadBriefAgendaStatus,OpenBriefAgendaRecord} from './ProjectBriefAgendaStatus';
import ProjectHorizonPanel from './ProjectHorizonPanel';
import ChatExamDeadlineChoices from './ChatExamDeadlineChoices';
import {dueRecallQueue,makeDueRecallSeed,makeRecallWeekSeed,isRecallWeekSeed,isMissedRecallSeed,missedRecallQueue,makeMissedRecallSeed,verifyRecallNavigationSeed,type RecallNavigationSeed} from '@foundation/core';
import {parseChatRevisionBatch,chatRevisionBatchMatches,verifyChatRevisionBatchSeed,type ChatRevisionBatchRequest,type ChatRevisionBatchSeed} from '@foundation/core';
import {parseChatLearningRoadmap,chatLearningRoadmapMatches,verifyChatLearningRoadmapSeed,type ChatLearningRoadmapRequest,type ChatLearningRoadmapSeed} from '@foundation/core';
import {parseChatProjectTaskLink,chatProjectTaskLinkCards,makeChatProjectTaskLinkSeed,verifyChatProjectTaskLinkSeed,type ChatProjectTaskLinkRequest} from '@foundation/core';
import {parseChatCardFile,verifyChatCardFileSeed,type ChatCardFileRequest,parseChatCardDeadline,chatCardDeadlineMatches,parseChatCardCheckIn,chatCardCheckInMatches,type ChatCardCheckInRequest,verifyChatCardReviewSeed,parseChatCardNextStep,parseChatCardProgress,parseChatReportedStudy,isPrivateReportedStudyText,verifyChatCardProgressSeed,hasSameProgressNote,type ChatCardProgressRequest,type ChatCardNextStepRequest,type ChatCardDeadlineRequest,type ChatCardReviewSeed} from '@foundation/core';
import {projectBrief,projectBriefIntent,namedDeadlineBriefIntent,namedDeadlineReply,projectDeadlineFocusIntent,projectDeadlineFocusRows,deadlineFocusReply,projectDeadlineReviewIntent,datedProjectBriefIntent,projectHorizonIntent,projectHorizon,validProjectDate,type ProjectBriefRequest,type ProjectHorizonEntry} from '@foundation/core';
import {weeklyOverview,weeklyOverviewIntent,weeklyWorkloadIntent,weeklyOverlapIntent,datedOverviewIntent,parseOpenTimeChat,parseWholeDayPlanningChat,parseChatMixedAgendaWindows,type PlanningDayOffset,type ProtectedTime} from '@foundation/core';
import ChatTaskStatusReview,{ChatTaskStatusBatchReview,type TaskStatusBatchEntry} from './ChatTaskStatusReview';
import ChatSavedTaskLookup from './ChatSavedTaskLookup';
import {savedTaskLookupIntent,parseSavedTaskLookup,type SavedTaskQuery,type SavedTaskRow,weeklyOverviewContainsDate,laterAgendaOffset} from '@foundation/core';
import {parseChatTaskStatus,parseChatTaskStatusBatch,parseDatedChatTaskStatus,chatTaskStatusMatches,type ChatTaskStatusRequest} from '@foundation/core';
import {taskReferenceFollowup,makeTaskReference,taskReferenceCurrent,sameTaskReferenceRow,referencedTodayTask,matchesReferencedMove,referenceStatusCheckRequest,parseOfflineStatusReceipt,type OfflineStatusRequest,type TaskReference,type TaskReferenceScope} from '@foundation/core';
import {captureProtectedTime,parseChatPrivateReminder,privateReminderHistoryDraft,isPrivateReminderText,type ChatPrivateReminderIntent,parseChatDailyCare,isPrivateCareText,privateCareHistoryDraft,type ChatDailyCareIntent,parseChatProtectedEdit,matchingProtectedEditWindows,type ChatProtectedEditSeed,type EarlyDepartureSeed,type ReportedDeparturePlace,learningChatIntent,learningForChat,nextLearningTaskDraft,learningKindLabels,learningTargetLabel,type ChatProtectedTimeDraft} from '@foundation/core';
import {dailyCarryoverTasks,sameDailyCarryoverTask,matchesDailyCarryoverSource,parseOneOffEditReview,dailyReviewIntent,previousDayRecoveryIntent,recentRecoveryIntent,pastHistoryIntent,progressPeriodIntent,progressWindows,historyChoiceCurrent,historyChoiceRead,gentleReturnIntent,returnChoiceRead,HISTORY_CHOICE_MS,type HistoryChoice,type HistoryChoiceKind,type ProgressWindow,type ProgressRange,historyDays,type DailyReviewStage} from '@foundation/core';
import { parseDatedChatTaskList, parseDatedChatTask, validateChatTaskBatch,taskBatchCalendarCurrent,parseTimedChatCreation,naturalPracticeRoutine,isTaskReminderRequest,plainTaskReminderTitle,taskReminderClockFollowup,ambiguousTaskClockChoice,taskClockChoiceReply,type TaskClockChoice,routineDaysLabel,type ChatTaskCreationDraft,type ReviewedTaskCreation,type ChatTaskBatch,type TaskBatchCalendar } from '@foundation/core';
import { AppState, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {isAppForeground,readPhoneAlertAvailability} from '../lib/notifications';
import {makeRestFollowUp,restFollowUpState,remainingReservedRest,isQuietHours,type RestFollowUp} from '@foundation/core';
import { parseCheckInFollowUp, type CheckInValues,type NamedStudyBlock, conversationIntent, type TodayConversationIntent, chatActionReply,type ChatActionReaction, todayChatReply, freeWindowAnswer, resolveChatMoveDestination,parseChatMoveLookup,type ChatMoveSeed, countMissedStudy, detectChatSupport, type CatchUpAvailability, type CatchUpMove, type StudyHorizon, captureWorkload, captureRelativeExam, captureProjectDraft, captureCardBatch, newCardBatchConflict, reviewedExamMatches, reviewedProjectMatches, chooseFreeTimeActivity,makeStudyFocusSeed,verifyStudyFocusSeed,type StudyFocusSeed,type FreeTimeStudyChoice,type FreeTimeLearningChoice, formatProjectDate, missingExamDateTarget, interpretPlannerMessage, nextStudyForChat, studySessionClock, type StudySlotWindow,type StudySlotDayWindow,resolveChatStudyWindows,resolveChatNamedStudyWindow,profileDayKey, selectMemory, parseMemoryTopicIntent, selectTopicMemory, memoryNoteStatus, sameMemoryNote, studyCreditRead, studyCreditRecap, studyCreditReply, validateProject, type CheckInStage, type MemoryCaptureReview, isPrivateMemoryText, privateMemoryHistoryDraft, type MemoryEntry, type HomeTaskItem, type ProjectCard, type ReviewedCardInput, type ReviewedCardResult } from '@foundation/core';
import WorkloadReview, { type WorkloadRow } from './WorkloadReview';
import DayCheckIn from './DayCheckIn';
import {checkInAdviceMatches,makeDirectGapAdvice,makeDirectTaskAdvice,type CheckInAdviceSeed} from '@foundation/core';
import EarlyDepartureReview from './EarlyDepartureReview';
import StudyCatchUpReview from './StudyCatchUpReview';
import { theme } from '../theme/theme';
import { askLocalPlannerAI,askLocalStudyAI,localStudyRequest,askLocalConversationAI,localConversationRequest,isLocalConversationCommand,type LocalStudyQuiz, localAIConfig, canDraftToday, type LocalAIConfig } from '../lib/localPlannerAI';
import {useDeviceChatHistory,type DeviceChatHistoryAction} from '../lib/useDeviceChatHistory';
import {useChatVoiceHistory} from '../lib/useChatVoiceHistory';
const defaultAIConfig=localAIConfig(process.env.EXPO_PUBLIC_OLLAMA_URL,process.env.EXPO_PUBLIC_OLLAMA_MODEL);

type Message = { from: 'you' | 'x'; text: string; recall?: MemoryEntry[]; topicRecall?: boolean; learningDay?:{owner:string;day:string;zone:string;targetDay:string} };
type TaskDraft = {title:string;duration:string;day:string;calendar:TaskBatchCalendar};
const noRecentSuggestions: ReadonlySet<string> = new Set();
export type DeviceChatPrivacyStatus={owner:string;mode:'loading'|'off'|'on'|'damaged'|'stale';saving:boolean;messages:number|null;hasDraft:boolean|null};
type ChatProps = {
  linkedRecordOpen?:boolean;onOpenLinkedRecord?:(card:ProjectCard,row:import('@foundation/core').ProjectTaskRead,guard:()=>boolean)=>Promise<boolean>;onOpenSavedRecord?:(row:SavedTaskRow,guard:()=>boolean)=>Promise<boolean>;
  privacyHistoryView?:boolean;onPrivacyBack?:()=>void;onHistoryPrivacyStatus?:(status:DeviceChatPrivacyStatus)=>void;
  active?: boolean;
  restCheckInAllowed?:boolean;
  restQuietHours?:{start:string;end:string};
  onRefreshRestPlan?:()=>Promise<void>;
  dailyReviewRequest?:{owner:string;day:string;zone:string;id:string;mode:'morning'|'history'}|null;
  onDailyReviewRequestHandled?:()=>void;
  localAI?:LocalAIConfig|null;
  ownerId: string;
  voice?:{trust:number;intensity:number};
  onTaskCreationDraft?:(draft:ChatTaskCreationDraft,onSaved:(request:ReviewedTaskCreation)=>void)=>void;
  onCreateBatch: (batch:ChatTaskBatch)=>Promise<'saved'|'stale'|'unconfirmed'>;
  onToggleTask: (task:HomeTaskItem)=>Promise<void>;
  tasks: HomeTaskItem[];
  restPreference:number;protectedBlocks?:NamedStudyBlock[];privateReminders?:NamedStudyBlock[];protectedReady?:boolean;protectedTimes?:ProtectedTime[];prayerSummary?:string;
  upcomingTasks: HomeTaskItem[];
  routines?:EditableTask[];
  onRoutineCalendar?:(seed:RoutineCalendarSeed)=>boolean;
  onPreviewRoutineEdit?:(seed:ChatRoutineSeed,onSaved:(saved:ReviewedTaskCreation)=>void)=>boolean;
  onPreviewRoutineStop?:(review:ReviewedRoutineStop,onStopped:()=>void)=>boolean;
  onPreviewReviewedMove: (seed:ChatMoveSeed,onResult:(notice:string)=>void) => void;
  projects: ProjectCard[];
  historyProjects?:ProjectCard[];
  onVerifyCards?:(expected:ProjectCard[])=>Promise<boolean>;
  memories: MemoryEntry[];
  onMemory: (note?:MemoryEntry) => void;
  onVerifyMemory: (snapshot:string)=>Promise<boolean>;
  onManageMemory?:(seed:MemoryManagementSeed,reply:()=>void)=>void;
  onDraftMemory: (draft:MemoryCaptureReview) => void;
  memoryReady: boolean;
  projectsReady: boolean; projectsSaving?:boolean;
  agendaLoading: boolean;weekCalendarReady?:boolean;laterAdviceRevision?:number;onLaterAdvicePrivate?:LaterAdvicePrivateReader;offlineAgenda?:boolean;onOfflineDrafts?:()=>void;onParkDraft?:(batch:ChatTaskBatch)=>Promise<boolean>;onPromises?:(draft?:string)=>void;
  today: string;
  timeZone: string;
  now: Date;
  busy: boolean;
  taskError: string | null;
  onHome: () => void;
  onAgenda: () => void;
  onTaskSpotlight?:(seed:TaskSpotlightSeed)=>boolean;
  onQuietPause?:(minutes?:QuietPauseMinutes)=>boolean;
  onRecovery?:(day?:string,recent?:boolean,focus?:import('@foundation/core').HistoricalTaskFocus)=>void;
  onOpenCheckInAdvice?:(seed:CheckInAdviceSeed,guard:()=>boolean)=>Promise<boolean>;
  onNamedFocus?:(seed:NamedFocusSeed)=>void;onFocusStudy?:(seed:StudyFocusSeed)=>void;onVerifyStudyOffer?:()=>Promise<boolean>;onVerifyDirectGap?:(seed:CheckInAdviceSeed,guard:()=>boolean)=>Promise<boolean>;
  onStudySlots?:(window?:StudySlotWindow,windows?:StudySlotDayWindow[],delay?:boolean,revision?:NamedRevisionSeed)=>void;
  onDayWindow?:(start:string,end:string)=>void;
  onFolderReview?:()=>void;
  onProgress?:(window?:ProgressRange)=>void;
  onPrayerHistory?:(window:ProgressWindow,anchor?:string)=>void;
  prayerTodayReady?:boolean;onPrayerTracker?:(row:SavedPrayerHistoryRow|null,settings:boolean)=>boolean;
  onFocusEarn?:()=>void;
  reminderReadSource?:ChatTaskReminderSource;
  studyReminderReadSource?:StudyReminderReadSource;
  onReadNagReceipts?:(scope:NagReceiptScope,guard:()=>boolean)=>Promise<NagReceiptReview|null>;
  onSaveStudyReminder?:(scope:{owner:string;day:string;zone:string;request:StudyReminderRequest;choice:StudyReminderChoice},change:{enabled:boolean;time:string},guard:()=>boolean)=>Promise<{patch:StudyReminderClockPatch}|{error:string}>;
  onTaskReminderSettings?:()=>boolean;
  rewardRules?:ProgressionRules|null;
  onCoinHistory?:()=>boolean;
  onTrustHistory?:()=>boolean;
  onAgendaBatch?:(offset:number,windows?:StudySlotDayWindow[],mixed?:boolean)=>void;
  onAvailability?:(offset:PlanningDayOffset,window?:{start:string;end:string},weeklyConflicts?:boolean)=>void;
  onLaterAgenda?:(date?:string,includeCards?:boolean)=>void;
  onWeeklyTimeline?:(date?:string)=>void;
  onPrivateReminder?:(intent:ChatPrivateReminderIntent,onSaved:()=>void)=>boolean;
  onCareReview?:(intent:ChatDailyCareIntent,onSaved:()=>void)=>boolean;
  onWrittenMemory?:(intent:Exclude<ChatAchievementMemoryIntent,{kind:'clarify'}>,onSaved:(mode:AchievementNoteReview['mode'])=>void)=>boolean;
  onEarlyDeparture?:(seed:EarlyDepartureSeed,guard:()=>boolean)=>Promise<boolean>;
  protectedReadReady?:boolean;onVerifyProtectedRead?:(rows:ProtectedReadSource[])=>Promise<boolean>;
  onProtectedDate?:(seed:ProtectedDateSeed,reply:(choice:ProtectedDateChoice)=>void)=>void;
  onProtectedEdit?:(seed:ChatProtectedEditSeed,reply:(title:string)=>void)=>void;
  onProtectedDraft?:(draft:ChatProtectedTimeDraft)=>void;
  onProtectedBatch?:(drafts:ChatProtectedTimeDraft[])=>void;
  onCaptureSyllabus?: (batch:ChapterImport)=>Promise<ChapterImportOutcome|'unconfirmed'>;
  onCaptureCards: (items: ReviewedCardInput[],guard?:()=>boolean,strictNewBatch?:boolean) => Promise<ReviewedCardResult | null>;
  onCaptureChapterUpdate?:(review:ChapterUpdateReview,choice:ChapterUpdateChoice,guard:()=>boolean)=>Promise<{saved:true}|{error:string}>;
  onCaptureLearningDate?:(review:LearningDateReview,choice:LearningDateChoice,guard:()=>boolean)=>Promise<{targetDate:string|null}|{error:string}>;
  onCaptureLearningStatus?:(review:LearningStatusReview,choice:LearningStatusChoice,guard:()=>boolean)=>Promise<{complete:boolean}|{error:string}>;
  onCaptureStudyStatus?:(review:StudyStatusReview,choice:StudyStatusChoice,guard:()=>boolean)=>Promise<{complete:boolean;minutes:number}|{error:string}>;
  onCaptureProgressBatch?:(review:ProgressBatchReview,guard:()=>boolean)=>Promise<{count:number}|{error:string}>;
  onCaptureReference?:(review:CardReferenceCaptureReview,guard:()=>boolean)=>Promise<{ok:boolean;error?:string}>;
  onCards: (cardId?:string,returnToCheckin?:boolean,overview?:boolean,learningPath?:boolean,learningStepId?:string,learningStepOrigin?:'target-review') => void;
  onCardDeadline?:(seed:ChatCardReviewSeed)=>void;
  onCardArchive?:(seed:ChatArchiveSeed,reply:(seed:ChatArchiveSeed)=>void)=>boolean;
  onLearningRoadmap?:(seed:ChatLearningRoadmapSeed)=>void;
  onRevisionBatch?:(seed:ChatRevisionBatchSeed)=>void;
  onDueRecall?:(seed:RecallNavigationSeed)=>void;
  onNamedRecall?:(seed:NamedRecallSeed)=>void;
  onSaveCatchUp: (availability: CatchUpAvailability[], moves: CatchUpMove[], horizon: StudyHorizon) => Promise<'saved'|'changed'|'protected'|'error'>;
};

export default function XChatScreen({ active=true,linkedRecordOpen=false,onOpenLinkedRecord,onOpenSavedRecord,privacyHistoryView=false,onPrivacyBack,onHistoryPrivacyStatus,restCheckInAllowed=false,restQuietHours,onRefreshRestPlan,dailyReviewRequest,onDailyReviewRequestHandled, localAI=defaultAIConfig, ownerId,voice, onTaskCreationDraft,onCreateBatch, onToggleTask, tasks, restPreference,protectedBlocks=[],privateReminders=[],protectedReady=true,protectedTimes=[],protectedReadReady=false,onVerifyProtectedRead,prayerSummary, upcomingTasks, routines=[],onRoutineCalendar,onPreviewRoutineEdit,onPreviewRoutineStop,onPreviewReviewedMove, memories, onMemory, onVerifyMemory, onDraftMemory, onManageMemory, memoryReady, projects, historyProjects,onVerifyCards, projectsReady, projectsSaving=false, agendaLoading,weekCalendarReady=false,laterAdviceRevision,onLaterAdvicePrivate,offlineAgenda=false,onOfflineDrafts,onParkDraft,onPromises, today, timeZone, now, busy, taskError, onHome, onAgenda, onTaskSpotlight, onQuietPause, onRecovery, onOpenCheckInAdvice, onNamedFocus, onFocusStudy, onVerifyStudyOffer,onVerifyDirectGap, onStudySlots, onDayWindow, onFolderReview, onProgress,onPrayerHistory,prayerTodayReady=false,onPrayerTracker, onFocusEarn,reminderReadSource,studyReminderReadSource,onSaveStudyReminder,onReadNagReceipts,onTaskReminderSettings,rewardRules,onCoinHistory,onTrustHistory, onAgendaBatch,onAvailability,onLaterAgenda, onWeeklyTimeline,onProtectedDraft,onProtectedBatch,onProtectedEdit,onProtectedDate,onEarlyDeparture,onPrivateReminder,onCareReview,onWrittenMemory, onCaptureCards, onCaptureStudyStatus, onCaptureLearningStatus, onCaptureLearningDate, onCaptureChapterUpdate, onCaptureProgressBatch,onCaptureReference, onCaptureSyllabus, onCards, onCardDeadline, onCardArchive, onLearningRoadmap, onRevisionBatch, onDueRecall, onNamedRecall, onSaveCatchUp }: ChatProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const restAllowedNow=()=>restCheckInAllowed&&!isQuietHours(new Date(),restQuietHours,timeZone);
  const timedDraftReady=()=>!!onTaskCreationDraft&&batchReady&&syllabus.loaded&&!offlineAgenda&&!agendaLoading&&!busy&&!taskError;
  const aiConfig=localAI;const aiIdentity=JSON.stringify([ownerId,aiConfig?.origin??null,aiConfig?.model??null]);
  const latestAIIdentity=useRef(aiIdentity);latestAIIdentity.current=aiIdentity;
  const [guideOwner,setGuideOwner]=useState<string|null>(null);
  const guideOpen=active&&guideOwner===ownerId;
  const modeGuideButton=useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(()=>{setGuideOwner(null);},[ownerId,active]);
  const closeModeGuide=useCallback(()=>{
    setGuideOwner(null);
    if(Platform.OS==='web')requestAnimationFrame(()=>{(modeGuideButton.current as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});
  },[]);
  useEffect(()=>{
    if(!guideOpen)return;
    if(Platform.OS==='web'){
      const close=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();closeModeGuide();}};
      document.addEventListener('keydown',close,true);
      return()=>document.removeEventListener('keydown',close,true);
    }
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{closeModeGuide();return true;});
    return()=>subscription.remove();
  },[guideOpen,closeModeGuide]);
  const [nameMoment,setNameMoment]=useState(false);
  const [promiseRecap,setPromiseRecap]=useState<false|{title?:string}>(false);
  const promiseReviewLive=useRef(promiseRecap);promiseReviewLive.current=promiseRecap;
  const [breakMenu,setBreakMenu]=useState(false),[breakGame,setBreakGame]=useState<BreakGame|null>(null);
  const breakRef=useRef<BreakGame|null>(null),breakStarts=useRef({riddles:0,truths:0});
  useEffect(()=>{breakStarts.current={riddles:0,truths:0};},[ownerId]);
  const keepBreak=(next:BreakGame|null)=>{breakRef.current=next;setBreakGame(next)};
  useEffect(()=>{keepBreak(null);setBreakMenu(false);},[ownerId,active]);
  const [messages, setMessages] = useState<Message[]>([]);
  // Only the last authored reply in this live conversation can supply a
  // short social follow-up. Never restore conversational context from archive,
  // use it as memory, or promote a casual answer into a planner confirmation.
  const socialSeed=useRef<SocialSeed|null>(null);
  useEffect(()=>{socialSeed.current=null;return()=>{socialSeed.current=null;};},[ownerId,today,timeZone,active]);
  useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state!=='active')socialSeed.current=null;});return()=>sub.remove();},[]);
  const [input, setInput] = useState('');
  const [listeningScope,setListeningScope]=useState<{owner:string;day:string;zone:string;initialDraft:string}|null>(null);
  const listeningActive=!!listeningScope&&active&&listeningScope.owner===ownerId&&listeningScope.day===today&&listeningScope.zone===timeZone&&profileDayKey(new Date(),timeZone)===today;
  useEffect(()=>{if(listeningScope&&!listeningActive)setListeningScope(null);},[listeningScope,listeningActive]);

  const history=useDeviceChatHistory(ownerId,messages,(isLocalConversationCommand(input)||isPrivateTaskReminderQuestion(input)||chatStudyReminderRead(input,today)||chatStudyReminderEdit(input,today)||chatNagReceiptIntent(input)||chatTrustHistoryIntent(input)||chatTrustHistoryIntent(localStudyRequest(input)?.topic??'')||parseChatLearningDate(localStudyRequest(input)?.topic??'',today)||parseChatProjectTaskLink(localStudyRequest(input)?.topic??'',today)||isPrivateAchievementMemoryText(input)||isPrivateCardReferenceText(input)||isPrivateReportedStudyText(input)||isPrivateCardCompletionText(input)||isPrivateNamedFocusText(input)||parseChatChapterPlan(input)||parseMemoryTopicIntent(input)||listeningInlineDraft(input)!==null)?'':privateMemoryHistoryDraft(privateCareHistoryDraft(privateReminderHistoryDraft(input))),saved=>setInput(current=>current||saved));
  const [historyOpen,setHistoryOpen]=useState(false),[historyBrowse,setHistoryBrowse]=useState(false),[historyConfirm,setHistoryConfirm]=useState<{action:Exclude<DeviceChatHistoryAction,'enable'|'remove-selected'>;epoch:number;summary:typeof history.summary}|null>(null),[historyCount,setHistoryCount]=useState(20);
  const [historyReviewNotice,setHistoryReviewNotice]=useState('');
  // Only verified, owner-scoped metadata leaves the already-mounted history
  // controller. No additional storage reader, transcript or draft contents.
  useEffect(()=>{onHistoryPrivacyStatus?.({owner:ownerId,mode:history.mode,saving:history.saving,messages:history.summary?.messages??null,hasDraft:history.summary?.hasDraft??null});},[ownerId,history.mode,history.saving,history.summary?.messages,history.summary?.hasDraft,onHistoryPrivacyStatus]);
  useEffect(()=>{if(privacyHistoryView){setHistoryOpen(false);setHistoryBrowse(false);setHistoryConfirm(null);setHistoryReviewNotice('');}return()=>{if(privacyHistoryView){setHistoryBrowse(false);setHistoryConfirm(null);setHistoryReviewNotice('');}};},[privacyHistoryView]);
  useEffect(()=>{if(!privacyHistoryView||Platform.OS==='web'||!onPrivacyBack)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!history.saving)onPrivacyBack();return true;});return()=>sub.remove();},[privacyHistoryView,history.saving,onPrivacyBack]);
  const activeHistoryConfirm=historyConfirm&&historyConfirm.epoch===history.reviewEpoch&&
    (historyConfirm.action==='remove-damaged'?history.mode==='damaged':history.mode==='on')?historyConfirm:null;
  useEffect(()=>{if(historyConfirm&&!activeHistoryConfirm&&!history.saving){setHistoryConfirm(null);setHistoryReviewNotice('The saved copy changed. Start a new removal review.');}},[historyConfirm,activeHistoryConfirm,history.saving]);
  useEffect(()=>{if(history.mode!=='on')setHistoryBrowse(false);},[history.mode]);
  const startHistoryReview=(action:Exclude<DeviceChatHistoryAction,'enable'|'remove-selected'>)=>{
    if(history.saving)return;setHistoryReviewNotice('');setHistoryConfirm({action,epoch:history.reviewEpoch,summary:history.summary});
  };
  const historyTone=history.mode==='on'?semantic.done:history.mode==='off'?semantic.plan:history.mode==='loading'?semantic.muted:semantic.pending;
  const priorHistory=history.past.slice(-historyCount);
  const hasConversation=messages.length>0||history.past.length>0;
  const changeHistory=async(action:Exclude<DeviceChatHistoryAction,'remove-selected'>)=>{
    if(action!=='enable'&&(!activeHistoryConfirm||activeHistoryConfirm.action!==action))return;
    if(await history.change(action,activeHistoryConfirm?.epoch)){setHistoryConfirm(null);setHistoryReviewNotice('');setHistoryCount(20);}
  };
  const [aiOffer,setAIOffer]=useState<string|null>(null);
  const [localConversation,setLocalConversation]=useState<{message:string;reply:string}|null>(null);
  const [localQuiz,setLocalQuiz]=useState<LocalStudyQuiz|null>(null),[quizChoice,setQuizChoice]=useState<number|null>(null),[quizChecked,setQuizChecked]=useState(false);
  const [aiPending,setAIPending]=useState(false);
  const aiRequest=useRef<AbortController|null>(null);
  const [catchUpOpen, setCatchUpOpen] = useState<false|'all'|'single'>(false);
  const [moveChoices,setMoveChoices] = useState<ChatMoveSeed[]>([]);
  const moveSerial=useRef(0),moveIdentity=JSON.stringify([ownerId,today,timeZone,active]),moveIdentityRef=useRef(moveIdentity);
  moveIdentityRef.current=moveIdentity;
  useEffect(()=>{++moveSerial.current;setMoveChoices([]);return()=>{++moveSerial.current;};},[moveIdentity]);
  const [routineReview,setRoutineReview]=useState<{request:ChatRoutineRequest;sources:ReviewedRoutineSource[];selected:string|null}|null>(null);
  const [routineOpening,setRoutineOpening]=useState(false),routineSerial=useRef(0),routineLock=useRef(false);
  const routineContext=useRef({routines,ready:false,owner:ownerId,day:today,zone:timeZone});routineContext.current={routines,ready:active&&!offlineAgenda&&!agendaLoading&&!busy&&!taskError,owner:ownerId,day:today,zone:timeZone};
  const closeRoutineReview=()=>{++routineSerial.current;routineLock.current=false;setRoutineReview(null);setRoutineOpening(false);};
  useEffect(()=>{closeRoutineReview();return()=>{++routineSerial.current;routineLock.current=false;};},[moveIdentity]);
  const checkInSerial=useRef(0);
  const [checkIn, setCheckIn] = useState<{stage: CheckInStage; place?:ReportedDeparturePlace; at: number;instance:number;values:CheckInValues;previewNonce:number;released?:boolean} | null>(null);
  const [recentCheckInSuggestions, setRecentCheckInSuggestions] = useState<{ day: string; ids: ReadonlySet<string> }>(
    () => ({ day: today, ids: new Set() }),
  );
  const [checkInAdvice,setCheckInAdvice]=useState<CheckInAdviceSeed|null>(null),[checkInAdviceOpening,setCheckInAdviceOpening]=useState(false);
  const adviceRef=useRef<CheckInAdviceSeed|null>(null),adviceLock=useRef(false);
  const keepCheckInAdvice=(value:CheckInAdviceSeed|null)=>{adviceRef.current=value;setCheckInAdvice(value);};
  useEffect(()=>{keepCheckInAdvice(null);adviceLock.current=false;setCheckInAdviceOpening(false);return()=>{adviceRef.current=null;adviceLock.current=false;};},[moveIdentity]);
  const openCheckInAdvice=async(seed:CheckInAdviceSeed)=>{
    if(!onOpenCheckInAdvice||adviceRef.current!==seed||adviceLock.current)return;
    if(learningDraftLive.current.input.trim()){say('Send or clear your unsent message before opening that saved entry.');return;}
    const serial=moveSerial.current;
    const guard=()=>{const live=studyOfferLive.current;return adviceRef.current===seed&&serial===moveSerial.current&&live.active&&live.ready&&!learningDraftLive.current.input.trim()&&checkInAdviceMatches(seed,live.ownerId,live.today,live.timeZone,new Date(),live.tasks,live.projects,live.protectedBlocks);};
    adviceLock.current=true;setCheckInAdviceOpening(true);
    let opened=false;try{if(guard()){if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}opened=await onOpenCheckInAdvice(seed,guard);}}catch{}
    finally{if(serial===moveSerial.current){adviceLock.current=false;setCheckInAdviceOpening(false);}}
    if(adviceRef.current!==seed||serial!==moveSerial.current)return;
    keepCheckInAdvice(null);
    if(!opened)say('That estimate, saved entry or calendar changed. Ask me again before choosing work. Nothing changed.');
  };
  const [freeUntil, setFreeUntil] = useState<number | null>(null);
  type StudyOffer=({kind:'study';seed:StudyFocusSeed;choice:FreeTimeStudyChoice}|{kind:'learning';choice:FreeTimeLearningChoice})&{gap:CheckInAdviceSeed};
  const [studyOffer,setStudyOffer]=useState<StudyOffer|null>(null);
  const studyOfferRef=useRef<StudyOffer|null>(null),studyOfferLock=useRef(false);
  const [studyOfferOpening,setStudyOfferOpening]=useState(false);
  const keepStudyOffer=(offer:StudyOffer|null)=>{studyOfferRef.current=offer;setStudyOffer(offer);};
  const studyOfferLive=useRef({ownerId,today,timeZone,active,projects,tasks,protectedBlocks,ready:false});
  studyOfferLive.current={ownerId,today,timeZone,active,projects,tasks,protectedBlocks,ready:projectsReady&&!projectsSaving&&protectedReady&&!offlineAgenda&&!agendaLoading&&!busy&&!taskError};
  useEffect(()=>{keepStudyOffer(null);studyOfferLock.current=false;setStudyOfferOpening(false);return()=>{studyOfferRef.current=null;studyOfferLock.current=false;};},[moveIdentity]);
  const offerIsCurrent=(offer:StudyOffer)=>{
    const live=studyOfferLive.current,current=new Date();
    return live.ready&&live.active&&checkInAdviceMatches(offer.gap,live.ownerId,live.today,live.timeZone,current,live.tasks,live.projects,live.protectedBlocks)&&(offer.kind==='learning'||!!verifyStudyFocusSeed(offer.seed,live.ownerId,live.today,live.timeZone,live.projects));
  };
  const openOfferedStudy=async(offer:StudyOffer)=>{
    if(studyOfferRef.current!==offer||!onVerifyDirectGap||studyOfferLock.current||offer.kind==='study'&&!onFocusStudy)return;
    if(learningDraftLive.current.input.trim()){say('Send or clear your unsent message before opening that saved entry.');return;}
    const serial=moveSerial.current,guard=()=>studyOfferRef.current===offer&&serial===moveSerial.current&&!learningDraftLive.current.input.trim()&&offerIsCurrent(offer);
    studyOfferLock.current=true;setStudyOfferOpening(true);
    let ok=false;try{ok=guard()&&await onVerifyDirectGap(offer.gap,guard)&&guard();}catch{}
    finally{if(serial===moveSerial.current){studyOfferLock.current=false;setStudyOfferOpening(false);}}
    if(studyOfferRef.current!==offer||serial!==moveSerial.current)return;
    keepStudyOffer(null);setRestOfferUntil(null);setRestOfferEnds(null);
    if(!ok||!offerIsCurrent(offer)){say('That gap or '+(offer.kind==='learning'?'learning step':'study block')+' changed. Ask me again before starting. Nothing changed.');return;}
    if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
    if(offer.kind==='learning')onCards(offer.choice.cardId,true,false,true,offer.choice.step.id);
    else onFocusStudy?.(offer.seed);
  };

  const [restOfferUntil,setRestOfferUntil] = useState<number|null>(null);
  const [restOfferEnds,setRestOfferEnds]=useState<number|null>(null);
  const [restFollowUp,setRestFollowUp]=useState<RestFollowUp|null>(null);
  const [restFollowUpReady,setRestFollowUpReady]=useState<RestFollowUp|null>(null);
  const restFollowRef=useRef<RestFollowUp|null>(null);
  const [restSuggestionPending,setRestSuggestionPending]=useState<RestFollowUp|null>(null);
  const refreshRestRef=useRef(false),restGeneration=useRef(0);
  const cancelRestFollow=()=>{++restGeneration.current;restFollowRef.current=null;setRestFollowUp(null);setRestFollowUpReady(null);setRestSuggestionPending(null)};
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const batchKey='@lifequest/chat-task-review/v1/'+ownerId;
  const chooseVoice=useChatVoiceHistory(ownerId);
  const [statusReview,setStatusReview]=useState<{request:ChatTaskStatusRequest;day:string;choices:HomeTaskItem[];selected:string|null;reference?:TaskReference;referenceCheck?:OfflineStatusRequest;batch?:{owner:string;zone:string;entries:TaskStatusBatchEntry[];confirmed:{index:number;id:string}[];index:number|null;page:number}}|null>(null);
  const [statusCheck,setStatusCheck]=useState<{id:string;taskId:string;title:string;desired:'done'|'pending';day:string;zone:string;owner:string;batchIndex?:number}|null>(null);
  useEffect(()=>{setStatusReview(previous=>previous?.batch&&(previous.batch.owner!==ownerId||previous.day!==today||previous.batch.zone!==timeZone||!active)?null:previous);},[ownerId,today,timeZone,active]);
  const statusContext=useRef({ownerId,today,timeZone,active,tasks,ready:false});statusContext.current={ownerId,today,timeZone,active,tasks,ready:!offlineAgenda&&!agendaLoading&&!busy&&!taskError};
  const [dailyReview,setDailyReview]=useState<{mode:DailyReviewStage|'history';day:string;waitingForCalendar?:boolean}|null>(null);
  const carryoverScope=useRef({dailyReview,ownerId,today,timeZone,active,tasks,ready:false});
  carryoverScope.current={dailyReview,ownerId,today,timeZone,active,tasks,ready:!offlineAgenda&&!agendaLoading&&!busy&&!taskError};
  const openCheckinDay=(mode:DailyReviewStage):boolean=>{
    const live=carryoverScope.current;
    if(!live.active||!live.ready||!projectsReady||live.dailyReview!==dailyReview||live.dailyReview?.mode!==mode||live.dailyReview.day!==live.today||live.ownerId!==ownerId||live.today!==today||live.timeZone!==timeZone||profileDayKey(new Date(),live.timeZone)!==live.today)return false;
    if(mode==='morning'){
      const previous=historyDays(live.today)[0];if(!previous||!onRecovery)return false;
      onRecovery(previous);return true;
    }
    const next=datedOverviewIntent('Show my schedule tomorrow',live.today);
    if(next?.kind!=='day'||!onWeeklyTimeline||!weeklyOverviewContainsDate(live.today,next.day))return false;
    onWeeklyTimeline(next.day);return true;
  };
  const reviewCarryover=async(task:HomeTaskItem):Promise<boolean>=>{
    const start=carryoverScope.current,client=supabase,serial=++moveSerial.current;
    const current=()=>{const live=carryoverScope.current;return serial===moveSerial.current&&live.active&&live.ready&&live.dailyReview===start.dailyReview&&live.dailyReview?.mode==='evening'&&live.dailyReview.day===start.today&&live.ownerId===start.ownerId&&live.today===start.today&&live.timeZone===start.timeZone&&profileDayKey(new Date(),live.timeZone)===live.today&&dailyCarryoverTasks(live.tasks,live.today,new Date()).some(row=>sameDailyCarryoverTask(task,row));};
    if(!client||!current())return false;
    try{
      const before=await client.auth.getSession();
      if(!current()||before.error||before.data.session?.user.id!==start.ownerId)return false;
      const {data,error}=await client.rpc('review_one_off_edit',{expected_owner:start.ownerId,expected_today:start.today,expected_zone:start.timeZone,occurrence_id:task.id});
      const after=await client.auth.getSession();
      if(!current()||error||after.error||after.data.session?.user.id!==start.ownerId)return false;
      const source=parseOneOffEditReview(data,start.ownerId,start.today,start.timeZone,task.id);
      if(!source||!matchesDailyCarryoverSource(task,source,start.today))return false;
      const destination=resolveChatMoveDestination({title:task.title,day:'tomorrow'},start.today);
      if(!destination?.day)return false;
      // Explicit untimed proposal, not an assumed available slot. The
      // canonical editor re-reads the source and uses its usual write guard.
      openMove({owner:start.ownerId,today:start.today,zone:start.timeZone,source,destination,proposedDetails:{clearClock:true}});
      return true;
    }catch{return false;}
  };
  const [batchRows,setBatchRows]=useState<ChatTaskReviewRow[]|null>(null);
  const [frozenBatch,setFrozenBatch]=useState<ChatTaskBatch|null>(null);
  const datedBatchScope=useRef<{owner:string;day:string;zone:string}|null>(null);
  const datedBatchLive=useRef({owner:ownerId,day:today,zone:timeZone,active});datedBatchLive.current={owner:ownerId,day:today,zone:timeZone,active};
  function reviewCalendarCurrent(calendar:TaskBatchCalendar|undefined){
    const live=datedBatchLive.current;
    return live.active&&taskBatchCalendarCurrent(calendar,live.owner,live.day,live.zone,new Date());
  }
  function datedBatchCurrent(){
    return !!frozenBatch||reviewCalendarCurrent(datedBatchScope.current??undefined);
  }
  const [batchReady,setBatchReady]=useState(false);
  const adviceRows=batchRows?batchRows.filter(row=>row.selected).map(row=>({title:row.title,day:row.day.trim(),duration:row.duration,kind:'one_off' as const})):
    draft?[{title:draft.title,day:draft.day,duration:draft.duration,kind:'one_off' as const}]:[];
  const taskAdvisor=useTaskPlanAdvice({owner:ownerId,today,zone:timeZone,active:active&&!frozenBatch&&!offlineAgenda&&batchReady,revision:JSON.stringify(batchRows??draft),inputs:adviceRows,
    context:{tasks:[...tasks,...upcomingTasks],weekReady:weekCalendarReady,laterRevision:laterAdviceRevision,laterPrivate:onLaterAdvicePrivate,protectedTimes,cards:projects,privateReminders,ready:!offlineAgenda&&!agendaLoading&&!busy&&!taskError&&protectedReady&&projectsReady&&!projectsSaving,verify:onVerifyStudyOffer}});

  const [batchError,setBatchError]=useState('');
  const [batchDismissConfirm,setBatchDismissConfirm]=useState(false);
  const [batchDamaged,setBatchDamaged]=useState(false),[damagedConfirm,setDamagedConfirm]=useState(false);
  const batchBytes=useRef<string|null>(null),batchGeneration=useRef(0),batchOwner=useRef(ownerId);batchOwner.current=ownerId;
  const rowsForBatch=(value:ChatTaskBatch)=>value.rows.map((row,index)=>({...row,key:String(index),selected:true,duration:row.durationMinutes===null?'':String(row.durationMinutes)}));
  async function reloadBatch(reset=false){
    if(!reset)finishMixedGroup('tasks',{kind:'unconfirmed'});
    const g=++batchGeneration.current;setBatchReady(false);setBatchError('');setBatchDamaged(false);setDamagedConfirm(false);
    if(reset){datedBatchScope.current=null;sendLock.current=false;setSaving(false);setFrozenBatch(null);setBatchRows(null);setDraft(null);batchBytes.current=null;}
    try{
      const raw=await AsyncStorage.getItem(batchKey);
      if(g!==batchGeneration.current||batchOwner.current!==ownerId)return;
      if(raw!==null){
        let value:unknown;
        try{value=JSON.parse(raw);}catch{value=null;}
        if(!validateChatTaskBatch(value)||value.calendar&&value.calendar.owner!==ownerId){
          // Keep the exact bytes until the owner explicitly closes this
          // unreadable technical copy. No request identity can be guessed.
          batchBytes.current=raw;setBatchDamaged(true);
          if(frozenBatch)setBatchRows(null);setFrozenBatch(null);
          setBatchError('The saved task review could not be read. It was left untouched.');return;
        }
        datedBatchScope.current=value.calendar??null;setFrozenBatch(value);setBatchRows(rowsForBatch(value));
      }else{
        if(frozenBatch)setBatchRows(null);
        setFrozenBatch(null);
      }
      batchBytes.current=raw;setBatchReady(true);
    }catch{if(g===batchGeneration.current)setBatchError('The saved task review could not be read. It was left untouched.');}
  }
  useEffect(()=>{void reloadBatch(true);return()=>{++batchGeneration.current;};},[batchKey]);
  function batchChanged(sent=false){setBatchReady(false);setBatchDamaged(false);setDamagedConfirm(false);setBatchError(sent?'The local retry copy changed after the request. Check Agenda and reload it; nothing was overwritten.':'The saved task review changed in another window. Reload it before retrying. Nothing new was sent.');}
  async function replaceBatch(expected:string|null,next:string|null,g:number){
    const guard=()=>g===batchGeneration.current&&batchOwner.current===ownerId;
    const write=()=>next===null?expected===null?Promise.resolve(guard()):AsyncStorage.compareAndRemoveItem(batchKey,expected,guard):AsyncStorage.compareAndSetItem(batchKey,expected,next,guard);
    const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+batchKey,write):await write();
    if(ok&&guard()){batchBytes.current=next;return true;}return false;
  }
  async function closeDamagedReview(){
    if(!batchDamaged||!damagedConfirm||saving||sendLock.current||batchBytes.current===null||!supabase)return;
    const g=batchGeneration.current,expected=batchBytes.current,live=()=>g===batchGeneration.current&&batchOwner.current===ownerId;
    sendLock.current=true;setSaving(true);
    try{
      const before=await supabase.auth.getSession();
      if(!live())return;
      if(before.error||before.data.session?.user.id!==ownerId)throw Error('Account changed');
      if(!await replaceBatch(expected,null,g)){if(live())batchChanged();return;}
      const after=await supabase.auth.getSession();
      if(!live())return;
      if(after.error||after.data.session?.user.id!==ownerId){setBatchReady(false);setBatchError('Account changed. Reload the saved task review.');return;}
      setBatchDamaged(false);setDamagedConfirm(false);setBatchReady(true);setBatchError('');setFrozenBatch(null);
      say('Closed only the unreadable retry copy. Existing Agenda tasks were not changed.');
    }catch{if(live())setBatchError('Could not verify and close the exact local copy. Reload before retrying.');}
    finally{if(live()){sendLock.current=false;setSaving(false);}}
  }
  const [workload, setWorkload] = useState<WorkloadRow[] | null>(null);
  const relativeWorkloadScope=useRef<{owner:string;day:string;zone:string;cards:ProjectCard[];history?:ProjectCard[]}|null>(null);
  const [workloadError, setWorkloadError] = useState('');
  const [showCardsLink,setShowCardsLink] = useState(false);
  const [learningRead,setLearningRead]=useState<{owner:string;day:string;zone:string;snapshot:string;cards:ProjectCard[]}|null>(null);
  const [learningReadOpening,setLearningReadOpening]=useState(false);
  const learningReadSaving=useRef(projectsSaving);learningReadSaving.current=projectsSaving;
  const learningReadLock=useRef(false);
  useEffect(()=>{setLearningRead(null);setLearningReadOpening(false);learningReadLock.current=false;},[ownerId,active]);
  const learningReadCurrent=!!learningRead&&learningRead.owner===ownerId&&learningRead.day===today&&learningRead.zone===timeZone&&projectsReady&&!projectsSaving&&JSON.stringify(projects)===learningRead.snapshot&&profileDayKey(now,timeZone)===today;

  const [studyStatus,setStudyStatus]=useState<({kind:'study';draft:StudyStatusReview}|{kind:'learning';draft:LearningStatusReview}|{kind:'chapter';draft:ChapterUpdateReview}|{kind:'learning-date';draft:LearningDateReview})&{selected:number|null}|null>(null);
  const [studyStatusError,setStudyStatusError]=useState('');
  const liveStudyStatus=studyStatus?.draft.owner===ownerId?studyStatus:null;
  const studyStatusRef=useRef(liveStudyStatus);studyStatusRef.current=liveStudyStatus;
  const learningDateOpenEpoch=useRef(0);useEffect(()=>{++learningDateOpenEpoch.current;return()=>{++learningDateOpenEpoch.current;};},[ownerId,active]);
  const studyStatusScope=useRef({ownerId,today,timeZone,active,projects,ready:projectsReady&&!offlineAgenda&&!agendaLoading&&!taskError});
  studyStatusScope.current={ownerId,today,timeZone,active,projects,ready:projectsReady&&!offlineAgenda&&!agendaLoading&&!taskError};
  const studyStatusStale=!!liveStudyStatus&&(!studyStatusScope.current.ready||profileDayKey(new Date(),timeZone)!==today||!(liveStudyStatus.kind==='study'?verifyStudyStatusReview(liveStudyStatus.draft,projects,ownerId,today,timeZone):liveStudyStatus.kind==='learning'?verifyLearningStatusReview(liveStudyStatus.draft,projects,ownerId,today,timeZone):liveStudyStatus.kind==='learning-date'?verifyLearningDateReview(liveStudyStatus.draft,projects,ownerId,today,timeZone):verifyChapterUpdateReview(liveStudyStatus.draft,projects,ownerId,today,timeZone)));
  useEffect(()=>{setStudyStatus(old=>old?.draft.owner===ownerId?old:null);setStudyStatusError('');},[ownerId]);
  async function saveStudyStatus(choice:StudyStatusChoice){
    if(!liveStudyStatus||liveStudyStatus.kind!=='study'||studyStatusStale||!active||!onCaptureStudyStatus||saving||sendLock.current||projectsSaving||busy)return;
    const origin=studyStatusScope.current,draft=liveStudyStatus.draft;
    const guard=()=>{const live=studyStatusScope.current;return live.active&&live.ready&&live.ownerId===origin.ownerId&&live.today===origin.today&&live.timeZone===origin.timeZone&&live.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
    sendLock.current=true;setSaving(true);setStudyStatusError('');
    try{
      const result=await onCaptureStudyStatus(draft,choice,guard);
      if(studyStatusScope.current.ownerId!==draft.owner)return;
      if('error'in result){setStudyStatusError(result.error);return;}
      setStudyStatus(null);setShowCardsLink(true);startFollowing(true);
      say(result.complete?'Marked “'+(choice.session.topic||choice.title)+'” studied. '+result.minutes+' planned minutes are now in your study records.':'Undid that study check. Its planned minutes are no longer credited. No other session changed.');
    }catch{setStudyStatusError('Could not confirm that study check. Check Cards before retrying.');}
    finally{sendLock.current=false;setSaving(false);}
  }
  async function saveLearningStatus(){
    if(!liveStudyStatus||liveStudyStatus.kind!=='learning'||liveStudyStatus.selected===null||studyStatusStale||!active||!onCaptureLearningStatus||saving||sendLock.current||projectsSaving||busy)return;
    const origin=studyStatusScope.current,draft=liveStudyStatus.draft,choice=draft.choices[liveStudyStatus.selected];
    if(learningStatusBlocker(choice,draft.request,draft.day))return;
    const guard=()=>{const live=studyStatusScope.current;return live.active&&live.ready&&live.ownerId===origin.ownerId&&live.today===origin.today&&live.timeZone===origin.timeZone&&live.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
    sendLock.current=true;setSaving(true);setStudyStatusError('');
    try{
      const result=await onCaptureLearningStatus(draft,choice,guard);
      if(studyStatusScope.current.ownerId!==draft.owner)return;
      if('error'in result){setStudyStatusError(result.error);return;}
      setStudyStatus(null);setShowCardsLink(true);startFollowing(true);
      say(result.complete?'Checked off “'+choice.step.title+'” in '+choice.title+'. Your learning path is updated.':'Undid “'+choice.step.title+'” in '+choice.title+'. No other step changed.');
    }catch{setStudyStatusError('Could not confirm that learning check. Check Cards before retrying.');}
    finally{sendLock.current=false;setSaving(false);}
  }
  async function saveLearningDate(){
    if(!liveStudyStatus||liveStudyStatus.kind!=='learning-date'||liveStudyStatus.selected===null||studyStatusStale||!active||!onCaptureLearningDate||saving||sendLock.current||projectsSaving||busy)return;
    const origin=studyStatusScope.current,selection=liveStudyStatus,draft=selection.draft,choice=draft.choices[selection.selected!];
    if(learningDateBlocker(choice,draft.request,draft.day))return;
    const guard=()=>{const live=studyStatusScope.current;return studyStatusRef.current===selection&&live.active&&live.ready&&live.ownerId===origin.ownerId&&live.today===origin.today&&live.timeZone===origin.timeZone&&live.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
    sendLock.current=true;setSaving(true);setStudyStatusError('');
    try{
      const result=await onCaptureLearningDate(draft,choice,guard);
      if(studyStatusScope.current.ownerId!==draft.owner)return;
      if('error'in result){setStudyStatusError(result.error);return;}
      setStudyStatus(null);setShowCardsLink(true);startFollowing(true);
      say(result.targetDate?'Saved the target for “'+choice.step.title+'” in '+choice.title+' on '+formatProjectDate(result.targetDate)+'. Your other targets and Agenda are unchanged.':'Cleared the target date for “'+choice.step.title+'” in '+choice.title+'. The step itself is still saved.');
    }catch{setStudyStatusError('Could not confirm that target date. Check Cards before retrying.');}
    finally{sendLock.current=false;setSaving(false);}
  }
  async function saveChapterUpdate(){
    if(!liveStudyStatus||liveStudyStatus.kind!=='chapter'||liveStudyStatus.selected===null||studyStatusStale||!active||!onCaptureChapterUpdate||saving||sendLock.current||projectsSaving||busy)return;
    const origin=studyStatusScope.current,draft=liveStudyStatus.draft,choice=draft.choices[liveStudyStatus.selected];
    if(chapterUpdateUnchanged(choice,draft.request))return;
    const guard=()=>{const live=studyStatusScope.current;return live.active&&live.ready&&live.ownerId===origin.ownerId&&live.today===origin.today&&live.timeZone===origin.timeZone&&live.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
    sendLock.current=true;setSaving(true);setStudyStatusError('');
    try{
      const result=await onCaptureChapterUpdate(draft,choice,guard);
      if(studyStatusScope.current.ownerId!==draft.owner)return;
      if('error'in result){setStudyStatusError(result.error);return;}
      setStudyStatus(null);setShowCardsLink(true);startFollowing(true);
      say('Updated “'+choice.chapter.title+'” in '+choice.title+'. '+chapterUpdateLabel(draft.request.change)+'. Your saved study sessions and rewards are unchanged.');
    }catch{setStudyStatusError('Could not confirm the chapter update. Check Cards before retrying.');}
    finally{sendLock.current=false;setSaving(false);}
  }
  const [progressReview,setProgressReview]=useState<ProgressBatchReview|null>(null);
  const [progressReviewError,setProgressReviewError]=useState('');
  const liveProgress=progressReview?.owner===ownerId?progressReview:null;
  const progressScope=useRef({ownerId,today,timeZone,active,projects});
  progressScope.current={ownerId,today,timeZone,active,projects};
  const progressStale=!!liveProgress&&(
    liveProgress.day!==today||liveProgress.zone!==timeZone||profileDayKey(new Date(),timeZone)!==today||
    !projectsReady||liveProgress.rows.filter(row=>row.selected).some(row=>!projects.some(card=>card.id===row.original.id&&JSON.stringify(card)===JSON.stringify(row.original))));
  useEffect(()=>{setProgressReview(current=>current?.owner===ownerId?current:null);setProgressReviewError('');},[ownerId]);
  const changeProgressReview=(id:string,patch:Partial<Pick<ProgressBatchRow,'note'|'selected'>>)=>{
    if(saving||sendLock.current||progressStale)return;
    setProgressReviewError('');setProgressReview(current=>current?.owner===ownerId?{...current,rows:current.rows.map(row=>row.id===id?{...row,...patch}:row)}:current);
  };
  async function saveProgressReview(){
    if(!liveProgress||progressStale||!active||!onCaptureProgressBatch||saving||sendLock.current||projectsSaving||busy)return;
    const origin=progressScope.current,review=liveProgress;
    const guard=()=>{const current=progressScope.current;return current.active&&current.ownerId===origin.ownerId&&current.today===origin.today&&current.timeZone===origin.timeZone&&current.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
    sendLock.current=true;setSaving(true);setProgressReviewError('');
    try{
      const result=await onCaptureProgressBatch(review,guard);
      if('error'in result){setProgressReviewError(result.error);return;}
      if(progressScope.current.ownerId!==review.owner)return;
      setProgressReview(null);setShowCardsLink(true);startFollowing(true);
      say('Saved '+result.count+' progress note'+(result.count===1?'':'s')+' on your cards. No tasks, study minutes or reminders changed.');
    }catch{setProgressReviewError('I couldn’t confirm the save. Check Cards before trying again.');}
    finally{sendLock.current=false;setSaving(false);}
  }

  const [mixedPlan,setMixedPlan]=useState<(Extract<MixedPlanCapture,{kind:'draft'}>&{owner:string;day:string;zone:string;active:MixedGroup|null;taskResult:MixedReviewOutcome;cardResult:MixedReviewOutcome})|null>(null);
  const mixed=mixedPlan?.owner===ownerId?mixedPlan:null;
  const mixedOpening=useRef(false);
  useLayoutEffect(()=>{if(!mixed?.active)mixedOpening.current=false;},[mixed?.active,ownerId]);
  const mixedStale=!!mixed&&(mixed.day!==today||mixed.zone!==timeZone||profileDayKey(new Date(),timeZone)!==today);
  useEffect(()=>{setMixedPlan(current=>current&&current.owner!==ownerId?null:current);},[ownerId]);
  function finishMixedGroup(group:MixedGroup,result:MixedReviewOutcome){
    setMixedPlan(current=>current?.owner===ownerId&&current.active===group?
       {...current,active:null,...(group==='tasks'?{taskResult:result}:{cardResult:result})}:current);
  }
  function openMixedGroup(group:MixedGroup){
    if(!mixed||mixed.active||mixedOpening.current||mixedStale||saving||sendLock.current||busy||!active||!batchReady||batchRows||workload||frozenBatch||draft)return;
    if((group==='tasks'?mixed.taskResult:mixed.cardResult).kind!=='pending')return;
    if(group==='cards'){
      if(!projectsReady||projectsSaving||!historyProjects){say('I can’t verify your saved cards yet. Try again when Cards is ready.');return;}
      mixedOpening.current=true;
      relativeWorkloadScope.current={owner:ownerId,day:today,zone:timeZone,cards:projects,history:historyProjects};
      setWorkloadError('');
      setWorkload(mixed.cards.map((row,index)=>({...row.item,id:'mixed-card-'+index,selected:true,batchCard:true,projectDraft:row.item.kind==='project',
        ...(row.phrase?{relative:{phrase:row.phrase,dateChoices:row.dateChoices,needsTitle:row.needsTitle}}:{})})));
    }else{
      if(agendaLoading||taskError){say('Refresh Agenda before opening these tasks. Nothing was added.');return;}
      mixedOpening.current=true;
      datedBatchScope.current={owner:ownerId,day:today,zone:timeZone};
      setBatchDismissConfirm(false);setBatchError('');revealNewTaskReview.current=Platform.OS!=='web';
      setBatchRows(mixed.tasks.map((row,index)=>({...row,key:String(index),selected:true,compact:true,duration:row.durationMinutes===null?'':String(row.durationMinutes)})));
    }
    setMixedPlan(current=>current===mixed?{...current,active:group}:current);startFollowing(true);
  }
  function closeMixedPlan(){
    if(!mixed||mixed.active||mixedOpening.current||saving||sendLock.current)return;
    setMixedPlan(null);say('Closed the mixed review. Any confirmed changes stay saved. '+(mixed.taskResult.kind==='unconfirmed'||mixed.cardResult.kind==='unconfirmed'?'Check the unconfirmed group before retrying.':'No remaining draft was saved.'));
  }

  const [taskLookup,setTaskLookup]=useState<{owner:string;day:string;zone:string;query:SavedTaskQuery;serial:number;reported?:ChatTaskStatusRequest['desired'];selectedRecordId?:string}|null>(null);
  const lookupSerial=useRef(0),taskReference=useRef<TaskReference|null>(null);
  useEffect(()=>{taskReference.current=null;return()=>{taskReference.current=null;};},[ownerId,today,timeZone,active]);
  useEffect(()=>{const listener=AppState.addEventListener('change',state=>{if(state!=='active')taskReference.current=null;});return()=>listener.remove();},[]);
  const referenceScope=(serial:number):TaskReferenceScope=>({owner:ownerId,day:today,zone:timeZone,serial});
  const readExactReference=async(ref:TaskReference,current:()=>boolean):Promise<SavedTaskRow|null>=>{
    const client=supabase;if(!client||!current())return null;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
    try{
      const auth=await client.auth.getSession();if(!current()||controller.signal.aborted||auth.error||auth.data.session?.user.id!==ref.scope.owner)return null;
      const query={title:ref.row.title,start:ref.row.day,end:ref.row.day};
      const {data,error}=await client.rpc('chat_saved_task_lookup',{expected_owner:ref.scope.owner,expected_today:ref.scope.day,expected_zone:ref.scope.zone,p_title:query.title,start_day:query.start,end_day:query.end}).abortSignal(controller.signal);
      const after=await client.auth.getSession();if(!current()||controller.signal.aborted||error||after.error||after.data.session?.user.id!==ref.scope.owner)return null;
      const result=parseSavedTaskLookup(data,ref.scope.owner,ref.scope.day,ref.scope.zone,query);
      const row=result?.outcome==='found'?result.rows.find(r=>r.id===ref.row.id&&r.task_id===ref.row.task_id):null;
      return row&&sameTaskReferenceRow(ref.row,row)?row:null;
    }catch{return null;}finally{clearTimeout(timeout);}
  };

  const checkReferenceStatus=async(request:OfflineStatusRequest,current:()=>boolean):Promise<boolean>=>{
    const client=supabase;if(!client||!current())return false;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{
      const before=await client.auth.getSession();if(!current()||controller.signal.aborted||before.error||before.data.session?.user.id!==request.owner_id)return false;
      const {data,error}=await client.rpc('review_offline_task_status',{p_mode:'check',p_request:request}).abortSignal(controller.signal);
      const after=await client.auth.getSession();
      return current()&&!controller.signal.aborted&&!error&&!after.error&&after.data.session?.user.id===request.owner_id&&parseOfflineStatusReceipt(data,request)==='ready';
    }catch{return false;}finally{clearTimeout(timer);}
  };
  // Clarification belongs only to this live conversation, never saved history.
  const [historyChoice,setHistoryChoice]=useState<HistoryChoice|null>(null);
  const historyChoiceRef=useRef<HistoryChoice|null>(null);
  const keepHistoryChoice=(choice:HistoryChoice|null)=>{historyChoiceRef.current=choice;setHistoryChoice(choice);};
  const historyChoiceLive=useRef({ownerId,today,timeZone,active});historyChoiceLive.current={ownerId,today,timeZone,active};
  const currentHistoryChoice=(choice:HistoryChoice|null)=>{const live=historyChoiceLive.current;return live.active&&historyChoiceCurrent(choice,live.ownerId,live.today,live.timeZone,Date.now())&&profileDayKey(new Date(),live.timeZone)===live.today;};
  useEffect(()=>{keepHistoryChoice(null);return()=>{historyChoiceRef.current=null;};},[moveIdentity]);
  useEffect(()=>{if(!historyChoice)return;const timer=setTimeout(()=>{if(historyChoiceRef.current===historyChoice)keepHistoryChoice(null);},Math.max(0,HISTORY_CHOICE_MS-(Date.now()-historyChoice.openedAt)));return()=>clearTimeout(timer);},[historyChoice]);
  useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state!=='active')keepHistoryChoice(null);});return()=>sub.remove();},[]);
  const [prayerTodayContext,setPrayerTodayContext]=useState<{owner:string;today:string;zone:string;intent:PrayerTodayIntent}|null>(null);
  useEffect(()=>{setPrayerTodayContext(null);},[ownerId,active]);
  const [nowContext,setNowContext]=useState<{owner:string;today:string;zone:string}|null>(null);
  useEffect(()=>{setNowContext(null);},[ownerId,active]);
  const [monthContext,setMonthContext]=useState<{owner:string;day:string;zone:string}|null>(null);
  const [weekContext,setWeekContext]=useState<{owner:string;day:string;zone:string;selectedDay?:string;outstanding?:true;workloadMap?:true}|null>(null);
  const weekStale=!!weekContext&&(weekContext.owner!==ownerId||weekContext.day!==today||weekContext.zone!==timeZone||profileDayKey(new Date(Date.now()),timeZone)!==today||offlineAgenda||!projectsReady||!protectedReady||agendaLoading||busy||!!taskError||!!(weekContext.outstanding||weekContext.workloadMap)&&projectsSaving||!!weekContext.workloadMap&&!weekCalendarReady);
  const dueReadReady=active&&!!ownerId&&!offlineAgenda&&projectsReady&&!projectsSaving&&protectedReady&&!agendaLoading&&!busy&&!taskError;
  const dueReadLive=useRef({ready:dueReadReady,weekCalendarReady,ownerId,today,timeZone});
  dueReadLive.current={ready:dueReadReady,weekCalendarReady,ownerId,today,timeZone};
  const dueReadCurrent=(forWorkload=false)=>{const live=dueReadLive.current;return live.ready&&(!forWorkload||live.weekCalendarReady)&&live.ownerId===ownerId&&live.today===today&&live.timeZone===timeZone&&profileDayKey(new Date(),timeZone)===today;};
  const weekRows=useMemo(()=>weekContext&&!weekStale?weeklyOverview([...tasks,...upcomingTasks],projects,protectedTimes,today,timeZone,privateReminders):[],
    [weekContext,weekStale,tasks,upcomingTasks,projects,protectedTimes,today,timeZone,privateReminders]);
  type ArchiveContext={owner:string;day:string;zone:string;openedAt:number;request:ChatArchiveRequest;cards:ProjectCard[];activeCards:ProjectCard[];rows:ProjectCard[]};
  const [archiveContext,setArchiveContext]=useState<ArchiveContext|null>(null),[archiveChecking,setArchiveChecking]=useState(false);
  const archiveSerial=useRef(0),archiveLock=useRef(false);
  const archiveLive=useRef({ownerId,today,timeZone,active,projects,historyProjects,projectsReady,projectsSaving,busy,agendaLoading,offlineAgenda});archiveLive.current={ownerId,today,timeZone,active,projects,historyProjects,projectsReady,projectsSaving,busy,agendaLoading,offlineAgenda};
  const archiveCurrent=(context:ArchiveContext)=>{
    const live=archiveLive.current,elapsed=Date.now()-context.openedAt;
    return live.active&&live.projectsReady&&!live.projectsSaving&&!live.busy&&!live.agendaLoading&&!live.offlineAgenda&&
      live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&profileDayKey(new Date(),context.zone)===context.day&&elapsed>=0&&elapsed<=5*60000&&
      live.projects===context.activeCards&&live.historyProjects===context.cards;
  };
  const archiveStale=!!archiveContext&&!archiveCurrent(archiveContext);
  const closeArchiveContext=()=>{++archiveSerial.current;archiveLock.current=false;setArchiveContext(null);setArchiveChecking(false);};
  useEffect(()=>{closeArchiveContext();return()=>{++archiveSerial.current;archiveLock.current=false;};},[ownerId,active]);
  async function verifyArchiveContext(context:ArchiveContext,serial:number){
    if(!archiveCurrent(context)||!onVerifyCards)return false;
    const ok=await onVerifyCards(context.activeCards).catch(()=>false);
    return ok&&serial===archiveSerial.current&&archiveCurrent(context);
  }
  function navigateArchiveTarget(context:ArchiveContext,card:ProjectCard){
    if(context.request.action==='browse'){closeArchiveContext();onCards(card.id,true);return;}
    const seed:ChatArchiveSeed={owner:context.owner,day:context.day,zone:context.zone,original:card,action:context.request.action};
    if(!onCardArchive||!verifyChatArchiveSeed(seed,context.owner,context.day,context.zone,archiveLive.current.historyProjects??[])){
      say('That saved card changed or still has a focus session. Open Cards to check it. Nothing was saved.');closeArchiveContext();return;
    }
    if(!onCardArchive(seed,saved=>{if(saved.owner!==archiveLive.current.ownerId||saved.original.id!==seed.original.id||saved.action!==seed.action)return;
      say(saved.action==='archive'?'Archived “'+saved.original.title+'”. I’ll leave it out of active planning; your saved history is still there.':'Restored “'+saved.original.title+'”. Choose any new study times yourself; I didn’t turn the old alerts back on.');})){
      say('I couldn’t open that saved card. Nothing changed.');closeArchiveContext();return;
    }
    say(seed.action==='archive'?'I opened “'+card.title+'” for archive review. It stays active until you confirm.':'Here’s “'+card.title+'” for restore review. It stays archived until you confirm.');
    closeArchiveContext();
  }
  async function chooseArchiveTarget(context:ArchiveContext,card:ProjectCard){
    if(archiveLock.current||!context.rows.some(row=>row.id===card.id))return;
    if(!archiveCurrent(context)){say('That archive view is no longer current. Ask again; nothing was saved.');closeArchiveContext();return;}
    const serial=++archiveSerial.current;archiveLock.current=true;setArchiveChecking(true);
    try{
      if(!await verifyArchiveContext(context,serial)){if(serial===archiveSerial.current){say('The saved cards changed. Reload Cards and ask again; nothing was saved.');closeArchiveContext();}return;}
      navigateArchiveTarget(context,card);
    }finally{if(serial===archiveSerial.current){archiveLock.current=false;setArchiveChecking(false);}}
  }
  async function startArchiveContext(request:ChatArchiveRequest){
    if(!historyProjects||!onVerifyCards||!projectsReady||projectsSaving||busy||agendaLoading||offlineAgenda||!active||
      profileDayKey(new Date(),timeZone)!==today||(request.action!=='browse'&&!onCardArchive)){say('I can’t verify your saved cards right now. Try again from Cards when they load. Nothing changed.');return;}
    const context:ArchiveContext={owner:ownerId,day:today,zone:timeZone,openedAt:Date.now(),request,cards:historyProjects,activeCards:projects,rows:chatArchiveMatches(historyProjects,request)};
    const serial=++archiveSerial.current;archiveLock.current=true;setArchiveContext(context);setArchiveChecking(true);
    try{
      if(!await verifyArchiveContext(context,serial)){if(serial===archiveSerial.current){say('I couldn’t verify the saved cards. Nothing changed.');closeArchiveContext();}return;}
      if(request.action!=='browse'&&context.rows.length===1){
        const card=context.rows[0];
        if(card.focusSession){say('Log or discard the focus session on “'+card.title+'” first. Nothing has been archived.');closeArchiveContext();return;}
        navigateArchiveTarget(context,card);return;
      }
      if(request.action==='browse')say(context.rows.length?'Here are your saved archived cards. They won’t get included in active planning.':'No matching archived cards. Your saved plan is unchanged.');
      else say(context.rows.length?'More than one saved card has that name. Pick the one you mean; I won’t select for you.':'I couldn’t find a card with that exact name in the required state. Nothing changed.');
    }finally{if(serial===archiveSerial.current){archiveLock.current=false;setArchiveChecking(false);}}
  }
  type NamedNotesContext={owner:string;day:string;zone:string;request:CardNotesReadRequest;activeCards:ProjectCard[];library:ProjectCard[];rows:ProjectCard[]};
  const [namedNotes,setNamedNotes]=useState<NamedNotesContext|null>(null);
  const namedNotesLive=useRef(namedNotes);namedNotesLive.current=namedNotes;
  const namedNotesCurrent=(context:Pick<NamedNotesContext,'owner'|'day'|'zone'|'activeCards'|'library'>)=>{const live=archiveLive.current;return live.active&&live.projectsReady&&!live.projectsSaving&&!live.busy&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&live.projects===context.activeCards&&live.historyProjects===context.library&&profileDayKey(new Date(),context.zone)===context.day;};
  const verifyNamedNotes=async(context:NamedNotesContext)=>!!onVerifyCards&&namedNotesLive.current===context&&namedNotesCurrent(context)&&await onVerifyCards(context.activeCards).catch(()=>false)&&namedNotesLive.current===context&&namedNotesCurrent(context);
  useEffect(()=>{setNamedNotes(null);},[ownerId,today,timeZone,active]);
  type NamedStudyContext={owner:string;day:string;zone:string;request:NamedStudyCreditRequest;activeCards:ProjectCard[];library:ProjectCard[];rows:ProjectCard[]};
  const [namedStudy,setNamedStudy]=useState<NamedStudyContext|null>(null);
  const namedStudyLive=useRef(namedStudy);namedStudyLive.current=namedStudy;
  const namedStudyCurrent=(context:NamedStudyContext)=>namedNotesCurrent(context)&&!archiveLive.current.agendaLoading&&!archiveLive.current.offlineAgenda;
  const verifyNamedStudy=async(context:NamedStudyContext)=>!!onVerifyCards&&namedStudyLive.current===context&&namedStudyCurrent(context)&&await onVerifyCards(context.activeCards).catch(()=>false)&&namedStudyLive.current===context&&namedStudyCurrent(context);
  useEffect(()=>{setNamedStudy(null);},[ownerId,today,timeZone,active]);
  type DatedStudyContext={owner:string;day:string;zone:string;activeCards:ProjectCard[];library:ProjectCard[];result:HistoricalStudyDay};
  const [datedStudy,setDatedStudy]=useState<DatedStudyContext|null>(null);
  const datedStudyLive=useRef(datedStudy);datedStudyLive.current=datedStudy;
  const datedStudyCurrent=(context:DatedStudyContext)=>namedNotesCurrent(context)&&!archiveLive.current.agendaLoading&&!archiveLive.current.offlineAgenda;
  const verifyDatedStudy=async(context:DatedStudyContext)=>!!onVerifyCards&&datedStudyLive.current===context&&datedStudyCurrent(context)&&await onVerifyCards(context.activeCards).catch(()=>false)&&datedStudyLive.current===context&&datedStudyCurrent(context);
  useEffect(()=>{setDatedStudy(null);},[ownerId,today,timeZone,active]);
  type ReferenceContext={owner:string;day:string;zone:string;request:Exclude<CardReferenceIntent,{kind:'clarify'}>;activeCards:ProjectCard[];library:ProjectCard[];rows:ProjectCard[];referenceId:string};
  const [referenceContext,setReferenceContext]=useState<ReferenceContext|null>(null);
  const referenceLive=useRef(referenceContext);referenceLive.current=referenceContext;
  // A source write sets projectsSaving itself. Keep the exact snapshot/owner
  // guard usable during that commit; the initial read and explicit selection
  // separately reject an already-busy store.
  const referenceCurrent=(context:ReferenceContext)=>{const live=archiveLive.current;return live.active&&live.projectsReady&&!live.busy&&!live.agendaLoading&&!live.offlineAgenda&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&live.projects===context.activeCards&&live.historyProjects===context.library&&profileDayKey(new Date(),context.zone)===context.day;};
  const verifyReference=async(context:ReferenceContext)=>!!onVerifyCards&&referenceLive.current===context&&referenceCurrent(context)&&!archiveLive.current.projectsSaving&&await onVerifyCards(context.activeCards).catch(()=>false)&&referenceLive.current===context&&referenceCurrent(context);
  useEffect(()=>{setReferenceContext(null);},[ownerId,today,timeZone,active]);
  type TargetReviewContext={owner:string;day:string;zone:string;cards:ProjectCard[];rows:LearningTargetReviewRow[];filter:LearningTargetFilter};
  const [targetReview,setTargetReview]=useState<TargetReviewContext|null>(null);
  const targetReviewLive=useRef(targetReview);targetReviewLive.current=targetReview;
  const targetReviewCurrent=(context:TargetReviewContext)=>{const live=archiveLive.current;return live.active&&live.projectsReady&&!live.projectsSaving&&!live.busy&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&live.projects===context.cards&&profileDayKey(new Date(),context.zone)===context.day;};
  const verifyTargetReview=async(context:TargetReviewContext)=>!!onVerifyCards&&targetReviewLive.current===context&&targetReviewCurrent(context)&&await onVerifyCards(context.cards).catch(()=>false)&&targetReviewLive.current===context&&targetReviewCurrent(context);
  useEffect(()=>{setTargetReview(null);},[ownerId,today,timeZone,active]);
  type ProtectedReadContext={owner:string;day:string;zone:string;source:ProtectedReadSource[];result:ProtectedScheduleRead;asOf:number};
  const [protectedRead,setProtectedRead]=useState<ProtectedReadContext|null>(null);
  const protectedReadRef=useRef(protectedRead);protectedReadRef.current=protectedRead;
  const protectedReadLive=useRef({ownerId,today,timeZone,active,protectedTimes,protectedReadReady,busy,agendaLoading,offlineAgenda});
  protectedReadLive.current={ownerId,today,timeZone,active,protectedTimes,protectedReadReady,busy,agendaLoading,offlineAgenda};
  const protectedReadCurrent=(context:ProtectedReadContext)=>{const live=protectedReadLive.current;return live.active&&live.protectedReadReady&&!live.busy&&!live.agendaLoading&&!live.offlineAgenda&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&live.protectedTimes===context.source&&profileDayKey(new Date(),context.zone)===context.day;};
  const verifyProtectedRead=async(context:ProtectedReadContext)=>!!onVerifyProtectedRead&&protectedReadRef.current===context&&protectedReadCurrent(context)&&await onVerifyProtectedRead(context.source).catch(()=>false)&&protectedReadRef.current===context&&protectedReadCurrent(context);
  useEffect(()=>{setProtectedRead(null);},[ownerId,today,timeZone,active]);
  const [briefContext,setBriefContext]=useState<{owner:string;day:string;zone:string;request:ProjectBriefRequest;verifiedSnapshot?:string}|null>(null);
  const briefContextLive=useRef(briefContext);briefContextLive.current=briefContext;
  const briefSerial=useRef(0),briefScope=JSON.stringify([ownerId,today,timeZone,active]);
  const latestBriefScope=useRef(briefScope);latestBriefScope.current=briefScope;
  const briefSnapshot=useMemo(()=>JSON.stringify(projects),[projects]);
  const latestBriefSnapshot=useRef(briefSnapshot);latestBriefSnapshot.current=briefSnapshot;
  const briefStale=!!briefContext&&(briefContext.owner!==ownerId||briefContext.day!==today||briefContext.zone!==timeZone||!validProjectDate(today)||!projectsReady||busy||((!!briefContext.request.deadlineOnly||!!briefContext.request.relatedTasks)&&projectsSaving)||!!briefContext.request.relatedTasks&&(!active||offlineAgenda||agendaLoading||!!taskError)||briefContext.verifiedSnapshot!==undefined&&(briefContext.verifiedSnapshot!==briefSnapshot||profileDayKey(now,timeZone)!==today));
  useEffect(()=>{
    if(briefContext?.request.relatedTasks&&((!active&&!linkedRecordOpen)||briefContext.owner!==ownerId||briefContext.day!==today||briefContext.zone!==timeZone)){
      ++briefSerial.current;setBriefContext(null);
    }
  },[active,linkedRecordOpen,ownerId,today,timeZone,briefContext]);
  // A displayed period calendar must not keep advertising dates that another
  // same-owner tab just edited. Recheck only this open, verified review and
  // never silently reload or overwrite the owner's saved card document.
  useEffect(()=>{
    if(!active||!briefContext||!(briefContext.request.range||briefContext.request.relatedTasks||briefContext.request.deadlineFocus)||briefStale||!onVerifyCards)return;
    let alive=true;
    const context=briefContext;
    const recheck=()=>{void onVerifyCards(projects).catch(()=>false).then(ok=>{
      if(alive&&!ok)setBriefContext(current=>current===context?{...current,verifiedSnapshot:'invalid'}:current);
    });};
    const storage=(event:StorageEvent)=>{if(event.key===`@lifequest/project-cards/v1/${context.owner}`||event.key===null)recheck();};
    const visible=()=>{if(document.visibilityState==='visible')recheck();};
    const sub=AppState.addEventListener('change',state=>{if(state==='active')recheck();});
    if(Platform.OS==='web'&&typeof window!=='undefined'){window.addEventListener('storage',storage);document.addEventListener('visibilitychange',visible);}
    return()=>{alive=false;sub.remove();if(Platform.OS==='web'&&typeof window!=='undefined'){window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visible);}};
  },[active,briefContext,briefStale,onVerifyCards,projects]);
  const horizonRows=useMemo(()=>briefContext?.request.range&&!briefStale?projectHorizon(projects,{kind:briefContext.request.kind,range:briefContext.request.range},today,timeZone):null,[briefContext,briefStale,projects,today,timeZone]);
  const focusBriefRows=useMemo(()=>briefContext?.request.deadlineFocus&&!briefStale?projectDeadlineFocusRows(projects,briefContext.request.kind,today,timeZone):null,[briefContext,briefStale,projects,today,timeZone]);
  const briefRows=useMemo(()=>briefContext&&!briefStale&&!briefContext.request.range?(briefContext.request.deadlineFocus?focusBriefRows??[]:projectBrief(projects,briefContext.request,today,timeZone)):[],[briefContext,briefStale,projects,today,timeZone,focusBriefRows]);
  const readBriefAgenda:ReadBriefAgendaStatus=async(id,signal,childCurrent)=>{
    const context=briefContext,source=projects,serial=briefSerial.current,scope=briefScope;
    if(!context?.request.relatedTasks||!context.verifiedSnapshot||!onVerifyCards||!briefRows.some(row=>row.id===id))throw Error('Card unavailable');
    const current=()=>{const live=archiveLive.current;return childCurrent()&&!signal.aborted&&briefContextLive.current===context&&briefSerial.current===serial&&latestBriefScope.current===scope&&latestBriefSnapshot.current===context.verifiedSnapshot&&live.active&&live.projectsReady&&!live.projectsSaving&&!live.busy&&!live.agendaLoading&&!live.offlineAgenda&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&live.projects===source&&profileDayKey(new Date(),context.zone)===context.day;};
    const matches=source.filter(card=>card.id===id&&!card.archived);
    if(matches.length!==1||!current()||!await onVerifyCards(source)||!current())throw Error('Card changed');
    const result=await readProjectAgendaLinks({owner:context.owner,today:context.day,zone:context.zone},matches[0].taskLinks??[],current,signal);
    if(!current()||!await onVerifyCards(source)||!current())throw Error('Card changed');
    return result;
  };
  const openBriefAgendaRecord:OpenBriefAgendaRecord=async(id,row,childCurrent)=>{
    const context=briefContext,source=projects,serial=briefSerial.current,scope=briefScope;
    if(!onOpenLinkedRecord||!context?.request.relatedTasks||!context.verifiedSnapshot||!briefRows.some(card=>card.id===id))return false;
    const current=()=>{const live=archiveLive.current;return childCurrent()&&briefContextLive.current===context&&briefSerial.current===serial&&latestBriefScope.current===scope&&latestBriefSnapshot.current===context.verifiedSnapshot&&live.active&&live.projectsReady&&!live.projectsSaving&&!live.busy&&!live.agendaLoading&&!live.offlineAgenda&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&live.projects===source&&profileDayKey(new Date(),context.zone)===context.day;};
    const matches=source.filter(card=>card.id===id&&!card.archived);
    return matches.length===1&&current()?onOpenLinkedRecord(matches[0],row,current):false;
  };
  type CardReviewIntent={kind:'agenda-link';request:ChatProjectTaskLinkRequest}|{kind:'named-focus';request:NamedFocusRequest}|{kind:'completion';request:ChatCardCompletionRequest}|{kind:'check-in';request:ChatCardCheckInRequest}|{kind:'file';request:ChatCardFileRequest}|{kind:'progress';request:ChatCardProgressRequest}|{kind:'next-step';request:ChatCardNextStepRequest}|{kind:'deadline';request:ChatCardDeadlineRequest}|{kind:'project';request:ChatLearningRoadmapRequest}|{kind:'revision';request:ChatRevisionBatchRequest}|{kind:'learning-task';request:LearningScheduleRequest}|{kind:'card-next-task';request:CardNextTaskRequest};
  const [deadlineChoices,setDeadlineChoices]=useState<{owner:string;day:string;zone:string;intent:CardReviewIntent;cards:ProjectCard[];selected:string|null}|null>(null);
  const [chapterChoices,setChapterChoices]=useState<{owner:string;day:string;zone:string;snapshot:string;choices:(ChatChapterPlanSeed|NamedRecallSeed)[];selected:number|null;mode?:'recall'}|null>(null);
  const [chapterEvidence,setChapterEvidence]=useState<{owner:string;day:string;zone:string;snapshot:string;evidence:ChapterPracticeEvidence}|null>(null);
  const chapterEvidenceRef=useRef(chapterEvidence);chapterEvidenceRef.current=chapterEvidence;
  type StudyReminderContext={owner:string;day:string;zone:string;source:StudyReminderReadSource;snapshot:string;request:StudyReminderRequest;choices:StudyReminderChoice[];selected:number|null;result:StudyReminderDiagnosis|null;edit?:StudyReminderEditProposal;editorReady?:boolean};
  const [studyReminderReview,setStudyReminderReview]=useState<StudyReminderContext|null>(null);
  const [studyReminderEditError,setStudyReminderEditError]=useState('');
  const studyReminderReviewRef=useRef(studyReminderReview);studyReminderReviewRef.current=studyReminderReview;
  const studyReminderSourceRef=useRef(studyReminderReadSource);studyReminderSourceRef.current=studyReminderReadSource;
  type NagContext={scope:NagReceiptScope;review:NagReceiptReview|null;loading:boolean;error:boolean;serial:number};
  const [nagReceiptContext,setNagReceiptContext]=useState<NagContext|null>(null);
  const nagReceiptLive=useRef({ownerId,today,timeZone,active,offlineAgenda,agendaLoading,busy,taskError,input});
  nagReceiptLive.current={ownerId,today,timeZone,active,offlineAgenda,agendaLoading,busy,taskError,input};
  const nagReceiptSerial=useRef(0);
  const closeNagReceiptReview=()=>{++nagReceiptSerial.current;setNagReceiptContext(null);};
  useEffect(()=>{closeNagReceiptReview();return()=>{++nagReceiptSerial.current;};},[ownerId,today,timeZone,active]);
  const cardReviewOpen=!!deadlineChoices||!!chapterChoices||!!chapterEvidence||!!studyReminderReview||!!nagReceiptContext;
  const chapterChoicesRef=useRef(chapterChoices);chapterChoicesRef.current=chapterChoices;
  const [deadlineOpening,setDeadlineOpening]=useState<'exam'|'project'|'project-date'|'next-step'|'progress'|'file'|'revision'|'learning-task'|'card-next-task'|'check-in'|'completion'|'named-focus'|'agenda-link'|false>(false);
  const deadlineSerial=useRef(0),deadlineLock=useRef(false);
  const deadlineLive=useRef({ownerId,today,timeZone,active,projects,projectsReady});deadlineLive.current={ownerId,today,timeZone,active,projects,projectsReady};
  const choiceKind=(intent:CardReviewIntent)=>intent.kind==='deadline'?(intent.request.cardKind==='exam'?'exam':'project-date'):intent.kind;
  const reviewLabel=(kind:'exam'|'project'|'project-date'|'next-step'|'progress'|'file'|'revision'|'learning-task'|'card-next-task'|'check-in'|'completion'|'named-focus'|'agenda-link')=>kind==='revision'?'recall card':(kind==='project-date'||kind==='learning-task')?'project':kind==='next-step'||kind==='progress'||kind==='file'||kind==='card-next-task'||kind==='check-in'||kind==='completion'||kind==='named-focus'||kind==='agenda-link'?'card':kind;
  function seedFor(card:ProjectCard,intent:CardReviewIntent,owner:string,day:string,zone:string):ChatCardReviewSeed|ChatLearningRoadmapSeed|ChatRevisionBatchSeed|LearningScheduleSeed|CardNextTaskSeed|NamedFocusSeed{
    return intent.kind==='agenda-link'?makeChatProjectTaskLinkSeed(card,intent.request,owner,day,zone):intent.kind==='named-focus'?{owner,day,zone,original:card,focusMinutes:intent.request.minutes}:intent.kind==='completion'?{owner,day,zone,original:card,completionAction:intent.request.action}:intent.kind==='check-in'?{owner,day,zone,original:card,checkInOn:intent.request.checkInOn}:intent.kind==='card-next-task'?makeCardNextTaskSeed(card,owner,day,zone,intent.request):intent.kind==='learning-task'?makeLearningScheduleSeed(card,owner,day,zone,intent.request.targetDay):intent.kind==='file'?{owner,day,zone,original:card,fileReview:true}:intent.kind==='progress'?{owner,day,zone,original:card,progressNote:intent.request.progressNote,...(intent.request.reportedStudy?{reportedStudy:intent.request.reportedStudy}:{})}:intent.kind==='next-step'?{owner,day,zone,original:card,nextStep:intent.request.nextStep}:intent.kind==='deadline'?{owner,day,zone,original:card,deadline:intent.request.deadline}:intent.kind==='revision'?{owner,day,zone,original:card,revisionText:intent.request.text}:{owner,day,zone,original:card,text:intent.request.text,...(intent.request.template?{template:intent.request.template}:{})};
  }
  function verifyCardSeed(seed:ChatCardReviewSeed|ChatLearningRoadmapSeed|ChatRevisionBatchSeed|LearningScheduleSeed|CardNextTaskSeed|NamedFocusSeed,owner:string,day:string,zone:string,cards:readonly ProjectCard[]){
    return 'agendaLinkQuery'in seed?verifyChatProjectTaskLinkSeed(seed,owner,day,zone,cards):'syllabusChapters'in seed?verifyChatChapterPlanSeed(seed,owner,day,zone,cards):'focusMinutes'in seed?verifyNamedFocusSeed(seed,owner,day,zone,cards):'completionAction'in seed?verifyChatCardCompletionSeed(seed,owner,day,zone,cards):'nextTaskTitle'in seed?verifyCardNextTaskSeed(seed,owner,day,zone,cards):'targetDay'in seed?verifyLearningScheduleSeed(seed,owner,day,zone,cards):'fileReview'in seed?verifyChatCardFileSeed(seed,owner,day,zone,cards):'progressNote'in seed?verifyChatCardProgressSeed(seed,owner,day,zone,cards):('deadline'in seed||'nextStep'in seed||'checkInOn'in seed)?verifyChatCardReviewSeed(seed,owner,day,zone,cards):'revisionText'in seed?verifyChatRevisionBatchSeed(seed,owner,day,zone,cards):verifyChatLearningRoadmapSeed(seed,owner,day,zone,cards);
  }
  const deadlineStale=!!deadlineChoices&&(deadlineChoices.owner!==ownerId||deadlineChoices.day!==today||deadlineChoices.zone!==timeZone||!projectsReady||
    deadlineChoices.cards.some(card=>!verifyCardSeed(seedFor(card,deadlineChoices.intent,deadlineChoices.owner,deadlineChoices.day,deadlineChoices.zone),ownerId,today,timeZone,projects)));
  async function openChapterSeed(seed:ChatChapterPlanSeed|NamedRecallSeed,choiceContext?:NonNullable<typeof chapterChoices>,evidenceContext?:NonNullable<typeof chapterEvidence>){
    const named='kind'in seed;
    if(deadlineLock.current||!onVerifyCards||(named?!onNamedRecall:!onCardDeadline)||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError)return;
    if((choiceContext||evidenceContext)&&learningDraftLive.current.input.trim()){say('Send or clear your unsent message before opening the study review.');return;}
    const exact=()=>{const live=learningDraftLive.current;return live.active&&live.projectsReady&&!live.busy&&!live.offlineAgenda&&!live.agendaLoading&&!live.taskError&&!live.input.trim()&&profileDayKey(new Date(),seed.zone)===seed.day&&(named?!!verifyNamedRecallSeed(seed,live.ownerId,live.today,live.timeZone,live.projects):verifyChatChapterPlanSeed(seed,live.ownerId,live.today,live.timeZone,live.projects))&&(!choiceContext||chapterChoicesRef.current===choiceContext&&JSON.stringify(live.projects)===choiceContext.snapshot)&&(!evidenceContext||chapterEvidenceRef.current===evidenceContext&&JSON.stringify(live.projects)===evidenceContext.snapshot);};
    if((choiceContext||evidenceContext)&&!exact()){say('Your saved chapters or calendar changed. Reload Cards and ask again. Nothing changed.');closeDeadlineChoices();return;}
    const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening('exam');
    try{
      const ok=await onVerifyCards(projects);
      if(serial!==deadlineSerial.current)return;
      if(!ok||!exact()){say('Your saved chapters or calendar changed. Reload Cards and ask again. Nothing changed.');setChapterChoices(null);setChapterEvidence(null);return;}
      setChapterChoices(null);setChapterEvidence(null);composerRef.current?.blur();Keyboard.dismiss();
      if(named){if(seed.questions.length){say('Here are the questions you saved for those chapters. Choose what to practise; nothing is graded or saved yet.');onNamedRecall?.(seed);}}
      else{say('I found those saved chapters. Choose the days and minutes you can spare, then review. Nothing has been scheduled yet.');onCardDeadline?.(seed);}
    }catch{if(serial===deadlineSerial.current)say('I couldn’t verify the saved chapters. Nothing changed.');}
    finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}
  }
  function studyReminderContextCurrent(context:StudyReminderContext){
    const live=learningDraftLive.current,source=studyReminderSourceRef.current;
    return live.active&&live.projectsReady&&!live.busy&&!live.offlineAgenda&&!live.agendaLoading&&!live.taskError&&!live.input.trim()&&
      validStudyReminderReadSource(source,live.ownerId,live.today,live.timeZone,new Date())&&JSON.stringify(source)===JSON.stringify(context.source)&&
      context.owner===live.ownerId&&context.day===live.today&&context.zone===live.timeZone&&JSON.stringify(live.projects)===context.snapshot;
  }
  async function readStudyPhone():Promise<StudyReminderPhoneStatus>{
    try{const status=await readPhoneAlertAvailability();return status.kind==='allowed'?{kind:'allowed',channel:status.task,timing:status.timing}:{kind:status.kind};}
    catch{return {kind:'unknown'};}
  }
  async function checkStudyReminderChoice(context:StudyReminderContext){
    if(deadlineLock.current||context.selected===null||!onVerifyCards||projectsSaving)return;
    if(studyReminderReviewRef.current!==context||!studyReminderContextCurrent(context)){say('Your saved study plan, settings or calendar changed. Close and ask again. Nothing changed.');return;}
    const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening('exam');
    try{
      const phone=context.edit?null:await readStudyPhone();
      if(serial!==deadlineSerial.current)return;
      const ok=await onVerifyCards(projects);
      if(serial!==deadlineSerial.current)return;
      if(!ok||studyReminderReviewRef.current!==context||!studyReminderContextCurrent(context)){say('Your saved study plan, settings or calendar changed. Reload Cards and ask again. Nothing changed.');setStudyReminderReview(null);return;}
      if(context.edit){
        if(context.choices[context.selected].session.complete){say('That study block is already marked studied. Choose another or close the edit. Nothing changed.');return;}
        setStudyReminderEditError('');composerRef.current?.blur();Keyboard.dismiss();setStudyReminderReview({...context,editorReady:true,result:null});revealNewTaskReview.current=true;requestAnimationFrame(()=>goToTaskReview());return;
      }
      if(!phone)return;
      const result=diagnoseStudyReminder(projects,context.request,context.choices[context.selected],context.source,phone,{owner:ownerId,today,zone:timeZone,now:new Date()});
      if(!result){say('I couldn’t verify that exact saved study block. Nothing changed.');setStudyReminderReview(null);return;}
      composerRef.current?.blur();Keyboard.dismiss();setStudyReminderReview({...context,result});
      revealNewTaskReview.current=true;requestAnimationFrame(()=>goToTaskReview());
    }catch{if(serial===deadlineSerial.current)say('I couldn’t verify the saved study reminder. Nothing changed.');}
    finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}
  }
  async function openEditFromDiagnosis(context:StudyReminderContext){
    if(!onSaveStudyReminder||deadlineLock.current||context.selected===null||context.choices[context.selected].session.complete||studyReminderReviewRef.current!==context||!studyReminderContextCurrent(context)||!onVerifyCards)return;
    const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening('exam');
    try{const ok=await onVerifyCards(projects);
      if(serial!==deadlineSerial.current)return;
      if(!ok||studyReminderReviewRef.current!==context||!studyReminderContextCurrent(context)){say('Your saved study plan, settings or calendar changed. Reload Cards and ask again. Nothing changed.');setStudyReminderReview(null);return;}
      setStudyReminderEditError('');setStudyReminderReview({...context,edit:{action:'review'},editorReady:true,result:null});revealNewTaskReview.current=true;requestAnimationFrame(()=>goToTaskReview());
    }catch{if(serial===deadlineSerial.current)say('I couldn’t verify that saved study block. Nothing changed.');}
    finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}
  }
  async function saveStudyReminderEdit(context:StudyReminderContext,change:{enabled:boolean;time:string}){
    if(!onSaveStudyReminder||!context.editorReady||context.selected===null||saving||sendLock.current||deadlineLock.current||projectsSaving||studyReminderReviewRef.current!==context||!studyReminderContextCurrent(context)){setStudyReminderEditError('The exact saved plan or calendar changed. Close and ask again. Nothing changed.');return false;}
    const origin=studyStatusScope.current,choice=context.choices[context.selected];
    const guard=()=>{const live=studyStatusScope.current;return studyReminderReviewRef.current===context&&live.active&&live.ready&&live.ownerId===origin.ownerId&&live.today===origin.today&&live.timeZone===origin.timeZone&&live.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
    sendLock.current=true;setSaving(true);setStudyReminderEditError('');
    try{
      const outcome=await onSaveStudyReminder({owner:context.owner,day:context.day,zone:context.zone,request:context.request,choice},change,guard);
      if(studyStatusScope.current.ownerId!==context.owner)return false;
      if('error'in outcome){setStudyReminderEditError(outcome.error);return false;}
      closeDeadlineChoices();setShowCardsLink(true);startFollowing(true);
      say(outcome.patch.reminderTime?'Saved the selected study reminder at '+outcome.patch.reminderTime+'. The study start uses that same clock. Other blocks were unchanged; phone delivery is not verified.':'Turned off only the selected study reminder. Its study start remains '+outcome.patch.plannedTime+'. Other blocks were unchanged.');
      return true;
    }catch{setStudyReminderEditError('Could not confirm the save. Check Cards before trying again.');return false;}
    finally{sendLock.current=false;setSaving(false);}
  }
  async function openNagReceiptReview(refresh=false){
    const scope=makeNagReceiptScope(ownerId,today,timeZone,new Date());
    if(!scope||!onReadNagReceipts||!active||offlineAgenda||agendaLoading||busy||taskError||(refresh&&nagReceiptLive.current.input.trim())){
      say('I couldn’t verify recent saved X messages right now. I won’t guess why I said something.');return;
    }
    const serial=++nagReceiptSerial.current;
    const current=()=>{const live=nagReceiptLive.current;return serial===nagReceiptSerial.current&&live.active&&live.ownerId===scope.owner&&live.today===scope.day&&live.timeZone===scope.zone&&!live.offlineAgenda&&!live.agendaLoading&&!live.busy&&!live.taskError&&profileDayKey(new Date(),scope.zone)===scope.day;};
    composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;
    setNagReceiptContext({scope,review:null,loading:true,error:false,serial});
    try{
      const review=await onReadNagReceipts(scope,current);
      if(!current()){if(serial===nagReceiptSerial.current)setNagReceiptContext({scope,review:null,loading:false,error:true,serial});return;}
      if(nagReceiptLive.current.input.trim()){setNagReceiptContext({scope,review:null,loading:false,error:true,serial});say('Kept what you typed. Refresh saved nudges when you’re ready.');return;}
      setNagReceiptContext({scope,review,loading:false,error:!review,serial});revealNewTaskReview.current=true;requestAnimationFrame(()=>goToTaskReview());
    }catch{if(serial===nagReceiptSerial.current)setNagReceiptContext({scope,review:null,loading:false,error:true,serial});}
  }
  function openStudyReminderSettings(){
    if(deadlineLock.current||learningDraftLive.current.input.trim()||!active||!ownerId||!onTaskReminderSettings?.()){say('Clear any unsent message and finish checking the saved reminder first. Nothing changed.');return;}
    closeDeadlineChoices();composerRef.current?.blur();Keyboard.dismiss();say('Here are the reminder controls. Nothing was switched on or off.');
  }
  function closeDeadlineChoices(){
    ++deadlineSerial.current;deadlineLock.current=false;setDeadlineOpening(false);setDeadlineChoices(null);setChapterChoices(null);setChapterEvidence(null);setStudyReminderReview(null);setStudyReminderEditError('');
  }
  useEffect(()=>{closeDeadlineChoices();return()=>{++deadlineSerial.current;deadlineLock.current=false;};},[ownerId,active]);
  async function openCardReview(card:ProjectCard,intent:CardReviewIntent){
    if(deadlineLock.current||!(intent.kind==='named-focus'?onNamedFocus:(intent.kind==='deadline'||intent.kind==='next-step'||intent.kind==='progress'||intent.kind==='file'||intent.kind==='check-in'||intent.kind==='completion'||intent.kind==='agenda-link')?onCardDeadline:intent.kind==='revision'?onRevisionBatch:(intent.kind==='learning-task'||intent.kind==='card-next-task')?onTaskCreationDraft:onLearningRoadmap)||!onVerifyCards||!projectsReady||busy||agendaLoading||offlineAgenda)return;
    const kind=choiceKind(intent),subject=kind==='revision'?'card':reviewLabel(kind);
    const seed=seedFor(card,intent,ownerId,today,timeZone);
    const exact=()=>{const live=deadlineLive.current;return live.active&&live.projectsReady&&live.ownerId===seed.owner&&live.today===seed.day&&live.timeZone===seed.zone&&
      profileDayKey(new Date(Date.now()),seed.zone)===seed.day&&!!verifyCardSeed(seed,live.ownerId,live.today,live.timeZone,live.projects);};
    if(!exact()){say('That '+subject+' or profile date changed. Open a new review. Nothing was saved.');closeDeadlineChoices();return;}
    const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening(kind);
    try{
      const ok=await onVerifyCards(projects);
      if(serial!==deadlineSerial.current)return;
      if(!ok||!exact()){say('Your saved '+subject+' or calendar changed. Reload Cards and ask again. Nothing was saved.');setShowCardsLink(true);setDeadlineChoices(null);return;}
      setDeadlineChoices(null);
      if('targetDay'in seed){
        const fromCard='nextTaskTitle'in seed;
        const title=fromCard?seed.nextTaskTitle:seed.step?.title;
        const minutes=fromCard?seed.minutes:seed.step?.minutes??null;
        if(!title){say(fromCard?'There is no task-sized next step saved on “'+card.title+'”. Open Cards to add or shorten it to 120 characters. Nothing was added.':'There is no ready learning step in “'+card.title+'”. Open the path to check its prerequisites. Nothing was added.');setShowCardsLink(true);return;}
        // The picker is intentionally closed while the exact read is pending;
        // deadlineLock prevents another action replacing the source.
        const guard=()=>serial===deadlineSerial.current&&exact()&&deadlineLive.current.active&&
          !learningDraftLive.current.agendaLoading&&!learningDraftLive.current.busy&&!learningDraftLive.current.taskError&&!learningDraftLive.current.offlineAgenda;
        const checked=await readLearningDay(seed.owner,seed.day,seed.zone,seed.targetDay,title,guard);
        if(serial!==deadlineSerial.current)return;
        if(!guard()||!checked){say('I couldn’t verify the saved date and '+(fromCard?'next step':'learning step')+'. Try again after Agenda loads. Nothing was added.');return;}
        if(checked.outcome==='duplicate'){
          setMessages(previous=>[...previous,{from:'x',text:'“'+title+'” already has '+(checked.saved?'a saved entry':'a routine plan')+' on '+formatProjectDate(seed.targetDay)+'. I won’t draft another copy.',learningDay:{owner:seed.owner,day:seed.day,zone:seed.zone,targetDay:seed.targetDay}}]);return;
        }
        if(!await onVerifyCards(projects)||!guard()){say('The '+(fromCard?'card':'project')+' or calendar changed. Ask again. Nothing was added.');return;}
        say('Here’s “'+title+'” from '+card.title+' for '+formatProjectDate(seed.targetDay)+'. Check the date and estimate. '+(fromCard?'This is a separate Agenda task; your card stays unchanged.':'This creates a separate Agenda task, not a learning checkmark.'));
        onTaskCreationDraft?.({title,kind:'one_off',clock:null,durationMinutes:minutes,targetDay:seed.targetDay,routineDays:null,...(fromCard?{cardNextSource:seed}:{learningSource:seed})},saved=>{
          startFollowing(true);setMessages(previous=>[...previous,{from:'x',text:'Saved “'+saved.task.title+'” for '+formatProjectDate(saved.task.target_day??saved.day)+'. '+(fromCard?'Your card is unchanged.':'Your learning progress is unchanged.'),learningDay:{owner:saved.owner,day:saved.day,zone:saved.zone,targetDay:saved.task.target_day??saved.day}}]);
        });
      }else if('agendaLinkQuery'in seed){
        composerRef.current?.blur();Keyboard.dismiss();
        say('I’ve opened the saved-task link review for “'+card.title+'”. Choose the exact Agenda entry before keeping the reference. No task or progress changes.');
        onCardDeadline?.(seed);
      }else if('focusMinutes'in seed){
        if(card.completed){say('That card is complete. Reopen it before starting another focus timer. Nothing changed.');return;}
        composerRef.current?.blur();Keyboard.dismiss();say('Here’s the focus timer. Review the time, then start only when you’re ready.');onNamedFocus?.(seed);
      }else if('completionAction'in seed){
        if(!!card.completed===(seed.completionAction==='complete')){say('That card already has the requested status. Nothing changed.');return;}
        composerRef.current?.blur();Keyboard.dismiss();say(seed.completionAction==='complete'?'Check the saved card and any remaining work before marking it complete.':'Check what will return to active planning before reopening the card.');onCardDeadline?.(seed);
      }else if('deadline'in seed){
        if(card.dueDate===seed.deadline){say('That '+subject+' already has '+formatProjectDate(seed.deadline)+' saved. Nothing changed.');return;}
        say('I’ve opened “'+card.title+'” with '+formatProjectDate(seed.deadline)+' as a draft. '+(subject==='exam'?'Check the exam and any study moves before saving.':'Review the new project date before saving. Other details stay the same.'));
        onCardDeadline?.(seed);
      }else if('checkInOn'in seed){
        if((card.checkInOn??'')===seed.checkInOn){say(seed.checkInOn?'That check-in date is already saved. Nothing changed.':'There is no saved check-in date on that card. Nothing changed.');return;}
        say(seed.checkInOn?'I can ask how “'+card.title+'” is going on '+formatProjectDate(seed.checkInOn)+'. Review the date first; your deadline stays the same.':'Here’s the check-in date for “'+card.title+'”. Review clearing it before saving. Your deadline stays the same.');
        onCardDeadline?.(seed);
      }else if('nextStep'in seed){
        if(card.nextStep===seed.nextStep){say('That next step is already saved. Nothing changed.');return;}
        say('Here’s the next step for “'+card.title+'”. Review it before saving. Your deadline and progress stay the same.');
        onCardDeadline?.(seed);
      }else if('fileReview'in seed){
        say('I’ve opened the file review for “'+card.title+'”. Choose the local text or Word file yourself, then pick the excerpt to review. I haven’t opened or saved anything.');
        onCardDeadline?.(seed);
      }else if('progressNote'in seed){
        if(seed.reportedStudy){
          if(hasSameProgressNote(card,seed.reportedStudy.date,seed.progressNote)){say('A note with that wording is already saved for that date. Review your records first. Nothing changed.');return;}
          composerRef.current?.blur();Keyboard.dismiss();say('Check the study date, minutes and note before saving. It stays separate from checked study and timers.');onCardDeadline?.(seed);return;
        }
        if(hasSameProgressNote(card,seed.day,seed.progressNote)){say('That progress note is already saved for today. Nothing changed.');return;}
        say('Here’s your note for “'+card.title+'”. Check it before saving to today’s progress history. It won’t mark anything complete.');
        onCardDeadline?.(seed);
      }else if('syllabusChapters'in seed){onCardDeadline?.(seed);
      }else if('revisionText'in seed){
        say('I’ve opened the recall cards for “'+card.title+'”. Review your questions and answers before saving.');
        onRevisionBatch?.(seed);
      }else{
        say(seed.template?'I’ve opened a teaching-preparation example for “'+card.title+'”. Change the steps for your class, then choose what to save.':'I’ve opened the learning roadmap for “'+card.title+'”. Review the steps and choose what to save.');
        onLearningRoadmap?.(seed);
      }
    }catch{if(serial===deadlineSerial.current){say('I couldn’t check the saved '+subject+'. Nothing was changed.');setDeadlineChoices(null);}}
    finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}
  }
  const [revisionTarget,setRevisionTarget]=useState<RecallNavigationSeed|null>(null),[openingDueRecall,setOpeningDueRecall]=useState(false);
  const recallTargetCurrent=useMemo(()=>projectsReady&&!!revisionTarget&&verifyRecallNavigationSeed(revisionTarget,ownerId,today,timeZone,projects),[projectsReady,revisionTarget,ownerId,today,timeZone,projects]);
  async function openDueRecall(){
    const seed=revisionTarget;
    if(!seed||openingDueRecall||!projectsReady||!onVerifyCards||!active)return;
    const exact=()=>{const live=deadlineLive.current;return live.active&&live.projectsReady&&live.ownerId===seed.owner&&live.today===seed.day&&live.timeZone===seed.zone&&
      profileDayKey(new Date(Date.now()),seed.zone)===seed.day&&verifyRecallNavigationSeed(seed,live.ownerId,live.today,live.timeZone,live.projects);};
    if(!exact()){setRevisionTarget(null);say('Your saved recall cards changed. Ask me again for what is due.');return;}
    const serial=++briefSerial.current;setOpeningDueRecall(true);
    try{
      const ok=await onVerifyCards(projects);
      if(serial!==briefSerial.current)return;
      if(!ok||!exact()){setRevisionTarget(null);say('I couldn’t verify the saved recall cards. Reload Cards and ask again. Nothing was changed.');return;}
      setRevisionTarget(null);
      if(onDueRecall)onDueRecall(seed);else onCards(isRecallWeekSeed(seed)||isMissedRecallSeed(seed)?undefined:seed.original.id);
    }catch{if(serial===briefSerial.current){setRevisionTarget(null);say('I couldn’t open the saved recall cards. Nothing was changed.');}}
    finally{setOpeningDueRecall(false);}
  }
  const [showError, setShowError] = useState(false);
  const sendLock = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const utilityScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const taskReviewAnchor=useRef<ComponentRef<typeof View>>(null);
  const taskReviewY=useRef<number|null>(null);
  const taskReviewJump=useRef<{attempt:number;until:number;align:()=>void;remaining:number}|null>(null);
  const revealNewTaskReview=useRef(false);
  const composerRef=useRef<ComponentRef<typeof TextInput>>(null);
  const quickButtonRef=useRef<ComponentRef<typeof Pressable>>(null);
  const historyButtonRef=useRef<ComponentRef<typeof Pressable>>(null);
  const [toolsOpen,setToolsOpen]=useState(false),[toolGroup,setToolGroup]=useState('today');
  const taskFileScope=JSON.stringify([ownerId,today,timeZone]);
  const [taskFileOpen,setTaskFileOpen]=useState<string|null>(null);
  const liveTaskFile=taskFileOpen===taskFileScope&&active;
  useEffect(()=>{setTaskFileOpen(null);},[taskFileScope,active]);
  const [pendingTemplate,setPendingTemplate]=useState<{text:string;hint?:string}|null>(null);
  const auxiliaryOpen=toolsOpen||historyOpen;
  const auxiliaryLive=useRef(auxiliaryOpen);auxiliaryLive.current=auxiliaryOpen;
  const [atLatest,setAtLatest]=useState(true);
  const scrollY=useRef(0),beforeTools=useRef({y:0,latest:true}),stickToLatest=useRef(true);
  const pendingScrollRestore=useRef<{y:number;latest:boolean}|null>(null);
  const latestScrollAttempt=useRef(0),reviewReturnGesture=useRef(0);
  type WebLatestJump={attempt:number;until:number;remaining:number;awaitingArrival:boolean;origin:number};
  const webJump=useRef<WebLatestJump|null>(null);
  // A content-follow intent is separate from the explicit Latest jump. A send
  // or a confirmed action can land before the browser/native layout catches
  // up. Never interpret that transient old content range as a reading gesture.
  type FollowPulse={attempt:number;until:number;remaining:number;explicit:boolean;anchor?:number};
  const autoFollow=useRef<FollowPulse|null>(null);
  const scrollActive=useRef(active);scrollActive.current=active;
  const nativeGeometry=useRef({y:0,height:0,view:0});

  const webFeed=()=>Platform.OS==='web'?(scroll.current as unknown as {getScrollableNode?:()=>HTMLElement|null}|null)?.getScrollableNode?.()??null:null;
  const maxScroll=(node:HTMLElement)=>Math.max(0,node.scrollHeight-node.clientHeight);
  const trackWebPosition=(node:HTMLElement)=>{
    scrollY.current=node.scrollTop;const reached=maxScroll(node)-node.scrollTop<10;
    stickToLatest.current=reached;setAtLatest(previous=>previous===reached?previous:reached);
  };
  const departed=(node:HTMLElement,anchor:number)=>Math.abs(node.scrollTop-Math.min(anchor,maxScroll(node)))>2&&maxScroll(node)-node.scrollTop>=10;
  const validFollow=(pulse:FollowPulse|null):pulse is FollowPulse=>!!pulse&&autoFollow.current===pulse&&
    latestScrollAttempt.current===pulse.attempt&&performance.now()<=pulse.until&&scrollActive.current&&
    stickToLatest.current&&!auxiliaryLive.current&&!pendingScrollRestore.current;
  function reconcileWebScroll(node:HTMLElement){
    if(auxiliaryLive.current){pinHiddenFeed();return;}
    if(pendingScrollRestore.current)return;
    const reviewJump=taskReviewJump.current;
    if(reviewJump&&reviewJump.attempt===latestScrollAttempt.current&&performance.now()<=reviewJump.until){
      if(reviewJump.remaining>0){reviewJump.remaining--;reviewJump.align();}
      return;
    }
    taskReviewJump.current=null;
    const pulse=autoFollow.current;
    if(validFollow(pulse)){
      const remaining=maxScroll(node)-node.scrollTop;
      if(remaining<10){pulse.anchor=node.scrollTop;trackWebPosition(node);return;}
      // For ordinary content growth, preserve a substantial reading
      // movement. After an explicit Send/Save the previous compositor
      // animation can move far without a new gesture, so geometry alone
      // cannot cancel that short receipt. Actual wheel/touch/key/pointer
      // input retires both kinds before the scroll event is delivered.
      if(!pulse.explicit&&pulse.anchor!==undefined&&departed(node,pulse.anchor)&&remaining>Math.min(160,node.clientHeight/3)){stopFollowing(node);return;}
      if(pulse.remaining>0){pulse.remaining--;scrollLatestNow(true,true);pulse.anchor=node.scrollTop;}
      return;
    }
    // A bounded explicit Latest receipt distinguishes an unacknowledged
    // compositor cancellation from residual motion after confirmed arrival.
    // Real wheel/touch/key/scrollbar input retires either receipt immediately.
    const jump=webJump.current,remaining=maxScroll(node)-node.scrollTop;
    if(jump){
      if(jump.attempt!==latestScrollAttempt.current||performance.now()>jump.until)webJump.current=null;
      else if(jump.awaitingArrival){
        // An instant command can only cancel the compositor animation;
        // the first reported position then remains far from the requested
        // end. Until arrival is observed, that is not evidence of a second
        // reading gesture. The input listeners still invalidate immediately.
        settleWebLatest(node,jump);return;
      }else if(remaining>Math.min(160,node.clientHeight/3)&&node.scrollTop<=jump.origin+2)webJump.current=null;
      else if(remaining>=10&&jump.remaining>0){
        // Chromium can report the instant target synchronously, then emit
        // an intermediate position still *toward* the target from the old
        // position. That is an incomplete arrival, even when the gap is
        // large. A new trip back to the origin is not that movement.
        jump.awaitingArrival=true;
        settleWebLatest(node,jump);return;
      }
    }
    // A grow-only layout notification leaves scrollTop unchanged. Do not
    // confuse it with a deliberate reading movement away from the bottom.
    if(stickToLatest.current&&!departed(node,scrollY.current)&&maxScroll(node)-node.scrollTop>=10)return;
    if(departed(node,scrollY.current))++latestScrollAttempt.current;
    trackWebPosition(node);
  }
  const stopFollowing=(node?:HTMLElement|null)=>{
    ++latestScrollAttempt.current;webJump.current=null;autoFollow.current=null;pendingScrollRestore.current=null;stickToLatest.current=false;
    if(node)trackWebPosition(node);
  };
  const startFollowing=(advance=false)=>{
    ++latestScrollAttempt.current;webJump.current=null;autoFollow.current=null;pendingScrollRestore.current=null;const node=webFeed();
    if(node)scrollY.current=node.scrollTop;
    stickToLatest.current=true;setAtLatest(true);
    if(advance&&scrollActive.current&&!auxiliaryLive.current)beginAutoFollow(true,true);
  };
  const pinHiddenFeed=()=>{
    const node=webFeed();if(!node||!auxiliaryLive.current)return;
    const target=Math.min(beforeTools.current.y,maxScroll(node));
    if(Math.abs(node.scrollTop-target)>1)node.scrollTop=target;
  };
  function restoreChatScroll(){
    const saved=beforeTools.current;pendingScrollRestore.current=saved;stickToLatest.current=saved.latest;setAtLatest(saved.latest);
  }
  function returnPanelFocus(ref:typeof quickButtonRef){
    if(Platform.OS==='web')requestAnimationFrame(()=>{(ref.current as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});
  }
  function closeQuickTools(restore=true,returnFocus=false){
    setToolsOpen(false);
    if(restore)restoreChatScroll();else pendingScrollRestore.current=null;
    if(returnFocus)returnPanelFocus(quickButtonRef);
  }
  function closeChatHistory(restore=true,returnFocus=false){
    setHistoryOpen(false);setHistoryBrowse(false);setHistoryConfirm(null);setHistoryReviewNotice('');
    if(restore)restoreChatScroll();else pendingScrollRestore.current=null;
    if(returnFocus)returnPanelFocus(historyButtonRef);
  }
  function prepareAuxiliaryPanel(){
    ++latestScrollAttempt.current;webJump.current=null;autoFollow.current=null;
    setPendingTemplate(null);if(Platform.OS!=='web')Keyboard.dismiss();
    // Switching between utilities retains the original conversation offset,
    // never the temporary utility panel's scroll position.
    if(auxiliaryOpen)return;
    const node=webFeed();
    // Freeze synchronously before React commits the utility viewport. A
    // throttled scroll/content event must not re-enable follow in that gap.
    auxiliaryLive.current=true;pendingScrollRestore.current=null;
    beforeTools.current=node?{y:node.scrollTop,latest:maxScroll(node)-node.scrollTop<10}:{y:scrollY.current,latest:atLatest};
    scrollY.current=beforeTools.current.y;stickToLatest.current=false;
  }
  function openQuickTools(){
    prepareAuxiliaryPanel();setHistoryOpen(false);setHistoryBrowse(false);setHistoryConfirm(null);setHistoryReviewNotice('');setToolsOpen(true);
  }
  function openChatHistory(){
    prepareAuxiliaryPanel();setToolsOpen(false);setHistoryBrowse(false);setHistoryConfirm(null);setHistoryReviewNotice('');setHistoryOpen(true);
  }
  function returnToOpenReview(){
    // Restore the review after the conversation is actually laid out again;
    // scrolling the short utility feed before it closes can miss the Save row.
    if(toolsOpen)closeQuickTools(false);else closeChatHistory(false);
    ++latestScrollAttempt.current;autoFollow.current=null;pendingScrollRestore.current={y:0,latest:true};stickToLatest.current=true;
  }
  function scrollLatestNow(interrupt=false,preserveFollow=false){
    const node=webFeed();
    if(node){
      const target=maxScroll(node);
      // Even when the current geometry reports the target, Chromium might
      // still have a compositor smooth scroll headed elsewhere. Force a
      // distinct instant target before the final instant scroll on explicit
      // Latest. Both happen in this event, never after the next user gesture.
      if(interrupt&&target>0)node.scrollTo({top:target-1,behavior:'instant'});
      node.scrollTo({top:target,behavior:'instant'});
      if(interrupt||Math.abs(node.scrollTop-target)>1)node.scrollTo({top:target,behavior:'instant'});
      if(interrupt||Math.abs(node.scrollTop-target)>1)node.scrollTop=target;
      if(!auxiliaryLive.current){
        if(preserveFollow){scrollY.current=node.scrollTop;if(target-node.scrollTop<10)setAtLatest(true);}
        else trackWebPosition(node);
      }
      return;
    }
    scroll.current?.scrollToEnd({animated:false});
  }
  function pulseFollow(pulse:FollowPulse,interrupt=false){
    if(!validFollow(pulse))return;
    const node=webFeed();
    if(node&&!pulse.explicit&&pulse.anchor!==undefined&&departed(node,pulse.anchor)&&maxScroll(node)-node.scrollTop>Math.min(160,node.clientHeight/3)){stopFollowing(node);return;}
    scrollLatestNow(interrupt,true);
    if(node)pulse.anchor=node.scrollTop;
  }
  function beginAutoFollow(interrupt=false,explicit=false){
    if(!scrollActive.current||auxiliaryLive.current||pendingScrollRestore.current||!stickToLatest.current)return;
    const settleMs=explicit?520:260;
    const pulse:FollowPulse={attempt:latestScrollAttempt.current,until:performance.now()+settleMs,remaining:explicit?5:3,explicit};
    autoFollow.current=pulse; pulseFollow(pulse,interrupt);
    // Native scrollToEnd is a command dispatched before the next layout pass.
    // Bounded retries handle asynchronous layout; the same receipt on web
    // handles an explicit send interrupting a compositor motion. Nothing wins
    // over a newer gesture, route or request.
    requestAnimationFrame(()=>pulseFollow(pulse,true));
    setTimeout(()=>pulseFollow(pulse,true),60);
    setTimeout(()=>pulseFollow(pulse,true),160);
    if(explicit)setTimeout(()=>pulseFollow(pulse,true),320);
    setTimeout(()=>{
      if(autoFollow.current!==pulse||latestScrollAttempt.current!==pulse.attempt||!scrollActive.current||auxiliaryLive.current||pendingScrollRestore.current)return;
      const node=webFeed();
      // Final bounded reconciliation for explicit send/confirmation only.
      // A new user gesture or route has already invalidated the receipt.
      // Never retry once the timer retires it.
      if(pulse.explicit&&stickToLatest.current&&node&&maxScroll(node)-node.scrollTop>=10)scrollLatestNow(true,true);
      autoFollow.current=null;
      if(node){trackWebPosition(node);return;}
      const g=nativeGeometry.current;
      if(g.view>0){const reached=g.height-g.view-g.y<10;stickToLatest.current=reached;setAtLatest(reached);}
    },settleMs);
  }
  function focusPromiseReview(){
    const request=promiseRecap,gesture=reviewReturnGesture.current;
    const stillCurrent=()=>{const live=learningDraftLive.current;return !!request&&promiseReviewLive.current===request&&live.active&&live.ownerId===ownerId&&live.today===today&&live.timeZone===timeZone&&!live.input.trim()&&reviewReturnGesture.current===gesture;};
    if(!stillCurrent())return;
    requestAnimationFrame(()=>{if(stillCurrent())goToTaskReviewGuarded(stillCurrent);});
  }
  function goToTaskReview(){goToTaskReviewGuarded(()=>true);}
  function goToTaskReviewGuarded(guard:()=>boolean){
    if(!guard()||!scrollActive.current||auxiliaryLive.current||!taskReviewAnchor.current)return;
    // A review can be taller than the viewport. End-of-conversation is
    // not its heading; navigate to the actual laid-out review instead.
    stopFollowing();const attempt=latestScrollAttempt.current;
    composerRef.current?.blur();Keyboard.dismiss();
    const node=webFeed();
    const anchor=taskReviewAnchor.current;
    const webAnchor=node?.querySelector(batchRows?'[data-testid="chat-task-batch"]':liveTaskFile?'[data-testid="task-list-file-panel"]':liveProgress?'[data-testid="chat-progress-batch"]':liveStudyStatus?(liveStudyStatus.kind==='chapter'?'[data-testid="chat-chapter-update-review"]':liveStudyStatus.kind==='learning'?'[data-testid="chat-learning-status-review"]':liveStudyStatus.kind==='learning-date'?'[data-testid="chat-learning-date-review"]':'[data-testid="chat-study-status-review"]'):mixed?'[data-testid="mixed-plan-hub"]':syllabus.review?'[data-testid="chat-syllabus-review"]':workload?'[data-testid="chat-workload-review-anchor"]':checkIn?'[data-testid="chat-check-in-anchor"]':chapterEvidence?'[data-testid="chapter-practice-evidence"]':studyReminderReview?'[data-testid="study-reminder-review"]':nagReceiptContext?'[data-testid="nag-receipt-review"]':promiseRecap?'[data-testid="chat-promise-review-anchor"]':'[data-testid="chat-workload-review-anchor"]') as HTMLElement|null|undefined;
    if(node&&typeof document!=='undefined'){
      const focused=document.activeElement as HTMLElement|null;
      if(focused&&(node.contains(focused)||['Go to task review','Go to task file review','Go to mixed plan review','Go to progress review','Go to study check','Go to learning check','Go to target date review','Go to chapter update','Go to syllabus review','Go to card review','Go to check-in review','Go to nudge review'].includes(focused.getAttribute('aria-label')??'')))focused.blur();
    }
    const align=()=>{
      if(!guard()||attempt!==latestScrollAttempt.current||!scrollActive.current||auxiliaryLive.current||taskReviewAnchor.current!==anchor)return;
      if(node&&webAnchor){
        const target=Math.max(0,Math.min(maxScroll(node),node.scrollTop+webAnchor.getBoundingClientRect().top-node.getBoundingClientRect().top-8));
        // Cancel older compositor motion from the send / reading movement
        // before anchoring. Do not use a smooth scroller here.
        if(target>0)node.scrollTo({top:target-1,behavior:'instant'});
        node.scrollTo({top:target,behavior:'instant'});node.scrollTop=target;
        scrollY.current=node.scrollTop;setAtLatest(maxScroll(node)-node.scrollTop<10);
      }else if(taskReviewY.current!==null){
        const y=Math.max(0,taskReviewY.current+6);scrollY.current=y;scroll.current?.scrollTo({y,animated:false});
      }
    };
    if(node){
      const receipt={attempt,until:performance.now()+350,align,remaining:4};
      taskReviewJump.current=receipt;
      align();
      setTimeout(()=>{
        if(taskReviewJump.current!==receipt||attempt!==latestScrollAttempt.current)return;
        align();taskReviewJump.current=null;
        if(webFeed()===node)trackWebPosition(node);
      },300);
    }else{
      align();
      // Wait once for a native keyboard/layout correction. A user drag,
      // new send, route change or closed review invalidates this attempt.
      requestAnimationFrame(align);setTimeout(align,180);
    }
  }
  function settleWebLatest(node:HTMLElement,jump:WebLatestJump){
    if(webJump.current!==jump||latestScrollAttempt.current!==jump.attempt||!scrollActive.current||
       auxiliaryLive.current||pendingScrollRestore.current||webFeed()!==node||performance.now()>jump.until)return;
    if(maxScroll(node)-node.scrollTop>=10&&jump.awaitingArrival&&jump.remaining>0){
      jump.remaining--;scrollLatestNow(true,true);
    }
    if(maxScroll(node)-node.scrollTop<10){
      jump.awaitingArrival=false;trackWebPosition(node);
      // After confirmed arrival preserve the existing short residual guard;
      // never allow pending-arrival retries to pull a later reader back.
      jump.until=Math.min(jump.until,performance.now()+150);
    }else{
      scrollY.current=node.scrollTop;setAtLatest(false);
    }
  }
  function latestMessage(){
    const node=webFeed();
    if(node&&typeof document!=='undefined'){
      const focused=document.activeElement as HTMLElement|null;
      // A removed focused Latest button or previously focused review option
      // can make the browser restore that element's scroll position.
      if(focused&&(node.contains(focused)||focused.getAttribute('aria-label')==='Jump to latest message'))focused.blur();
    }
    startFollowing();
    if(auxiliaryLive.current){pendingScrollRestore.current={y:0,latest:true};return;}
    // Scroll immediately and settle only if the compositor has not yet
    // acknowledged arrival. A new reading gesture invalidates the receipt.
    if(node){
      const exactAttempt=latestScrollAttempt.current;
      const jump:WebLatestJump={attempt:exactAttempt,until:performance.now()+520,remaining:5,awaitingArrival:true,origin:node.scrollTop};
      webJump.current=jump;
      scrollLatestNow(true,true);
      const reached=maxScroll(node)-node.scrollTop<10;
      if(reached){jump.awaitingArrival=false;jump.until=performance.now()+150;jump.remaining=2;trackWebPosition(node);}
      else{
        // Only a failed immediate arrival needs another command. A normal
        // instant jump has no delayed writes. Retry after compositor/layout
        // has had a chance to acknowledge cancellation, not in a tight loop.
        setAtLatest(false);
      }
      const retry=()=>{if(jump.awaitingArrival)settleWebLatest(node,jump);};
      requestAnimationFrame(retry);setTimeout(retry,60);setTimeout(retry,160);if(!reached)setTimeout(retry,320);
      setTimeout(()=>{
        if(latestScrollAttempt.current!==exactAttempt||auxiliaryLive.current||pendingScrollRestore.current||webFeed()!==node)return;
        webJump.current=null;trackWebPosition(node);
      },reached?180:540);
      return;
    }
    scrollLatestNow(true);
    beginAutoFollow();
  }
  useLayoutEffect(()=>{
    if(!active)return;
    // Utilities have their own viewport. The conversation remains mounted at
    // its real height and never borrows the short utility panel's scroll range.
    if(auxiliaryOpen){pinHiddenFeed();utilityScroll.current?.scrollTo({y:0,animated:false});return;}
    const saved=pendingScrollRestore.current;
    if(!saved)return;
    let anchor:number|undefined;
    const restore=()=>{
      if(auxiliaryLive.current||pendingScrollRestore.current!==saved)return;
      const node=webFeed();
      if(node){
        if(anchor!==undefined&&departed(node,anchor)){stopFollowing(node);return;}
        const target=saved.latest?maxScroll(node):Math.min(saved.y,maxScroll(node));
        if(Math.abs(node.scrollTop-target)>1)node.scrollTop=target;anchor=node.scrollTop;scrollY.current=anchor;return;
      }
      if(saved.latest)scroll.current?.scrollToEnd({animated:false});else scroll.current?.scrollTo({y:saved.y,animated:false});
    };
    // As the real feed never collapses, layout-time restore is sufficient on
    // web; the bounded subsequent correction handles a native layout update.
    restore();
    requestAnimationFrame(()=>{
      restore();requestAnimationFrame(()=>{
        restore();if(pendingScrollRestore.current===saved&&!auxiliaryLive.current){pendingScrollRestore.current=null;const node=webFeed();if(node)trackWebPosition(node);else{stickToLatest.current=saved.latest;setAtLatest(saved.latest);}}
      });
    });
  },[toolsOpen,historyOpen,active]);
  useEffect(()=>{
    if(!active)return;const node=webFeed();if(!node)return;
    const gesture=()=>{if(!auxiliaryLive.current){++reviewReturnGesture.current;++latestScrollAttempt.current;webJump.current=null;autoFollow.current=null;pendingScrollRestore.current=null;stickToLatest.current=false;}};
    const keyboard=(event:KeyboardEvent)=>{const target=event.target as HTMLElement|null;if(target?.matches('input,textarea,[contenteditable="true"]'))return;if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))gesture();};
    // React Native Web intentionally throttles its synthetic onScroll. A
    // jump followed straight away by another reading movement can therefore
    // miss the final event. Observe the actual scroll container on web too.
    const sync=()=>reconcileWebScroll(node);
    const oldAnchor=node.style.overflowAnchor;node.style.overflowAnchor='none';
    node.addEventListener('scroll',sync,{passive:true});
    node.addEventListener('scrollend',sync,{passive:true});
    node.addEventListener('wheel',gesture,{passive:true});node.addEventListener('pointerdown',gesture,{passive:true});node.addEventListener('touchmove',gesture,{passive:true});node.addEventListener('keydown',keyboard);
    return()=>{node.style.overflowAnchor=oldAnchor;node.removeEventListener('scroll',sync);node.removeEventListener('scrollend',sync);node.removeEventListener('wheel',gesture);node.removeEventListener('pointerdown',gesture);node.removeEventListener('touchmove',gesture);node.removeEventListener('keydown',keyboard);};
  },[active]);
  useEffect(()=>{scrollActive.current=active;if(!active){++latestScrollAttempt.current;webJump.current=null;autoFollow.current=null;if(toolsOpen)closeQuickTools(true);if(historyOpen)closeChatHistory(true);setPendingTemplate(null);}return()=>{scrollActive.current=false;autoFollow.current=null;++latestScrollAttempt.current;};},[active]);
  useEffect(()=>{
    if(guideOpen||!auxiliaryOpen||!active||Platform.OS!=='web'||typeof document==='undefined')return;
    // RN Web TextInput can consume keyboard bubbling. Capture this utility's
    // Escape before it reaches the search field, but leave active IME composition alone.
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();if(toolsOpen)closeQuickTools(true,true);else closeChatHistory(true,true);}};
    document.addEventListener('keydown',escape,true);return()=>document.removeEventListener('keydown',escape,true);
  },[toolsOpen,historyOpen,active,guideOpen]);
  const useTemplate=(text:string,hint?:string)=>{
    setPendingTemplate(null);setInput(text);if(hint)say(hint);
    latestMessage();requestAnimationFrame(()=>composerRef.current?.focus());
  };
  const fillComposer=(text:string,hint?:string)=>{
    if(input.trim()&&input!==text){setPendingTemplate({text,hint});return;}
    useTemplate(text,hint);
  };

  const openBriefCard=(id:string,type?:ProjectHorizonEntry['type'],stepId?:string)=>{
    if(!briefContext||briefStale||!onVerifyCards||!(briefContext.request.range?horizonRows?.days.some(group=>group.entries.some(entry=>entry.cardId===id&&(!type||entry.type===type)&&(type!=='target'||entry.type==='target'&&entry.target.canOpen&&entry.target.stepId===stepId))):briefRows.some(row=>row.id===id)))return;
    const serial=++briefSerial.current,scope=briefScope,verified=briefContext.verifiedSnapshot;
    void onVerifyCards(projects).then(ok=>{if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
      if(ok&&(!briefContext.request.deadlineOnly||archiveLive.current.projectsReady&&!archiveLive.current.projectsSaving&&!archiveLive.current.busy)&&(verified===undefined||latestBriefSnapshot.current===verified&&profileDayKey(new Date(Date.now()),timeZone)===today)){setBriefContext(null);if(type==='target'&&stepId)onCards(id,true,false,true,stepId,'target-review');else onCards(id,type==='check-in'||!!briefContext.request.relatedTasks||!!briefContext.request.deadlineOnly,type==='check-in'||!!briefContext.request.relatedTasks||!!briefContext.request.deadlineOnly);}
      else {if(briefContext.request.deadlineReview||briefContext.request.important||briefContext.request.relatedTasks||briefContext.request.deadlineOnly){setBriefContext(null);setShowCardsLink(true);}say('The saved cards changed. Reload Cards before choosing a card.');}
    }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t verify that card.');});
  };
  const say = (text: string, recall?:MemoryEntry[],topicRecall=false) => setMessages((previous) => [...previous, {from:'x',text,recall,topicRecall}]);
  const memoryIdentity=JSON.stringify([ownerId,today,timeZone,active,memoryReady,memories]);
  const memoryIdentityRef=useRef(memoryIdentity);memoryIdentityRef.current=memoryIdentity;
  const currentRecall=(note:MemoryEntry)=>memoryReady&&profileDayKey(new Date(),timeZone)===today&&memories.some(item=>memoryNoteStatus(item,today)==='chat'&&sameMemoryNote(item,note));
  const verifyRecall=async(serial:number,identity:string)=>{
    if(!active||!memoryReady||!ownerId||profileDayKey(new Date(),timeZone)!==today)return false;
    const ok=await onVerifyMemory(JSON.stringify(memories)).catch(()=>false);
    return ok&&moveSerial.current===serial&&memoryIdentityRef.current===identity&&profileDayKey(new Date(),timeZone)===today;
  };
  const reviewRecalledNote=async(note:MemoryEntry)=>{
    if(routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
    const serial=++moveSerial.current,identity=memoryIdentity;
    if(!currentRecall(note)||!await verifyRecall(serial,identity)){if(serial===moveSerial.current&&moveIdentityRef.current===moveIdentity)say('That note is no longer verified. Open X’s memory to check the current copy.');return;}
    onMemory(note);
  };
  const [chapterTarget,setChapterTarget]=useState<string|null>(null);
  const syllabus=useChatSyllabusReview(ownerId,projects,projectsReady&&!busy,onCaptureSyllabus,say,setChapterTarget);
  // The visible entry and the typed mixed planner must agree on readiness.
  // An early request must not silently create a partial plan while the
  // signed-in Agenda or saved cards are still hydrating.
  const mixedPlanReady=()=>active&&batchReady&&syllabus.loaded&&projectsReady&&!!historyProjects&&!projectsSaving&&!busy&&!agendaLoading&&!taskError&&profileDayKey(new Date(),timeZone)===today;

  const learningDraftLive=useRef({projects,tasks,ownerId,today,timeZone,active,projectsReady,agendaLoading,busy,taskError,offlineAgenda,blocked:false,input:''});
  learningDraftLive.current={projects,tasks,ownerId,today,timeZone,active,projectsReady,agendaLoading,busy,taskError,offlineAgenda,
    blocked:!!(liveProgress||mixed||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||cardReviewOpen||deadlineLock.current||routineReview||routineLock.current),input};

  const sayAction=(reaction:ChatActionReaction)=>setMessages(previous=>[...previous,{from:'x',text:chatActionReply(reaction,previous.filter(m=>m.from==='x').map(m=>m.text),voice)}]);
  useEffect(()=>{
    if(!statusCheck||saving||busy||agendaLoading)return;
    const check=statusCheck;
    let cancelled=false;const abort=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    const current=()=>!cancelled&&statusContext.current.active&&statusContext.current.ownerId===check.owner&&
      statusContext.current.today===check.day&&statusContext.current.timeZone===check.zone&&profileDayKey(new Date(Date.now()),check.zone)===check.day;
    const finish=(verified:boolean)=>{
      if(cancelled)return;
      cancelled=true;clearTimeout(timer);abort.abort();
      if(!statusContext.current.active||statusContext.current.ownerId!==check.owner){setStatusCheck(null);return;}
      sayAction(verified?{kind:check.desired==='done'?'task_done':'task_pending',title:check.title}:{kind:'status_unknown'});
      if(check.batchIndex!==undefined){
        const index=check.batchIndex;
        setStatusReview(previous=>verified&&previous?.batch&&previous.batch.owner===check.owner&&previous.day===check.day&&previous.batch.zone===check.zone?{...previous,batch:{...previous.batch,confirmed:[...previous.batch.confirmed.filter(row=>row.index!==index),{index,id:check.id}]}}:null);
      }
      setStatusCheck(null);
    };
    timer=setTimeout(()=>finish(false),10000);
    void (async()=>{
      let verified=false;
      try{
        if(supabase&&current()){
          const before=await supabase.auth.getSession();
          if(!before.error&&before.data.session?.user.id===check.owner&&current()){
            // A silent whole-Agenda refresh can be superseded by another
            // refresh. Confirm this exact occurrence from the owner-scoped
            // canonical source, not a possibly stale rendered list.
            const {data,error}=await supabase.from('task_occurrences').select('id,user_id,task_id,occurrence_date,status')
              .eq('user_id',check.owner).eq('id',check.id).eq('task_id',check.taskId).eq('occurrence_date',check.day).limit(2).abortSignal(abort.signal);
            const after=await supabase.auth.getSession();
            const row=Array.isArray(data)&&data.length===1?data[0]:null;
            verified=!error&&!after.error&&after.data.session?.user.id===check.owner&&current()&&
              row?.id===check.id&&row?.user_id===check.owner&&row?.task_id===check.taskId&&row?.occurrence_date===check.day&&row?.status===check.desired;
          }
        }
      }catch{/* A failed read cannot confirm a change. */}
      finish(verified);
    })();
    return()=>{cancelled=true;clearTimeout(timer);abort.abort();};
  },[statusCheck,saving,busy,agendaLoading,ownerId,today,timeZone,active]);
  const cancelAI=()=>{
    aiRequest.current?.abort(); aiRequest.current=null;setAIPending(false);setAIOffer(null);setLocalConversation(null);setLocalQuiz(null);setQuizChoice(null);setQuizChecked(false);
  };
  useEffect(()=>{
    aiRequest.current?.abort();aiRequest.current=null;setAIPending(false);setAIOffer(null);setLocalConversation(null);setLocalQuiz(null);setQuizChoice(null);setQuizChecked(false);
    return ()=>{aiRequest.current?.abort();aiRequest.current=null;};
  },[active,aiIdentity]);
  const useAI=async()=>{
    if(routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||!active||!aiConfig || !aiOffer || (!canDraftToday(aiOffer)&&!localStudyRequest(aiOffer)&&!localConversationRequest(aiOffer))|| aiRequest.current || draft || workload || batchRows || dailyReview || statusReview || statusCheck || catchUpOpen || checkIn || syllabus.review || syllabus.saving || busy || saving)return;
    const conversationRequest=localConversationRequest(aiOffer);
    if(conversationRequest&&(learningDraftLive.current.blocked||liveStudyStatus||archiveContext||breakRef.current))return;
    if((parseChatLearningDate(conversationRequest??localStudyRequest(aiOffer)?.topic??aiOffer,today)||parseChatProjectTaskLink(conversationRequest??localStudyRequest(aiOffer)?.topic??aiOffer,today))){setAIOffer(null);say('Keep that request in the private planner review. Nothing was sent.');return;}
    const controller=new AbortController();
    aiRequest.current=controller;setAIPending(true);
    const identity=aiIdentity,message=aiOffer;setAIOffer(null);
    const studyRequest=localStudyRequest(message);
    const result=conversationRequest?await askLocalConversationAI(aiConfig,message,controller.signal):studyRequest?await askLocalStudyAI(aiConfig,message,controller.signal):await askLocalPlannerAI(aiConfig,message,controller.signal);
    if(aiRequest.current!==controller || controller.signal.aborted||latestAIIdentity.current!==identity)return;
    aiRequest.current=null;setAIPending(false);
    if(result.kind==='draft'){
      setDraft({calendar:{owner:ownerId,day:today,zone:timeZone},title:result.title,duration:result.durationMinutes===null?'':String(result.durationMinutes),day:today});setShowError(false);
      say('Local AI suggested a task for today. Check the title and adjust the duration before saving. Nothing was added.');
    }else if(result.kind==='reply'&&conversationRequest){
      // Keep the exact exchange ephemeral: never add these words to X's
      // saved conversation, its social seed, memories, or planner intents.
      setLocalConversation({message:conversationRequest,reply:result.reply});startFollowing(true);
    }else if(result.kind==='explanation'){
      say('Local AI explanation (unverified; check against your course notes):\n'+result.explanation);
    }else if(result.kind==='quiz'){
      setLocalQuiz(result);setQuizChoice(null);setQuizChecked(false);say('Your local model drafted a practice question. Its answer is not verified against your course notes. Nothing is saved or scored in your account.');
    }else if(result.kind==='unavailable'){
      say('The local AI could not respond. You can still use every rule-based planner action without it. Nothing was saved.');
    }else if(conversationRequest)say('The local model did not return a valid conversational reply. Nothing was saved.');
    else if(studyRequest)say('The local model did not return a valid explanation or practice question. Try again with a specific topic. Nothing was saved.');
    else say('Local AI could not identify one unscheduled task for today. Try “Add: task name” or use Agenda. Nothing was saved.');
  };
  const openMove = (move: ChatMoveSeed) => {
    setMoveChoices([]);
    if(!active||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today||move.owner!==ownerId||move.today!==today||move.zone!==timeZone){say('Your account or calendar changed. Ask me again for the task.');return;}
    // A modal entered from the focused composer can return to an older
    // scroll offset or restore its IME. The explicit review/confirm owns
    // one bounded latest-message receipt, not a persistent scroll lock.
    if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
    onPreviewReviewedMove(move,notice=>{
      if(moveIdentityRef.current!==moveIdentity)return;
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      startFollowing(true);say(notice);
      // Modal focus restoration happens *after* the save callback. In a
      // reduced-motion browser it can restore an older conversation offset
      // after the initial follow pulse. Wait for this specific modal to leave,
      // then follow the exact returned receipt once, unless the person has
      // begun reading/typing, opened a tool, sent another message or left.
      const serial=moveSerial.current,gesture=reviewReturnGesture.current;
      const current=()=>scrollActive.current&&moveIdentityRef.current===moveIdentity&&moveSerial.current===serial&&reviewReturnGesture.current===gesture&&!auxiliaryLive.current;
      const settle=()=>{
        if(!current())return;
        startFollowing(true);scrollLatestNow(true,true);
      };
      if(Platform.OS==='web'&&typeof document!=='undefined'){
        let checks=0;
        const afterDismiss=()=>{
          if(!current())return;
          if(document.querySelector('[data-testid="reviewed-one-off-editor"]')){
            if(++checks<15)setTimeout(afterDismiss,60);
            return;
          }
          requestAnimationFrame(()=>requestAnimationFrame(settle));
        };
        requestAnimationFrame(afterDismiss);
      }else setTimeout(settle,220);
    });
  };
  const openRoutine=async(request:ChatRoutineRequest,sources:ReviewedRoutineSource[],source:ReviewedRoutineSource)=>{
    if(routineLock.current)return;
    if(!active||!routineContext.current.ready||!supabase||!(request.stop?onPreviewRoutineStop:onPreviewRoutineEdit)||profileDayKey(new Date(Date.now()),timeZone)!==today){closeRoutineReview();say('I can’t verify the saved routine or calendar right now. Nothing changed.');return;}
    const serial=++routineSerial.current,identity=moveIdentity,client=supabase;
    const current=()=>serial===routineSerial.current&&identity===moveIdentityRef.current&&routineContext.current.ready;
    routineLock.current=true;setRoutineOpening(true);
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{
      const before=await client.auth.getSession();
      if(!current())return;
      if(before.error||before.data.session?.user.id!==ownerId)throw Error('account');
      const {data,error}=await client.from('tasks').select('id,user_id,title,kind,effort,important,schedule_time,duration_min,recurrence,routine_start_date,offline_revision,archived_at')
        .eq('user_id',ownerId).eq('kind','routine').is('archived_at',null).limit(501).abortSignal(controller.signal);
      const after=await client.auth.getSession();if(!current())return;
      if(error||controller.signal.aborted||after.error||after.data.session?.user.id!==ownerId)throw Error('lookup');
      const live=parseLiveRoutineSources(data,ownerId,today,timeZone,request.title),local=matchingRoutineSources(routineContext.current.routines,request.title,ownerId,today,timeZone);
      if(!live)throw Error('Unverified routine lookup');
      if(!local||!sameRoutineSources(sources,live)||!sameRoutineSources(sources,local)||profileDayKey(new Date(Date.now()),timeZone)!==today){
        closeRoutineReview();say('That routine or its matching choices changed. Refresh Agenda and ask again. Nothing changed.');return;
      }
      if(request.stop){
        const review=makeReviewedRoutineStop(editableRoutineSource(source),ownerId,today,timeZone,Crypto.randomUUID());
        closeRoutineReview();composerRef.current?.blur();if(Platform.OS!=='web')Keyboard.dismiss();
        if(!review||!onPreviewRoutineStop?.(review,()=>{
          const live=routineContext.current;
          if(live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&profileDayKey(new Date(),live.zone)===live.day)
            say('Stopped “'+review.source.title+'”. Completed and closed history stays.');
        })){say('The saved routine or calendar changed before the review opened. Nothing stopped.');return;}
        say('I opened the stop review in Agenda for “'+source.title+'”. Read what will be removed before confirming. Nothing stopped yet.');return;
      }
      closeRoutineReview();
      const seed:ChatRoutineSeed={owner:ownerId,today,zone:timeZone,source,proposal:request.proposal};
      if(!onPreviewRoutineEdit?.(seed,saved=>{if(moveIdentityRef.current===identity&&saved.task.series?.id===source.id)say('I’ve saved the reviewed future routine for “'+saved.task.title+'”. Today’s existing entry stays.');})){say('The calendar changed before the editor opened. Nothing changed.');return;}
      say('Here’s your saved routine. Review its future days and time; nothing changes until you save.');
    }catch{if(serial===routineSerial.current&&identity===moveIdentityRef.current){closeRoutineReview();say('I couldn’t verify that routine. Refresh Agenda and try again. Nothing changed.');}}
    finally{clearTimeout(timer);if(serial===routineSerial.current){routineLock.current=false;setRoutineOpening(false);}}
  };
  const suggestWork = (until: number,skipPreference=false) => {
    keepStudyOffer(null);keepCheckInAdvice(null);setRestOfferUntil(null);setRestOfferEnds(null);
    const current = new Date();
    if (until <= current.getTime()) {
      say('That window has passed. How much time do you have now?');
      return;
    }
    // A timed study session can be just as fixed as an Agenda entry.
    // Don't offer work when either source is unavailable or mid-save.
    if (!projectsReady || projectsSaving || !protectedReady || offlineAgenda || agendaLoading || busy || taskError ||profileDayKey(current,timeZone)!==today) {
      say('I can’t check all your commitments yet. Try again after they load. Nothing moved.');
      return;
    }
    const remaining = until - current.getTime();
    const choice = chooseFreeTimeActivity(tasks,projects,current,new Date(until), {
      reserveFirstMinutes: skipPreference ? 0 : restPreference,
      commitments: protectedBlocks,timeZone,
    });
    if(choice.reservedRestMinutes){
      setRestOfferUntil(until);
      if(choice.kind==='task'||choice.kind==='study'||choice.kind==='learning')setRestOfferEnds(current.getTime()+choice.reservedRestMinutes*60000);
    }
    if (choice.kind === 'rest_buffer') say('Your rest preference covers this gap. I haven’t scheduled any work.');
    else if (choice.kind === 'task') {
      sayAction({kind:'work_suggestion',title:choice.task.title,minutes:choice.task.duration_min!,restMinutes:choice.reservedRestMinutes??0});
      const advice=makeDirectTaskAdvice(choice,tasks,{at:current.getTime(),until,restEndsAt:current.getTime()+(choice.reservedRestMinutes??0)*60000,zone:timeZone});
      if(advice&&onOpenCheckInAdvice){
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();startFollowing(true);}
        keepCheckInAdvice({owner:ownerId,day:today,zone:timeZone,advice});
      }
    }
    else if(choice.kind==='study'){
      // The actionable result owns the viewport, not the input keyboard.
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();startFollowing(true);}
      const card=projects.find(c=>c.id===choice.cardId),seed=card&&makeStudyFocusSeed(ownerId,today,timeZone,card,choice.session);
      const rest=choice.reservedRestMinutes??0;
      say((rest?'After '+rest+' minutes to rest, ':'')+'“'+(choice.session.topic||choice.exam)+'” fits ('+choice.session.minutes+' min). '+(choice.nearDeadline?'That exam is close. ':'')+'It’s a saved study block, not a new appointment. Nothing moved.');
      const advice=makeDirectGapAdvice(choice,tasks,{at:current.getTime(),until,restEndsAt:current.getTime()+rest*60000,zone:timeZone});
      if(seed&&advice&&onFocusStudy&&onVerifyDirectGap)keepStudyOffer({kind:'study',seed,gap:{owner:ownerId,day:today,zone:timeZone,advice},choice});
    }
    else if(choice.kind==='learning'){
      // Native 10109528 captured the IME over the Open button; old UIA
      // bounds let a tap hit Gboard. Release input before showing the offer.
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();startFollowing(true);}
      const rest=choice.reservedRestMinutes??0;
      say((rest?'After '+rest+' minutes to rest, ':'')+'“'+choice.step.title+'” fits ('+choice.step.minutes+' min). It’s a ready step in '+choice.project+'. Nothing is scheduled or checked.');
      const advice=makeDirectGapAdvice(choice,tasks,{at:current.getTime(),until,restEndsAt:current.getTime()+rest*60000,zone:timeZone});
      if(advice&&onVerifyDirectGap)keepStudyOffer({kind:'learning',gap:{owner:ownerId,day:today,zone:timeZone,advice},choice});
    }
    else if(choice.kind==='focus_in_progress'){if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}say('Your focus timer for “'+choice.title+'” is still running. I won’t suggest another task until it ends or you pause it.');}
    else if(choice.kind==='study_clock_review')say('A saved study time needs review. I won’t fill that gap.');
    else if (choice.kind === 'missing_duration') say('I need a time estimate to know what fits. You can add one in Agenda.');
    else if(choice.kind==='unknown_commitment')say(choice.reason==='time'?'I can’t confirm the time for “'+choice.task.title+'”. Let’s leave the gap free.':'I don’t know when “'+choice.task.title+'” ends. I won’t squeeze anything else in.');
    else if (choice.kind === 'next_commitment'){
      const protectedConflict=protectedBlocks.find(block=>Date.parse(block.starts_at)<now.getTime()+remaining&&Date.parse(block.ends_at)>now.getTime());
      if(protectedConflict)say('You’ve set aside time for “'+protectedConflict.title+'”. Nothing else fits around it right now.');
      else sayAction({kind:'no_fit'});
    }
    else say('Nothing on today’s list fits. No need to fill the gap.');
  };

  const requestRestFollow=()=>{
    if(restOfferUntil===null||restOfferEnds===null||!restAllowedNow()||!active)return;
    const next=makeRestFollowUp(ownerId,today,timeZone,Date.now(),restOfferUntil,restOfferEnds);
    if(!next){setRestOfferUntil(null);setRestOfferEnds(null);say('That little window is already ending. Let’s leave it free.');return;}
    if(adviceRef.current?.advice.mode==='direct-gap')keepCheckInAdvice(null);
    restFollowRef.current=next;setRestFollowUp(next);setRestFollowUpReady(null);setRestOfferUntil(null);setRestOfferEnds(null);
    say('Alright, I’ll check in when that bit of rest is over, if you keep this chat open. No phone alarm, and nothing gets scheduled.');
  };
  useEffect(()=>{
    if(!active||!restAllowedNow()){cancelRestFollow();return;}
    if(!restFollowRef.current)return;
    const advance=()=>{
      const follow=restFollowRef.current;if(!follow)return;
      const status=restFollowUpState(follow,ownerId,today,timeZone,Date.now());
      if(status==='expired'||!restAllowedNow()||!isAppForeground()||(Platform.OS==='web'&&typeof document!=='undefined'&&document.visibilityState==='hidden')){cancelRestFollow();return;}
      if(liveProgress||mixed||status!=='ready'||input.trim()||routineReview||routineOpening||cardReviewOpen||deadlineOpening||archiveContext||archiveChecking||draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||saving||busy||breakGame)return;
      restFollowRef.current=null;setRestFollowUp(null);setRestFollowUpReady(follow);
      say('That bit of rest is over. Still free, or would you rather stay put? Your call.');
    };
    advance();
    const id=setInterval(advance,1000);
    return()=>clearInterval(id);
  },[liveProgress,mixed,active,restCheckInAllowed,restQuietHours?.start,restQuietHours?.end,restFollowUp,ownerId,today,timeZone,input,draft,workload,batchRows,dailyReview,statusReview,statusCheck,catchUpOpen,checkIn,syllabus.review,syllabus.saving,saving,busy,breakGame,deadlineChoices,chapterChoices,chapterEvidence,studyReminderReview,nagReceiptContext,deadlineOpening,routineReview,routineOpening,archiveContext,archiveChecking]);
  useEffect(()=>{
    if(restFollowUpReady&&(!active||!restAllowedNow()||restFollowUpState(restFollowUpReady,ownerId,today,timeZone,Date.now())==='expired'))setRestFollowUpReady(null);
  },[active,restCheckInAllowed,restQuietHours?.start,restQuietHours?.end,restFollowUpReady,ownerId,today,timeZone,now]);
  useEffect(()=>{
    const sub=AppState.addEventListener('change',state=>{if(state!=='active')cancelRestFollow()});
    const hidden=()=>{if(document.visibilityState==='hidden')cancelRestFollow()};
    if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',hidden);
    return()=>{sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',hidden)};
  },[]);
  const refreshRestSuggestion=async(follow:RestFollowUp)=>{
    if(refreshRestRef.current)return;
    setRestFollowUpReady(null);
    if(restFollowUpState(follow,ownerId,today,timeZone,Date.now())!=='ready'||!restAllowedNow()||!onRefreshRestPlan){
      say('I can’t verify this window now. It’s fine to leave it free.');return;
    }
    refreshRestRef.current=true;const generation=++restGeneration.current;
    try{await onRefreshRestPlan();if(restGeneration.current===generation)setRestSuggestionPending(follow);}
    catch{if(restGeneration.current===generation)say('Couldn’t check the current plan. Keep the time free for now.');}
    finally{refreshRestRef.current=false;}
  };
  useEffect(()=>{
    if(!restSuggestionPending)return;
    const pending=restSuggestionPending;
    setRestSuggestionPending(null);
    if(liveProgress||mixed||!active||!restAllowedNow()||restFollowUpState(pending,ownerId,today,timeZone,Date.now())!=='ready'||routineReview||routineOpening||cardReviewOpen||deadlineOpening||archiveContext||archiveChecking||draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||breakGame)return;
    suggestWork(pending.until,true);
  },[restSuggestionPending,liveProgress,mixed,active,restCheckInAllowed,restQuietHours?.start,restQuietHours?.end,ownerId,today,timeZone,draft,workload,batchRows,dailyReview,statusReview,statusCheck,catchUpOpen,checkIn,syllabus.review,breakGame,deadlineChoices,chapterChoices,chapterEvidence,studyReminderReview,nagReceiptContext,deadlineOpening,routineReview,routineOpening,archiveContext,archiveChecking]);
  const resolveWindow = (preference: 'work' | 'rest' | 'leave') => {
    if (freeUntil === null) return;
    setFreeUntil(null);
    if (preference === 'work') suggestWork(freeUntil);
    else if (preference === 'rest') sayAction({kind:'rest'});
    else sayAction({kind:'leave_open'});
  };

  const openBreak=(kind:BreakGameKind)=>{
    if(adviceRef.current?.advice.mode==='direct-gap')keepCheckInAdvice(null);
    setBreakMenu(false);keepBreak(startBreakGame(kind,breakStarts.current[kind]++));setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
    say(kind==='riddles'?'Right. No pressure, just a few riddles.':'Alright, I’ll give you three statements. Find the one that’s false.');
  };
  const answerBreak=(id:string,choice:number)=>{
    if(!active||!breakRef.current)return;
    const current=breakRef.current,round=breakRound(current),next=answerBreakGame(current,id,choice);
    if(!round||!next)return;
    keepBreak(next);
    setMessages(previous=>[...previous,{from:'you',text:round.choices[choice]},{from:'x',text:(choice===round.answer?'You got it. ':'Nice try! ')+round.explanation}]);
  };
  const continueBreak=(id:string)=>{
    if(!active||!breakRef.current)return;
    const current=breakRef.current;
    if(breakRound(current)?.id!==id)return;
    const next=nextBreakGame(current,id);keepBreak(next);
    if(!next)say('That’s all the rounds for now. Want to do something else?');
  };
  const closeBreak=()=>{keepBreak(null);setBreakMenu(false);say('Alright. We can leave it there.')};
  type ClockChoiceContext=TaskClockChoice&{owner:string;day:string;zone:string;openedAt:number};
  const [clockChoice,setClockChoice]=useState<ClockChoiceContext|null>(null);
  const clockChoiceRef=useRef<ClockChoiceContext|null>(null);
  const keepClockChoice=(choice:ClockChoiceContext|null)=>{clockChoiceRef.current=choice;setClockChoice(choice);};
  const currentClockChoice=(choice:ClockChoiceContext|null)=>{
    const live=learningDraftLive.current,now=Date.now();
    return !!choice&&live.active&&live.ownerId===choice.owner&&live.today===choice.day&&live.timeZone===choice.zone&&profileDayKey(new Date(now),choice.zone)===choice.day&&now>=choice.openedAt&&now-choice.openedAt<=120_000&&!live.blocked&&timedDraftReady();
  };
  useEffect(()=>{keepClockChoice(null);return()=>{clockChoiceRef.current=null;};},[ownerId,today,timeZone,active]);
  useEffect(()=>{if(!clockChoice)return;const timer=setTimeout(()=>{if(clockChoiceRef.current===clockChoice)keepClockChoice(null);},Math.max(0,120_000-(Date.now()-clockChoice.openedAt)));return()=>clearTimeout(timer);},[clockChoice]);
  const [taskSpotlight,setTaskSpotlight]=useState<TaskSpotlightSeed|null>(null);
  const spotlightRef=useRef<TaskSpotlightSeed|null>(null);
  const todayReference=useRef<TodayListReference|null>(null);
  const followupController=useRef<AbortController|null>(null);
  const [verifiedFollowup,setVerifiedFollowup]=useState<TodayListReference|null>(null);
  const [followupInvalid,setFollowupInvalid]=useState(false);
  const [followupChecking,setFollowupChecking]=useState(false);
  const cancelListRead=()=>{followupController.current?.abort();followupController.current=null;setFollowupChecking(false);};
  const keepTaskSpotlight=(seed:TaskSpotlightSeed|null)=>{spotlightRef.current=seed;setTaskSpotlight(seed);setVerifiedFollowup(null);setFollowupInvalid(false);};
  const clearListContext=()=>{todayReference.current=null;cancelListRead();keepTaskSpotlight(null);};
  const spotlightCalendarReady=useRef(weekCalendarReady);spotlightCalendarReady.current=weekCalendarReady;
  const spotlightReady=()=>{const live=learningDraftLive.current;return live.active&&!live.blocked&&!live.agendaLoading&&!live.busy&&!live.taskError&&!live.offlineAgenda&&spotlightCalendarReady.current;};
  const verifySpotlightScope=(seed:TaskSpotlightSeed)=>{const live=learningDraftLive.current;return live.active&&taskSpotlightScopeCurrent(seed,live.ownerId,live.today,live.timeZone,new Date());};
  // The lightweight count/plan reply and filtered read use the same loaded
  // canonical day. A partial, unavailable, foreign-day or duplicate source
  // must not masquerade as a valid empty list. Count-only reads may happen
  // while another review is open without displacing that review.
  const readTodayReply=(intent:TodayConversationIntent,recent:readonly string[],question:string)=>{
    const live=learningDraftLive.current,seed:TaskSpotlightSeed={owner:ownerId,day:today,zone:timeZone,kind:'open'};
    if(!live.active||live.agendaLoading||live.busy||live.taskError||live.offlineAgenda||!weekCalendarReady||
       !verifySpotlightScope(seed)||!validTodayTaskSource(live.tasks,today,new Date()))
      return 'I can’t see your complete Agenda right now. Refresh it and ask me again.';
    const reply=todayChatReply(intent,live.tasks,now,recent,voice);
    const signature=todayListSignature(live.tasks,today,new Date());
    if(spotlightReady()&&signature!==null){
      todayReference.current={owner:ownerId,day:today,zone:timeZone,at:Date.now(),question,answer:reply,messages:messages.length+2,signature,kind:todayListKind(question,intent)};
    }
    return reply;
  };
  useEffect(()=>{clearListContext();return()=>{todayReference.current=null;followupController.current?.abort();spotlightRef.current=null;};},[ownerId,today,timeZone,active]);
  useEffect(()=>{const subscription=AppState.addEventListener('change',state=>{if(state!=='active'){keepClockChoice(null);clearListContext();}});return()=>subscription.remove();},[]);
  const followupSourceCurrent=(ref:TodayListReference)=>{
    const live=learningDraftLive.current,at=new Date();
    return spotlightReady()&&live.ownerId===ref.owner&&live.today===ref.day&&live.timeZone===ref.zone&&profileDayKey(at,ref.zone)===ref.day&&+at>=ref.at&&+at-ref.at<TODAY_LIST_LIFETIME&&todayListSignature(live.tasks,ref.day,at)===ref.signature;
  };
  useEffect(()=>{if(!verifiedFollowup)return;const timer=setTimeout(()=>{cancelListRead();setFollowupInvalid(true);},Math.max(0,TODAY_LIST_LIFETIME-(Date.now()-verifiedFollowup.at)));return()=>clearTimeout(timer);},[verifiedFollowup]);
  const spotlightMatches=taskSpotlight&&verifySpotlightScope(taskSpotlight)&&spotlightReady()&&(!verifiedFollowup||!followupInvalid&&followupSourceCurrent(verifiedFollowup))?taskSpotlightRows(tasks,today,taskSpotlight.kind,now):null;
  const reminderContext=useRef<{title:string;owner:string;day:string;zone:string;openedAt:number}|null>(null);
  useEffect(()=>{reminderContext.current=null;return()=>{reminderContext.current=null;};},[ownerId,today,timeZone,active]);
  const submit = (message: string) => {
    const trimmed = message.trim();
    if (!trimmed || saving || syllabus.saving || history.mode==='loading') return;
    // Any submitted turn consumes the earlier reference and aborts an
    // outstanding private read. The last authored pair is checked below.
    const priorList=todayReference.current;
    todayReference.current=null;cancelListRead();if(verifiedFollowup)keepTaskSpotlight(null);
    // An exact question about X is informational. Answer before consuming
    // a pending review, model offer or task reference. No action or request.
    const modeQuestion=chatModeQuestion(trimmed);
    if(modeQuestion){
      setInput('');socialSeed.current=null;
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say(chatModeReply(modeQuestion,!!aiConfig));startFollowing(true);return;
    }
    if(nagReceiptContext&&!detectChatSupport(trimmed)){
      setInput('');startFollowing(true);
      if(/^(cancel|close|stop|discard)(?: (?:the |my )?(?:nudge review|recent nudges))?[.!?]?$/i.test(trimmed)){closeNagReceiptReview();say('Closed the saved nudge review. Nothing changed.');}
      else say('Choose a saved message, refresh the read or close the nudge review first. Nothing changed.');
      return;
    }
    if(studyReminderReview&&!detectChatSupport(trimmed)){
      setInput('');startFollowing(true);
      if(/^(cancel|close|discard|stop)(?: (?:the |my )?(?:study reminder check|reminder edit))?[.!?]?$/i.test(trimmed)){const editing=!!studyReminderReview.edit;closeDeadlineChoices();say(editing?'Cancelled the reminder edit. Nothing changed.':'Closed the study reminder check. Nothing changed.');}
      else if(chatTaskReminderRead(trimmed,today)?.kind==='settings'&&studyReminderReview.result&&!deadlineLock.current&&active&&ownerId&&onTaskReminderSettings?.()){closeDeadlineChoices();composerRef.current?.blur();Keyboard.dismiss();say('Here are the reminder controls. Nothing was switched on or off.');}
      else say(studyReminderReview.edit?'Review or cancel the study reminder edit first. Nothing changed.':'Choose the saved study block or close the study reminder check first. Nothing changed.');
      return;
    }
    if(chapterEvidence&&!detectChatSupport(trimmed)){
      setInput('');startFollowing(true);
      if(/^(cancel|close|discard|stop)(?: (?:the |my )?practice review)?[.!?]?$/i.test(trimmed)){closeDeadlineChoices();say('Closed the practice review. Nothing changed.');}
      else say('Open a chapter from the practice review or close it first. Nothing changed.');
      return;
    }
    if(chapterChoices&&!detectChatSupport(trimmed)){
      setInput('');startFollowing(true);
      if(/^(cancel|close|discard|stop)(?: (?:the |my )?chapter (?:choices|review))?[.!?]?$/i.test(trimmed)){closeDeadlineChoices();say('Closed the chapter choices. Nothing was saved.');}
      else say('Choose or close the chapter choices first. Nothing changed.');
      return;
    }
    if(liveTaskFile){say('Finish or close the task file review first. I’ve kept what you typed.');return;}
    const nagReceiptIntent=chatNagReceiptIntent(trimmed);
    if(nagReceiptIntent&&!detectChatSupport(trimmed)){
      if(learningDraftLive.current.blocked||liveStudyStatus||liveProgress||mixed||breakRef.current||aiOffer||aiPending||localConversation||localQuiz||archiveContext||referenceContext||targetReview||protectedRead||taskLookup||historyConfirm||restFollowUp||restSuggestionPending){say('Finish or close the current review first. I’ve kept what you typed.');return;}
      setInput('');startFollowing(true);setMessages(previous=>[...previous,{from:'you',text:'Review recent X nudges'}]);
      if(nagReceiptIntent==='clarify'){say('Do you mean a previous in-app nudge? Try “Explain my recent X nudges”. If you mean a scheduled task or study reminder, use the saved reminder check.');return;}
      say('I can check the recorded in-app messages, not guess what you saw. Nothing will be changed.');
      void openNagReceiptReview();return;
    }
    const writtenIntent=parseChatAchievementMemory(trimmed),wrappedWritten=isAIWrappedAchievementMemory(trimmed);
    if(writtenIntent||wrappedWritten){
      // This private source is not general X memory, a chat transcript, or
      // an optional model topic. Check before consuming another live review.
      if(learningDraftLive.current.blocked||liveStudyStatus||liveProgress||mixed||breakRef.current||aiOffer||aiPending||localConversation||localQuiz||archiveContext||referenceContext||historyConfirm||restFollowUp||restSuggestionPending){
        say('Finish or close your current review first. No written memory was saved.');return;
      }
      setInput('');if(historyOpen)closeChatHistory(false);if(toolsOpen)closeQuickTools(false);setPendingTemplate(null);startFollowing(true);
      socialSeed.current=null;reminderContext.current=null;keepClockChoice(null);keepTaskSpotlight(null);setTaskLookup(null);taskReference.current=null;++lookupSerial.current;setBreakMenu(false);
      composerRef.current?.blur();Keyboard.dismiss();
      setMessages(previous=>[...previous,{from:'you',text:'Private written memory request'}]);
      if(wrappedWritten){say('That belongs in your private written memories. Nothing was sent to AI.');return;}
      if(!writtenIntent||writtenIntent.kind==='clarify'){say('Try “Keep a written memory: title | note” or “Show my written memories”. Nothing was saved.');return;}
      if(!active||!ownerId||!onWrittenMemory?.(writtenIntent,mode=>say(mode==='create'?'Written memory saved privately. No task or reward changed.':mode==='edit'?'Written memory updated privately. No task or reward changed.':'Written memory removed privately. No task or reward changed.'))){say('I can’t open your written memories right now. Nothing was saved.');return;}
      say(writtenIntent.kind==='draft'?'A little moment worth keeping. Review your own words before saving. It stays private.':'Here’s your private written shelf. I won’t repeat the details in chat.');return;
    }

    // One live selected result only; consuming any new message invalidates it.
    const refScope=referenceScope(lookupSerial.current),previousTaskReference=taskLookup&&taskLookup.serial===refScope.serial?taskReference.current:null;
    taskReference.current=null;++lookupSerial.current;
    const previousClock=clockChoiceRef.current;
    const chosenClock=previousClock&&currentClockChoice(previousClock)?taskClockChoiceReply(previousClock,trimmed):null;
    keepClockChoice(null);keepTaskSpotlight(null);
    const clockContinuation=chosenClock?{kind:'draft' as const,draft:chosenClock}:null;

    if(liveStudyStatus&&!detectChatSupport(trimmed)){say('Your '+(liveStudyStatus.kind==='chapter'?'chapter update':liveStudyStatus.kind==='study'?'study check':liveStudyStatus.kind==='learning-date'?'target date review':'learning check')+' is still open. Confirm or close it first; I’ve kept what you typed.');return;}
    if(liveProgress&&!detectChatSupport(trimmed)){say('Your progress review is still open. Finish or discard it first; I’ve kept what you typed.');return;}
    if(mixed&&!detectChatSupport(trimmed)){say('Your mixed plan is still open. Finish or close it first; I’ve kept what you typed.');return;}

    const previousReminder=reminderContext.current;reminderContext.current=null;
    const followupReminder=previousReminder&&active&&previousReminder.owner===ownerId&&previousReminder.day===today&&previousReminder.zone===timeZone&&profileDayKey(new Date(),timeZone)===today&&Date.now()>=previousReminder.openedAt&&Date.now()-previousReminder.openedAt<=120_000
      ?taskReminderClockFollowup(previousReminder.title,trimmed,today):null;
    const socialScope={owner:ownerId,day:today,zone:timeZone};
    const socialReady=!liveStudyStatus&&!liveProgress&&!mixed&&active&&profileDayKey(new Date(),timeZone)===today&&batchReady&&syllabus.loaded&&
      !draft&&!workload&&!batchRows&&!frozenBatch&&!dailyReview&&!statusReview&&!statusCheck&&!catchUpOpen&&!checkIn&&
      !syllabus.review&&!routineReview&&!routineLock.current&&!cardReviewOpen&&!deadlineLock.current&&!archiveContext&&
      !historyChoiceRef.current&&!freeUntil&&!restOfferUntil&&!breakRef.current;
    const privateListenDraft=listeningInlineDraft(trimmed);
    if(listeningRequest(trimmed)||privateListenDraft!==null){
      if(!socialReady||aiOffer||aiPending||localConversation||localQuiz||restFollowUp||restFollowUpReady||restSuggestionPending||historyConfirm||weekContext||monthContext||nowContext||prayerTodayContext||briefContext||namedNotes||namedStudy||datedStudy||referenceContext||targetReview||protectedRead||taskLookup){
        if(privateListenDraft&&detectChatSupport(privateListenDraft)==='urgent')say('I’m glad you told me. If you might hurt yourself, call local emergency services now or ask someone you trust to stay with you. I can’t contact anyone for you. Your review stays unchanged.');else say('Close your current review first. We can take a private pause after that. Nothing changed.');return;
      }
      if(privateListenDraft&&privateListenDraft.length>LISTENING_MAX_TEXT){say('Open Just listen first, then send a shorter piece at a time. Nothing was sent.');return;}
      // Separate component owns the private composer and ephemeral exchanges.
      // Never append its content to messages/history or pass it through the planner.
      socialSeed.current=null;reminderContext.current=null;
      if(historyOpen)closeChatHistory(false);if(toolsOpen)closeQuickTools(false);setPendingTemplate(null);
      setInput('');composerRef.current?.blur();Keyboard.dismiss();setBreakMenu(false);
      setListeningScope({owner:ownerId,day:today,zone:timeZone,initialDraft:privateListenDraft??''});
      return;
    }
    const socialTopic=socialReady?currentSocialTopic(socialSeed.current,socialScope,Date.now(),messages[messages.length-1]):null;
    // Consume even on a different valid command, ambiguity or support
    // message. A later authored response may open a fresh bounded turn.
    socialSeed.current=null;
    const saySocial=(intent:Exclude<ConversationIntent,'today_plan'|'today_progress'|'today_count'>,recent:readonly string[])=>{
      const line=chooseVoice(intent,recent,voice);say(line);
      if(socialReady)socialSeed.current=makeSocialSeed(intent,line,socialScope,Date.now());
    };
    if(archiveContext&&archiveContext.rows.length>0&&archiveContext.request.action!=='browse'&&/^(?:yes|yeah|yep|ok|okay|sure|confirm|do it|save it)[.!?]?$/i.test(trimmed)){
      setInput('');setMessages(previous=>[...previous,{from:'you',text:trimmed}]);say(archiveCurrent(archiveContext)?'Choose the exact saved card, then confirm in its review. Nothing was saved.':'That review is no longer current. Ask again before choosing a card. Nothing was saved.');startFollowing(true);return;
    }
    const pendingHistory=historyChoiceRef.current;
    const contextualHistory=pendingHistory&&currentHistoryChoice(pendingHistory)?historyChoiceRead(pendingHistory,trimmed):null;
    const returnAction=pendingHistory?.kind==='return'&&currentHistoryChoice(pendingHistory)?returnChoiceRead(trimmed):null;
    keepHistoryChoice(null);
    ++moveSerial.current;setMoveChoices([]);keepStudyOffer(null);keepCheckInAdvice(null);adviceLock.current=false;setCheckInAdviceOpening(false);
    if(historyOpen)closeChatHistory(false);if(toolsOpen)closeQuickTools(false);setPendingTemplate(null);startFollowing(true);
    cancelAI();setNameMoment(false);setPromiseRecap(false);setRestFollowUpReady(null);
    if(refreshRestRef.current||restSuggestionPending){++restGeneration.current;setRestSuggestionPending(null);}
    setRevisionTarget(null);setChapterTarget(null);setWeekContext(null);setMonthContext(null);setNowContext(null);setPrayerTodayContext(null);setBriefContext(null);setNamedNotes(null);setNamedStudy(null);setDatedStudy(null);setReferenceContext(null);setTargetReview(null);setProtectedRead(null);setLearningRead(null);setLearningReadOpening(false);learningReadLock.current=false;closeArchiveContext();setTaskLookup(null);++briefSerial.current;
    setInput('');
    const practiceRequest=parseChapterPracticeRequest(trimmed);
    if(practiceRequest){
      setMessages(previous=>[...previous,{from:'you',text:'Review saved chapter practice evidence'}]);
      if(learningDraftLive.current.blocked||liveStudyStatus||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!onVerifyCards||!onNamedRecall||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved chapter evidence right now. Reload Cards and ask again. Nothing changed.');return;}
      const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening('exam');
      const snapshot=JSON.stringify(projects),owner=ownerId,day=today,zone=timeZone;
      void (async()=>{try{
       const ok=await onVerifyCards(projects),live=learningDraftLive.current;
       if(serial!==deadlineSerial.current)return;
       if(!ok||!live.active||!live.projectsReady||live.ownerId!==owner||live.today!==day||live.timeZone!==zone||live.busy||live.offlineAgenda||live.agendaLoading||live.taskError||live.input.trim()||profileDayKey(new Date(),zone)!==day||JSON.stringify(live.projects)!==snapshot){say('Your saved chapters or calendar changed. Reload Cards and ask again. Nothing changed.');return;}
       const evidence=chapterPracticeEvidence(projects,practiceRequest,day);
       if(!evidence||!evidence.matchedExams&&!evidence.unverifiedCards){say('No matching active exam is saved. Check Cards first. Nothing changed.');setShowCardsLink(true);return;}
       composerRef.current?.blur();Keyboard.dismiss();say('Here are the chapters with actual saved practice signals. I can’t tell how well you know a topic just from a checkmark. Choose a chapter if you want to practise.');revealNewTaskReview.current=true;setChapterEvidence({owner,day,zone,snapshot,evidence});
      }catch{if(serial===deadlineSerial.current)say('I couldn’t verify your saved chapter evidence. Nothing changed.');}
      finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}})();return;
    }
    const namedRecall=parseChatNamedRecall(trimmed);
    const chapterPlan=namedRecall??parseChatChapterPlan(trimmed);
    if(chapterPlan){
      setMessages(previous=>[...previous,{from:'you',text:namedRecall?'Review saved chapter recall':'Review a private chapter study plan'}]);
      if(learningDraftLive.current.blocked||liveStudyStatus||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(namedRecall&&namedRecall.kind==='clarify'){say('Try “Quiz me on chapters 3–4” or “Quiz me on Trees”. I only use your exact saved chapters and questions.');return;}
      if(chapterPlan.kind==='clarify'){say('Which saved exam and subject? Try “Study chapters 3–5 in Algorithms for exam Midterm” or “Study chapters "Sorting", "Graphs" for exam Midterm | Algorithms”. I won’t guess chapter numbers or study time.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||(namedRecall?!onNamedRecall:!onCardDeadline)||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved cards right now. Reload Cards and ask again. Nothing changed.');return;}
      if(namedRecall||chapterPlan.kind==='choose'){
        const choices=namedRecall?namedRecallChoices(projects,namedRecall,ownerId,today,timeZone):chapterPlan.kind==='choose'?chatChapterPlanChoices(projects,chapterPlan.chapters,ownerId,today,timeZone):[];
        if(!choices.length){say(namedRecall?'I couldn’t find every requested saved chapter. Check your exact chapter names in Cards. Nothing changed.':'Which saved exam and subject? I couldn’t find a complete available match for those chapters. Check Cards for the exact names or remaining study. Nothing changed.');setShowCardsLink(true);return;}
        const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening('exam');
        const snapshot=JSON.stringify(projects),owner=ownerId,day=today,zone=timeZone;
        void (async()=>{try{
         const ok=await onVerifyCards(projects);
         const live=learningDraftLive.current;
         if(serial!==deadlineSerial.current)return;
         if(!ok||!live.active||!live.projectsReady||live.ownerId!==owner||live.today!==day||live.timeZone!==zone||live.busy||live.offlineAgenda||live.agendaLoading||live.taskError||live.input.trim()||profileDayKey(new Date(),zone)!==day||JSON.stringify(live.projects)!==snapshot){say('Your saved chapters or calendar changed. Reload Cards and ask again. Nothing changed.');return;}
         composerRef.current?.blur();Keyboard.dismiss();say(namedRecall?'Choose the saved syllabus to practise. These are your own questions, not generated ones.':'I found matching saved chapters. Choose the syllabus you meant. Nothing has been scheduled.');revealNewTaskReview.current=true;setChapterChoices({owner,day,zone,snapshot,choices,selected:null,mode:namedRecall?'recall':undefined});
        }catch{if(serial===deadlineSerial.current)say('I couldn’t verify the saved chapters. Nothing changed.');}
        finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}})();
        return;
      }
      const seed=makeChatChapterPlanSeed(projects,chapterPlan.request,ownerId,today,timeZone);
      if(!seed){say('I couldn’t find every requested chapter uniquely available in that saved exam and subject. Check Cards for the exact names, remaining study and exam date. Nothing changed.');setShowCardsLink(true);return;}
      void openChapterSeed(seed);
      return;
    }
    const statusBatch=parseChatTaskStatusBatch(trimmed);
    if(statusBatch){
      // Invalid mixed statements may include a private card command.
      // Keep rejected text out of retained chat and optional model paths.
      setMessages(previous=>[...previous,{from:'you',text:statusBatch.kind==='clarify'?'Review multiple task updates':trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(statusBatch.kind==='clarify'){say('Tell me two to six distinct Agenda tasks, with a separate explicit status for each. For example: I finished Notes; mark task Worksheet pending. Nothing changed.');return;}
      if(!active||!ownerId||offlineAgenda||agendaLoading||taskError||busy||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify today’s Agenda right now. Refresh it and ask again. Nothing changed.');return;}
      const entries=statusBatch.requests.map(request=>({request,choices:chatTaskStatusMatches(tasks,request,today)}));
      // A different task with the same title remains an explicit choice.
      // Preserve the displayed snapshot until an individual confirmation.
      setFreeUntil(null);setRestOfferUntil(null);composerRef.current?.blur();Keyboard.dismiss();
      setStatusReview({request:entries[0].request,day:today,choices:[],selected:null,batch:{owner:ownerId,zone:timeZone,entries,confirmed:[],index:null,page:0}});
      say('Got your updates. Let’s check them against today’s Agenda, one at a time. I haven’t marked anything yet.');return;
    }
    const focusIntent=parseNamedFocus(trimmed);
    if(focusIntent){
      setMessages(previous=>[...previous,{from:'you',text:'Review private named focus'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(focusIntent.kind==='clarify'){say('Choose 15, 25 or 45 minutes and one exact saved card, like “Focus for 25 minutes on exam: Networks”. No timer started.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!protectedReady||!onNamedFocus||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your cards or calendar right now. No timer started.');return;}
      const request=focusIntent.request,matches=namedFocusMatches(projects,request);
      if(!matches){say('I couldn’t verify all matching cards. Reload Cards and ask again. No timer started.');return;}
      if(!matches.length||matches.length>8){say(matches.length?'Too many cards have that name. Choose one in Cards first.':'No saved card has that exact name. Check Cards first.');setShowCardsLink(true);return;}
      setShowCardsLink(false);const intent:CardReviewIntent={kind:'named-focus',request};
      if(matches.length===1){void openCardReview(matches[0],intent);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent,cards:matches,selected:null});say('More than one card has that name. Choose the exact one before opening its timer.');return;
    }
    const completionIntent=parseChatCardCompletion(trimmed);
    if(completionIntent){
      setMessages(previous=>[...previous,{from:'you',text:'Review private card status'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(completionIntent.kind==='clarify'){say('Tell me one exact saved card, like “I finished project Portfolio” or “Reopen exam Networks”. Nothing changed.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!onCardDeadline||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your cards or calendar right now. Nothing changed.');return;}
      if(cardStatusTaskCollision(trimmed,tasks,today)){say('That wording also matches a saved Agenda task. Say “Mark task … done” for a task, or “Mark project: … complete” for a card. Nothing changed.');return;}
      const request=completionIntent.request,matches=chatCardCompletionMatches(projects,request);
      if(!matches){say('I couldn’t verify all matching cards. Reload Cards and ask again. Nothing changed.');return;}
      if(!matches.length||matches.length>8){say(matches.length?'Too many cards have that name. Choose one in Cards first.':'No saved card has that exact name. Check Cards first.');setShowCardsLink(true);return;}
      setShowCardsLink(false);const intent:CardReviewIntent={kind:'completion',request};
      if(matches.length===1){void openCardReview(matches[0],intent);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent,cards:matches,selected:null});say('More than one card has that name. Choose the exact one before reviewing its status.');return;
    }
    const reportedIntent=parseChatReportedStudy(trimmed,today);
    if(reportedIntent){
      setMessages(previous=>[...previous,{from:'you',text:'Review private self-reported study'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(reportedIntent.kind==='clarify'){say('Tell me the exact saved card, whole minutes, date and what you studied, like “I studied 35 minutes for exam: Networks yesterday — paper notes”. Nothing was recorded.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!onCardDeadline||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your cards or calendar right now. Nothing was recorded.');return;}
      const request=reportedIntent.request,matches=chatCardDeadlineMatches(projects,request).filter(card=>!card.archived);
      const intent:CardReviewIntent={kind:'progress',request};
      if(!matches.length||matches.length>8){say(matches.length?'Too many cards have that name. Choose one in Cards first.':'No active saved card has that exact name. Check Cards first.');setShowCardsLink(true);return;}
      setShowCardsLink(false);
      if(matches.length===1){void openCardReview(matches[0],intent);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent,cards:matches,selected:null});
      say('More than one card has that name. Pick the exact one before reviewing your study log.');return;
    }
    const agendaLinkRequest=parseChatProjectTaskLink(trimmed,today);
    if(agendaLinkRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current||liveStudyStatus||archiveContext||referenceContext||targetReview||aiOffer||aiPending||localConversation||localQuiz){say('Finish or close your current review first. Nothing changed.');return;}
      if(agendaLinkRequest==='clarify'){say('Try “Link task Prepare notes on 2026-12-23 to project Portfolio”. Use the exact saved task and card names, with an optional exact date. Nothing was linked.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!onCardDeadline||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved cards or Agenda right now. Nothing was linked.');return;}
      const matches=chatProjectTaskLinkCards(projects,agendaLinkRequest,ownerId,today);
      if(!matches){say('I couldn’t verify one or more eligible saved cards with that name. Check Cards for the exact active card and its Agenda links. Nothing was linked.');setShowCardsLink(true);return;}
      setShowCardsLink(false); const intent:CardReviewIntent={kind:'agenda-link',request:agendaLinkRequest};
      if(matches.length===1){void openCardReview(matches[0],intent);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent,cards:matches,selected:null});
      say('More than one saved card matches. Choose the exact card before checking the Agenda task. Nothing was linked.');return;
    }
    const cardReferenceIntent=parseCardReferenceIntent(trimmed);
    if(cardReferenceIntent){
      // Reserved private command: never echo the title, label or address into
      // retained conversation history or forward it to a model.
      setMessages(previous=>[...previous,{from:'you',text:cardReferenceIntent.kind==='read'?'Find saved card reference links':'Review a private card reference'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(cardReferenceIntent.kind==='clarify'){say(cardReferenceIntent.action==='read'?'Try “Show reference links for project Portfolio”. I’ll check that exact card.':'Try “Save reference for project Portfolio | Course guide | https://example.invalid/guide”. You’ll review it before anything is saved.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!historyProjects||!onVerifyCards||(cardReferenceIntent.kind==='capture'&&!onCaptureReference)||profileDayKey(new Date(),timeZone)!==today){say('I can’t check your saved cards right now. Reload Cards and ask again.');return;}
      const rows=cardReferenceCandidates(historyProjects,cardReferenceIntent);
      if(!rows){say('I couldn’t verify the saved reference list. Reload Cards before asking again.');return;}
      composerRef.current?.blur();Keyboard.dismiss();
      const context:ReferenceContext={owner:ownerId,day:today,zone:timeZone,request:cardReferenceIntent,activeCards:projects,library:historyProjects,rows,referenceId:Crypto.randomUUID()};
      const serial=++briefSerial.current;
      void onVerifyCards(projects).then(ok=>{
        if(briefSerial.current!==serial||!archiveLive.current.active||archiveLive.current.ownerId!==context.owner)return;
        if(!ok||!referenceCurrent(context)){say('Your saved cards or calendar changed. Reload Cards first.');return;}
        say(cardReferenceIntent.kind==='capture'?'Let’s keep it with the right card. Check the name and link before saving.':'Here are the links saved with that card. I haven’t opened any of them.');
        setReferenceContext(context);
      }).catch(()=>{if(briefSerial.current===serial&&archiveLive.current.active&&archiveLive.current.ownerId===context.owner)say('I couldn’t check the saved references. Try again.');});
      return;
    }
    if(isLocalConversationCommand(trimmed)){
      // A reserved explicit mode; do not let its text travel through the
      // planner, memory, history or normal intent parsers.
      setMessages(previous=>[...previous,{from:'you',text:'Private local AI conversation request'}]);
      const topic=localConversationRequest(trimmed),support=topic&&detectChatSupport(topic);
      if(support){
        cancelRestFollow();keepBreak(null);setBreakMenu(false);
        say(support==='urgent'?'I’m glad you said something. Are you in immediate danger right now? If you might hurt yourself, call local emergency services now and ask someone you trust to stay with you. I can’t contact anyone for you.':'That sounds painful. You don’t have to fix anything right now. Do you want to tell me what happened?');
        return;
      }
      if(!topic){say('Try “Talk with local AI: [your message]”. Nothing was sent.');return;}
      if(!socialReady){say('Finish or close your current review first. Nothing was sent.');return;}
      if(!aiConfig){say('Local AI is off or not configured. We can still talk with rules. Nothing was sent.');return;}
      if(isPrivateCardReferenceText(topic)||isPrivateReportedStudyText(topic)||isPrivateCardCompletionText(topic)||isPrivateNamedFocusText(topic)||parseChatChapterPlan(topic)||chatStudyReminderRead(topic,today)||chatStudyReminderEdit(topic,today)||parseChatLearningDate(topic,today)||parseChatProjectTaskLink(topic,today)||chatNagReceiptIntent(topic)||chatTrustHistoryIntent(topic)||parseChatPrivateReminder(topic,today)||parseChatDailyCare(topic,today,timeZone,new Date())||parseMemoryTopicIntent(topic)||isPrivateMemoryText(topic)||parseMemoryManagement(topic)){
        say('Keep that request in the private planner or memory review instead. Nothing was sent.');return;
      }
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setAIOffer(trimmed);say('You can ask your local model to chat. Check the exact message before sending. Nothing is sent or saved to your planner.');return;
    }
    const privateIntent=parseChatPrivateReminder(trimmed,today);
    const careIntent=parseChatDailyCare(trimmed,today,timeZone,new Date());
    const memoryTopic=parseMemoryTopicIntent(trimmed);
    const isMemoryCapture=isPrivateMemoryText(trimmed);
    const management=parseMemoryManagement(trimmed);
    const support = management?.kind==='review'?null:detectChatSupport(trimmed);
    if (support) {
      closeRoutineReview();cancelRestFollow();keepBreak(null);setBreakMenu(false);
      setMessages(previous => [...previous, {from:'you', text:careIntent?'Private care request':privateIntent||isPrivateTaskReminderQuestion(trimmed)?'Private reminder request':memoryTopic?'Find a saved memory by topic':isMemoryCapture?'Review a memory':trimmed}]);
      say(support === 'urgent'
        ? 'I’m glad you said something. Are you in immediate danger right now? If you might hurt yourself, call local emergency services now and ask someone you trust to stay with you. I can’t contact anyone for you.'
        : 'That sounds painful. You don’t have to fix anything right now. Do you want to tell me what happened?');
      return;
    }
    if(management){
      setMessages(previous=>[...previous,{from:'you',text:'Review a saved memory’s privacy'}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||!batchReady||!syllabus.loaded||breakRef.current){say('Finish or close the current review first. No memory changed.');return;}
      if(management.kind==='clarify'){say('Use “Forget memory: [exact saved note]” or “Pause memory in chat: [exact saved note]”. Review one device note first.');return;}
      if(!memoryReady||!ownerId||!onManageMemory||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify the private device library right now. No memory changed.');return;}
      const seed=makeMemoryManagementSeed(memories,management.request,ownerId,today,timeZone);
      if(!seed){say('I couldn’t find a matching editable device note, or it is already paused. Open X’s memory to choose the exact record. Nothing changed.');return;}
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      say('Here is a private review of the saved note. Choose what to change; I won’t repeat its words here.');
      onManageMemory(seed,()=>say(seed.request.action==='forget'?'Forgot the selected device note. Cloud copies and chat history are separate.':'Chat access is off for that device note. Your other notes and planner settings stayed the same.'));return;
    }
    const quietIntent=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?chatQuietPauseIntent(trimmed):null;
    if(quietIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close the current review first. Nothing changed.');return;}
      if(quietIntent.kind==='clarify'){say('You can pause my in-app nudges for 15, 30 or 60 minutes. Ask for one of those, or open X reminders in Settings.');return;}
      if(!onQuietPause?.(quietIntent.minutes)){say('I can’t open the quiet break controls right now. No reminder settings changed.');return;}
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      say('Take your time. You can choose or end a quiet break here. Your phone alerts and saved plans stay as they are.');
      return;
    }
    const studyReminderEditIntent=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?chatStudyReminderEdit(trimmed,today):null;
    const studyReminderIntent=studyReminderEditIntent?(studyReminderEditIntent.kind==='clarify'?{kind:'clarify' as const}:{kind:'review' as const,request:studyReminderEditIntent.edit.request}):!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?chatStudyReminderRead(trimmed,today):null;
    if(studyReminderIntent){
      setMessages(previous=>[...previous,{from:'you',text:studyReminderEditIntent?'Edit a saved study reminder':'Review a saved study reminder'}]);
      if(learningDraftLive.current.blocked||breakRef.current||liveStudyStatus){say('Finish or close the current review first. Nothing changed.');return;}
      if(studyReminderIntent.kind==='clarify'){say(studyReminderEditIntent?'Name one saved study topic, for example “Change study reminder for Routing | Networks exam | tomorrow to 18:00” or “Turn off study reminder for Routing”. Nothing changed.':'Tell me one exact study topic, like “Check study reminder for Networks: Routing | Networks exam | tomorrow”. Nothing changed.');return;}
      if(studyReminderEditIntent&&!onSaveStudyReminder){say('The saved-study editor is unavailable. Open Cards instead. Nothing changed.');return;}
      if(!studyReminderRangeCurrent(studyReminderIntent.request,today)){say('I can check today and the next 365 days of the current saved study plan, not past delivery or older settings. Nothing changed.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!onVerifyCards||!validStudyReminderReadSource(studyReminderReadSource,ownerId,today,timeZone,new Date())){say('I can’t verify your saved study reminder plan right now. Reload Cards and ask again. Nothing changed.');return;}
      const choices=studyReminderChoices(projects,studyReminderIntent.request,today);
      if(!choices){say('Some saved study identities could not be verified. Reload Cards and ask again. Nothing changed.');return;}
      const context:StudyReminderContext={owner:ownerId,day:today,zone:timeZone,source:studyReminderReadSource,snapshot:JSON.stringify(projects),request:studyReminderIntent.request,choices,selected:choices.length===1?0:null,result:null,...(studyReminderEditIntent?.kind==='review'?{edit:studyReminderEditIntent.edit.proposal}:{})};
      const serial=++deadlineSerial.current;deadlineLock.current=true;setDeadlineOpening('exam');
      void (async()=>{try{
        const phone=choices.length===1&&!context.edit?await readStudyPhone():null;
        if(serial!==deadlineSerial.current)return;const ok=await onVerifyCards(projects);
        if(serial!==deadlineSerial.current)return;
        if(!ok||!studyReminderContextCurrent(context)){say('Your saved study plan, settings or calendar changed. Reload Cards and ask again. Nothing changed.');return;}
        if(!choices.length){say('I couldn’t find that exact study block in today’s or upcoming active exam plans. Check its saved topic and date in Cards. Nothing changed.');setShowCardsLink(true);return;}
        if(context.edit&&choices.length===1&&choices[0].session.complete){say('That study block is already marked studied. I won’t change its reminder.');return;}
        if(context.edit){setStudyReminderEditError('');composerRef.current?.blur();Keyboard.dismiss();say(choices.length===1?'Here is the exact saved study block. Review the reminder change before saving.':'More than one study block matches. Choose the exact one before editing its reminder.');revealNewTaskReview.current=true;setStudyReminderReview({...context,editorReady:choices.length===1});return;}
        const result=phone?diagnoseStudyReminder(projects,context.request,choices[0],context.source,phone,{owner:ownerId,today,zone:timeZone,now:new Date()}):null;
        if(phone&&!result){say('I couldn’t verify the exact saved study reminder. Nothing changed.');return;}
        composerRef.current?.blur();Keyboard.dismiss();say(result?'Here is the current saved study reminder plan. I can’t verify whether a phone delivered a past reminder.':'More than one study block matches. Choose the exact one before checking its reminder.');revealNewTaskReview.current=true;setStudyReminderReview({...context,result});
      }catch{if(serial===deadlineSerial.current)say('I couldn’t verify your saved study reminder. Nothing changed.');}
      finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}})();return;
    }
    const reminderRead=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?chatTaskReminderRead(trimmed,today):null;
    if(reminderRead){
      setMessages(previous=>[...previous,{from:'you',text:reminderRead.kind==='private'?'Private reminder question':trimmed}]);
      if(reminderRead.kind==='private'){say('Private reminders have their own saved schedules. Open private reminders to review them; I can’t verify phone delivery from this chat.');return;}
      if(reminderRead.kind==='clarify'){say('Tell me one exact saved task title, like “Check reminder for Read notes on today”. Nothing changed.');return;}
      if(reminderRead.kind==='settings'){
        if(learningDraftLive.current.blocked||breakRef.current||liveStudyStatus||referenceContext||targetReview||protectedRead||taskLookup||historyConfirm||aiOffer||aiPending||localConversation||localQuiz){say('Finish or close the current review first. Nothing changed.');return;}
        if(!active||!ownerId||!onTaskReminderSettings?.()){say('I can’t open reminder settings right now. Nothing changed.');return;}
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
        say('Here are the reminder controls. Nothing was switched on or off.');return;
      }
      const source=active&&!offlineAgenda&&!agendaLoading&&!busy&&!taskError?reminderReadSource:undefined;
      say(explainTaskReminder(reminderRead,source,{owner:ownerId,today,zone:timeZone,now:new Date()}));return;
    }
    const trustRead=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic&&chatTrustHistoryIntent(trimmed);
    if(trustRead){
      setMessages(previous=>[...previous,{from:'you',text:'Review Trust changes'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close the current review first. Nothing changed.');return;}
      if(!active||!ownerId||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today||!onTrustHistory?.()){
        say('I can’t open your saved Trust changes right now. Refresh Home and ask again. Nothing changed.');return;
      }
      composerRef.current?.blur();Keyboard.dismiss();say('Here are the changes the game actually recorded. They don’t measure who you are. Nothing changed.');return;
    }
    const rewardRead=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?chatRewardRead(trimmed):null;
    if(rewardRead){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(rewardRead==='explain'){
        const current=active&&!!ownerId&&!offlineAgenda&&!agendaLoading&&!busy&&!taskError&&profileDayKey(new Date(),timeZone)===today;
        say(chatRewardExplanation(current?rewardRules:null));return;
      }
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close the current review first. Nothing changed.');return;}
      if(!active||!ownerId||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today||!onCoinHistory?.()){
        say('I can’t open your saved Coin history right now. Refresh Home and ask again. Nothing changed.');return;
      }
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      say('Here are your saved Coin receipts. Nothing was claimed or changed.');return;
    }
    const countToday=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic&&conversationIntent(trimmed)==='today_count';
    if(countToday){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say(readTodayReply('today_count',messages.filter(m=>m.from==='x').map(m=>m.text),trimmed));return;
    }
    const listKind=priorList&&!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?todayListFollowup(trimmed,priorList.kind):null;
    if(priorList&&listKind){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(!todayListReferenceCurrent(priorList,ownerId,today,timeZone,new Date(),messages)||!followupSourceCurrent(priorList)||!onTaskSpotlight||breakRef.current){
        say('That task list is no longer current. Ask me for today’s saved tasks again. Nothing changed.');return;
      }
      // A count alone doesn't displace an optional choice. Once the user
      // explicitly asks for its list, keep only that review, like the
      // ordinary task spotlight. No remaining free-time action may compete.
      setRestOfferUntil(null);setRestOfferEnds(null);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);
      if(listKind==='clarify'){
        const answer='Which list do you mean: tasks left, completed, or skipped?';
        todayReference.current={...priorList,question:trimmed,answer,messages:messages.length+2,kind:'clarify'};
        say(answer);return;
      }
      const controller=new AbortController();followupController.current=controller;setFollowupChecking(true);
      const current=()=>followupController.current===controller&&!controller.signal.aborted&&followupSourceCurrent(priorList);
      void verifyTodayListReference(priorList,current,controller.signal).then(ok=>{
        if(followupController.current!==controller||controller.signal.aborted)return;
        const stillCurrent=current();followupController.current=null;setFollowupChecking(false);
        if(!ok||!stillCurrent){say('Your saved task list may have changed. Refresh Agenda and ask again. Nothing changed.');return;}
        const seed:TaskSpotlightSeed={owner:priorList.owner,day:priorList.day,zone:priorList.zone,kind:listKind};
        const matches=taskSpotlightRows(learningDraftLive.current.tasks,seed.day,seed.kind,new Date());
        if(!matches){say('I can’t verify those saved tasks. Ask again after refreshing Agenda.');return;}
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
        revealNewTaskReview.current=true;keepTaskSpotlight(seed);setVerifiedFollowup(priorList);
        say(taskSpotlightReply(seed.kind,matches.length));
      });
      return;
    }
    const spotlightKind=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?taskSpotlightIntent(trimmed):null;
    if(spotlightKind){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close the current review first. Your saved tasks stayed as they were.');return;}
      const seed:TaskSpotlightSeed={owner:ownerId,day:today,zone:timeZone,kind:spotlightKind};
      const matches=taskSpotlightRows(tasks,today,spotlightKind,now);
      if(!onTaskSpotlight||!spotlightReady()||!verifySpotlightScope(seed)||matches===null){
        say('I can’t verify your saved Agenda right now. Refresh it and ask again. Nothing changed.');return;
      }
      setRestOfferUntil(null);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      revealNewTaskReview.current=true;keepTaskSpotlight(seed);
      say(taskSpotlightReply(spotlightKind,matches.length));
      return;
    }
    const namedStudyRequest=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?namedStudyCreditRead(trimmed,today):null;
    if(namedStudyRequest){
      // Named card and period are shown in the private read, not copied into
      // retained conversation history. Do not fall back to all-card minutes.
      setMessages(previous=>[...previous,{from:'you',text:'Review saved study time for a card'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(namedStudyRequest.kind==='clarify'){say('Choose a saved card and a supported period: today, yesterday, this week, last week, last 7, 14 or 30 days, or an exact date in the last 30 days.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!historyProjects||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved study records right now. Reload Cards and ask again.');return;}
      composerRef.current?.blur();Keyboard.dismiss();
      const rows=namedStudyCreditCandidates(historyProjects,namedStudyRequest);
      if(!rows){say('I couldn’t verify distinct saved cards. Reload Cards before asking again.');return;}
      const context:NamedStudyContext={owner:ownerId,day:today,zone:timeZone,request:namedStudyRequest,activeCards:projects,library:historyProjects,rows};
      const serial=++briefSerial.current;
      void onVerifyCards(projects).then(ok=>{
        if(briefSerial.current!==serial||!archiveLive.current.active||archiveLive.current.ownerId!==context.owner)return;
        if(!ok||!namedStudyCurrent(context)){say('Your saved study records or calendar changed. Reload Cards before asking again.');return;}
        say('Here’s the private study record for that name and period. I’ve kept each card’s minutes separate.');
        setNamedStudy(context);
      }).catch(()=>{if(briefSerial.current===serial&&archiveLive.current.active&&archiveLive.current.ownerId===context.owner)say('I couldn’t check the saved study records. Try again.');});
      return;
    }
    const studyRead=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?studyCreditRead(trimmed,today):null;
    if(studyRead){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(studyRead.kind==='clarify'){say('Which study period? Try today, yesterday, this week, last week, the last 7, 14 or 30 days, or an exact date in the last 30 days. I won’t guess.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!historyProjects||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved study records right now. Reload Cards and ask again.');return;}
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      const cards=projects,library=historyProjects,owner=ownerId,day=today,zone=timeZone,serial=++briefSerial.current;
      void onVerifyCards(cards).then(ok=>{
        const live=archiveLive.current;
        if(serial!==briefSerial.current||!live.active||live.ownerId!==owner||live.today!==day||live.timeZone!==zone)return;
        if(!ok||!live.projectsReady||live.projectsSaving||live.busy||live.agendaLoading||live.offlineAgenda||live.projects!==cards||live.historyProjects!==library||profileDayKey(new Date(),zone)!==day){say('Your saved study records or calendar changed. Reload Cards before asking again.');return;}
        const recap=studyCreditRecap(library,studyRead,day);
        say(recap?studyCreditReply(studyRead,recap,day):'I couldn’t verify all of the saved study records. Reload Cards before asking again.');
      }).catch(()=>{if(serial===briefSerial.current&&archiveLive.current.active&&archiveLive.current.ownerId===owner)say('I couldn’t check your saved study records. Try again.');});
      return;
    }
    const namedNotesRequest=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseNamedCardNotes(trimmed):null;
    if(namedNotesRequest){
      // Keep the private title and note bodies out of the ordinary chat transcript.
      setMessages(previous=>[...previous,{from:'you',text:'Review a saved card’s notes'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(!projectsReady||projectsSaving||busy||!historyProjects||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t check your saved card notes right now. Open Cards when they are ready.');return;}
      composerRef.current?.blur();Keyboard.dismiss();
      const rows=namedNotesCandidates(historyProjects,namedNotesRequest);
      if(!rows){say('I couldn’t verify distinct saved cards. Reload Cards before asking again.');return;}
      const context:NamedNotesContext={owner:ownerId,day:today,zone:timeZone,request:namedNotesRequest,activeCards:projects,library:historyProjects,rows};
      const serial=++briefSerial.current;
      void onVerifyCards(projects).then(ok=>{
        if(briefSerial.current!==serial||!archiveLive.current.active)return;
        if(!ok||!namedNotesCurrent(context)){say('Your saved cards or profile changed. Reload Cards before asking again.');return;}
        say('Here are the saved notes for that card. Let’s keep them separate from checkmarks and study time.');
        setNamedNotes(context);
      }).catch(()=>{if(briefSerial.current===serial&&archiveLive.current.active)say('I couldn’t check the saved notes. Try again.');});
      return;
    }
    const notesWindow=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseCardNotesRecap(trimmed):null;
    if(notesWindow){
      setMessages(previous=>[...previous,{from:'you',text:'Review saved card notes'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(!active||!projectsReady||projectsSaving||busy||!historyProjects||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t check your saved card notes right now. Open Cards when they are ready.');return;}
      composerRef.current?.blur();Keyboard.dismiss();
      const basis=/^(?:please )?what (?:did i|progress did i) (?:log|record)\b/i.test(trimmed)?'recorded':'dated';
      const context:NamedNotesContext={owner:ownerId,day:today,zone:timeZone,request:{kind:'all',window:notesWindow,basis},activeCards:projects,library:historyProjects,rows:historyProjects};
      const serial=++briefSerial.current;
      void onVerifyCards(projects).then(ok=>{
        if(briefSerial.current!==serial||!archiveLive.current.active)return;
        if(!ok||!namedNotesCurrent(context)){say('Your saved cards or profile changed. Reload Cards before asking again.');return;}
        if(!recapCardNotes(context.library,context.day,notesWindow,basis)){say('I couldn’t verify all of the saved notes. Open Cards to refresh them.');return;}
        say('Here are your saved notes, separate from checkmarks and study time.');
        setShowCardsLink(true);setNamedNotes(context);
      }).catch(()=>{if(briefSerial.current===serial&&archiveLive.current.active)say('I couldn’t check your saved notes. Try again.');});
      return;
    }
    const chapterUpdateRequest=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseChatChapterUpdate(trimmed):null;
    if(chapterUpdateRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||routineReview||cardReviewOpen||!batchReady||!syllabus.loaded||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(chapterUpdateRequest==='clarify'){say('Use “Set chapter confidence: Needs practice | Subnetting | Networks exam”, “Set chapter status: Reviewed | Subnetting”, or “Set chapter method: Active recall | Subnetting”. Add the exam and subject after | if needed. Nothing changed.');return;}
      if(!active||!studyStatusScope.current.ready||projectsSaving||busy||!onCaptureChapterUpdate||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved chapters right now. Nothing changed.');return;}
      const chapterDraft=makeChapterUpdateReview(projects,chapterUpdateRequest,ownerId,today,timeZone);
      if(!chapterDraft){say('I couldn’t find a matching chapter in an active exam. Check the exact names in Cards. Nothing changed.');setShowCardsLink(true);return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);setStudyStatusError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setStudyStatus({kind:'chapter',draft:chapterDraft,selected:chapterDraft.choices.length===1?0:null});revealNewTaskReview.current=true;
      say('Let’s check the chapter you mean. I’ll keep your actual study records as they are.');return;
    }
    const learningDateRequest=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseChatLearningDate(trimmed,today):null;
    if(learningDateRequest){
      if(sendLock.current)return;
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||routineReview||cardReviewOpen||!batchReady||!syllabus.loaded||breakRef.current||archiveContext||referenceContext||targetReview||aiOffer||aiPending||localConversation||localQuiz||restFollowUp||restSuggestionPending){say('Finish or close your current review first. Nothing changed.');return;}
      if(learningDateRequest==='clarify'){say('Try “Move roadmap target Write notes in project Portfolio to tomorrow” or “Clear target date for Write notes in project Portfolio”. Use an exact name and date. Nothing changed.');return;}
      if(!active||!studyStatusScope.current.ready||projectsSaving||busy||!onCaptureLearningDate||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved roadmap right now. Nothing changed.');return;}
      const origin=studyStatusScope.current,epoch=++learningDateOpenEpoch.current;
      const review=makeLearningDateReview(projects,learningDateRequest,ownerId,today,timeZone);
      if(!review){say('I couldn’t verify the exact saved roadmap target. Open Cards to check the step and project names. Nothing changed.');setShowCardsLink(true);return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);setStudyStatusError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      sendLock.current=true;setSaving(true);
      const current=()=>{const live=studyStatusScope.current;return learningDateOpenEpoch.current===epoch&&live.active&&live.ready&&live.ownerId===origin.ownerId&&live.today===origin.today&&live.timeZone===origin.timeZone&&live.projects===origin.projects&&profileDayKey(new Date(),origin.timeZone)===origin.today;};
      void onVerifyCards(origin.projects).then(ok=>{
        if(!current()||!ok){if(learningDateOpenEpoch.current===epoch&&studyStatusScope.current.active&&studyStatusScope.current.ownerId===origin.ownerId){say('Your saved cards changed or could not be checked. Reload Cards and ask again. Nothing changed.');setShowCardsLink(true);}return;}
        setStudyStatus({kind:'learning-date',draft:review,selected:review.choices.length===1?0:null});revealNewTaskReview.current=true;
        say('I found the saved roadmap target. Check the original and proposed dates before changing it. Nothing moves automatically.');
      }).catch(()=>{if(current())say('Could not verify your saved roadmap. Nothing changed.');}).finally(()=>{sendLock.current=false;setSaving(false);});
      return;
    }
    const learningStatusRequest=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseChatLearningStatus(trimmed):null;
    if(learningStatusRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||routineReview||cardReviewOpen||!batchReady||!syllabus.loaded||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(learningStatusRequest==='clarify'){say('Use “Mark learning step: Collections | Kotlin course” or “Undo learning step: Collections | Kotlin course”. Nothing changed.');return;}
      if(!active||!studyStatusScope.current.ready||projectsSaving||busy||!onCaptureLearningStatus||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved learning path right now. Nothing changed.');return;}
      const learningDraft=makeLearningStatusReview(projects,learningStatusRequest,ownerId,today,timeZone);
      if(!learningDraft){say('I couldn’t find a matching learning step in an active project. Check the exact names in Cards. Nothing changed.');setShowCardsLink(true);return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);setStudyStatusError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setStudyStatus({kind:'learning',draft:learningDraft,selected:learningDraft.choices.length===1?0:null});revealNewTaskReview.current=true;
      say('Let’s check the saved step and its prerequisites first. Nothing changes until you confirm.');return;
    }
    const studyStatusRequest=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseChatStudyStatus(trimmed,today):null;
    if(studyStatusRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||routineReview||cardReviewOpen||!batchReady||!syllabus.loaded||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(studyStatusRequest==='clarify'){say('Use “Mark study session: Subnetting” or “Mark study session: Subnetting | Networks | yesterday”. To undo today’s check, use “Undo study session: Subnetting”. Nothing changed.');return;}
      if(!active||!studyStatusScope.current.ready||projectsSaving||busy||!onCaptureStudyStatus||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved study plan right now. Nothing changed.');return;}
      const studyDraft=makeStudyStatusReview(projects,studyStatusRequest,ownerId,today,timeZone);
      if(!studyDraft){say('I couldn’t find a unique set of matching editable study sessions. Check the saved topic, exam, date and current status in Cards. Nothing changed.');setShowCardsLink(true);return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);setStudyStatusError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setStudyStatus({kind:'study',draft:studyDraft,selected:studyDraft.choices.length===1?0:null});revealNewTaskReview.current=true;
      say('Let’s check the actual saved session first. I won’t mark anything until you confirm.');return;
    }
    const progressBatch=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?parseChatProgressBatch(trimmed):null;
    if(progressBatch){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||!batchReady||!syllabus.loaded||breakRef.current){
        say('Finish or close your current review first. No note was saved.');return;
      }
      if(progressBatch.kind==='clarify'){say('Use two to eight saved cards, like “Log progress: exam Networks: Revised subnetting; project Portfolio: Finished the outline”. I won’t save part of an unclear list.');return;}
      if(!active||!projectsReady||projectsSaving||busy||agendaLoading||offlineAgenda||!onCaptureProgressBatch||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your cards or calendar right now. Nothing was saved.');return;}
      const prepared=makeProgressBatchReview(progressBatch.requests,ownerId,today,timeZone,projects,()=>Crypto.randomUUID());
      if('error'in prepared){say(prepared.error+' Nothing was saved.');return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);setProgressReviewError('');
      revealNewTaskReview.current=true;setProgressReview(prepared.review);
      say('Here’s what you worked on. Check each note before keeping it on that card. Nothing has been saved.');return;
    }
    const combined=!isMemoryCapture&&!privateIntent&&!careIntent&&!memoryTopic?captureMixedPlan(trimmed,today):null;
    if(combined){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving||routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||!batchReady||!syllabus.loaded||breakRef.current){
        say('Finish or close your current review first. Nothing was saved.');return;
      }
      if(combined.kind==='clarify'){say('I couldn’t separate every part. Try “Add to my plans: task: Read notes tomorrow; exam: Networks due Friday”. Send timed or repeating tasks separately. I won’t save part of a mixed list.');return;}
      if(!mixedPlanReady()){say('I can’t verify your cards or calendar right now. Nothing was saved.');return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);setShowCardsLink(false);cancelRestFollow();setBreakMenu(false);
      revealNewTaskReview.current=true;
      setMixedPlan({...combined,owner:ownerId,day:today,zone:timeZone,active:null,taskResult:{kind:'pending'},cardResult:{kind:'pending'}});
      say('I separated your to-dos from your bigger plans. Pick either group to review first. Nothing was saved or scheduled.');return;
    }
    if(isMemoryCapture){
      // Never put the note's contents in chat history, AI prompts or another
      // intent parser. Memory editing is its own explicit private review.
      const intent=interpretPlannerMessage(trimmed);
      setMessages(previous=>[...previous,{from:'you',text:intent.kind==='draft_memory_batch'?'Review several memories':'Review a memory'}]);
      if(routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing was saved.');return;}
      if(intent.kind!=='draft_memory'&&intent.kind!=='draft_memory_batch'){
        say('Tell me what to remember, like “Remember for personal: I like cozy games.” For several, try “Remember these: study: I prefer examples; rest: I like quiet evenings.” Nothing was saved.');return;
      }
      if(!memoryReady){say('I can’t open your saved notes right now. Nothing was saved.');return;}
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      say(intent.kind==='draft_memory_batch'?'I separated those into '+intent.drafts.length+' notes. Review each one and choose whether I can use it in chat. Nothing is saved yet.':'Here’s your note to review. It won’t be saved until you confirm.');
      onDraftMemory(intent.kind==='draft_memory_batch'?{drafts:intent.drafts}:intent.draft);return;
    }
    if(memoryTopic){
      // Read-only memory results need the full native viewport, not the IME.
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setMessages(previous=>[...previous,{from:'you',text:'Find a saved memory by topic'}]);
      if(routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(memoryTopic.kind==='clarify'){say('Give me a short topic, like “What do you remember about exam prep?” I’ll only look in the notes you allow me to use.');return;}
      const serial=moveSerial.current,identity=memoryIdentity;
      void (async()=>{
        if(!await verifyRecall(serial,identity)){if(serial===moveSerial.current&&moveIdentityRef.current===moveIdentity)say('I can’t verify your saved memories right now. Open X’s memory to reload them.');return;}
        const result=selectTopicMemory(memories,memoryTopic.query,today);
        if(!result.notes.length){say('I couldn’t find a current chat-enabled note matching that topic. You can check X’s memory.');return;}
        say(result.total>result.notes.length?'Here are '+result.notes.length+' of '+result.total+' matching saved notes. You can review each one.':'Here '+(result.total===1?'is the matching saved note.':'are the matching saved notes.'),result.notes,true);
      })();return;
    }
    if(careIntent){
      // The amount and interval are private local health records, not chat
      // memories, optional model prompts or an automatically logged task.
      setMessages(previous=>[...previous,{from:'you',text:careIntent.kind==='open'||careIntent.kind==='read'?'Open private care log':'Private care request'}]);
      if(routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){say('Finish or close your current review first. No care record was saved.');return;}
      if(careIntent.kind==='clarify_read'){say('Which saved day do you want? Try “Show my meal log yesterday” or “Show my water log yesterday” or “Show my daily care history for the last 30 days”. I’ll open the private records, not repeat them in chat.');return;}
      if(!onCareReview?.(careIntent,()=>say('Your care record is saved privately on this device. I won’t repeat its details in chat.'))){say('I can’t open your private care log just now. Nothing was saved.');return;}
      say(careIntent.kind==='read'?'I opened the requested private records. Nothing new was recorded.':careIntent.kind==='open'?'Here’s your private care log.':careIntent.kind==='draft'?'Check the details first. I haven’t saved anything yet.':'Enter the actual record details in the private review. I haven’t guessed any details. Nothing was recorded yet.');return;
    }
    if(privateIntent){
      // Never copy a recognized private command into chat, memory, history,
      // or the optional local AI prompt. The separate editor owns its details.
      setMessages(previous=>[...previous,{from:'you',text:privateIntent.kind==='open'?'Open private reminders':privateIntent.kind==='history'||privateIntent.kind==='clarify_history'?'Private reminder history request':'Private reminder request'}]);
      if(routineReview||routineLock.current||cardReviewOpen||deadlineLock.current||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){say('Finish or close your current review first. No private reminder was saved.');return;}
      if(privateIntent.kind==='clarify_outcome'){say('Enter the saved reminder name, its original scheduled date and exact time. Nothing was recorded.');return;}
      if(privateIntent.kind==='clarify_history'){say('Choose your private reminder history for an exact date, or the last 7, 14 or 30 days. Nothing was saved.');return;}
      if(!onPrivateReminder?.(privateIntent,()=>say(privateIntent.kind==='outcome'?'Your private outcome is confirmed on this device. I won’t repeat its details in chat.':'Your private reminder is saved on this device. I won’t include its details in chat.'))){say('I can’t open your private reminders just now. Try again from Agenda when they load. Nothing was saved.');return;}
      say(privateIntent.kind==='outcome'?'Check the exact saved reminder privately, then choose what you actually did. Nothing was recorded.':privateIntent.kind==='open'?'Here are your private reminders.':privateIntent.kind==='history'?'I opened your private recorded history. Details stay on this device, not in chat.':privateIntent.kind==='draft'?(privateIntent.prefill.days!==undefined?'I opened a private review using the name, days and times you entered. Check the written dose, source and schedule there. Nothing was saved.':'I opened a private review using only the name and times you entered. Check the exact dose and source there. Nothing was saved.'):'Enter the instructions you already have in the private reminder form. Nothing was saved.');return;
    }
    if(routineReview||routineLock.current){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(/^(cancel|close|discard|stop)(?: (?:the |my )?routine review)?[.!?]?$/i.test(trimmed)){closeRoutineReview();say('Closed the routine review. Nothing changed.');}
      else say('Choose or close the routine review before starting another one. Nothing changed.');
      return;
    }
    if(cardReviewOpen||deadlineLock.current){
      setMessages(previous=>[...previous,{from:'you',text:isPrivateNamedFocusText(trimmed)?'Review private named focus':trimmed}]);
      const kind=deadlineChoices?choiceKind(deadlineChoices.intent):deadlineOpening||'exam',label=reviewLabel(kind);
      if(/^(cancel|close|discard|stop)(?: (?:the |my )?(?:exam|project|roadmap|revision|recall card|card|next step|progress) review)?[.!?]?$/i.test(trimmed)){closeDeadlineChoices();say('Closed the '+label+' review. Nothing was saved.');}
      else say('Choose or close the '+label+' review before starting another one. Nothing changed.');
      return;
    }
    if(workload&&/^(?:yes|yeah|yep|ok|okay|sure|confirm|save(?: (?:it|them|the cards))?)[.!?]?$/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say('Tap Save selected cards when you’re happy with the details. I haven’t saved anything yet.');return;
    }
    if(/^(cancel|stop) (my )?rest check-in[.!?]?$/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);cancelRestFollow();say('Okay, no check-in for this break.');return;
    }
    const referenceIntent=taskReferenceFollowup(trimmed,today);
    if(referenceIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review){say('Finish or close your current review first. Nothing changed.');return;}
      if(referenceIntent.kind==='clarify'||!taskReferenceCurrent(previousTaskReference,refScope,Date.now())){
        say('Which saved task do you mean? Look up its exact name and choose one entry, then ask me again. Nothing changed.');return;
      }
      const ref=previousTaskReference,client=supabase;
      if(!client||!active||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify that saved entry right now. Nothing changed.');return;}
      if(referenceIntent.kind==='status'&&ref.row.day!==today){say('That entry is not on today’s Agenda. Open its saved date to review it. Nothing was marked.');return;}
      if(referenceIntent.kind==='move'&&(ref.row.kind!=='one_off'||ref.row.status!=='pending')){say('Only an unfinished one-off can be moved here. Open the saved entry to review it. Nothing moved.');return;}
      const serial=moveSerial.current,identity=moveIdentity;
      const current=()=>{const live=statusContext.current;return moveSerial.current===serial&&moveIdentityRef.current===identity&&live.active&&live.ready&&live.ownerId===ref.scope.owner&&live.today===ref.scope.day&&live.timeZone===ref.scope.zone&&profileDayKey(new Date(),live.timeZone)===live.today;};
      setFreeUntil(null);setRestOfferUntil(null);setBreakMenu(false);
      say('I’ll check the selected “'+ref.row.title+'” again before opening a review.');
      void (async()=>{
        try{
          if(referenceIntent.kind==='status'){
            const row=await readExactReference(ref,current);if(!current())return;
            const task=row?referencedTodayTask(row,statusContext.current.tasks,today):null;
            if(!task){say('That saved entry changed or is no longer verified. Look it up again. Nothing was marked.');return;}
            if(task.status===referenceIntent.desired){say('It’s already '+(referenceIntent.desired==='done'?'done':'pending')+'. Nothing changed.');return;}
            const checked=referenceStatusCheckRequest(task,ref.scope,referenceIntent.desired,Crypto.randomUUID());
            if(!checked||!await checkReferenceStatus(checked,current)||!current()){if(current())say('That task is locked or its exact saved details changed. Refresh Agenda and look it up again. Nothing was marked.');return;}
            const newest=referencedTodayTask(row!,statusContext.current.tasks,today);
            if(!newest||newest.taskRevision!==task.taskRevision||newest.occurrenceRevision!==task.occurrenceRevision){say('The saved entry changed while checking it. Look it up again. Nothing was marked.');return;}
            if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
            setStatusReview({request:{title:task.title,desired:referenceIntent.desired},day:today,choices:[task],selected:task.id,reference:ref,referenceCheck:checked});
            sayAction({kind:'task_review',title:task.title});return;
          }
          const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);
          try{
            const before=await client.auth.getSession();if(!current()||abort.signal.aborted||before.error||before.data.session?.user.id!==ownerId)throw Error('Changed');
            const {data,error}=await client.rpc('review_one_off_edit',{expected_owner:ref.scope.owner,expected_today:ref.scope.day,expected_zone:ref.scope.zone,occurrence_id:ref.row.id}).abortSignal(abort.signal);
            const after=await client.auth.getSession();if(!current())return;
            const source=!abort.signal.aborted&&!error&&!after.error&&after.data.session?.user.id===ownerId?parseOneOffEditReview(data,ownerId,today,timeZone,ref.row.id):null;
            if(!source||!matchesReferencedMove(ref.row,source)){say('That saved entry changed or is no longer verified. Look it up again. Nothing moved.');return;}
            say('Here’s the selected task from '+formatProjectDate(source.day)+'. Check the new date and time before saving. Nothing moved yet.');
            openMove({owner:ownerId,today,zone:timeZone,source,destination:referenceIntent.destination});
          }finally{clearTimeout(timer);}
        }catch{if(current())say('I couldn’t verify the selected entry just now. Look it up again. Nothing changed.');}
      })();
      return;
    }
    const taskLookupIntent=savedTaskLookupIntent(trimmed,today);
    if(taskLookupIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(taskLookupIntent.kind==='clarify'){say('Tell me one exact saved task name and, if you want, a date in the last 30 or next 365 days. Try “Task status: Read notes yesterday”.');return;}
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||breakRef.current){say('Finish or close the open review first. I haven’t changed anything.');return;}
      if(!active||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today||!supabase){say('I can’t verify your saved task entries now. Try again when Agenda is available.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);setBreakMenu(false);
      say('Let me check the actual saved entries. I won’t mark anything or guess whether you did it.');
      setTaskLookup({owner:ownerId,day:today,zone:timeZone,query:taskLookupIntent.query,serial:++lookupSerial.current});return;
    }
    const gameRequest=breakGameIntent(trimmed),currentGame=breakRef.current;
    if(currentGame){
      const round=breakRound(currentGame),choice=breakGameAnswer(trimmed);
      if(round&&choice!==null){answerBreak(round.id,choice);return;}
      if(round&&/^(next( round)?|skip( round)?)[.!?]?$/i.test(trimmed)){continueBreak(round.id);return;}
      if(/^(stop( game)?|end game|quit( game)?|cancel( game)?)[.!?]?$/i.test(trimmed)){closeBreak();return;}
      // Unrelated messages leave the optional game and retain normal task handling.
      keepBreak(null);
    }
    setBreakMenu(false);
    if(gameRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){say('Your review is still open. Finish or close it first; then we can play.');return;}
      if(gameRequest==='menu'){setBreakMenu(true);say('Sure. Riddles, or two truths and a lie?');}
      else openBreak(gameRequest);
      return;
    }
    const routineRead=routineCalendarIntent(trimmed);
    if(routineRead){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||routineReview||routineLock.current||cardReviewOpen){say('Finish or close your current review first. Nothing changed.');return;}
      if(routineRead.kind==='clarify'){say('Tell me the exact saved routine or ask for all active routine progress over the last 7, 14 or 30 dates. Try “Routine history: Read notes | 14 days”.');return;}
      if(!active||!ownerId||!onRoutineCalendar||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved routines right now. Refresh Agenda and try again. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);composerRef.current?.blur();if(Platform.OS!=='web')Keyboard.dismiss();
      if(onRoutineCalendar({owner:ownerId,day:today,zone:timeZone,query:routineRead.query}))say(routineRead.query.mode==='stopped'?'Let’s look at your stopped routines and their saved checkmarks. I won’t restart anything.':routineRead.query.mode==='overview'?'Let’s look at recorded progress on your active routines, one page at a time. No missing day is counted as a failure.':'Let’s look at the exact saved routine. I won’t change the series or mark anything complete.');
      else say('I couldn’t open the saved routine calendar. Nothing changed.');
      return;
    }
    const stopIntent=parseChatRoutineStop(trimmed);
    const routineIntent=stopIntent??parseChatRoutineEdit(trimmed);
    if(routineIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(routineIntent.kind==='clarify'){if(stopIntent){say('Tell me the exact routine name, like “Stop routine: Read notes”. Stopping a series removes unfinished open entries, not just one date. Nothing stopped.');return;}say('Tell me the exact routine name, like “Edit routine: Read notes”. Put the name in double quotes if it includes a time or unusual date words. To change the clock, say “Change routine: Read notes to 7 pm”. Nothing changed.');return;}
      if(!routineContext.current.ready||!(routineIntent.request.stop?onPreviewRoutineStop:onPreviewRoutineEdit)||!supabase){say('I can’t verify your routines right now. Refresh Agenda and ask again. Nothing changed.');return;}
      const request=routineIntent.request,sources=matchingRoutineSources(routines,request.title,ownerId,today,timeZone);
      if(sources===null){say('I can’t verify all exact matching routines. Open Agenda to review the saved series. Nothing changed.');return;}
      if(!sources.length){say('I couldn’t find an active routine with that exact name. Check Agenda. I haven’t created or changed anything.');return;}
      if(sources.length===1){void openRoutine(request,sources,sources[0]);return;}
      if(request.stop&&!distinctRoutineStopChoices(sources)){say('Some routines with that name look identical. Open Agenda to check the exact series yourself. Nothing stopped.');return;}
      setRoutineReview({request,sources,selected:null});say('There’s more than one routine with that exact name. Choose the saved series you mean.'+(request.stop?' This is only a stop review. Nothing stopped.':''));return;
    }
    const protectedReadIntent=protectedScheduleIntent(trimmed);
    if(protectedReadIntent){
      // Keep the result in a transient screen, not the saved conversation.
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(protectedReadIntent==='clarify'){say('Tell me the exact saved window, like “Show protected schedule: Tuition”. I’ll check its next 14 profile dates.');return;}
      if(!active||!protectedReadReady||busy||agendaLoading||offlineAgenda||!onVerifyProtectedRead||!ownerId||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved protected schedule right now. Reload Agenda and try again. Nothing changed.');return;}
      const source=protectedTimes,asOf=Date.now(),serial=briefSerial.current,scope=briefScope;
      composerRef.current?.blur();Keyboard.dismiss();
      void onVerifyProtectedRead(source).then(ok=>{
        if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
        const result=ok?readProtectedSchedule(source,protectedReadIntent,today,timeZone,asOf):null;
        const context=result?{owner:ownerId,day:today,zone:timeZone,source,result,asOf}:null;
        if(!context||!protectedReadCurrent(context)||learningDraftLive.current.blocked){say('Your saved schedule or profile day changed. Reload before asking again. Nothing changed.');return;}
        say('Here are the saved dates, including any changes. I won’t guess whether you attended.');setProtectedRead(context);
      }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t verify those saved dates. Nothing changed.');});
      return;
    }
    const protectedDate=parseProtectedDateRequest(trimmed,today);
    if(protectedDate){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded||routineReview||cardReviewOpen){say('Finish or close the current review first. Nothing changed.');return;}
      if(protectedDate==='clarify'){say('Use “Move protected window: Tuition | tomorrow | 17:00”, “Cancel protected window: Tuition | tomorrow” or “Restore protected window: Tuition | 2026-12-24”. I’ll check just one date, not the whole schedule.');return;}
      if(!protectedReady||busy||agendaLoading||offlineAgenda||!onProtectedDate||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved schedule right now. Nothing changed.');return;}
      const choices=protectedDateChoices(protectedTimes,protectedDate,today,timeZone,Date.now());
      if(!choices.length){say('I couldn’t find a matching future '+(protectedDate.action==='restore'?'cancelled':'active')+' protected window at that date. Check Protected time. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      say(choices.length>1?'Choose which saved occurrence you mean. I’ll leave the rest of the schedule alone.':'Check that one saved date first. I won’t change the repeating schedule.');
      onProtectedDate({owner:ownerId,day:today,zone:timeZone,rows:protectedTimes,request:protectedDate},choice=>say(choice.newClock?'Changed '+choice.source.title+' on '+formatProjectDate(choice.date)+' to '+choice.newClock+' only. No other plans moved.':(protectedDate.action==='cancel'?'Cancelled ':'Restored ')+choice.source.title+' on '+formatProjectDate(choice.date)+' only. No other plans moved.'));return;
    }
    const protectedEdit=parseChatProtectedEdit(trimmed);
    if(protectedEdit){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(protectedEdit.kind==='clarify'){say('Try “Edit protected time: Tuition” or “Change protected time: Tuition to 4 pm”. I won’t guess the time or add a new window.');return;}
      if(!protectedReady||busy||!onProtectedEdit){say('I can’t verify your saved personal time just now. Open Protected time in Agenda and try again. Nothing changed.');return;}
      const matches=matchingProtectedEditWindows(protectedTimes,protectedEdit.request.title);
      if(matches===null){say('I couldn’t verify all matching windows. Open Protected time in Agenda. Nothing changed.');return;}
      if(!matches.length){say('I couldn’t find an editable saved window with that exact name. Prayer breaks must be reviewed from Agenda. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      say(matches.length>1?'There’s more than one saved window with that name. Choose which one you mean.':'Here’s the saved window. Check the proposed time before you save anything.');
      onProtectedEdit({owner:ownerId,reviewedDay:today,zone:timeZone,request:protectedEdit.request,rows:protectedTimes},title=>say('Saved “'+title+'”. I’ll use the updated protected window when planning.'));return;
    }
    const archiveIntent=parseChatArchive(trimmed);
    if(archiveIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(archiveIntent.kind==='clarify'){say('Try “Show my archived cards”, “Archive project Portfolio”, or “Restore archived exam Networks”. I won’t guess a card or archive a group.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);setShowCardsLink(false);void startArchiveContext(archiveIntent.request);return;
    }
    const fileIntent=parseChatCardFile(trimmed);
    const progressIntent=fileIntent?null:parseChatCardProgress(trimmed);
    const stepIntent=fileIntent||progressIntent?null:parseChatCardNextStep(trimmed);
    const cardCheckInIntent=fileIntent||progressIntent||stepIntent?null:parseChatCardCheckIn(trimmed,today);
    const deadlineIntent=fileIntent||progressIntent||stepIntent||cardCheckInIntent?null:parseChatCardDeadline(trimmed,today);
    if(fileIntent||progressIntent||stepIntent||deadlineIntent||cardCheckInIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){
        say('Finish or close your current review first. Nothing changed.');return;
      }
      if(fileIntent?.kind==='clarify'){say('Tell me the exact saved card, like “Review a text file for exam Networks”. Choose the file yourself after the review opens. Nothing was read or saved.');return;}
      if(progressIntent?.kind==='clarify'){say('Tell me the saved project or exam and your note, like “Log progress for project Portfolio: Finished the outline”. Nothing changed.');return;}
      if(stepIntent?.kind==='clarify'){say('Tell me the saved card and next step, like “Set project Portfolio next step to Draft the case study”. Nothing changed.');return;}
      if(cardCheckInIntent?.kind==='clarify'){say('Tell me the exact saved card and one date, like “Check in on Portfolio update tomorrow”. I won’t make a deadline or alarm from that. Nothing changed.');return;}
      if(deadlineIntent?.kind==='clarify'){const noun=deadlineIntent.cardKind;say('Tell me the exact '+noun+' name and a future date, like “Move my Software testing '+noun+' to 2027-01-20”. Nothing was changed.');return;}
      const intent:CardReviewIntent|null=fileIntent?.kind==='review'?{kind:'file',request:fileIntent.request}:progressIntent?.kind==='review'?{kind:'progress',request:progressIntent.request}:stepIntent?.kind==='review'?{kind:'next-step',request:stepIntent.request}:cardCheckInIntent?.kind==='review'?{kind:'check-in',request:cardCheckInIntent.request}:deadlineIntent?.kind==='review'?{kind:'deadline',request:deadlineIntent.request}:null;
      if(!intent)return;
      const request=intent.request,noun=request.cardKind??'card';
      if(!projectsReady||busy||agendaLoading||offlineAgenda||!onCardDeadline||!onVerifyCards||profileDayKey(new Date(Date.now()),timeZone)!==today){
        say('I can’t verify the saved '+noun+' or calendar right now. Open Cards or try again when it loads.');return;
      }
      const matches=intent.kind==='check-in'?chatCardCheckInMatches(projects,intent.request):chatCardDeadlineMatches(projects,intent.request);
      if(!matches.length){say('I couldn’t find an active '+noun+' with that exact name. Open Cards to check the name. I haven’t added or changed a card.');setShowCardsLink(true);return;}
      setShowCardsLink(false);
      if(matches.length===1){void openCardReview(matches[0],intent);return;}
      if(matches.length>8){say('There are too many '+noun+'s with that exact name. Open Cards and rename or choose the card there. Nothing was changed.');setShowCardsLink(true);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent,cards:matches,selected:null});
      say('I found more than one matching '+noun+'. Pick the saved card you mean.');return;
    }
    const roadmapIntent=parseChatLearningRoadmap(trimmed);
    if(roadmapIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){
        say('Finish or close your current review first. Nothing changed.');return;
      }
      if(roadmapIntent.kind==='clarify'){say(roadmapIntent.error+' Nothing was saved.');return;}
      if(!projectsReady||busy||agendaLoading||offlineAgenda||!onLearningRoadmap||!onVerifyCards||profileDayKey(new Date(Date.now()),timeZone)!==today){
        say('I can’t verify the saved project or calendar right now. Open Cards or try again when it loads.');return;
      }
      const request=roadmapIntent.request,matches=chatLearningRoadmapMatches(projects,request.title);
      if(!matches.length){say('I couldn’t find an active project with that exact name. Open Cards to check the name. I haven’t added or changed a card.');setShowCardsLink(true);return;}
      setShowCardsLink(false);
      if(matches.length===1){void openCardReview(matches[0],{kind:'project',request});return;}
      if(matches.length>8){say('There are too many projects with that exact name. Rename or choose one in Cards. Nothing was changed.');setShowCardsLink(true);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent:{kind:'project',request},cards:matches,selected:null});
      say('I found more than one matching project. Pick the saved card you mean.');return;
    }
    const revisionIntent=parseChatRevisionBatch(trimmed);
    if(revisionIntent){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){
        say('Finish or close your current review first. Nothing changed.');return;
      }
      if(revisionIntent.kind==='clarify'){say(revisionIntent.error+' Nothing was saved.');return;}
      if(!projectsReady||busy||agendaLoading||offlineAgenda||!onRevisionBatch||!onVerifyCards||profileDayKey(new Date(Date.now()),timeZone)!==today){
        say('I can’t verify your saved cards or calendar right now. Open Cards or try again when it loads.');return;
      }
      const request=revisionIntent.request,matches=chatRevisionBatchMatches(projects,request.title);
      if(!matches.length){say('I couldn’t find an active project or exam with that exact name. Check Cards first. I haven’t changed anything.');setShowCardsLink(true);return;}
      setShowCardsLink(false);
      if(matches.length===1){void openCardReview(matches[0],{kind:'revision',request});return;}
      if(matches.length>8){say('There are too many matching cards. Rename or choose one in Cards. Nothing was changed.');setShowCardsLink(true);return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent:{kind:'revision',request},cards:matches,selected:null});
      say('I found more than one matching card. Pick the saved card you mean.');return;
    }
    const promiseRequest=promiseChatIntent(trimmed);
    if(promiseRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked||liveStudyStatus||breakRef.current){
        say('Finish or close your current review first. I won’t replace it with another one.');return;
      }
      if(promiseRequest.kind==='clarify'){say(/^\s*(?:show|review) (?:my )?promise (?:progress|results)/i.test(trimmed)?'Give me the exact saved wording, for example “Show promise progress: Read my notes”. Nothing was changed.':'Write the promise in your own words, without instructions about rewards or scoring. Nothing was saved.');return;}
      if(offlineAgenda||agendaLoading||busy){say('I can’t verify your saved promises right now. Let’s check them when Agenda is available.');return;}
      if(promiseRequest.kind==='recap'||promiseRequest.kind==='progress'){
        // These are read-only results, not another typing step. On Android
        // the IME can cover most of the result and intercept scroll gestures.
        // Leave ordinary conversational sends and incomplete commands alone.
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
        setFreeUntil(null);setRestOfferUntil(null);setRestOfferEnds(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);
        revealNewTaskReview.current=true;setPromiseRecap(promiseRequest.kind==='progress'?{title:promiseRequest.title}:{});
        return;
      }
      if(!onPromises){say('Open Promises from Home to review the actual saved records.');return;}
      if(promiseRequest.kind==='draft'){say('Alright. I’ve opened those words as a draft. Choose how you want it checked; nothing is promised until you confirm.');onPromises(promiseRequest.text);}
      else {say('Here’s your saved promise history. We can look at the actual records.');onPromises();}
      return;
    }
    if(xNameIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      setNameMoment(true);return;
    }
    if(/^(?:(?:show|open|view) (?:me )?(?:my )?(?:later tasks|tasks beyond this week|long.range agenda)|what tasks do i have later)[.?!]?$/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving){say('Finish or close the current review first. Nothing changed.');return;}
      if(!onLaterAgenda||offlineAgenda||agendaLoading){say('Open Agenda’s later dates when the saved calendar is available.');return;}
      say('Let’s look at the tasks you’ve already saved beyond this week. Nothing will be scheduled or changed.');onLaterAgenda();return;
    }
    if(weeklyOverlapIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||learningDraftLive.current.blocked||breakRef.current){say('Finish or close the current review first. Nothing changed.');return;}
      if(!onAvailability||offlineAgenda||agendaLoading||busy||taskError||!protectedReady||!projectsReady||projectsSaving||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved calendar right now. I won’t guess about clashes.');return;}
      say('Let’s check today and the next six saved dates together. You can review the exact times; I won’t move anything.');onAvailability(0,undefined,true);return;
    }
    const openTimeRequest=parseOpenTimeChat(trimmed,today);
    if(openTimeRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(openTimeRequest==='clarify'){say('Choose today, tomorrow or an exact date in the next seven days, with optional hours like 8 am to 5 pm. I’ll check only your saved calendar.');return;}
      if(!onAvailability||offlineAgenda||agendaLoading||busy||taskError||!protectedReady||!projectsReady||projectsSaving||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved calendar right now. I won’t guess when you’re free.');return;}
      if(openTimeRequest.purpose==='conflicts'){say('Let’s check the times you actually saved. Some overlaps may be intentional. Choose Review time overlaps; I won’t move anything.');onAvailability(openTimeRequest.offset);return;}
      say('Let’s check the gaps in your saved day. Those aren’t obligations; you can keep the time free.');onAvailability(openTimeRequest.offset,openTimeRequest.window);return;
    }
    const mixedDates=parseChatMixedAgendaWindows(trimmed);
    if(mixedDates){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      const windows=mixedDates==='invalid'?null:resolveChatStudyWindows(mixedDates,today);
      if(!windows){say('Choose two to seven distinct dates in the next seven days, with clear start and end times for each. Nothing was scheduled.');return;}
      if(!onAgendaBatch||offlineAgenda||agendaLoading||busy||taskError||!protectedReady||!projectsReady||projectsSaving||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved calendar and study plans right now. Nothing changed.');return;}
      say('Let’s check tasks and study for those exact dates. Choose your rest and review each day; no times are saved automatically.');onAgendaBatch(0,windows,true);return;
    }
    const wholeDayRequest=parseWholeDayPlanningChat(trimmed,today);
    if(wholeDayRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(wholeDayRequest==='clarify'){say('Choose an exact day in the next seven days. Nothing was scheduled.');return;}
      if(!onAgendaBatch||offlineAgenda||agendaLoading||busy||taskError||!protectedReady||!projectsReady||projectsSaving||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved calendar and study plans right now. Nothing changed.');return;}
      say('Let’s fit tasks and study around what is already booked, with time to breathe. You choose what goes first; nothing is saved until you review it.');onAgendaBatch(wholeDayRequest.offset,undefined,true);return;
    }
    const batchPlanRequest=/^(?:please )?plan (?:several|multiple) tasks(?: (today|tomorrow))?[.?!]?$/i.exec(trimmed);
    if(batchPlanRequest){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving){say('Finish or close your current review first. Nothing changed.');return;}
      if(!onAgendaBatch){say('Open Plan several tasks in Agenda when you are ready.');return;}
      if(offlineAgenda||busy){say('I can’t verify the saved calendar right now. Nothing changed.');return;}
      say('Pick a day and a free window. We can review the times together before saving anything.');onAgendaBatch(batchPlanRequest[1]?.toLowerCase()==='tomorrow'?1:0);return;
    }
    if(/^(?:(?:open|show|view) (?:my |the )?focus(?: and earn| & earn| reward(?:s| session)?)?|(?:start|do) (?:a )?focus reward session)[.?!]?$/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving){say('Finish or close your current review first. Nothing changed.');return;}
      if(!onFocusEarn){say('Open Focus & earn from Home when you are ready.');return;}
      if(offlineAgenda||busy){say('Let’s check the server when you’re connected. No session was started.');return;}
      say('Choose a little time for yourself. I won’t start a session or grant a reward until you choose.');onFocusEarn();return;
    }
    if(gentleReturnIntent(trimmed)||returnAction||recentRecoveryIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      if(!returnAction&&!recentRecoveryIntent(trimmed)){
        say('Hey, welcome back. You don’t have to make up for every day at once. Let’s take one small step, or leave it for later.');
        if(active&&ownerId&&profileDayKey(new Date(),timeZone)===today){
          // This is a review with actionable choices, not another typing step.
          // Restore the viewport before the user can tap a choice; Android IME
          // overlays can retain stale accessibility bounds and intercept taps.
          composerRef.current?.blur();if(Platform.OS!=='web')Keyboard.dismiss();
          keepHistoryChoice({kind:'return',owner:ownerId,day:today,zone:timeZone,openedAt:Date.now()});
        }
        return;
      }
      if(!active||!ownerId||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify the calendar right now. Let’s leave your plan unchanged.');return;}
      if(returnAction==='recent'||recentRecoveryIntent(trimmed)){
        if(!onRecovery){say('Open Day history from Agenda to look back when you are ready.');return;}
        say('Here are the last three saved dates. Nothing is getting added to your plate. You can leave them in history.');onRecovery(undefined,true);return;
      }
      if(returnAction==='today'){say('Here’s today’s saved plan. Pick what matters today; yesterday can stay in history.');onAgenda();return;}
      if(!projectsReady||!protectedReady){say('I can’t verify your study plans and protected time yet. Nothing moved.');return;}
      if(!countMissedStudy(projects,today)){say('I don’t see a past study session I can safely move. No need to create one.');return;}
      setCatchUpOpen('single');say('Choose free minutes after your other plans. We’ll review just one study session. The rest can wait.');return;
    }
    const prayerRead=prayerHistoryIntent(trimmed);
    if(prayerRead){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(prayerRead.kind==='clarify'){say('I can show 7, 14 or 30 saved calendar dates, or a specific date (YYYY-MM-DD).');return;}
      if(!active||!ownerId||!onPrayerHistory||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved prayer records yet. Try Prayer history from Home or the Progress journal when your calendar is ready.');return;}
      if(prayerRead.anchor&&!validPrayerHistoryAnchor(prayerRead.anchor,today)){say('Choose a real date on or before today. I can’t read future prayer records.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);composerRef.current?.blur();if(Platform.OS!=='web')Keyboard.dismiss();
      say('Here are your saved prayer records. An unmarked or missing date doesn’t tell me whether you prayed.');onPrayerHistory(prayerRead.window,prayerRead.anchor);return;
    }
    const progressRead=progressPeriodIntent(contextualHistory??trimmed);
    const pastRead=progressRead?null:pastHistoryIntent(contextualHistory??trimmed,today);
    if(progressRead||pastRead){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(!active||!ownerId||(progressRead?!onProgress:!onRecovery)||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today){say(progressRead?'I can’t verify your saved progress right now. Try again when the calendar is available.':'I can’t verify your saved history right now. Try again when the calendar is available.');return;}
      // These are read-only questions; retire unrelated unsaved suggestions.
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      const clarify=(kind:HistoryChoiceKind)=>{
        composerRef.current?.blur();if(Platform.OS!=='web')Keyboard.dismiss();
        keepHistoryChoice({kind,owner:ownerId,day:today,zone:timeZone,openedAt:Date.now()});
        say(kind==='period'?'I can look at this calendar week, or the last 7, 14 or 30 dates including today. Which one do you want?':'Which day? You can say yesterday, 12 days ago, or give me the full date. I won’t guess.');
      };
      if(progressRead){
        if(progressRead.kind==='clarify'){clarify('period');return;}
        say(progressRead.window==='week'?'Here are your saved records from Monday through today. No guesses about days you didn’t log.':'Here are your saved records for '+progressRead.window+' calendar days, including today. No guesses about days you didn’t log.');onProgress?.(progressRead.window);return;
      }
      if(pastRead?.kind==='clarify'){clarify('day');return;}
      if(pastRead?.kind==='outside'){say(pastRead.day>=today?'That day is today or still ahead. Check Agenda for its current plan.':'I can open the last 30 past dates. That one is older, so I won’t guess what you did.');return;}
      if(pastRead?.kind==='day'){say('Let’s look at '+formatProjectDate(pastRead.day)+'. I can show what you recorded, not guess what happened.');onRecovery?.(pastRead.day);return;}
    }
    if(/^(?:open|show|view) (?:my |the )?progress journal[.?!]?$/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review){say('Finish or close your current review first. Nothing changed.');return;}
      if(onProgress){say('Here’s your saved progress history. It doesn’t change tasks or rewards.');onProgress();}
      else say('Open the Progress journal from Home.');
      return;
    }
    if(monthPlanIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||learningDraftLive.current.blocked||breakRef.current){say('Finish or close the current review first. Nothing changed.');return;}
      if(!onLaterAgenda||!onWeeklyTimeline||!onVerifyStudyOffer||!dueReadCurrent(true)){say('I can’t verify your saved calendar yet. Refresh Agenda and Cards, then ask again.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      composerRef.current?.blur();Keyboard.dismiss();
      setMonthContext({owner:ownerId,day:today,zone:timeZone});
      say('Let’s look across the next 30 saved dates. Open a day for details; nothing moves here.');return;
    }
    const prayerTiming=prayerTodayIntent(trimmed);
    if(prayerTiming){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(!onPrayerTracker||!active||!ownerId||profileDayKey(new Date(),timeZone)!==today){say('I can’t check the saved prayer schedule on this calendar right now. I won’t guess.');return;}
      cancelRestFollow();setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      composerRef.current?.blur();Keyboard.dismiss();
      say('Let me check your saved prayer times. I won’t mark anything.');
      setPrayerTodayContext({owner:ownerId,today,zone:timeZone,intent:prayerTiming});return;
    }
    if(nowPlanIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded||learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(!onVerifyStudyOffer||!onWeeklyTimeline||!active||!ownerId||profileDayKey(new Date(),timeZone)!==today){say('I can’t check your saved commitments on this calendar right now. Nothing moved.');return;}
      cancelRestFollow();setFreeUntil(null);setRestOfferUntil(null);setRestOfferEnds(null);setMoveChoices([]);
      composerRef.current?.blur();Keyboard.dismiss();
      say('Let’s check what you actually have saved right now and what comes next. I won’t assume the rest of your time is free.');
      setNowContext({owner:ownerId,today,zone:timeZone});return;
    }
    const datedRead=datedOverviewIntent(trimmed,today);
    if(datedRead){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(datedRead.kind==='clarify'){say('Which exact date do you mean? Try “What do I have on '+today+'?” Nothing moved.');return;}
      if(datedRead.kind==='later-tasks'||datedRead.kind==='later-plan'){
        if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close the current review first. Nothing changed.');return;}
        if(!ownerId||!onLaterAgenda||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(Date.now()),timeZone)!==today){say('I can’t verify the saved plan right now. Open Agenda when your calendar is available.');return;}
        setWeekContext(null);setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
        const includeCards=datedRead.kind==='later-plan';
        say('Here '+(includeCards?'is the saved plan, including tasks, routines, study, deadlines and protected time':'are the saved one-off tasks')+' for '+formatProjectDate(datedRead.day)+'. This isn’t your full schedule, so I won’t assume the day is free.');onLaterAgenda(datedRead.day,includeCards);return;
      }
      if(datedRead.kind==='outside'){
        if(datedRead.day<today&&historyDays(today).includes(datedRead.day)){
          if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
          if(!onRecovery||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(Date.now()),timeZone)!==today){say('I can’t verify your saved history right now. Try again when the calendar is available.');return;}
          say('That date has passed. Here are the saved records for '+formatProjectDate(datedRead.day)+'.');onRecovery(datedRead.day);return;
        }
        say(datedRead.day<today?'That date is older than the 30 past days I can open. I won’t guess what happened.':laterAgendaOffset(today,datedRead.day)!==null?'That date is beyond my seven-day planning suggestions. Ask me what you have on that date to see your saved plan.':'That date is beyond the next 365 days I can open here. I won’t guess whether it’s free.');return;
      }
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){
        say('Finish or close the current review first. Nothing changed.');return;
      }
      if(offlineAgenda||profileDayKey(new Date(Date.now()),timeZone)!==today||!projectsReady||!protectedReady||agendaLoading||busy||taskError){say('I can’t verify that day yet. Refresh Agenda or Cards and ask again.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      const outstanding=datedRead.kind==='day'&&datedRead.outstanding;
      if(outstanding){
        if(frozenBatch||syllabus.saving||routineReview||cardReviewOpen){say('Finish or close your current review first. Nothing changed.');return;}
        if(!dueReadCurrent()||!onVerifyStudyOffer){say('I can’t check your saved day yet. Refresh Agenda and Cards, then ask again.');return;}
        const serial=briefSerial.current;
        void onVerifyStudyOffer().catch(()=>false).then(ok=>{
          if(serial!==briefSerial.current||briefScope!==latestBriefScope.current)return;
          if(!ok||!dueReadCurrent()){say('Your saved day changed or couldn’t load. Refresh Agenda and Cards before asking again.');return;}
          setWeekContext({owner:ownerId,day:today,zone:timeZone,selectedDay:today,outstanding:true});
          say('Here’s what’s still open today, from the tasks, study and dates you’ve saved. I’ve kept fixed time separate.');
        });
        return;
      }
      setWeekContext({owner:ownerId,day:today,zone:timeZone,selectedDay:datedRead.day});
      say('Here’s what you have saved for '+formatProjectDate(datedRead.day)+'. Take a look before deciding what else fits.');return;
    }
    const workloadRead=weeklyWorkloadIntent(trimmed);
    if(workloadRead||weeklyOverviewIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded||
        workloadRead&&(frozenBatch||syllabus.saving||routineReview||cardReviewOpen)){
        say('Finish or close the current review first. Nothing changed.');return;
      }
      if(offlineAgenda||profileDayKey(new Date(Date.now()),timeZone)!==today||!projectsReady||!protectedReady||agendaLoading||busy||taskError){say('I can’t verify the whole week yet. Refresh your Agenda or cards, then ask again.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      if(workloadRead){
        if(!dueReadCurrent(true)||!onVerifyStudyOffer){say('I can’t check your saved workload yet. Refresh Agenda and Cards, then ask again.');return;}
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
        const serial=briefSerial.current;
        void onVerifyStudyOffer().catch(()=>false).then(ok=>{
          if(serial!==briefSerial.current||briefScope!==latestBriefScope.current)return;
          if(!ok||!dueReadCurrent(true)){say('Your saved plan changed or couldn’t load. Refresh Agenda and Cards before asking again.');return;}
          setWeekContext({owner:ownerId,day:today,zone:timeZone,workloadMap:true});
          say('Here’s the work you’ve actually estimated for the next seven days. Some things may still need an estimate. This isn’t a guess at your free time.');
        });return;
      }
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setWeekContext({owner:ownerId,day:today,zone:timeZone});say('Here’s what you’ve actually saved for the next seven days. Tap a day to see the details. Nothing moved.');return;
    }
    const deadlineReviewBrief=projectDeadlineReviewIntent(trimmed);
    const horizonBrief=deadlineReviewBrief?null:projectHorizonIntent(trimmed,today);
    const datedBrief=horizonBrief||deadlineReviewBrief?null:datedProjectBriefIntent(trimmed,today);
    if((datedBrief||horizonBrief||deadlineReviewBrief)&&profileDayKey(new Date(Date.now()),timeZone)!==today){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);say('Your profile day changed. Refresh the calendar before asking for a date.');return;
    }
    if(datedBrief?.kind==='history'){
      // Keep original study titles/records out of retained Chat. This is an
      // actual exact-date read from the full saved local library.
      setMessages(previous=>[...previous,{from:'you',text:'Review saved study for a past date'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(!active||!ownerId||!projectsReady||projectsSaving||busy||offlineAgenda||agendaLoading||taskError||!historyProjects||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your saved study records right now. Reload Cards and ask again.');return;}
      composerRef.current?.blur();Keyboard.dismiss();
      const result=historicalStudyDay(historyProjects,datedBrief.day,today);
      if(!result){say('I couldn’t verify all the saved study blocks. Reload Cards before asking again.');return;}
      const context:DatedStudyContext={owner:ownerId,day:today,zone:timeZone,activeCards:projects,library:historyProjects,result};
      const serial=++briefSerial.current;
      void onVerifyCards(projects).then(ok=>{
        if(briefSerial.current!==serial||!archiveLive.current.active||archiveLive.current.ownerId!==context.owner)return;
        if(!ok||!datedStudyCurrent(context)){say('Your saved study records or calendar changed. Reload Cards before asking again.');return;}
        say('Here are the saved blocks for that date, with the days you actually checked them kept separate.');
        setDatedStudy(context);
      }).catch(()=>{if(briefSerial.current===serial&&archiveLive.current.active&&archiveLive.current.ownerId===context.owner)say('I couldn’t check the saved study records. Try again.');});
      return;
    }
    if(datedBrief&&datedBrief.kind!=='review'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say(datedBrief.kind==='clarify'?'Tell me the exact date for your saved study or deadlines. Nothing changed.':datedBrief.studyHistory?'That date is older than the 30 past study dates I can show. Open Cards for older saved records.':datedBrief.day<today?'That date has passed. Open Cards for saved history.':'That date is beyond the next 365 days I can show here. Open Cards for your saved plans.');return;
    }
    const focusBrief=deadlineReviewBrief||horizonBrief||datedBrief?null:projectDeadlineFocusIntent(trimmed);
    const namedDeadline=deadlineReviewBrief||horizonBrief||datedBrief||focusBrief?null:namedDeadlineBriefIntent(trimmed);
    if(namedDeadline?.kind==='clarify'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);say('Which saved exam or project do you mean? Try “How many days until my Networks exam?” Nothing changed.');return;
    }
    const brief:ProjectBriefRequest|null=deadlineReviewBrief??horizonBrief??(datedBrief?.kind==='review'?datedBrief.request:focusBrief??(namedDeadline?.kind==='review'?namedDeadline.request:projectBriefIntent(trimmed)));
    if(brief){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){
        say('Finish or close the current review first. Nothing changed.');return;
      }
      if(!projectsReady||busy||!ownerId||!validProjectDate(today)||!onVerifyCards||brief.deadlineOnly&&(projectsSaving||profileDayKey(new Date(),timeZone)!==today)){say('I can’t verify your saved cards right now. Open Cards or try again when they load.');return;}
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      const serial=briefSerial.current,scope=briefScope,verifiedSnapshot=brief.date||brief.range||brief.deadlineReview||brief.important||brief.relatedTasks||brief.deadlineOnly?briefSnapshot:undefined;
      void onVerifyCards(projects).then(ok=>{
        if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
        if(!ok||brief.deadlineOnly&&(!archiveLive.current.projectsReady||archiveLive.current.projectsSaving||archiveLive.current.busy)||verifiedSnapshot!==undefined&&(latestBriefSnapshot.current!==verifiedSnapshot||profileDayKey(new Date(Date.now()),timeZone)!==today)){say('Your saved cards changed. Open Cards and reload before asking again.');setShowCardsLink(true);return;}
        if(brief.deadlineFocus){
          const rows=projectDeadlineFocusRows(projects,brief.kind,today,timeZone);
          if(!rows){say('I couldn’t verify the complete saved card list. Open Cards and check it before we compare dates.');setShowCardsLink(true);return;}
          setBriefContext({owner:ownerId,day:today,zone:timeZone,request:brief,verifiedSnapshot});
          say(deadlineFocusReply(rows,brief));return;
        }
        setBriefContext({owner:ownerId,day:today,zone:timeZone,request:brief,verifiedSnapshot});
        if(brief.deadlineOnly){
          const matches=projectBrief(projects,brief,today,timeZone);
          say(namedDeadlineReply(matches));return;
        }
        say(brief.relatedTasks?'Here are your saved references. I’ll check their actual Agenda status where I can. Nothing is marked or changed.':brief.important?'These are the cards you marked important. I won’t move anything or assume the other cards don’t matter.':brief.deadlineReview?'Here are the dates you’ve saved. If a deadline has passed, I won’t assume you didn’t finish.':brief.range?'Here are the saved card dates for that period. This is not your full schedule, so I won’t assume you are free.':brief.date?'Here are the saved card dates I can verify for '+formatProjectDate(brief.date.day)+'. I won’t assume the rest of the day is free.':'Here’s what you have saved. You can open the exact card when you want to work on it.');
      }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t check the saved cards. Try again.');});
      return;
    }
    const studyRequest=localStudyRequest(trimmed);
    if(studyRequest){
      // A game-meter question is an exact private ledger request, not a topic
      // for an unverified model explanation or quiz. Never offer model access.
      if(chatTrustHistoryIntent(studyRequest.topic)||parseChatLearningDate(studyRequest.topic,today)||parseChatProjectTaskLink(studyRequest.topic,today)){setMessages(previous=>[...previous,{from:'you',text:chatTrustHistoryIntent(studyRequest.topic)?'Review Trust changes':parseChatProjectTaskLink(studyRequest.topic,today)?'Private Agenda link review':'Private roadmap date review'}]);say('Keep that request in the private planner or memory review instead. Nothing was sent.');return;}
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||!batchReady||!syllabus.loaded){
        say('Finish or close your current review first. Nothing was sent.');return;
      }
      if(!aiConfig){say('Local AI is off or not configured. You can still practise your own saved questions in Cards.');setShowCardsLink(true);return;}
      setAIOffer(trimmed);say('If you approve, I’ll send only that topic and this study request to your chosen local model. No saved notes, account data or tasks.');return;
    }
    const nextCardTask=cardNextTaskIntent(trimmed,today);
    if(nextCardTask){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked){say('Finish or close your current review first. Nothing changed.');return;}
      if(nextCardTask.kind==='clarify'){say('Tell me the exact saved exam or project and date, for example “Plan my next step for project Portfolio tomorrow for 25 minutes”. I won’t guess.');return;}
      if(!timedDraftReady()||!onVerifyCards||!projectsReady||projectsSaving||!active||profileDayKey(new Date(),timeZone)!==today){say('I can’t check the saved card or Agenda right now. Nothing was added.');return;}
      const request=nextCardTask.request,matches=cardNextTaskMatches(projects,request);
      if(!matches.length){say('I couldn’t find that active saved '+request.kind+'. Check its name in Cards. Nothing was added.');setShowCardsLink(true);return;}
      if(matches.length>8||new Set(matches.map(c=>c.id)).size!==matches.length){say('I couldn’t verify distinct cards. Open Cards and choose an exact name. Nothing was added.');setShowCardsLink(true);return;}
      if(matches.length===1){void openCardReview(matches[0],{kind:'card-next-task',request});return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent:{kind:'card-next-task',request},cards:matches,selected:null});
      say('Which saved '+request.kind+' should I use? Pick one for '+formatProjectDate(request.targetDay)+'. Nothing was added.');return;
    }
    const scheduleLearning=learningScheduleIntent(trimmed,today);
    if(scheduleLearning){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learningDraftLive.current.blocked){say('Finish or close your current review first. Nothing changed.');return;}
      if(scheduleLearning.kind==='clarify'){say('Choose one exact date and project, for example “Plan my next learning step for "Kotlin" tomorrow” or “Plan my next learning step on 2027-01-15”. I won’t guess a date or time.');return;}
      if(!timedDraftReady()||!onVerifyCards||!projectsReady||projectsSaving||!active||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify the saved learning paths or Agenda right now. Try again after they load.');return;}
      const request=scheduleLearning.request,matches=learningScheduleMatches(projects,request);
      if(!matches.length){say('I couldn’t find that saved active learning project. Open Cards and check its name.');setShowCardsLink(true);return;}
      if(matches.length>8||new Set(matches.map(c=>c.id)).size!==matches.length){say('There are too many matching or unverified projects. Open Cards and choose an exact project name.');setShowCardsLink(true);return;}
      if(matches.length===1){void openCardReview(matches[0],{kind:'learning-task',request});return;}
      setDeadlineChoices({owner:ownerId,day:today,zone:timeZone,intent:{kind:'learning-task',request},cards:matches,selected:null});
      say('Which saved project should I use? Pick one for '+formatProjectDate(request.targetDay)+'. Nothing was added.');return;
    }
    const namedLearning=parseLearningRead(trimmed);
    if(namedLearning){
      setShowCardsLink(false);
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(namedLearning==='clarify'){say('Give me the exact saved project name, like “Show my learning path for Kotlin course”. Nothing changed.');return;}
      if(learningDraftLive.current.blocked||!active||!ownerId||!projectsReady||projectsSaving||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t check the saved learning path right now. Nothing changed.');return;}
      const snapshot=projects,serial=briefSerial.current,scope=briefScope;
      void onVerifyCards(snapshot).then(ok=>{
        if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
        const live=learningDraftLive.current;
        if(!ok||!live.active||!live.projectsReady||learningReadSaving.current||live.blocked||JSON.stringify(live.projects)!==JSON.stringify(snapshot)||profileDayKey(new Date(),timeZone)!==today){say('The saved learning path changed. Reload Cards and ask again.');return;}
        const matches=learningReadMatches(snapshot,namedLearning,today);
        if(matches===null){say('I couldn’t distinguish or verify those saved paths. Open Cards and choose the exact project.');setShowCardsLink(true);return;}
        if(!matches.length){say('No active project has that exact name. Check your saved Cards.');setShowCardsLink(true);return;}
        setLearningRead({owner:ownerId,day:today,zone:timeZone,snapshot:JSON.stringify(snapshot),cards:matches});
        say(matches.length===1?'Here’s the saved learning path. Open it to see what’s checked, ready or waiting.':'I found more than one saved project with that name. Choose by deadline.');
      }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t check the saved learning path. Nothing changed.');});
      return;
    }
    const learning=learningChatIntent(trimmed);
    if(learning){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(learning==='targets'){
        if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
        if(!active||!projectsReady||projectsSaving||busy||!ownerId||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify the saved project targets right now. Nothing changed.');return;}
        composerRef.current?.blur();Keyboard.dismiss();
        const snapshot=projects,serial=briefSerial.current,scope=briefScope;
        const rows=learningTargetReviewRows(snapshot,today);
        if(!rows){say('I couldn’t verify distinct saved roadmap targets. Reload Cards before asking again.');return;}
        const context:TargetReviewContext={owner:ownerId,day:today,zone:timeZone,cards:snapshot,rows,filter:/\bupcoming\b/i.test(trimmed)?'upcoming':'all'};
        void onVerifyCards(snapshot).then(ok=>{
          if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
          if(!ok||!targetReviewCurrent(context)||learningDraftLive.current.blocked){
            say('Your saved roadmap or profile day changed. Ask again after it loads. Nothing changed.');return;
          }
          if(!rows.length){say('No open dated roadmap steps are saved yet. You can add a target date to a project’s learning path.');setShowCardsLink(true);return;}
          say('Here are all your saved open targets. They’re personal goals, not scheduled tasks.');setTargetReview(context);
        }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t verify your saved targets. Nothing changed.');});
        return;
      }
      if(learning==='draft'){
        if(learningDraftLive.current.blocked){say('Finish or close your current review first. Nothing changed.');return;}
        if(!projectsReady||busy||agendaLoading||taskError||offlineAgenda||!onVerifyCards||profileDayKey(new Date(Date.now()),timeZone)!==today){
          say('I can’t verify the saved learning path and Agenda right now. Try again after they load. Nothing was added.');return;
        }
        const candidate=nextLearningTaskDraft(projects,today,tasks);
        if(!candidate){say('I couldn’t find a ready saved learning step for today. Open your learning paths to see what is waiting.');setShowCardsLink(true);return;}
        const serial=briefSerial.current,scope=briefScope;
        void onVerifyCards(projects).then(ok=>{
          if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
          const live=learningDraftLive.current;
          if(!ok||!live.active||live.ownerId!==ownerId||live.today!==today||live.timeZone!==timeZone||!live.projectsReady||
            live.agendaLoading||live.busy||live.taskError||live.offlineAgenda||live.blocked||profileDayKey(new Date(Date.now()),timeZone)!==today){
            say('Your saved path or Agenda changed. Reload and ask again. Nothing was added.');setShowCardsLink(true);return;
          }
          const current=nextLearningTaskDraft(live.projects,today,live.tasks);
          if(!current||JSON.stringify(current.card)!==JSON.stringify(candidate.card)||JSON.stringify(current.step)!==JSON.stringify(candidate.step)){
            say('The next saved learning step changed. Ask again when you’re ready. Nothing was added.');return;
          }
          if(current.duplicate){say('You already have “'+current.step.title+'” in today’s Agenda. I won’t draft another copy.');return;}
          if(live.input.trim()&&live.input.trim()!==trimmed){say('You started another message. I’ve kept it; ask for the learning draft again when you’re ready.');return;}
          setDraft({calendar:{owner:ownerId,day:today,zone:timeZone},title:current.step.title,duration:current.step.minutes===null?'':String(current.step.minutes),day:today});setShowError(false);
          say('I drafted “'+current.step.title+'” from '+current.card.title+(current.step.minutes===null?' without an estimate': ' for '+current.step.minutes+' min')+'. Edit or add it to Agenda if it suits you. This task is separate from your learning progress.');
        }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t verify your saved learning path. Nothing was added.');});
        return;
      }
      if(!projectsReady||projectsSaving||!ownerId||!onVerifyCards||learningDraftLive.current.blocked||profileDayKey(new Date(),timeZone)!==today){say('I can’t open your saved learning paths right now.');return;}
      const snapshot=projects,serial=briefSerial.current,scope=briefScope;
      void onVerifyCards(snapshot).then(ok=>{
      if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
      const live=learningDraftLive.current;
      if(!ok||!live.active||!live.projectsReady||learningReadSaving.current||live.blocked||JSON.stringify(live.projects)!==JSON.stringify(snapshot)||profileDayKey(new Date(),timeZone)!==today){say('Your saved learning paths changed. Reload Cards and ask again.');return;}
      const courses=learningForChat(snapshot);
      if(courses.some(c=>c.card.learningPath?.some(s=>s.completedOn&&s.completedOn>today))){say('The saved learning dates need review. Open Cards before checking progress.');setShowCardsLink(true);return;}
      if(!courses.length){say('No active learning path is saved yet. Start one on a project card; you choose the steps.');setShowCardsLink(true);return;}
      if(learning==='progress')say(courses.slice(0,4).map(c=>c.card.title+': '+c.complete.length+' of '+c.total+' checked, '+c.ready.length+' ready, '+c.blocked.length+' waiting.').join(' ')+(courses.length>4?' '+(courses.length-4)+' more saved paths; open Cards or ask for a named project.':''));
      else {
        const next=courses.find(c=>c.ready.length);
        if(next){const s=next.ready[0];say('Next on '+next.card.title+': '+s.title+' ('+learningKindLabels[s.kind]+(s.minutes===null?', no time estimate':', about '+s.minutes+' min')+(s.targetDate?', '+learningTargetLabel(s,next.card,today):'')+'). This is the first ready step in your saved path. Nothing moved.');}
        else say(courses.every(c=>c.blocked.length===0)?'All saved learning steps are checked. Add a new step when you want to continue.':'Your remaining learning steps have prerequisites. Open the path to see what is waiting.');
      }
      setShowCardsLink(true);
      }).catch(()=>{if(serial===briefSerial.current&&scope===latestBriefScope.current)say('I couldn’t check the saved learning paths.');});return;
    }
    const personal=captureProtectedTime(trimmed,today,timeZone);
    if(personal){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review){
        say('Finish or close your current review first. Nothing was added.');return;
      }
      if(!batchReady||!syllabus.loaded||!protectedReady||busy||!onProtectedDraft){
        say('I can’t open your protected time just now. Try again after it loads. Nothing was saved.');return;
      }
      if(personal.kind==='clarify'){
        say('Try an exact day and time, like “I have university from 9 am to 3 pm weekdays.” Add “until YYYY-MM-DD” for a last repeat date. Separate several commitments with semicolons. For meal or water alerts, ask for one at a time. Nothing was added.');return;
      }
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      if(personal.kind==='batch'){
        if(!onProtectedBatch||offlineAgenda||agendaLoading||profileDayKey(new Date(),timeZone)!==today){say('I can’t verify your calendar for that review. Nothing was added.');return;}
        say('Those are '+personal.drafts.length+' windows to protect, not tasks. Choose which ones to keep. Nothing is saved yet.');onProtectedBatch(personal.drafts);return;
      }
      say(personal.draft.kind==='exam'?'I’ll reserve the actual exam hours, not change your exam card. Check the date, time and duration before saving.':'I put that into a personal-time draft, not a task. Review the time, duration and alert choice before saving.');
      onProtectedDraft(personal.draft);return;
    }
    const syllabusQuery=syllabusStatusQuery(trimmed);
    if(syllabusQuery){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(!projectsReady){say('I can’t open your saved exam cards right now.');return;}
      const matches=syllabusTargets(projects,syllabusQuery);
      if(matches.length!==1){say(matches.length?'More than one active exam has that name. Choose the right card first.':'I can’t find that active exam by its exact name. Check Cards.');return;}
      const card=matches[0],chapters=card.chapters??[];
      if(!chapters.length)say('There aren’t any saved chapters for “'+card.title+'” yet. You can draft them here or in Cards.');
      else {
        const summary=chapters.map(c=>({chapter:c,s:chapterStudySummary(card,c,today)}));
        const left=summary.filter(x=>x.chapter.status!=='reviewed');
        say(card.title+': '+left.length+' of '+chapters.length+' chapters not marked reviewed. '+summary.reduce((n,x)=>n+x.s.studied,0)+' min logged in linked study. '+
          (left.length?left.slice(0,4).map(x=>x.chapter.subject+' / '+x.chapter.title+' ('+x.s.studied+' min studied; '+x.s.remaining+' min unplanned)'+(x.chapter.confidence?' · '+chapterConfidenceLabels[x.chapter.confidence]:'')+(x.chapter.studyMethod?' · '+chapterStudyMethodLabels[x.chapter.studyMethod]:'')).join(' · ')+(left.length>4?' · and '+(left.length-4)+' more.':'.'):'You marked every chapter reviewed.'));
      }
      if(!syllabus.review)setChapterTarget(card.id);
      return;
    }
    const syllabusCapture=captureSyllabus(trimmed);
    if(syllabus.review){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      const casual=conversationIntent(trimmed);
      if(casual==='today_plan'||casual==='today_progress'||casual==='today_count')say(readTodayReply(casual,messages.filter(m=>m.from==='x').map(m=>m.text),trimmed));
      else if(casual)say(chooseVoice(casual,messages.filter(m=>m.from==='x').map(m=>m.text),voice));
      else say('Your syllabus review is still open. Use the review below to add or discard the chapters. Nothing was changed.');
      return;
    }
    if(syllabusCapture){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn){
        say('Finish or close your current review before starting the syllabus. Nothing was added.');return;
      }
      if(!syllabus.loaded||!batchReady||!projectsReady||busy||!onCaptureSyllabus){
        say('I can’t open your exam cards or saved reviews yet. Try again after they load.');return;
      }
      if(syllabusCapture.kind==='invalid'){
        say('Tell me the subject and chapter for each item. Try “Add chapters to January exam: Testing / Regression / 30 min; Maths / Arrays”. I won’t guess missing time or create an exam.');return;
      }
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      if(syllabus.start(syllabusCapture.capture)){
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;}
        say('I pulled out '+syllabusCapture.capture.rows.length+(syllabusCapture.capture.rows.length===1?' chapter.':' chapters.')+' Check the exam, difficulty and estimates before saving. Nothing is scheduled.');
      }
      return;
    }
    const recentReplies=messages.filter(message=>message.from==='x').map(message=>message.text);
    if(checkIn){
      const followUp=parseCheckInFollowUp(trimmed,checkIn.stage);
      if(followUp){
        if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
        setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
        if(followUp.kind==='values'){
          const values={...checkIn.values,...followUp.values};
          setCheckIn(current=>current?{...current,values}:null);
          const missing=[...(checkIn.stage==='leaving'&&!values.travel?['travel']:[]),...(!values.rest?['rest']:[]),...(!values.window?['free time after rest']:[])];
          say(missing.length?'Got it. I still need '+missing.join(' and ')+'.':'Got it. Check the estimates below, then ask me to see what fits.');
        }else if(followUp.kind==='preview'){
          setCheckIn(current=>current?{...current,previewNonce:current.previewNonce+1}:null);
        }else if(followUp.kind==='rest'){
          setCheckIn(null);say(checkIn.released?'Take the time to rest. Your confirmed early finish stays saved; no task or reminder changed.':'Take the time to rest. Nothing moved and no reminder was added.');
        }else if(followUp.kind==='cancel'){
          setCheckIn(null);say(checkIn.released?'Closed your check-in. Your confirmed early finish stays saved.':'Kept your plan as it is.');
        }else say('Which minutes are for travel, rest, or free time after rest? I’m keeping your estimates until you tell me.');
        return;
      }
    }

    const choice=freeUntil!==null ? freeWindowAnswer(trimmed) : null;
    if(freeUntil!==null && /^(yes|yeah|sure|ok|okay|no)[.!?]*$/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say('Rest, a task suggestion, or leave the time open? Your choice.');
      return;
    }
    if(choice){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      resolveWindow(choice);
      return;
    }
    // Small talk and read-only questions should not cancel a review or an open
    // free-time choice. No task writes or AI requests on these intents.
    const datedStatus=parseDatedChatTaskStatus(trimmed,today);
    if(datedStatus&&datedStatus.kind!=='today'){
      setMessages(previous=>[...previous,{from:'you',text:datedStatus.kind==='review'?trimmed:'Review dated task status'}]);
      if(learningDraftLive.current.blocked||breakRef.current){say('Finish or close your current review first. Nothing changed.');return;}
      if(datedStatus.kind==='clarify'){say('Give me one exact task and a real past date, like “I finished Notes yesterday”. Nothing was marked.');return;}
      if(datedStatus.kind==='outside'){say('That date is not in the last 30 past days. I haven’t checked or marked anything.');return;}
      if(!active||!ownerId||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today||!supabase){say('I can’t verify your saved task history right now. Refresh Agenda and ask again. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);setBreakMenu(false);
      composerRef.current?.blur();Keyboard.dismiss();
      say('Let’s compare what you remember with what you saved that day. It won’t change the original result or rewards.');
      setTaskLookup({owner:ownerId,day:today,zone:timeZone,query:datedStatus.query,reported:datedStatus.desired,serial:++lookupSerial.current});return;
    }
    const taskStatus=datedStatus?.kind==='today'?datedStatus.request:parseChatTaskStatus(trimmed);
    if(taskStatus){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn){say('Finish your current review before changing a task. Nothing was marked.');return;}
      if(agendaLoading||busy||taskError){say('I can’t verify your tasks right now. Refresh Agenda first.');return;}
      const matches=chatTaskStatusMatches(tasks,taskStatus,today);
      if(!matches.length){say('I couldn’t find that exact task in today’s Agenda. Tell me its full name. Nothing changed.');return;}
      if(matches.every(task=>task.status===taskStatus.desired)){say('That task is already '+(taskStatus.desired==='done'?'done':'pending')+'. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      setStatusReview({request:taskStatus,day:today,choices:matches,selected:matches.length===1?matches[0].id:null});
      if(matches.length>1)say('I found more than one task with that name. Choose which one you mean.');else sayAction({kind:'task_review',title:matches[0].title});
      return;
    }
    const namedRevision=namedRevisionIntent(trimmed,today);
    if(namedRevision){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving||routineReview||cardReviewOpen||deadlineLock.current||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(namedRevision.kind==='clarify'){say('Tell me the exam, chapter, exact day and free hours within the next seven days. For example: Plan revision for "Networks exam" chapter "Subnetting" tomorrow from 14:00 to 16:00 for 25 minutes.');return;}
      if(!onStudySlots||!onVerifyCards||offlineAgenda||agendaLoading||taskError||!projectsReady||!protectedReady||busy||projectsSaving||profileDayKey(now,timeZone)!==today){say('I can’t verify your saved plans right now. Nothing changed.');return;}
      const request=namedRevision.request,resolved=resolveNamedRevision(projects,request,today);
      if('error'in resolved){say(resolved.error);return;}
      const seed=makeNamedRevisionSeed(resolved,ownerId,today,timeZone,request.targetDay,Crypto.randomUUID());
      const offset=Array.from({length:7},(_,n)=>studySlotDay(today,n)).indexOf(request.targetDay);
      if(offset<0)return;
      const serial=++deadlineSerial.current;
      deadlineLock.current=true;setDeadlineOpening('revision');
      const exact=()=>{const live=deadlineLive.current;return serial===deadlineSerial.current&&live.active&&live.projectsReady&&live.ownerId===seed.owner&&live.today===seed.day&&live.timeZone===seed.zone&&profileDayKey(new Date(),seed.zone)===seed.day&&verifyNamedRevisionSeed(seed,live.ownerId,live.today,live.timeZone,live.projects)&&!learningDraftLive.current.agendaLoading&&!learningDraftLive.current.busy&&!learningDraftLive.current.taskError&&!learningDraftLive.current.offlineAgenda;};
      void (async()=>{try{
        if(!exact()||!await onVerifyCards(projects)||!exact()){if(serial===deadlineSerial.current)say('The saved exam or calendar changed. Ask me again. Nothing was added.');return;}
        setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
        say('“'+seed.chapter.title+'” has '+seed.due+' recall '+(seed.due===1?'question':'questions')+' due by '+formatProjectDate(seed.targetDay)+'. I’ll check whether the '+seed.minutes+' minutes fit around your commitments. No revision has been logged.');
        onStudySlots({...request.window,dayOffset:offset as 0|1|2|3|4|5|6},undefined,false,seed);
      }catch{if(serial===deadlineSerial.current)say('I couldn’t check the saved exam. Nothing was added.');}
      finally{if(serial===deadlineSerial.current){deadlineLock.current=false;setDeadlineOpening(false);}}})();return;
    }
    const studySlots=interpretPlannerMessage(trimmed);
    if(studySlots.kind==='file_folder_review'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck){
        say('Finish your open review first. I haven’t touched any files.');return;
      }
      if(!onFolderReview){say('Open your project cards to review file clues. Nothing has been checked.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      sayAction({kind:'folder_evidence_review'});onFolderReview();return;
    }
    if(studySlots.kind==='agenda_batch_windows'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){
        say('Finish or close your current review first. Nothing changed.');return;
      }
      const windows=studySlots.drafts&&resolveChatStudyWindows(studySlots.drafts,today);
      if(!windows){say('Choose two to seven different dates in the next seven days, with a clear start and end on each. Nothing was scheduled.');return;}
      if(!onAgendaBatch){say('Open Plan several tasks in Agenda to review your dates. Nothing was scheduled.');return;}
      if(offlineAgenda||agendaLoading||taskError||!projectsReady||!protectedReady||busy||profileDayKey(now,timeZone)!==today){
        say('I can’t verify your saved calendar right now. Nothing was scheduled.');return;
      }
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      say('I’ll put those dates and hours in your task review. Choose rest and the times you want to keep. Nothing is saved yet.');onAgendaBatch(0,windows);return;
    }
    if(studySlots.kind==='day_window'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving){
        say('Finish the review you already have open. Your saved plan is unchanged.');return;
      }
      if(!onDayWindow){say('Open Agenda’s Plan or rest to choose your window. Nothing was saved.');return;}
      if(agendaLoading||taskError||!projectsReady||!protectedReady||busy){say('I can’t verify all your commitments right now. Your plan is unchanged.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      sayAction({kind:'day_window_review'});onDayWindow(studySlots.start,studySlots.end);return;
    }
    if(studySlots.kind==='study_delay'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving||routineReview||cardReviewOpen||!batchReady||!syllabus.loaded){say('Finish or close your current review first. Nothing changed.');return;}
      if(!onStudySlots||offlineAgenda||agendaLoading||taskError||!projectsReady||!protectedReady||busy||profileDayKey(now,timeZone)!==today){say('I can’t verify your saved plans right now. Nothing changed.');return;}
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      say('No rush. Choose the study block affected by the delay and the date and hours you actually have free after class, travel and rest. I’ll check for conflicts before you save anything.');
      onStudySlots(studySlots.window,undefined,true);return;
    }
    if(studySlots.kind==='study_slots'||studySlots.kind==='study_slots_batch'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving){
        say('Finish your open review first. Your study plan is unchanged.');return;
      }
      if(!onStudySlots){say('Open Agenda’s Study tab to choose a study window. Nothing was saved.');return;}
      if(studySlots.kind==='study_slots_batch'){
        const windows=resolveChatStudyWindows(studySlots.drafts,today);
        if(!windows){say('Choose two to seven different dates in the next seven days, with exact hours on each. I haven’t changed the plan.');return;}
        if(agendaLoading||taskError||!projectsReady||!protectedReady||busy||profileDayKey(now,timeZone)!==today){say('I can’t verify your commitments right now. Your study plan is unchanged.');return;}
        setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
        say('I’ll put those dates and hours in your study review. Pick the sessions you want to keep. Nothing is saved yet.');onStudySlots(undefined,windows);return;
      }
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      if(studySlots.dateText){
        const window=studySlots.window&&resolveChatNamedStudyWindow({dateText:studySlots.dateText,window:studySlots.window},today);
        if(!window){say('Choose a date from today to six days ahead in your profile calendar, with exact hours. Your study plan is unchanged.');return;}
        if(offlineAgenda||agendaLoading||taskError||!projectsReady||!protectedReady||busy||profileDayKey(now,timeZone)!==today){say('I can’t verify your commitments right now. Your study plan is unchanged.');return;}
        sayAction({kind:'study_slots_review'});onStudySlots(window);return;
      }
      sayAction({kind:'study_slots_review'});onStudySlots(studySlots.window);return;
    }
    if(onRecovery&&previousDayRecoveryIntent(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck){
        say('Close your open review first. Your saved plan is unchanged.');return;
      }
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      onRecovery(historyDays(today)[0]);return;
    }
    const daily=dailyReviewIntent(trimmed);
    if(daily){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck){
        say('Finish or close your open review first. I won’t move anything.');
        return;
      }
      setFreeUntil(null);setRestOfferUntil(null);setMoveChoices([]);
      composerRef.current?.blur();if(Platform.OS!=='web')Keyboard.dismiss();
      // A new request immediately after midnight must not reopen yesterday's
      // stale review while the regular calendar refresh is still pending.
      const actualDay=profileDayKey(new Date(),timeZone);
      if(daily!=='history'&&actualDay!==today){
        if(!onRefreshRestPlan||!actualDay){say('The profile day changed. Refresh Agenda and open a new check-in. Nothing was saved.');return;}
        setDailyReview({mode:daily,day:actualDay,waitingForCalendar:true});
        void onRefreshRestPlan().catch(()=>{});
        say('It’s a new day. I’m checking the current calendar before you can save anything.');return;
      }
      setDailyReview({mode:daily,day:today});
      say(daily==='morning'?'Let’s check the real plan before we choose anything. How much energy do you have?':daily==='evening'?'Let’s see what actually got done today. We don’t have to finish everything.':'Here are your private saved check-ins.');
      return;
    }
    if(interpretPlannerMessage(trimmed).kind==='revision_missed'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      setRevisionTarget(null);
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving||routineReview||cardReviewOpen||deadlineOpening||!batchReady||!syllabus.loaded){say('Close your current review first. Nothing was changed.');return;}
      if(!projectsReady||projectsSaving||busy||!onVerifyCards||profileDayKey(new Date(),timeZone)!==today){say('I can’t check your saved recall results right now. Open Cards or try again when it loads.');return;}
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      const serial=++briefSerial.current,original=projects;
      const exact=()=>{const live=deadlineLive.current;return serial===briefSerial.current&&live.active&&live.projectsReady&&live.ownerId===ownerId&&live.today===today&&live.timeZone===timeZone&&live.projects===original&&profileDayKey(new Date(),timeZone)===today;};
      void (async()=>{try{
        if(!exact()||!await onVerifyCards(original)||!exact()){if(serial===briefSerial.current&&deadlineLive.current.active)say('Your saved recall results changed or could not be checked. Reopen Cards and ask again.');return;}
        const review=missedRecallQueue(original,today),total=review.rows.reduce((n,c)=>n+c.missed,0);
        const uncertain=review.unverified?' Some saved histories could not be checked.':'';
        if(!total){say((review.matched?'No missed results to revisit in the matching saved answers. Not everything has necessarily been tested.':'I don’t see a matching saved recall result yet. Try a few questions and save the round.')+uncertain);return;}
        say(total+' '+(total===1?'question':'questions')+' to revisit across '+review.rows.length+' '+(review.rows.length===1?'saved card':'saved cards')+'. '+review.rows.slice(0,3).map(c=>c.title+': '+c.missed).join(' · ')+(review.rows.length>3?' · and more.':'.')+' These are the last recorded attempts, not a grade.'+uncertain);
        setRevisionTarget(makeMissedRecallSeed(original,ownerId,today,timeZone));
      }catch{if(serial===briefSerial.current&&deadlineLive.current.active)say('I couldn’t check your saved recall results. Nothing changed.');}})();return;
    }
    if (interpretPlannerMessage(trimmed).kind === 'revision_week') {
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(!projectsReady){say('I can’t open your saved recall dates right now.');return;}
      const seed=makeRecallWeekSeed(projects,ownerId,today,timeZone);
      if(!seed){say('No recall cards are saved on active cards yet. Add some inside an exam or project first.');return;}
      const next=seed.week.slice(1).reduce((n,row)=>n+row.count,0),due=seed.week[0]?.count??0;
      say(!due&&!next?'Nothing is due in the next seven days. You can leave that time free.':
        !due?'Nothing due today. '+(next===1?'One recall question is':next+' recall questions are')+' coming up over the next six days. Want to see when?':
        due+' recall question'+(due===1?'':'s')+' due today, '+next+' on your saved dates over the following six days. That may change after you practise. Want to see the days?');
      setRevisionTarget(seed);return;
    }
    if (interpretPlannerMessage(trimmed).kind === 'revision_due') {
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if (!projectsReady) say('I can’t open your saved revision cards right now.');
      else {
        const due=dueRecallQueue(projects,today);
        if(!due.length) say(projects.some(c=>!c.completed&&c.revisionQuestions?.length)
          ? 'Nothing is due on your saved recall cards today. You can practise early if you feel like it.'
          : 'No recall cards are saved on active cards yet. Add your own questions inside an exam or project.');
        else {
          const total=due.reduce((n,c)=>n+c.due,0);
          say(`You have ${total} recall card${total===1?'':'s'} due today. `+
            due.slice(0,3).map(c=>`${c.title}: ${c.due}`).join(' · ')+
            (due.length>3?` · and ${due.length-3} more plans.`:'.')+
            ' Pick a few when you have time; no need to rush.');
          setRevisionTarget(makeDueRecallSeed(projects,due[0].id,ownerId,today,timeZone));
        }
      }
      return;
    }
    // A user-led story continues only from the immediately previous authored
    // cue, on the same active account/calendar. Explicit planner/recall and
    // support routes above still win; never turn a mixed request into a story.
    const talePlanner=(socialTopic==='tale'||socialTopic==='tale-ended')?interpretPlannerMessage(trimmed):null;
    const tale=socialReady&&!previousClock&&!previousReminder&&!aiOffer&&!aiPending&&!localConversation&&!localQuiz&&!restFollowUp&&!restSuggestionPending&&talePlanner?.kind==='clarify'&&!talePlanner.reason
      ?storyReplyIntent(trimmed,socialTopic):null;
    if(tale){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      setBreakMenu(false);saySocial(tale,recentReplies);return;
    }
    const conversational=conversationIntent(trimmed);
    if(conversational){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(conversational==='today_plan'||conversational==='today_progress'||conversational==='today_count'){
        say(readTodayReply(conversational,recentReplies,trimmed));
      }else {
        if(conversational==='story_invite'&&!socialReady){say('Your review is still open. Finish or close it first, then we can talk. Nothing changed.');return;}
        saySocial(conversational,recentReplies);
        if(conversational==='bored'&&!draft&&!workload&&!batchRows&&!dailyReview&&!statusReview&&!statusCheck&&!catchUpOpen&&!checkIn&&!syllabus.review&&batchReady&&syllabus.loaded)setBreakMenu(true);
      }
      return;
    }
    if(statusReview||statusCheck){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say('Use the review below to confirm or keep it unchanged. Saying yes won’t mark another task.');
      return;
    }
    if(dailyReview){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say('Your check-in is open below. Finish it or close it before starting another plan.');
      return;
    }
    if(batchRows){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say('Your task review is still open. Check or close it first; I won’t add another draft on top.');
      return;
    }
    const cardBatch=captureCardBatch(trimmed,today);
    if(cardBatch){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||checkIn||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving||routineReview||cardReviewOpen||!batchReady||!syllabus.loaded){
        say('Finish or close your open review first. No card was saved.');return;
      }
      if(cardBatch.kind==='clarify'){
        say('Separate two to six named exams or projects with semicolons. Try “Add cards: exam: Networks due tomorrow; project: Portfolio due Friday”. I won’t save part of a list that I couldn’t read.');return;
      }
      if(!projectsReady||!historyProjects||busy||projectsSaving||profileDayKey(now,timeZone)!==today){say('I can’t verify your saved cards or calendar right now. Nothing was saved.');return;}
      const conflict=newCardBatchConflict(historyProjects,cardBatch.rows.map(row=>row.item));
      if(conflict){say('A card named “'+conflict+'” already exists or appears twice in your list. Open Cards or use distinct names. None were saved.');setShowCardsLink(true);return;}
      relativeWorkloadScope.current={owner:ownerId,day:today,zone:timeZone,cards:projects,history:historyProjects};
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);setWorkloadError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;}
      setWorkload(cardBatch.rows.map((row,index)=>({...row.item,id:'card-batch-'+index,selected:true,batchCard:true,projectDraft:row.item.kind==='project',
        ...(row.phrase?{relative:{phrase:row.phrase,dateChoices:row.dateChoices,needsTitle:row.needsTitle}}:{})})));
      say('I separated those into '+cardBatch.rows.length+' cards. Check their dates and choose what to keep. Nothing was saved or scheduled.');
      return;
    }
    const projectCapture=captureProjectDraft(trimmed,today);
    if(projectCapture){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||catchUpOpen||checkIn||syllabus.review||syllabus.saving||!batchReady||!syllabus.loaded){
        say('Finish or close your open review first. No card was saved.');return;
      }
      if(projectCapture.kind==='clarify'){
        say('Tell me the project name and, if you know it, a real date today or later. Try “Add project: Portfolio update due tomorrow; next: Draft a case study”. Leave the due part out if you don’t know it. Nothing was saved.');return;
      }
      if(!projectsReady||busy||profileDayKey(now,timeZone)!==today){say('I can’t verify your saved cards or calendar right now. Nothing was saved.');return;}
      const matches=reviewedProjectMatches(projects,projectCapture.item);
      if(matches.length){
        say(matches.length>1?'I found more than one project with that name. Choose the saved card in Cards instead; I won’t make another.':
          'I already have a project card named “'+matches[0].title+'”. Open it to make an exact change. I won’t create another one.');
        setShowCardsLink(true);return;
      }
      relativeWorkloadScope.current={owner:ownerId,day:today,zone:timeZone,cards:projects};
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);setWorkloadError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;}
      setWorkload([{...projectCapture.item,id:'project-capture',selected:true,projectDraft:true,
        ...(projectCapture.phrase?{relative:{phrase:projectCapture.phrase,dateChoices:projectCapture.dateChoices,needsTitle:false}}:{})}]);
      say(projectCapture.dateChoices.length?'Which date did you mean? Pick one below or type the exact date. I haven’t saved the project.':
        'Here’s a project card to review. You can change the name, deadline or next step. I haven’t added any tasks or reminders.');
      return;
    }
    const practiceCreation=naturalPracticeRoutine(trimmed,today);
    const timedCreation=practiceCreation??parseTimedChatCreation(trimmed,today)??followupReminder??clockContinuation;
    if(timedCreation){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||catchUpOpen||checkIn||syllabus.review||syllabus.saving||((practiceCreation||followupReminder||clockContinuation||isTaskReminderRequest(trimmed))&&learningDraftLive.current.blocked)){say('Let’s finish the review that is already open. No task was added.');return;}
      if(timedCreation.kind==='clarify'){
        const ambiguous=ambiguousTaskClockChoice(trimmed,today);
        if(ambiguous&&active&&ownerId&&timedDraftReady()&&!learningDraftLive.current.blocked&&!breakRef.current&&profileDayKey(new Date(),timeZone)===today){
          setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);cancelRestFollow();setBreakMenu(false);setShowCardsLink(false);
          if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
          revealNewTaskReview.current=true;
          keepClockChoice({...ambiguous,owner:ownerId,day:today,zone:timeZone,openedAt:Date.now()});
          say('Which did you mean, '+ambiguous.amLabel+' or '+ambiguous.pmLabel+'? I kept the rest of the task. Nothing is scheduled yet.');return;
        }
        const reminderTitle=plainTaskReminderTitle(trimmed);
        if(reminderTitle&&active&&ownerId&&timedDraftReady()&&profileDayKey(new Date(),timeZone)===today){
          reminderContext.current={title:reminderTitle,owner:ownerId,day:today,zone:timeZone,openedAt:Date.now()};
          say('When should I remind you about that? You can say “tomorrow at 6 pm”. I’ll open a review, not save it yet.');return;
        }
        say(practiceCreation?'How often and for how long? Try “Practice Kotlin 20 minutes a day” or “Study Networks for 30 minutes every weekday starting tomorrow”. If you want a clock, give AM/PM. Nothing was added.':isTaskReminderRequest(trimmed)?'When should I remind you? Say “Remind me to submit the report tomorrow at 6 pm” or “Remind me to review notes every Monday at 7 pm”. Give an exact clock with AM or PM. Nothing was added.':'Tell me the exact day and time, like “Add task: Read notes tomorrow at 3 pm for an hour” or “Add routine: Read notes every Monday and Friday at 7 pm”. If you say just 3, I need AM or PM. If the name itself contains a date or time, put just the name in double quotes. You can add “, important, effort: 4” (1–5). Nothing was added.');return;
      }
      if(!timedDraftReady()||!onTaskCreationDraft){say('I can’t check your saved calendar right now. Nothing was scheduled. Try again when Agenda is ready.');return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);
      say(practiceCreation||timedCreation.draft.practiceRoutine?'Here’s a repeating practice routine for '+routineDaysLabel(timedCreation.draft.routineDays??[])+' with '+timedCreation.draft.durationMinutes+' minutes each time. '+(timedCreation.draft.clock?'Check the time you gave me.':'I left the clock blank so you can choose when it fits.')+' It won’t mark any learning step complete. Review it before saving.':timedCreation.draft.reminderRequested?'I can put that on your Agenda with a start reminder. Check the date and clock first. Phone alerts still follow your settings and permission; nothing is saved yet.':'Here’s the draft. Check the day, time and effort before saving. I haven’t added anything yet.');
      onTaskCreationDraft(practiceCreation?{...timedCreation.draft,practiceRoutine:true}:timedCreation.draft,saved=>{
        startFollowing(true);
        const task=saved.task,day=task.target_day??saved.day;
        const receipt=task.kind==='routine'
          ? 'Saved “'+task.title+'” for '+routineDaysLabel(task.days??[])+(task.clock?' at '+task.clock:'')+', starting '+formatProjectDate(day)+'.'
          : 'Saved “'+task.title+'” for '+formatProjectDate(day)+(task.clock?' at '+task.clock:'')+'.';
        say(receipt+(timedCreation.draft.reminderRequested?' It’s in Agenda. Phone delivery depends on your reminder settings and device permission.':''));
      });
      return;
    }
    const datedTask=parseDatedChatTask(trimmed,today);
    if(datedTask){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||catchUpOpen||checkIn){say('Finish the current review first. Nothing has been added.');return;}
      if(datedTask.kind==='clarify'){say('Tell me one exact day, like “Add task: Review notes on Friday for an hour”. If Friday is today or you mean a different week, give the date. If the name itself contains a date or time, put just the name in double quotes. You can add “, important, effort: 4” (1–5). Nothing was added.');return;}
      if(!batchReady||agendaLoading||busy||taskError){say('I can’t verify your profile calendar yet. Refresh Agenda and ask again.');return;}
      const row=datedTask.row;revealNewTaskReview.current=Platform.OS!=='web';setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);
      setBatchDismissConfirm(false);setBatchError('');
      datedBatchScope.current={owner:ownerId,day:today,zone:timeZone};setBatchRows([{...row,key:'0',selected:true,duration:row.durationMinutes===null?'':String(row.durationMinutes)}]);
      say('I drafted “'+row.title+'” for '+formatProjectDate(row.day)+'. Check the date and effort before saving. No reminder was scheduled.'+((Date.parse(row.day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000>=7?' That date is beyond the current seven-day view.':''));return;
    }
    if(/^(?:please )?add\s+(?:these\s+)?tasks\b/i.test(trimmed)){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      if(draft||workload||catchUpOpen||checkIn){say('Finish the current review first. Nothing has been added.');return;}
      if(!batchReady){say(batchError||'I’m still checking for an existing task review. Try again in a moment.');return;}
      const list=parseDatedChatTaskList(trimmed,today);
      if(!list){say('List two to eight tasks separated by semicolons, like “Add tasks: Read notes tomorrow for an hour; Check tests on Friday”. Use today, tomorrow or an exact date; send timed or repeating requests one at a time. Add “, important, effort: 4” to any task if you like. Nothing was added.');return;}
      if(list.hasExplicitDates&&profileDayKey(new Date(),timeZone)!==today){say('Your profile calendar changed. Refresh Agenda and ask again. Nothing was added.');return;}
      setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);
      setBatchDismissConfirm(false);setBatchError('');
      const compact=list.hasExplicitDates||list.rows.some(row=>row.important||row.effort!==2);
      datedBatchScope.current={owner:ownerId,day:today,zone:timeZone};
      revealNewTaskReview.current=Platform.OS!=='web';
      setBatchRows(list.rows.map((row,index)=>({...row,key:String(index),selected:true,compact,duration:row.durationMinutes===null?'':String(row.durationMinutes)})));
      say('Here are '+list.rows.length+' separate tasks. '+(list.hasExplicitDates?'I kept the dates you gave me; undated tasks are on today’s date. ':'')+'Pick what to keep, change the date, importance or effort, and review before adding them.');
      return;
    }
    setRestOfferUntil(null);
    setMoveChoices([]);
    setFreeUntil(null);
    const intent = interpretPlannerMessage(trimmed);
    if(checkIn && intent.kind==='clarify'){
      setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
      say('The check-in is still open. Tell me your travel, rest or free minutes, or say cancel.');
      return;
    }
    setCheckIn(null);
    setMessages(previous=>[...previous,{from:'you',text:trimmed}]);
    if (catchUpOpen && (intent.kind === 'draft' || intent.kind === 'clarify')) { say('Finish or close the catch-up review first. Nothing has moved.'); return; }
    if(intent.kind==='clarify'&&intent.reason){
      say(intent.reason==='window_clock'
        ? 'Tell me both times with AM or PM, or a 24-hour clock. The end needs to be later on the same day, like 4 pm to 7:30 pm. Nothing moved.'
        : intent.reason==='free_window'
          ? 'Tell me how much time is actually free right now (up to 4 hours), after your commitments. For later, choose a day and time in Agenda. Nothing moved.'
          : intent.reason==='task_edit'?'Tell me one exact unfinished one-off task, like “Edit task: Read notes” or “Rename task Read notes to Revise notes”. I won’t change or archive anything without your review.'
          : 'Tell me the exact task name, day and time, or just “Move Read notes” to open its review. Put the name in double quotes if it includes a time. Nothing moved.');return;
    }
    if (workload?.some(row=>row.kind==='exam')) {
      const subjects = /^(?:my subjects are\s+|subjects\s*:\s*)(.{2,180})$/i.exec(trimmed)?.[1]?.trim();
      if (subjects) {
        if(workload.some(row=>row.batchCard)){say('Open the exam you mean below and add its subjects there. I won’t put the same subjects on every card.');return;}
        setWorkload(current=>current?.map(row=>row.kind==='exam'?{...row,nextStep:subjects}:row) ?? null);
        say('I put those subjects in the exam draft. Leave the date blank if you don’t know it yet.');
        return;
      }
    }
    const relative = intent.kind === 'clarify' || intent.kind === 'draft' ? captureRelativeExam(trimmed,today) : null;
    if(relative){
      if(workload||draft){say('There’s a review open. Save or discard it first.');return;}
      if(!projectsReady){say('I can’t check your saved exams right now. Refresh Cards and tell me again. Nothing was saved.');return;}
      const matches=relative.needsTitle?[]:reviewedExamMatches(projects,relative.item);
      if(matches.length>1){say('I found more than one exam with that name. Open Cards and choose which one you mean; I won’t create another.');setShowCardsLink(true);return;}
      const existing=matches[0];
      if(existing?.completed){say('That exam card is already closed. Give this exam a different name or term so I don’t change the old record.');return;}
      if(existing?.dueDate){
        say('I already have “'+existing.title+'” saved for '+formatProjectDate(existing.dueDate)+'. If the date changed, ask me to move that exam. I won’t create another one.');
        setShowCardsLink(true);return;
      }
      relativeWorkloadScope.current={owner:ownerId,day:today,zone:timeZone,cards:projects};
      setWorkloadError('');
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;}
      setWorkload([{...relative.item,title:existing?.title??relative.item.title,id:'relative-exam',selected:true,
        dateTargetId:existing?.id,relative:{phrase:relative.phrase,dateChoices:relative.dateChoices,needsTitle:relative.needsTitle}}]);
      say(relative.dateChoices.length?'Which date did you mean? I’ve put the possible dates below, and you can type your own. Nothing is saved.':
        'I’ve put '+formatProjectDate(relative.item.dueDate)+' in an exam draft. '+(existing?'It’ll fill the missing date on your existing card if you confirm.':relative.needsTitle?'What subject is it?':'Check the details before saving.'));
      return;
    }
    const capture = intent.kind === 'clarify' || intent.kind === 'draft' ? captureWorkload(trimmed) : null;
    if (capture && (intent.kind==='clarify' || capture.items.length>1)) {
      if (workload || draft) { say('There’s a review open. Save or discard it before starting another.'); return; }
      relativeWorkloadScope.current=null;
      setWorkloadError('');
      const rows=capture.items.map((item,index)=>{
        const dateTargetId=missingExamDateTarget(projects,item);
        const existing=dateTargetId?projects.find(card=>card.id===dateTargetId):undefined;
        return {...item,title:existing?.title??item.title,id:String(index),selected:true,dateTargetId};
      });
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;}
      setWorkload(rows);
      if (rows.length===1 && rows[0].dateTargetId) {
        say('You already have that exam card. Review the missing date below. I haven’t changed the card.');
        return;
      }
      say(capture.needsSubjects
        ? (capture.items.some(item=>item.kind==='project') ? 'I separated the teaching work from your own exams. ' : '')
          + (capture.items.filter(item=>item.kind==='exam').every(item=>item.dueDate)
            ? 'I put the date you gave me in a draft. What subjects do you want to prepare for? I haven’t saved anything.'
            : 'Which subjects are you taking? If you know an exact date, you can add it below. I haven’t saved anything.')
        : 'I pulled out the teaching work into draft cards. Check what’s still left to do. Nothing is saved yet.');
      return;
    }
    if (intent.kind === 'move_task') {
      if (workload || draft || catchUpOpen || batchRows || frozenBatch || dailyReview || statusReview || statusCheck || syllabus.review || syllabus.saving || !batchReady || !syllabus.loaded) {say('Finish or close the open review first. Nothing changed.');return;}
      if (busy) {say('Agenda is saving another change. Try again in a moment.');return;}
      const destination=resolveChatMoveDestination(intent.request,today);
      if(!destination){say('Choose today, tomorrow, or an exact date within the next 365 days. Nothing moved.');return;}
      if(!active||offlineAgenda||agendaLoading||taskError||profileDayKey(new Date(),timeZone)!==today||!supabase){say('I can’t verify your saved tasks right now. Try again after Agenda refreshes. Nothing moved.');return;}
      const client=supabase,serial=moveSerial.current,identity=moveIdentity,requested=intent.request.title;
      const guard=()=>moveSerial.current===serial&&moveIdentityRef.current===identity;
      say('Let me check the exact saved task, including later dates.');
      void (async()=>{
        const auth=await client.auth.getSession();
        if(!guard()||auth.error||auth.data.session?.user.id!==ownerId)throw Error('Account changed');
        const {data,error}=await client.rpc('review_chat_move_sources',{expected_owner:ownerId,expected_zone:timeZone,expected_today:today,p_title:requested});
        const after=await client.auth.getSession();
        if(!guard()||error||after.error||after.data.session?.user.id!==ownerId)throw Error('Review changed');
        const result=parseChatMoveLookup(data,ownerId,today,timeZone,requested);
        if(!result)throw Error('Invalid review');
        if(result.outcome==='too_many'){say('There are too many saved tasks with that name to choose safely. Open the exact one in Agenda. Nothing moved.');return;}
        const reviewKind=intent.request.reviewKind;
        const matches:ChatMoveSeed[]=result.sources.map(source=>({owner:ownerId,today,zone:timeZone,source,destination,
          ...(reviewKind==='archive'?{archive:true as const}:{}),...(reviewKind==='edit'?{proposedDetails:intent.request.editTitle===undefined?{}:{title:intent.request.editTitle}}:{})}));
        // Identical displayed entries cannot be distinguished safely from a
        // chat choice; do not ask the user to guess which record to archive.
        if(reviewKind&&matches.length>1&&new Set(matches.map(m=>JSON.stringify([m.source.day,m.source.clock?.slice(0,5)??null,m.source.minutes,m.source.effort,m.source.important]))).size!==matches.length){
          say('Some saved entries look identical. Open the exact one in Agenda instead. Nothing changed.');return;
        }
        if(!matches.length){say('I couldn’t find an unfinished one-off task with that exact name. Check the name in Agenda. Nothing moved.');return;}
        if(matches.length===1){say(reviewKind==='archive'?'I found the exact pending task. Review the archive before confirming. Nothing is removed yet.':reviewKind==='edit'?'Here’s the saved task. Check the proposed details before saving. Nothing changed yet.':'Check the date and time before saving. Nothing moved yet.');openMove(matches[0]);}
        else{setMoveChoices(matches);say('More than one task has that name. Pick the exact date and time you mean. '+(reviewKind?'Nothing changed.':'Nothing moved.'));}
      })().catch(()=>{if(guard())say('I couldn’t verify your saved tasks just now. Nothing moved.');});
    } else if (intent.kind === 'study_catch_up') {
      if (!projectsReady) say('I can’t read your study plans right now.');
      else if (workload || draft) say('Save or discard the review you’ve already opened first.');
      else if (!countMissedStudy(projects,today)) say('There aren’t any past, unfinished study sessions on your cards. I haven’t moved anything.');
      else {
        setCatchUpOpen('all');
        say('Let’s move only what fits. How much time can you spare over the next few days? I’ll show you the moves before saving anything.');
      }
    } else if (intent.kind === 'day_check_in') {
      if(draft||workload||batchRows||frozenBatch||catchUpOpen||dailyReview||statusReview||statusCheck||syllabus.review||syllabus.saving){
        say('Finish or close your current review first. Your saved plan is unchanged.');return;
      }
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();revealNewTaskReview.current=true;}
      const values:CheckInValues={travel:intent.stage==='home'?'0':'',rest:restPreference?String(restPreference):'',window:'',...intent.estimates};
      setCheckIn({stage:intent.stage,place:intent.place, at:Date.now(),instance:++checkInSerial.current,values,previewNonce:0});
      const authored=intent.estimates;
      if(authored){
        const missing=[...(intent.stage==='leaving'&&!values.travel?['travel']:[]),...(!values.rest?['rest']:[]),...(!values.window?['free time after rest']:[])];
        say(missing.length?'I filled in the estimates you gave me. Add '+missing.join(' and ')+' below, then check what fits. Nothing moved.':'Got it. I filled in the estimates you gave me. Check them below, then see what fits. Nothing moved.');
      }else say(intent.stage === 'tentative' ? 'Let’s keep your plan until you know.' :
        intent.stage === 'home' ? 'You’re home. Want to leave room to rest first?' : 'How long to get home, and how much time do you want to rest?');
    } else if (intent.kind === 'draft') {
      if (draft) {
        say('There’s already one draft below. Save or discard it, then send the next one.');
        return;
      }
      setShowError(false);
      setDraft({calendar:{owner:ownerId,day:today,zone:timeZone},title:intent.title,duration:intent.durationMinutes===null?'':String(intent.durationMinutes),day:today});
      say('I drafted a task for today. Check it before I put it on your list.');
    } else if (intent.kind === 'free_time') {
      cancelRestFollow();
      const until = Date.now() + intent.minutes * 60_000;
      if (intent.preference === 'rest') {
        sayAction({kind:'rest'});
      } else if (intent.preference === 'work') {
        suggestWork(until);
      } else {
        setFreeUntil(until);
        sayAction({kind:'choose_free_time'});
      }
    } else if (intent.kind === 'recall_memory') {
      if(Platform.OS!=='web'){composerRef.current?.blur();Keyboard.dismiss();}
      if (!memoryReady) {say('I can’t open your saved memories right now.');return;}
      const serial=moveSerial.current,identity=memoryIdentity;
      void (async()=>{
        if(!await verifyRecall(serial,identity)){if(serial===moveSerial.current&&moveIdentityRef.current===moveIdentity)say('I can’t verify your saved memories right now.');return;}
        const notes=selectMemory(memories,intent.scope,today);
        say(notes.length?'From your saved notes: '+notes.map(item=>item.text).join(' · '):'No current notes are enabled for chat in that selection.',notes.length?notes:undefined);
      })();
    } else if (intent.kind === 'file_clue') {
      if (!projectsReady) say('I can’t read your saved cards right now.');
      else {
        const clean = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
        const results = projects.filter(card => clean(card.title) === clean(intent.project));
        if (results.length > 1) say('More than one card has that name. Open the card you mean to see its file clue.');
        else if (!results.length) say('Use the exact name shown on the project card.');
        else if (!results[0].fileEvidence) say('There’s no file clue saved for that card. That doesn’t tell me whether the work is done.');
        else {
          const file = results[0].fileEvidence;
          say(file.source==='folder'
            ? 'You found “'+file.name+'” in a folder you chose. That check only looked at the filename, not whether the work is finished.'
            : file.source==='transfer'
            ? 'You reviewed “'+file.name+'” from a transferred folder list. I haven’t checked your computer or the work itself.'
            : 'You saved “'+file.name+'” as a clue. I haven’t checked the file itself. Is it ready, or still a draft?');
        }
      }
    } else if (intent.kind === 'study_next') {
      if (!projectsReady) say('I can’t read your study plans right now.');
      else {
        const { next, missed } = nextStudyForChat(projects, today);
        const primary = next ? 'Next up: ' + (next.session.topic ? next.session.topic + ' for ' : '') + next.title
          + ' · ' + next.session.minutes + ' min · ' + (next.session.day === today ? 'today' : formatProjectDate(next.session.day)) + (studySessionClock(next.session) ? ' at '+studySessionClock(next.session)+'.' : ', no time chosen yet.')
          : 'No upcoming study sessions are planned.';
        const followup = missed ? ' ' + missed + (missed === 1 ? ' older session was missed' : ' older sessions were missed') +
          '. You can move them if they still matter.' : '';
        say(primary + followup);
      }
    } else if (intent.kind === 'study_progress') {
      say('Try “How much did I study this week?” to check your saved study minutes.');
    } else if (intent.kind === 'next_deadline') {
      // The ordinary deadline-focus route above verifies the entire owner
      // card snapshot and all same-date ties. Never fall back to a single
      // cached card if a future parser adds another deadline phrasing.
      say('Ask “When is my next exam?” or “When is my next deadline?” for your verified saved dates.');
    } else if (intent.kind === 'rest') {
      say(chooseVoice('tired',recentReplies,voice)+' Your plan stays as it is.');
    } else {
      // All concrete planner/recall/AI/review routes above retain priority.
      // Only a bounded read-only social utterance at an idle conversation
      // can consume an immediately previous authored response.
      const social=intent.kind==='clarify'&&!intent.reason&&socialReady?socialReplyIntent(trimmed,socialTopic==='tale'||socialTopic==='tale-ended'?null:socialTopic):null;
      if(social){setBreakMenu(false);saySocial(social,recentReplies);return;}
      const options=['I didn’t quite get that. Are you telling me about something, or asking me to change your plan?','Hmm, I’m not sure what you mean. Tell me a little more.','I don’t want to guess and get it wrong. What would you like me to do?'];
      const replies=messages.filter(m=>m.from==='x').map(m=>m.text);
      say([...options].sort((a,b)=>replies.lastIndexOf(a)-replies.lastIndexOf(b))[0]);
      if(aiConfig && canDraftToday(trimmed) && !draft && !workload && !batchRows && !dailyReview && !statusReview && !catchUpOpen)setAIOffer(trimmed);
    }
  };

  const handledDailyReview=useRef<string|null>(null);
  useEffect(()=>{
    if(!active||!dailyReviewRequest||handledDailyReview.current===dailyReviewRequest.id)return;
    if(dailyReviewRequest.owner!==ownerId||dailyReviewRequest.day!==today||dailyReviewRequest.zone!==timeZone||profileDayKey(new Date(),timeZone)!==today){handledDailyReview.current=dailyReviewRequest.id;onDailyReviewRequestHandled?.();return;}
    if(!batchReady||!syllabus.loaded||saving||syllabus.saving)return;
    handledDailyReview.current=dailyReviewRequest.id;
    onDailyReviewRequestHandled?.();
    // Use the exact typed intent so any existing review is protected.
    submit(dailyReviewRequest.mode==='morning'?'Morning check-in':'Daily review history');
  },[active,dailyReviewRequest,ownerId,today,timeZone,batchReady,syllabus.loaded,saving,syllabus.saving]);
  async function saveWorkload() {
    if (sendLock.current || !workload || !projectsReady) return;
    const scope=relativeWorkloadScope.current;
    const guard=()=>{const live=deadlineLive.current;return !scope||live.active&&live.projectsReady&&live.ownerId===scope.owner&&live.today===scope.day&&live.timeZone===scope.zone&&live.projects===scope.cards&&(!scope.history||archiveLive.current.historyProjects===scope.history)&&profileDayKey(new Date(),scope.zone)===scope.day;};
    if(!guard()){setWorkloadError('Your saved cards or profile calendar changed. Discard this review and ask again. Nothing was saved.');return;}
    const rows: ReviewedCardInput[] = [];
    for (const row of workload.filter(item=>item.selected)) {
      if(row.relative){
        if(row.relative.needsTitle&&/^(?:my )?(?:exam|exams|final|finals)$/i.test(row.title.trim())){setWorkloadError('Give your exam a subject or name first.');return;}
        if(!row.dueDate&&!row.relative.dateUnknown){setWorkloadError('Choose an exact date or explicitly leave it unknown.');return;}
        if(row.dueDate&&scope&&row.dueDate<scope.day){setWorkloadError(row.kind==='project'?'Choose today or a future date for this project.':'Choose today or a future date for this upcoming exam.');return;}
      }
      if((row.projectDraft||row.batchCard)&&row.dueDate&&scope&&row.dueDate<scope.day){setWorkloadError(row.kind==='exam'?'Choose today or a future date for this upcoming exam.':'Choose today or a future date for this project.');return;}
      const parsed = validateProject(row);
      if ('error' in parsed) {setWorkloadError(parsed.error);return;}
      if (row.dateTargetId && !parsed.value.dueDate) {setWorkloadError('Enter a date or unselect that exam.');return;}
      rows.push({...parsed.value,dateTargetId:row.dateTargetId});
    }
    if (!rows.length) return;
    if(workload.some(row=>row.batchCard)){
      const conflict=scope?.history?newCardBatchConflict(scope.history,rows):'unverified library';
      if(conflict){setWorkloadError('“'+conflict+'” matches another card. Rename or unselect it before saving. Nothing was saved.');return;}
    }
    sendLock.current = true;
    setSaving(true);
    setWorkloadError('');
    try {
      const result = await onCaptureCards(rows,guard,workload.some(row=>row.batchCard));
      if (result === null) {setWorkloadError('Could not save the cards. The draft is still here.');return;}
      setWorkload(null);relativeWorkloadScope.current=null;
      finishMixedGroup('cards',{kind:'saved',count:result.added});
      setShowCardsLink(true);
      const notes: string[] = [];
      if (result.added) notes.push('Saved '+result.added+(result.added===1?' new card.':' new cards.'));
      if (result.dated) notes.push(result.dated===1?'Filled in the date on your existing exam card.':'Filled in '+result.dated+' missing exam dates.');
      if (result.skipped) notes.push('I left matching cards unchanged if they already had a date, had conflicting study dates, or couldn’t be matched safely.');
      if (result.added || result.dated) notes.push('No tasks moved or reminders were scheduled.');
      startFollowing(true);say(notes.join(' '));
    } finally {setSaving(false);sendLock.current=false;}
  }

  async function confirmTaskStatus(){
    if(sendLock.current||busy||saving||agendaLoading||taskError||statusCheck||!statusReview?.selected)return;
    const review=statusReview,task=tasks.find(item=>item.id===review.selected);
    const expected=review.choices.find(item=>item.id===review.selected);
    if(!task||!expected||today!==review.day||task.occurrence_date!==review.day||task.status!==expected.status||task.title!==expected.title){
      setStatusReview(null);say('That task or day changed. Refresh Agenda and open a new review. Nothing was marked.');return;
    }
    if(task.status===review.request.desired){setStatusReview(null);say('It already has that status. Nothing changed.');return;}
    sendLock.current=true;setSaving(true);
    try{
      const auth=await supabase?.auth.getSession();
      const context=statusContext.current;
      if(!auth||auth.error||auth.data.session?.user.id!==ownerId||context.ownerId!==ownerId||!context.active||
        context.today!==review.day||context.timeZone!==timeZone||profileDayKey(new Date(Date.now()),timeZone)!==review.day){
        setStatusReview(null);say('That account or day changed. Open a new review. Nothing was marked.');return;
      }
      if(review.reference){
        const ref=review.reference,serial=moveSerial.current,identity=moveIdentity;
        const current=()=>{const live=statusContext.current;return moveSerial.current===serial&&moveIdentityRef.current===identity&&live.active&&live.ready&&live.ownerId===ref.scope.owner&&live.today===ref.scope.day&&live.timeZone===ref.scope.zone&&profileDayKey(new Date(),live.timeZone)===live.today;};
        const row=await readExactReference(ref,current);
        const latest=row?referencedTodayTask(row,statusContext.current.tasks,review.day):null;
        if(!current()||!latest||latest.taskRevision!==expected.taskRevision||latest.occurrenceRevision!==expected.occurrenceRevision||!review.referenceCheck||
          !await checkReferenceStatus(review.referenceCheck,current)||!current()){
          setStatusReview(null);say('That selected task changed before confirmation or is locked. Look it up again. Nothing was marked.');return;
        }
        const confirmed=referencedTodayTask(row!,statusContext.current.tasks,review.day);
        if(!confirmed||confirmed.taskRevision!==latest.taskRevision||confirmed.occurrenceRevision!==latest.occurrenceRevision){setStatusReview(null);say('The selected task changed while checking it. Nothing was marked.');return;}
        await onToggleTask(confirmed);
      }else if(review.batch){
        const batch=review.batch;
        const owner=ownerId,day=review.day,zone=timeZone;
        const current=()=>{const live=statusContext.current;return live.active&&live.ready&&live.ownerId===owner&&live.today===day&&live.timeZone===zone&&batch.owner===owner&&batch.zone===zone&&profileDayKey(new Date(),zone)===day;};
        const fresh=()=>{const row=statusContext.current.tasks.find(item=>item.id===task.id);return row&&row.task_id===expected.task_id&&row.taskRevision===expected.taskRevision&&row.occurrenceRevision===expected.occurrenceRevision&&row.status===expected.status&&row.title===expected.title&&row.occurrence_date===day?row:null;};
        const checked=referenceStatusCheckRequest(expected,{owner,day,zone,serial:moveSerial.current},review.request.desired,Crypto.randomUUID());
        if(!current()||!fresh()||!checked||!await checkReferenceStatus(checked,current)||!current()||!fresh()){
          setStatusReview(null);say('That saved task changed or could not be checked. Refresh Agenda and ask again. Nothing was marked.');return;
        }
        await onToggleTask(fresh()!);
      }else await onToggleTask(task);
      if(review.batch){
        const live=statusContext.current;
        // Do not restore an old group's private names after a route/account/
        // day change while the ordinary canonical action was in flight.
        if(!live.active||live.ownerId!==ownerId||live.today!==review.day||live.timeZone!==timeZone||profileDayKey(new Date(),timeZone)!==review.day){
          setStatusReview(previous=>previous?.batch===review.batch?null:previous);return;
        }
        setStatusReview({...review,choices:[],selected:null,batch:{...review.batch,index:null}});
      }else setStatusReview(null);
      setStatusCheck({id:task.id,taskId:task.task_id,title:task.title,desired:review.request.desired,day:review.day,zone:timeZone,owner:ownerId,batchIndex:review.batch?.index??undefined});
    }catch{setStatusReview(null);say('I couldn’t confirm the change. Check Agenda before trying again.');}
    finally{sendLock.current=false;setSaving(false);}
  }

  async function commitReviewedBatch(batch:ChatTaskBatch,alreadyFrozen:boolean,singleTitle?:string){
    if(sendLock.current||busy||saving||!batchReady||offlineAgenda)return;
    const g=batchGeneration.current,live=()=>g===batchGeneration.current&&batchOwner.current===ownerId;
    sendLock.current=true;setSaving(true);setBatchError('');setBatchDismissConfirm(false);setShowError(false);
    try{
      if(await AsyncStorage.getItem(batchKey)!==batchBytes.current||!live()){if(live())batchChanged();return;}
      if(!alreadyFrozen){
        if(!reviewCalendarCurrent(batch.calendar)){setBatchError('Your profile day or time zone changed. Discard and ask again. Nothing was saved.');return;}
        if(batchBytes.current!==null){batchChanged();return;}
        try{if(!await replaceBatch(null,JSON.stringify(batch),g)){if(live())batchChanged();return;}}
        catch{if(live()){setBatchError('Could not save the recovery copy on this device. Nothing was sent.');if(singleTitle)setShowError(true);}return;}
        datedBatchScope.current=batch.calendar??null;setFrozenBatch(batch);setBatchRows(rowsForBatch(batch));if(singleTitle)setDraft(null);
      }else if(batchBytes.current===null){batchChanged();return;}
      if(!live())return;
      if(!alreadyFrozen&&!reviewCalendarCurrent(batch.calendar)){setBatchError('Your calendar changed before sending. The exact recovery copy is here; check its dates before choosing to retry. Nothing was sent.');return;}
      const result=await onCreateBatch(batch);
      if(!live())return;
      if(result==='unconfirmed'){setBatchError('Could not confirm the save. Check Agenda or retry this exact review; it won’t create duplicate tasks.');return;}
      try{if(!await replaceBatch(batchBytes.current,null,g)){if(live())batchChanged(true);return;}}
      catch{if(live())setBatchError(result==='saved'?'The tasks were confirmed, but the recovery copy could not be cleared. Retry to confirm and clear it safely.':'Nothing was added, but the retry copy could not be cleared. Retry to clear it safely.');return;}
      if(!live())return;
      setFrozenBatch(null);
      if(result==='stale'){setBatchError('Those dates are no longer valid for the saved calendar. Review the dates and send again. Nothing was added.');return;}
      setBatchRows(null);finishMixedGroup('tasks',{kind:'saved',count:batch.rows.length});sayAction(singleTitle?{kind:'task_created',title:singleTitle}:{kind:'batch_saved',count:batch.rows.length});
    }catch{if(live()){setBatchError('Could not confirm the save. Check Agenda or retry this exact review; it won’t create duplicate tasks.');if(singleTitle&&!batchBytes.current)setShowError(true);}}
    finally{if(live()){sendLock.current=false;setSaving(false);}}
  }
  async function parkReview(batch:ChatTaskBatch,single:boolean){
    if(!onParkDraft||sendLock.current||saving||busy||!batchReady||frozenBatch)return;
    if(!validateChatTaskBatch(batch)){setBatchError('Check the title, date and whole minutes (1–1440).');if(single)setShowError(true);return;}
    const g=batchGeneration.current,live=()=>g===batchGeneration.current&&batchOwner.current===ownerId;
    sendLock.current=true;setSaving(true);setBatchError('');setShowError(false);
    try{
      if(await AsyncStorage.getItem(batchKey)!==batchBytes.current||!live()){if(live())batchChanged();return;}
      if(batchBytes.current!==null){batchChanged();return;}
      if(!reviewCalendarCurrent(batch.calendar)){setBatchError('Your profile day or time zone changed. Discard and ask again. Nothing was saved.');return;}
      const saved=await onParkDraft(batch);
      if(!live())return;
      if(!saved){setBatchError('Could not keep these tasks. Check saved drafts, their dates and the eight-task limit. Your current draft is unchanged.');if(single)setShowError(true);return;}
      if(single)setDraft(null);else{setBatchRows(null);finishMixedGroup('tasks',{kind:'parked',count:batch.rows.length});}
      say('Kept your tasks on this device. Nothing was added to Agenda. Open saved task drafts when you’re ready.');
    }catch{if(live()){setBatchError('Could not keep these tasks. Your current draft is unchanged.');if(single)setShowError(true);}}
    finally{if(live()){sendLock.current=false;setSaving(false);}}
  }
  function parkSingle(){
    if(!draft||draft.day!==today||batchRows)return;
    const minutes=draft.duration.trim();
    if(minutes!==''&&!/^\d{1,4}$/.test(minutes)){setShowError(true);setBatchError('Enter whole minutes from 1 to 1440, or leave the estimate blank.');return;}
    void parkReview({id:Crypto.randomUUID(),calendar:draft.calendar,rows:[{title:draft.title.trim(),day:draft.day,effort:2,important:false,durationMinutes:minutes===''?null:Number(minutes)}]},true);
  }
  function parkBatch(){
    if(!batchRows||frozenBatch)return;
    if(!datedBatchCurrent()){setBatchError('Your profile day or time zone changed. Discard and ask again. Nothing was saved.');return;}
    const selected=batchRows.filter(row=>row.selected);
    if(selected.some(row=>row.duration!==''&&!/^\d{1,4}$/.test(row.duration))){setBatchError('Enter whole minutes from 1 to 1440, or leave the estimate blank.');return;}
    void parkReview({id:Crypto.randomUUID(),calendar:datedBatchScope.current??undefined,rows:selected.map(row=>({title:row.title.trim(),day:row.day.trim(),effort:row.effort,important:row.important,durationMinutes:row.duration===''?null:Number(row.duration)}))},false);
  }
  async function saveBatch(){
    if(offlineAgenda){setBatchError('Connect to review this request. You can open the local task draft queue instead.');return;}
    if(sendLock.current||busy||saving||!batchRows||!batchReady)return;
    if(!datedBatchCurrent()){setBatchError('Your profile day or time zone changed. Discard and ask again. Nothing was saved.');return;}
    const selected=batchRows.filter(row=>row.selected);
    if(!selected.length)return;
    if(!frozenBatch && selected.some(row=>row.duration!==''&&!/^\d{1,4}$/.test(row.duration))){
      setBatchError('Enter whole minutes from 1 to 1440, or leave the estimate blank.');return;
    }
    const batch:ChatTaskBatch=frozenBatch??{id:Crypto.randomUUID(),calendar:datedBatchScope.current??undefined,rows:selected.map(row=>({
      title:row.title.trim(),day:row.day.trim(),effort:row.effort,important:row.important,
      durationMinutes:row.duration===''?null:Number(row.duration)
    }))};
    if(!validateChatTaskBatch(batch)){setBatchError('Check each title, date, effort, and minutes (1–1440).');return;}
    const latest=new Date(new Date(today+'T00:00:00Z').getTime()+365*86400000).toISOString().slice(0,10);
    if(!frozenBatch && batch.rows.some(row=>row.day<today||row.day>latest)){
      setBatchError('Choose a date from today through the next year.');return;
    }
    if(!frozenBatch&&(!await taskAdvisor.beforeSave()||sendLock.current))return;
    if(!datedBatchCurrent()){setBatchError('Your profile day or time zone changed. Discard and ask again. Nothing was saved.');return;}
    await commitReviewedBatch(batch,!!frozenBatch);
  }
  async function discardBatch(){
    if(sendLock.current||saving||!batchReady)return;
    if(frozenBatch && !batchDismissConfirm){
      setBatchDismissConfirm(true);
      setBatchError('The result might already be saved. Check Agenda before closing recovery. Press the close button again only if you want to discard this device’s retry copy.');
      return;
    }
    if(frozenBatch){
      const g=batchGeneration.current;sendLock.current=true;setSaving(true);
      try{if(!await replaceBatch(batchBytes.current,null,g)){batchChanged();return;}}
      catch{setBatchError('The recovery copy could not be removed.');return;}
      finally{sendLock.current=false;setSaving(false);}
    }
    say(frozenBatch?'Closed the local recovery copy. I did not delete any tasks from Agenda.':'Discarded the review. Nothing was sent.');
    finishMixedGroup('tasks',{kind:frozenBatch?'unconfirmed':'discarded'});
    setFrozenBatch(null);setBatchRows(null);setBatchError('');setBatchDismissConfirm(false);
  }

  const saveDraft=async()=>{
    if(offlineAgenda){say('Live Agenda is unavailable. Your text is still here; open local task drafts to save a task on this device.');return;}
    if(sendLock.current||!draft||!draft.title.trim()||busy||!batchReady||batchRows||draft.day!==today)return;
    if(!reviewCalendarCurrent(draft.calendar)){setShowError(true);setBatchError('Your profile day or time zone changed. Discard and ask again. Nothing was saved.');return;}
    const minutes=draft.duration.trim();
    if(minutes!==''&&!/^\d{1,4}$/.test(minutes)){setShowError(true);setBatchError('Enter whole minutes from 1 to 1440, or leave the estimate blank.');return;}
    const batch:ChatTaskBatch={id:Crypto.randomUUID(),calendar:draft.calendar,rows:[{title:draft.title.trim(),day:draft.day,effort:2,important:false,durationMinutes:minutes===''?null:Number(minutes)}]};
    if(!validateChatTaskBatch(batch)){setShowError(true);setBatchError('Check the title and whole minutes (1–1440).');return;}
    if(!await taskAdvisor.beforeSave()||sendLock.current)return;
    await commitReviewedBatch(batch,false,batch.rows[0].title);
  };

  // Tapping a direct prompt sends just that chosen command. Keep any
  // unrelated draft the user was writing; only an explicit template review
  // can replace its original text.
  const quickSubmit=(text:string)=>{
    const prior=input;
    submit(text);
    if(prior.trim()&&prior.trim()!==text.trim())setInput(prior);
  };
  const taskFileReady=()=>{const live=learningDraftLive.current;return live.active&&!!live.ownerId&&!live.blocked&&!live.agendaLoading&&!live.busy&&!live.taskError&&!live.offlineAgenda&&!saving&&!sendLock.current&&!aiOffer&&!aiPending&&!localConversation&&!localQuiz&&!archiveContext&&!historyChoiceRef.current&&!checkIn&&!restFollowUp&&!restSuggestionPending&&!breakRef.current&&profileDayKey(new Date(),live.timeZone)===live.today;};
  const openTaskFile=()=>{
    if(!taskFileReady()||liveTaskFile)return;
    composerRef.current?.blur();Keyboard.dismiss();
    revealNewTaskReview.current=true;setTaskFileOpen(taskFileScope);
  };
  const importTaskFile=(file:TaskFileDraft,scope:string)=>{
    if(!liveTaskFile||scope!==taskFileScope||file.day!==today)return;
    if(!taskFileReady()){setTaskFileOpen(null);say('Your plan or calendar changed. Choose the file again when Agenda is ready. Nothing was added.');return;}
    // File name/raw bytes stay in the private picker. Only the explicit task
    // descriptors enter the existing editable, selected-row canonical review.
    setTaskFileOpen(null);setRestOfferUntil(null);setMoveChoices([]);setFreeUntil(null);
    setBatchDismissConfirm(false);setBatchError('');
    datedBatchScope.current={owner:ownerId,day:today,zone:timeZone};
    revealNewTaskReview.current=true;
    setBatchRows(file.rows.map((row,index)=>({...row,key:String(index),selected:true,compact:true,duration:row.durationMinutes===null?'':String(row.durationMinutes)})));
    say('I have '+file.rows.length+' tasks for review. Choose the ones you want and check their dates. I haven’t added anything yet.');
  };
  const toolGroups:ChatToolGroup[]=[
    {id:'today',label:'Today',description:'Make sense of this day.',tools:[
      ...(onVerifyStudyOffer&&onWeeklyTimeline?[{section:'day',label:'Now & next',hint:'Review current and upcoming saved commitments.',keywords:['what should I do now','current commitment','next scheduled time'],disabled:!dueReadReady,action:()=>quickSubmit('What should I do now?')}]:[]),
      ...(onPrayerTracker?[{section:'day' as const,label:'Check today’s prayer times',keywords:['prayer times salah namaz isha esha fajr next current'],action:()=>quickSubmit('Show today’s prayer times')}]:[]),
      {section:'day',label:'What’s left today?',keywords:["remaining tasks","what to do","daily summary"],action:()=>quickSubmit('What’s left today?')},
      ...(onWeeklyTimeline?[{section:'day',label:'What’s due today?',keywords:["deadlines","upcoming exams","today due"],action:()=>quickSubmit('What’s due today?')}]:[]),
      {section:'day',label:'I have 25 minutes free',keywords:["break","rest","available time","free minutes"],action:()=>quickSubmit('I have 25 minutes free')},
      ...(onQuietPause?[{section:'day',label:'Take a quiet break from X',hint:'Review an in-app nudge pause on this device.',keywords:["mute pause reminders quiet break rest"],action:()=>fillComposer('Pause X for 30 minutes','Choose a short in-app quiet break. Your phone alerts stay as they are.') }]:[]),
      ...(onAvailability?[{section:'day',label:'Check open time',hint:'See the gaps in your verified plan.',keywords:["available availability","free schedule","calendar gap"],disabled:offlineAgenda||agendaLoading||busy||!protectedReady||!projectsReady||projectsSaving||!!taskError,action:()=>quickSubmit('When am I free today?')}]:[]),
      ...(onAvailability?[{section:'calendar',label:'Check weekly clashes',hint:'Find overlapping saved times for the next seven dates.',keywords:['clashes schedule conflicts overlapping commitments'],disabled:offlineAgenda||agendaLoading||busy||!protectedReady||!projectsReady||projectsSaving||!!taskError,action:()=>quickSubmit('Do I have any schedule conflicts this week?')}]:[]),
      ...(onCareReview?[{section:'care',label:'Water & sleep log',keywords:["health daily care","hydration","meals","food"],action:()=>quickSubmit('Open daily care')},{section:'care',label:'Care history',hint:'Browse saved 7, 14 or 30-day periods.',keywords:["water sleep meal history","health log"],action:()=>quickSubmit('Show my water and sleep history')},{section:'care',label:'Record water',hint:'Record a measured drink, or tell X “I drank 250 mL of water at 9 am today.”',keywords:["hydrate hydration","drink ml"],action:()=>fillComposer('Log water: ','Enter the measured amount, date and time, for example 250 mL at 09:00 today.')},{section:'care',label:'Record sleep',hint:'Record exact sleep and wake times, or tell X when you slept.',keywords:["slept wake bedtime","nap"],action:()=>fillComposer('Log sleep: ','Enter both actual dates and times, for example yesterday 23:00 to today 07:00.')},{section:'care',label:'Record meal',hint:'Record a meal, or tell X “I had lunch at 1 pm today.”',keywords:["eat food breakfast lunch dinner snack"],action:()=>fillComposer('Log meal: ','Try “Log meal: Lunch at 1 pm today”. Review the actual meal and time before saving.')}]:[]),
      ...(onPrivateReminder?[{section:'medication',label:'Private reminders',hint:'Open your saved medication and supplement reminders.',keywords:["medicine medicines medication meds pills supplement tablets","dose"],action:()=>quickSubmit('Open private reminders')},{section:'medication',label:'Private reminder history',hint:'Review saved outcomes by their original scheduled dates. Or say “Review my medicine called [name] scheduled today at 8 am.”',keywords:['medicine medication supplement recorded outcomes correction history'],action:()=>quickSubmit('Show private reminder history')}, {section:'medication',label:'Add private reminder',hint:'Choose the written schedule, or say “Remind me to take my medicine called [name] tomorrow at 8 am.”',keywords:["medicine medicines medication meds pills supplement tablets","dose alarm"],action:()=>quickSubmit('Add private reminder')}]:[]),
      {section:'day',label:'Leaving uni now',keywords:["university college class","travel commute home early"],action:()=>quickSubmit('Leaving uni now')},
      ...(onRecovery?[{section:'calendar',label:'Review yesterday',keywords:["missed tasks","unfinished previous day"],action:()=>quickSubmit('Review yesterday')}]:[]),
      ...(onWeeklyTimeline?[{section:'calendar',label:'Show my week',keywords:["weekly calendar timeline","schedule commitments"],action:()=>quickSubmit('Show my week')},{section:'calendar',label:'Weekly workload',hint:'Compare saved task and study estimates.',keywords:['busy packed time effort week'],disabled:!dueReadReady||!weekCalendarReady,action:()=>quickSubmit('Show my weekly workload')}]:[]),
      ...(onLaterAgenda&&onWeeklyTimeline?[{section:'calendar',label:'Show my next 30 days',hint:'Browse saved task starts, study, deadlines and protected time by date.',keywords:['month planner responsibilities calendar horizon'],disabled:!dueReadReady||!weekCalendarReady,action:()=>quickSubmit('Show my saved plan for the next 30 days')}]:[]),
      ...(onLaterAgenda?[{section:'calendar',label:'Show my later tasks',keywords:["future date upcoming agenda","long horizon"],action:()=>quickSubmit('Show my later tasks')}]:[]),
    ]},
    {id:'tasks',label:'Tasks',description:'Draft and review, then choose what to save.',tools:[
      {section:'everyday',label:'Find a saved task',keywords:["search past pending completed","lookup"],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>fillComposer('Find task: ','Type the exact saved name. You can add today, yesterday or an exact date.')},
      {section:'everyday',label:'Draft a task',hint:'Starts an editable message, not a saved task.',keywords:["create add todo to-do responsibility"],action:()=>fillComposer('Add: ')},
      ...(onTaskSpotlight?[{section:'everyday',label:'Find tasks by status or priority',hint:'Read today’s matching saved tasks.',keywords:["important completed done skipped open light short task filter details"],disabled:!spotlightReady(),action:()=>fillComposer('Show important tasks today','Try “Show important tasks today”, “Show completed tasks”, “Show short tasks” or “Which tasks need details today?”. Nothing changes.') }]:[]),
      {section:'everyday',label:'Edit saved task',keywords:["change update title priority estimate duration"],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>fillComposer('Edit task: ','Type the exact unfinished one-off name. You can change its title, date, time, estimate or priority in the review.')},
      ...(onTaskCreationDraft?[{section:'everyday',label:'Draft timed task',keywords:["schedule date clock appointment"],disabled:!timedDraftReady(),action:()=>fillComposer('Add task: ','Try “Add task: Read notes tomorrow at 3 pm for an hour”. I’ll open a draft for you.')},
        {section:'everyday',label:'Check a saved task reminder',hint:'Ask about the current plan without changing it.',keywords:['alarm notification alert status why'],action:()=>fillComposer('Check reminder for ','Enter the exact saved task name. Add on today or an exact date if needed.')},
        {section:'everyday',label:'Draft a task reminder',hint:'Review a task and its reminder time.',keywords:["alarm notification alert"],disabled:!timedDraftReady(),action:()=>fillComposer('Remind me to ','Try “Remind me to submit the report tomorrow at 6 pm”. Review the Agenda task and clock before saving.')},
        {section:'repeat',label:'Draft routine',keywords:["habit recurring repeat weekly everyday"],disabled:!timedDraftReady(),action:()=>fillComposer('Add routine: ','Try “Add routine: Read notes every Monday and Friday at 7 pm”. You can review the repeat days before saving.')},...(onPreviewRoutineEdit?[{section:'repeat',label:'Edit routine',keywords:["habit recurring repeat weekday"],disabled:!routineContext.current.ready,action:()=>fillComposer('Edit routine: ','Tell me the exact saved routine name. You can review its future schedule before saving.')}]:[])]:[]),
      ...(onPreviewRoutineStop?[{section:'repeat',label:'Review routine stop',keywords:['stop end routine future repeat habit'],disabled:!routineContext.current.ready,action:()=>fillComposer('Stop routine: ','Type the exact routine name. I’ll open the Agenda stop review; nothing stops until you confirm.')}]:[]),
      ...(onRoutineCalendar?[{section:'repeat',label:'Review routine calendar',keywords:['routine upcoming repeat schedule dates habit'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>fillComposer('Routine calendar: ','Type the exact saved routine name. Optional | 7, 14 or 30 days.')},{section:'repeat',label:'Review routine history',keywords:['routine habit history checkmarks saved repeat'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>fillComposer('Routine history: ','Type the exact saved routine name. Optional | 7, 14 or 30 days.')},{section:'repeat',label:'Review routine progress',keywords:['all active routine progress habit checkmarks'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>fillComposer('Routine progress','Review the last 7, 14 or 30 days of active routines.')},{section:'repeat',label:'Review stopped routine history',keywords:['stopped archived ended routine habit history'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>fillComposer('Stopped routine history','Review saved history for stopped routines. Optional: for the last 7, 14 or 30 days.')}]:[]),
      ...(onVerifyProtectedRead?[{section:'commitments',label:'Review named commitment dates',hint:'See the next 14 profile dates of one saved protected window.',keywords:['tuition university class work appointment protected schedule dates'],disabled:!protectedReadReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Show protected schedule: ','Enter the exact saved window name, like Tuition.')}]:[]),
      ...(onProtectedBatch?[{section:'commitments',label:'Draft fixed commitments',keywords:["class university tuition work schedule protected"],disabled:!protectedReady||busy||offlineAgenda,action:()=>fillComposer('I have ','Try “I have university from 9 am to 3 pm weekdays; tuition from 3 pm to 7 pm weekdays”. Review each window before saving.')}]:[]),
      ...(onProtectedEdit?[{section:'commitments',label:'Edit protected time',keywords:["class appointment rest schedule"],disabled:!protectedReady||busy,action:()=>fillComposer('Edit protected time: ','Tell me the exact name of your saved window.')}]:[]),
      ...(onProtectedDate?[{section:'commitments',label:'Move one protected window time',keywords:["reschedule class appointment"],disabled:!protectedReady||busy||offlineAgenda,action:()=>fillComposer('Move protected window: ','Enter the exact name | date | new 24-hour time, e.g. Tuition | tomorrow | 17:00. Restore regular time: Tuition | tomorrow will undo a one-date clock change.')}]:[]),
      ...(onProtectedDate?[{section:'commitments',label:'Cancel one protected window date',keywords:["cancel class appointment"],disabled:!protectedReady||busy||offlineAgenda,action:()=>fillComposer('Cancel protected window: ','Enter the exact saved name and date, e.g. Tuition | tomorrow. To restore a cancelled date, use Restore protected window: with the same name and date.')}]:[]),
      ...(taskListFilePickerAvailable()?[{section:'batch',label:'Import a task list',hint:'Choose your own local text file and review each task. No automatic save.',keywords:['file text import upload list assignments batch'],disabled:!taskFileReady()||liveTaskFile,action:openTaskFile}]:[]),
      {section:'batch',label:'Draft several tasks',keywords:["batch add multiple responsibilities"],disabled:!batchReady,action:()=>fillComposer('Add tasks: ','Try “Add tasks: Mark tests tomorrow, important, effort: 4; Read notes for 25 minutes”. You can review each one.')},
      {section:'batch',label:'Draft mixed plans',keywords:["exam project task responsibilities"],disabled:!mixedPlanReady()||!!mixed,action:()=>fillComposer('Add to my plans: ','Try “Add to my plans: task: Review notes tomorrow; exam: Networks due Friday; project: Portfolio”. Review each group separately.')},

      ...(onAgendaBatch?[{section:'batch',label:'Plan several tasks',keywords:["allocate schedule time calendar"],action:()=>quickSubmit('Plan several tasks')}]:[]),
      ...(!offlineAgenda&&onOfflineDrafts?[{section:'batch',label:'Open saved task drafts',keywords:["offline local unsent drafts"],action:onOfflineDrafts}]:[]),
    ]},
    {id:'study',label:'Study',description:'Study, catch up, and make progress at your own pace.',tools:[
      {section:'work',label:'Study on a past date',hint:'Read the actual saved blocks and their recorded check dates.',keywords:['study yesterday past date history'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Show my study yesterday','Use yesterday or an exact date in the last 30 past dates.')},
      {section:'work',label:'Review study minutes',hint:'See checked study and separately recorded focus time for an exact period.',keywords:['study progress history minutes time week'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('How much did I study ','Try today, yesterday, this week or the last 14 days.')},
      ...(onCardDeadline?[{section:'work',label:'Log study outside the planner',hint:'Review your own study estimate for a saved card.',keywords:['manual study time minutes paper offline self-reported'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Log study time: ','Try “Log study time: 35 minutes for exam: Networks yesterday — paper notes”. Review it before saving.')}]:[]),
      ...(onNamedFocus?[{section:'work',label:'Focus on a saved card',hint:'Review a named 15, 25 or 45 minute local timer.',keywords:['focus timer study project exam'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda||!protectedReady,action:()=>fillComposer('Focus for 25 minutes on exam: ','Try “Focus for 25 minutes on exam: Networks”. You choose when to start.')}]:[]),
      ...(onCardDeadline?[{section:'cards',label:'Review card status',hint:'Complete or reopen one exact saved exam or project.',keywords:['finish completed project exam reopen status'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Mark project ','Try “Mark project Portfolio complete” or “Reopen exam Networks”. Nothing changes until you review.')}]:[]),
      {section:'work',label:'Study time for a card',hint:'Read one exact exam or project over a chosen date period.',keywords:['named exam project study minutes card period'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('How much did I study for ','Enter the exact card name and a period, e.g. Networks this week.')},
      {section:'records',label:'Save a reference link',hint:'Attach a resource to one saved exam or project.',keywords:['reference link url resource evidence document'],disabled:!onCaptureReference||!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Save reference for project ','Enter the exact card | reference name | HTTPS address. You’ll review it before saving.')},
      {section:'records',label:'Find saved reference links',hint:'Open a private list of resources saved with one card.',keywords:['reference links resources saved url card'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Show reference links for ','Enter the exact saved exam or project name.')},
      {section:'work',label:'Catch up on study',keywords:["missed overdue revision"],action:()=>quickSubmit('Help me catch up on study')},
      ...(onCaptureChapterUpdate?[{section:'recall',label:'Update a chapter',keywords:["confidence syllabus method completed"],disabled:!studyStatusScope.current.ready||projectsSaving||busy||!!liveStudyStatus,action:()=>fillComposer('Set chapter confidence: ','Try Needs practice, Getting there or Confident, then | Chapter name | Exam name | Subject. You can also set chapter status or method. Use clear to remove confidence or method.')}]:[]),
      ...(onVerifyCards?[{section:'learning',label:'Review roadmap targets',hint:'See every open dated project step.',keywords:['milestones roadmap target dates goals'],disabled:!projectsReady||projectsSaving||busy,action:()=>quickSubmit('Show my project milestones')},{section:'learning',label:'Open a learning path',keywords:['learning path progress course skill roadmap'],disabled:!projectsReady||projectsSaving||busy,action:()=>fillComposer('Show my learning path for ','Enter the exact saved project name.')}]:[]),
      ...(onCardDeadline?[{section:'cards',label:'Link a saved Agenda task',hint:'Connect actual work to a project or exam without creating another task.',keywords:['link task agenda reference card project exam'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Link task ','Try “Link task Prepare notes on 2026-12-23 to project Portfolio”. Review the exact saved task before linking.')}]:[]),
      ...(onCaptureLearningDate?[{section:'learning',label:'Change a roadmap target date',hint:'Review a saved personal target without moving a task.',keywords:['milestone roadmap target edit date reschedule'],disabled:!studyStatusScope.current.ready||projectsSaving||busy||!!liveStudyStatus,action:()=>fillComposer('Move roadmap target ','Try “Move roadmap target Write notes in project Portfolio to tomorrow” or “Clear target date for Write notes in project Portfolio”.')}]:[]),
      ...(onCaptureLearningStatus?[{section:'learning',label:'Record a learning step',keywords:["skill lesson practice milestone progress"],disabled:!studyStatusScope.current.ready||projectsSaving||busy||!!liveStudyStatus,action:()=>fillComposer('Mark learning step: ','Enter the exact saved learning step. Add | Project name if needed, or use Undo learning step: followed by its name.')}]:[]),
      ...(onCaptureStudyStatus?[{section:'work',label:'Record a study check',keywords:["mark done studied undo"],disabled:!studyStatusScope.current.ready||projectsSaving||busy||!!liveStudyStatus,action:()=>fillComposer('Mark study session: ','Enter the exact saved topic. Add | Exam name | yesterday if needed. To undo a check recorded today, use Undo study session: followed by the topic.')}]:[]),
      ...(onFocusEarn?[{section:'work',label:'Focus & earn',keywords:["timer XP Coins reward"],action:()=>quickSubmit('Open focus & earn')}]:[]),
      {section:'work',label:'How task rewards work',keywords:['coins XP reward checkmarks earning'],action:()=>quickSubmit('How do task rewards work?')},
      ...(onStudySlots?[{section:'work',label:'Plan quiet study time',keywords:["schedule exam preparation"],action:()=>quickSubmit('Plan quiet study time')},{section:'work',label:'Study delayed',keywords:["reschedule missed move study"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda||!protectedReady||!!taskError,action:()=>quickSubmit('Reschedule my delayed study session')}]:[]),
      ...(onCaptureSyllabus?[{section:'recall',label:'Draft exam chapters',keywords:["syllabus subjects topics"],action:()=>fillComposer('Add chapters: ')}]:[]),
      {section:'cards',label:'Show my exams',keywords:["upcoming due exams deadlines"],action:()=>quickSubmit('What exams do I have?')},
      {section:'cards',label:'Compare card priorities',hint:'See the earliest tied dates, date review and your important flags.',keywords:['prioritize exams projects priority comparison next exam deadline focus first'],disabled:!projectsReady||projectsSaving||busy||!onVerifyCards,action:()=>quickSubmit('Compare my card priorities')},
      {section:'cards',label:'Find a saved deadline',hint:'See a named exam or project date and calendar days remaining.',keywords:['countdown days until date deadline exam project'],disabled:!projectsReady||projectsSaving||busy,action:()=>fillComposer('How many days until my ','Enter the exact saved name with exam or project, for example “How many days until my Networks exam?”')},
      ...(onCardDeadline?[{section:'cards',label:'Change exam date',hint:'Review a saved exam’s new deadline.',keywords:["deadline reschedule move"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Move my ','Try “Move my Software testing exam to 2027-01-20”. I’ll open the saved exam for review.')},{section:'records',label:'Log card progress',keywords:["note milestone report progress"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Log progress for project ','Try “Log progress for project Portfolio: Finished the outline”. Review your note before saving.')},{section:'records',label:'Review a text file',hint:'Choose a local text or Word file and review one note.',keywords:["evidence proof document file word docx"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Review a text file for project ','Try “Review a text file for project Portfolio”. Choose a text or Word file yourself, then review the excerpt before saving.')},{section:'learning',label:'Plan a saved next step',keywords:["schedule next action project"],disabled:!timedDraftReady()||!projectsReady,action:()=>fillComposer('Plan my next step for project ','Try “Plan my next step for project Portfolio tomorrow for 25 minutes”. Nothing is added until you review it.')}, {section:'learning',label:'Change next step',keywords:["update project goal"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Set project ','Try “Set project Portfolio next step to Draft a case study”. Review the exact card before saving.')},{section:'cards',label:'Change project date',hint:'Review a saved project’s new deadline.',keywords:["deadline reschedule move"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Move project ','Try “Move project Portfolio update to tomorrow”. Review the date before saving.')}]:[]),
      {section:'cards',label:'Draft a project',keywords:["add project goal portfolio"],disabled:!projectsReady||busy,action:()=>fillComposer('Add project: ','Try “Add project: Portfolio update due tomorrow; next: Draft a case study”. The date and next step are optional.')},
      {section:'records',label:'Review notes for a named card',hint:'Read a particular exam or project over a saved date period.',keywords:['project exam progress notes history individual report'],disabled:!projectsReady||projectsSaving||busy,action:()=>fillComposer('Show progress notes for project ','Enter the exact card name and today, yesterday, this week or the last 7, 14 or 30 days. For an exam, change project to exam.')},
      {section:'records',label:'Today’s card notes',hint:'Read every saved note across your exams and projects.',keywords:["progress notes history"],disabled:!projectsReady||busy,action:()=>quickSubmit('Show my card notes today')},{section:'records',label:'Review card notes by period',hint:'Read private notes for a chosen period, without putting them in chat.',keywords:['weekly monthly progress report notes'],disabled:!projectsReady||projectsSaving||busy,action:()=>fillComposer('Show my card notes ','Try today, yesterday, this week or the last 7, 14 or 30 days.')},
      ...(onCaptureProgressBatch?[{section:'records',label:'Log progress across cards',keywords:["batch project exam notes"],disabled:!projectsReady||busy||offlineAgenda||!!liveProgress,action:()=>fillComposer('Log progress: ','Try “Log progress: exam Networks: Revised Chapter 2; project Portfolio: Finished outline”. Review each note before saving.')}]:[]),
      {section:'cards',label:'Draft several cards',keywords:["multiple project exam goals"],disabled:!projectsReady||busy,action:()=>fillComposer('Add cards: ','Try “Add cards: exam: Networks due tomorrow; project: Portfolio due Friday”. Separate cards with semicolons.')},
      {section:'cards',label:'Show my projects',keywords:["project goals list"],action:()=>quickSubmit('Show my projects')},
      ...(historyProjects&&onCardArchive?[{section:'cards',label:'Archived cards',keywords:["closed completed history"],disabled:!projectsReady||projectsSaving||busy||agendaLoading||offlineAgenda,action:()=>quickSubmit('Show my archived cards')}]:[]),
      {section:'recall',label:'Revisit missed recall',hint:'Choose questions missed in your last saved attempts.',keywords:['incorrect quiz flashcards questions wrong'],disabled:!projectsReady||busy,action:()=>quickSubmit('Show missed recall questions')},
      ...(onSaveStudyReminder?[{section:'work' as const,label:'Edit a study reminder',hint:'Review an exact study reminder without moving its date or duration.',keywords:['change set disable cancel study reminder'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Edit study reminder for ','Name one saved study topic. Add | Exam name | tomorrow if needed. Review before saving.')}]:[]),
      {section:'work',label:'Check a study reminder',hint:'Check a saved study clock, alert choice and current phone permissions.',keywords:['study alert reminder notification why quiet hours'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Check study reminder for ','Enter the exact study topic. Add | Exam name | tomorrow if needed. Nothing is switched on or off.')},
      ...(onNamedRecall?[{section:'recall',label:'Review chapter practice',hint:'See actual latest answers, due dates and your own confidence.',keywords:['weak topics practise missed confidence study review'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>quickSubmit('Which topics should I practise?')}]:[]),
      ...(onNamedRecall?[{section:'recall',label:'Quiz on saved chapters',hint:'Choose exact authored questions; early practice keeps review dates.',keywords:['quiz chapters topic recall saved questions'],disabled:!projectsReady||projectsSaving||busy||offlineAgenda,action:()=>fillComposer('Quiz me on ','Enter a saved chapter name or range, e.g. chapters 3–4. No questions are generated.')}]:[]),
      {section:'recall',label:'Review due recall',hint:'See saved questions that are due.',keywords:["flashcards quiz revision revise"],disabled:!projectsReady||busy,action:()=>quickSubmit('What should I revise today?')},
      {section:'recall',label:'Recall this week',keywords:["flashcards revision revise spaced repetition"],disabled:!projectsReady||busy,action:()=>quickSubmit('What should I revise this week?')},
      ...(onStudySlots?[{section:'recall',label:'Plan chapter revision',keywords:["study schedule exam preparation"],disabled:!projectsReady||projectsSaving||busy||agendaLoading||offlineAgenda||!protectedReady||!!taskError,action:()=>fillComposer('Plan revision for ','Include the saved exam, chapter, day and free hours. Example: Plan revision for Networks exam chapter Subnetting tomorrow from 14:00 to 16:00 for 25 minutes.')}]:[]),
      ...(onTaskCreationDraft?[{section:'learning',label:'Make a practice routine',keywords:["daily habit recurring course"],disabled:!timedDraftReady(),action:()=>fillComposer('Practice ','Try “Practice Kotlin 20 minutes a day” or “Study Networks for half an hour every weekday starting tomorrow”. Nothing is saved until you review.')}]:[]),
      {section:'learning',label:'Draft next learning task',keywords:["next skill lesson practice"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda||!!taskError||!batchReady,action:()=>quickSubmit('Draft my next learning task')},
      ...(onRevisionBatch?[{section:'recall',label:'Draft recall cards',hint:'Draft questions and answers for a saved card.',keywords:["flashcard quiz question answer spaced repetition"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Add recall cards to ','Try “Add recall cards to Software testing: Q: What is regression? | A: Rechecking existing behavior”. You can edit the list before saving.')}]:[]),
      {section:'cards',label:'Show project milestones',keywords:['roadmap target dates milestone deadline'],disabled:!projectsReady||busy||agendaLoading,hint:'See saved target dates without changing your projects.',action:()=>quickSubmit('Show my project milestones')},
      ...(onLearningRoadmap?[{section:'learning',label:'Draft learning roadmap',keywords:["course skill lesson milestones"],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Add learning steps to ','Try “Add learning steps to Kotlin course: Lesson: Collections; Practice: Build a list”. Nothing is saved until you review.')},{section:'learning',label:'Prepare teaching work',hint:'Draft an editable checklist for a saved project.',keywords:['teaching tuition students test question paper notes lesson preparation'],disabled:!projectsReady||busy||agendaLoading||offlineAgenda,action:()=>fillComposer('Plan student test preparation for project ','Enter the exact saved project name. For notes, try “Plan lesson notes preparation for project Grade 10 notes”. Nothing is saved until you review.')}]:[]),
    ]},
    {id:'checkins',label:'Check-ins',description:'A private pause or a look back at your day.',tools:[
      {section:'reflect',label:'Start again gently',keywords:["overwhelmed tired recover break"],action:()=>quickSubmit('Help me start again')},
      {section:'reflect',label:'Morning check-in',keywords:["daily check in plan wake"],action:()=>quickSubmit('Morning check-in')},
      {section:'reflect',label:'Evening review',keywords:["night day summary wrap up"],action:()=>quickSubmit('Evening review')},
      ...(onReadNagReceipts?[{section:'history' as const,label:'Explain recent X nudges',hint:'Review the saved in-app message, not phone delivery.',keywords:['why nag nudge message receipt reason'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>quickSubmit('Explain my recent X nudges')}]:[]),
      {section:'history',label:'Check-in history',keywords:["morning evening journal"],action:()=>quickSubmit('Daily review history')},
      ...(onProgress?[{section:'history',label:'Review saved progress',keywords:["history progress journal stats"],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>quickSubmit('Show my progress')}]:[]),
      ...(onPrayerHistory?[{section:'history',label:'Review prayer history',keywords:['prayers salah namaz marked dates'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>quickSubmit('Show my prayer history')}]:[]),
    ]},
    {id:'x',label:'X & me',description:'Take a break, chat, or review what X knows.',tools:[
      {section:'talk',label:'X’s real name',keywords:["character name"],action:()=>quickSubmit('What’s your real name?')},
      {section:'talk',label:'Just listen',keywords:["vent talk feelings"],action:()=>quickSubmit('Just listen')},
      {section:'talk',label:'Tell X a story',hint:'Start a casual story in Chat. For a private pause, choose Just listen.',keywords:['story storytelling joke anecdote'],action:()=>quickSubmit('Can I tell you a story?')},
      {section:'talk',label:'Play a game',keywords:["riddle truths fun break"],action:()=>quickSubmit('Play a game')},
      {section:'talk',label:'Tell me a joke',keywords:["funny humour"],action:()=>quickSubmit('Tell me a joke')},
      ...(onWrittenMemory?[{section:'memories',label:'Write a private memory',hint:'Keep a personal win with your own title and note.',keywords:['achievement keepsake accomplishment journal note'],action:()=>fillComposer('Keep a written memory: ','Use a title | note, or write the moment and choose a title privately.')},{section:'memories',label:'Browse written memories',hint:'Open your private written achievement shelf.',keywords:['achievement keepsake written memories search'],action:()=>quickSubmit('Show my written memories')}]:[]),
      ...(onManageMemory?[{section:'memories',label:'Review memory privacy',hint:'Review the exact saved memory before changing it.',keywords:["remember forget note consent"],disabled:!memoryReady,action:()=>fillComposer('Forget memory: ','Enter the exact saved note to remove, or use “Pause memory in chat:” to keep it but switch off chat access. No changes until you confirm.')}]:[]),
      {section:'promises',label:'What did I promise?',keywords:["commitments vows trust"],action:()=>quickSubmit('What did I promise?')},
      ...(onTrustHistory?[{section:'promises' as const,label:'Review Trust changes',hint:'Read saved changes to the game meter. Nothing is adjusted.',keywords:['trust history points change score'],disabled:offlineAgenda||agendaLoading||busy||!!taskError,action:()=>quickSubmit('Show my Trust history')}]:[]),
      {section:'promises',label:'Check promise progress',hint:'Read the recorded results for a saved promise.',keywords:["promise history kept broken"],disabled:offlineAgenda||agendaLoading||busy,action:()=>fillComposer('Show promise progress: ','Enter the exact saved promise. X will show the recorded results without evaluating or changing it.')},
      ...(aiConfig?[{section:'ai',label:'Talk with local AI',keywords:["Ollama optional model conversation"],action:()=>fillComposer('Talk with local AI: ')}, {section:'ai',label:'Ask local AI to explain',keywords:["Ollama explain learn model"],action:()=>fillComposer('Explain with local AI: ')},
        {section:'ai',label:'Practice with local AI',keywords:["quiz practice Ollama model"],action:()=>fillComposer('Quiz me with local AI: ')}]:[]),
    ],note:aiConfig?'Local AI is optional. X asks before sending only your current message to the selected local model. Saved notes and account data stay here.':'Core chat and the planner work without AI.'},
  ];

  const monthFocused=!!monthContext&&active;
  const monthScopeCurrent=!!monthContext&&monthContext.owner===ownerId&&monthContext.day===today&&monthContext.zone===timeZone;
  const monthTasks=useMemo(()=>[...tasks,...upcomingTasks],[tasks,upcomingTasks]);
  const closeMonth=()=>{setMonthContext(null);startFollowing(true);};
  useEffect(()=>{
    if(!monthFocused)return;
    composerRef.current?.blur();Keyboard.dismiss();
    if(Platform.OS==='web'){
      const frame=requestAnimationFrame(()=>document.querySelector<HTMLElement>('[aria-label="Close 30-day overview"]')?.focus());
      const handle=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();closeMonth();}};
      document.addEventListener('keydown',handle);
      return()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',handle);};
    }
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{closeMonth();return true;});
    return()=>back.remove();
  },[monthFocused]);
  const deadlineFocusOpen=!!briefContext?.request.deadlineFocus&&active;
  const closeDeadlineFocus=()=>{++briefSerial.current;setBriefContext(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());};
  useEffect(()=>{
    if(!deadlineFocusOpen)return;
    composerRef.current?.blur();Keyboard.dismiss();
    if(Platform.OS==='web'){
      const handle=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();closeDeadlineFocus();}};
      document.addEventListener('keydown',handle);return()=>document.removeEventListener('keydown',handle);
    }
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{closeDeadlineFocus();return true;});
    return()=>back.remove();
  },[deadlineFocusOpen]);
  const workloadFocused=!!weekContext?.workloadMap;
  function closeWeekPanel(){
    if(weekContext?.outstanding||weekContext?.workloadMap)++briefSerial.current;
    setWeekContext(null);
    if(workloadFocused)startFollowing(true);
  }
  useEffect(()=>{
    if(!workloadFocused||!active)return;
    composerRef.current?.blur();Keyboard.dismiss();
    if(Platform.OS==='web'){
      const frame=requestAnimationFrame(()=>document.querySelector<HTMLElement>('[aria-label="Close workload map"]')?.focus());
      const handle=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();++briefSerial.current;setWeekContext(null);startFollowing(true);}};
      document.addEventListener('keydown',handle);
      return()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',handle);};
    }
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{++briefSerial.current;setWeekContext(null);startFollowing(true);return true;});
    return()=>back.remove();
  },[workloadFocused,active]);
  const weekCopyLive=useRef({context:weekContext,rows:weekRows,ownerId,today,timeZone,active,ready:dueReadReady&&weekCalendarReady,verify:onVerifyStudyOffer});
  weekCopyLive.current={context:weekContext,rows:weekRows,ownerId,today,timeZone,active,ready:dueReadReady&&weekCalendarReady,verify:onVerifyStudyOffer};
  // Android's actual document picker temporarily backgrounds the app. On
  // return it refreshes canonical data. Wait briefly for that fresh read,
  // never export an old or different account/calendar snapshot.
  async function verifyWeekCopy(context:NonNullable<typeof weekContext>,rows:typeof weekRows){
    const expected=JSON.stringify(rows);
    const scoped=()=>{const live=weekCopyLive.current;return live.context===context&&live.active&&live.ownerId===context.owner&&live.today===context.day&&live.timeZone===context.zone&&profileDayKey(new Date(),context.zone)===context.day;};
    const exact=()=>scoped()&&weekCopyLive.current.ready&&JSON.stringify(weekCopyLive.current.rows)===expected;
    for(let attempt=0;attempt<((Platform.OS==='web')?1:40);attempt++){
      if(!scoped())return false;
      const live=weekCopyLive.current;
      if(live.ready){if(!exact()||!live.verify)return false;const ok=await live.verify().catch(()=>false);if(ok&&exact())return true;if(!scoped()||weekCopyLive.current.ready)return false;}
      if(Platform.OS==='web')return false;
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    return false;
  }
  const renderWeekPanel=()=>weekContext&&<WeeklyOverviewPanel key={(weekContext.selectedDay??'week')+(weekContext.outstanding?'-due':weekContext.workloadMap?'-workload':'')} days={weekRows} selectedDay={weekContext.selectedDay} outstanding={weekContext.outstanding} workloadMap={weekContext.workloadMap}
          zone={weekContext.zone} stale={weekStale}
          verifyCopy={onVerifyStudyOffer&&weekCalendarReady?()=>verifyWeekCopy(weekContext,weekRows):undefined}
          onClose={closeWeekPanel} onTimeline={date=>{
            if(weekStale||date&&!weekRows.some(row=>row.day===date))return;
            const open=()=>{if(!date||!onWeeklyTimeline)setWeekContext(null);if(onWeeklyTimeline)onWeeklyTimeline(date);else onAgenda();};
            if(!weekContext.outstanding&&!weekContext.workloadMap){open();return;}
            const serial=++briefSerial.current;
            void onVerifyStudyOffer?.().catch(()=>false).then(ok=>{if(serial!==briefSerial.current||briefScope!==latestBriefScope.current)return;if(ok&&dueReadCurrent(!!weekContext.workloadMap))open();else {setWeekContext(null);say('Your saved day changed. Refresh it before opening Agenda.');}});
          }} onCards={()=>{
            if(weekStale)return;
            if(!weekContext.outstanding&&!weekContext.workloadMap){setWeekContext(null);onCards();return;}
            const serial=++briefSerial.current;
            void onVerifyStudyOffer?.().catch(()=>false).then(ok=>{if(serial!==briefSerial.current||briefScope!==latestBriefScope.current)return;if(ok&&dueReadCurrent(!!weekContext.workloadMap)){setWeekContext(null);onCards();}else {setWeekContext(null);say('Your saved day changed. Refresh it before opening Cards.');}});
          }}/>;
  const renderHistoryPanel=()=>(<View style={styles.historyPanel} testID="device-chat-history">
          {!historyBrowse&&<Text accessibilityRole="header" style={styles.historyHeading}>Your chat, your choice</Text>}
          {!activeHistoryConfirm&&!historyBrowse&&<Text style={styles.historyCopy}>Keep up to 120 future messages and your unsent draft on this device only. Saved text never becomes an automatic action, memory note or AI prompt. Long messages may be shortened; recalled private notes stay out.</Text>}
          <Text accessibilityLiveRegion="polite" style={[styles.historyStatus,{backgroundColor:historyTone.surface,color:historyTone.ink,borderColor:historyTone.border}]}>{history.mode==='on'?(history.saving?'Saving on this device…':isLocalConversationCommand(input)?'History is on · Private AI draft not saved':history.draftSaved?'History is on · Saved on this device':'History is on · Current draft not saved. Edit it to save your changes.'):history.mode==='off'?'History is off':history.mode==='loading'?'Checking this device…':history.mode==='damaged'?'Saved copy needs review':'Local copy needs review'}</Text>
          {history.mode==='on'&&!activeHistoryConfirm&&!historyBrowse&&history.summary&&<View testID="chat-saved-summary" style={styles.historySummary}><Text style={styles.historySummaryText}>{history.summary.messages} saved message{history.summary.messages===1?'':'s'} · {history.summary.hasDraft?'Saved draft':'No saved draft'}</Text></View>}
          {!!history.notice&&!historyBrowse&&<Text accessibilityLiveRegion="polite" style={styles.historyCopy}>{history.notice}</Text>}
          {!!historyReviewNotice&&<Text accessibilityLiveRegion="polite" style={styles.historyReviewNotice}>{historyReviewNotice}</Text>}
          {history.mode==='off'&&<Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>void changeHistory('enable')} style={styles.primary}><Text style={styles.primaryText}>Keep future messages</Text></Pressable>}
          {history.mode==='on'&&!activeHistoryConfirm&&!historyBrowse&&<>
            <Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>{setHistoryBrowse(true);setHistoryReviewNotice('');}} style={styles.primary}><Text style={styles.primaryText}>Browse saved messages</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>startHistoryReview('clear')} style={styles.historySecondary}><Text style={styles.historySecondaryText}>Clear saved messages</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>startHistoryReview('disable')} style={styles.historySecondary}><Text style={styles.historySecondaryText}>Turn off and delete saved chat</Text></Pressable>
          </>}
          {history.mode==='on'&&historyBrowse&&!activeHistoryConfirm&&<SavedChatBrowser owner={ownerId} rows={history.savedRows} zone={timeZone} epoch={history.reviewEpoch} busy={history.saving}
            onVerifyCopy={history.verifySavedSelection} onReviewFocus={()=>utilityScroll.current?.scrollTo({y:0,animated:false})} onRemove={(ids,epoch)=>history.change('remove-selected',epoch,ids)} onBack={()=>setHistoryBrowse(false)}/>}
          {history.mode==='damaged'&&!activeHistoryConfirm&&<Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>startHistoryReview('remove-damaged')} style={styles.link}><Text style={styles.linkText}>Remove unreadable saved copy</Text></Pressable>}
          {history.mode==='stale'&&<Pressable accessibilityRole="button" disabled={history.saving} onPress={history.reload} style={styles.link}><Text style={styles.linkText}>Reload saved chat</Text></Pressable>}
          {activeHistoryConfirm&&<View testID="chat-history-removal-review" style={styles.historyReview}>
            <Text accessibilityRole="header" style={styles.historyReviewHeading}>{activeHistoryConfirm.action==='clear'?'Clear saved messages?':activeHistoryConfirm.action==='disable'?'Turn off saved chat?':'Remove unreadable copy?'}</Text>
            {activeHistoryConfirm.summary&&<Text style={styles.historyReviewCopy}>{activeHistoryConfirm.summary.messages} saved message{activeHistoryConfirm.summary.messages===1?'':'s'} · {activeHistoryConfirm.summary.hasDraft?'Saved draft':'No saved draft'}</Text>}
            <Text style={styles.historyReviewCopy}>{activeHistoryConfirm.action==='clear'?'Delete the saved messages, but keep your saved unsent draft and leave history on?':activeHistoryConfirm.action==='remove-damaged'?'This copy cannot be read. Removing it deletes the unreadable bytes.':'Delete the saved messages and draft on this device?'}</Text>
            <Text style={styles.historyCopy}>Your current conversation stays open, and saved memory notes are not affected.</Text>
            <Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>void changeHistory(activeHistoryConfirm.action)} style={styles.historyDanger}><Text style={styles.historyDangerText}>Confirm remove saved copy</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={history.saving} onPress={()=>{setHistoryConfirm(null);setHistoryReviewNotice('');}} style={styles.historySecondary}><Text style={styles.historySecondaryText}>Keep saved copy</Text></Pressable>
          </View>}
          <Pressable accessibilityRole="button" disabled={privacyHistoryView&&history.saving} onPress={privacyHistoryView?onPrivacyBack:()=>closeChatHistory(true,true)} style={history.mode==='on'&&!activeHistoryConfirm?styles.link:styles.historySecondary}><Text style={history.mode==='on'&&!activeHistoryConfirm?styles.linkText:styles.historySecondaryText}>{privacyHistoryView?'Back to privacy':'Back to chat'}</Text></Pressable>
        </View>);
  // Dedicated privacy route reuses the live owner's one history controller,
  // not a second writer or a navigation through the live conversation.
  if(privacyHistoryView)return <View style={styles.root} testID="privacy-saved-chat">
    <BlueHourHeader title="Saved chat" back={{label:'Privacy',onPress:()=>onPrivacyBack?.(),disabled:history.saving}}/>
    <ScrollView ref={utilityScroll} style={styles.privacyHistoryFeed} contentContainerStyle={styles.feedContent} keyboardShouldPersistTaps="handled">{renderHistoryPanel()}</ScrollView>
  </View>;
  if(listeningActive)return <XListeningScreen key={JSON.stringify([ownerId,today,timeZone])} initialDraft={listeningScope?.initialDraft??''} onClose={()=>{setListeningScope(null);startFollowing(true);}}/>;
  const namedNotesFocused=!!namedNotes&&active;
  const namedStudyFocused=!!namedStudy&&active;
  const datedStudyFocused=!!datedStudy&&active;
  const referenceFocused=!!referenceContext&&active;
  const targetReviewFocused=!!targetReview&&active;
  const protectedReadFocused=!!protectedRead&&active;
  const threadHidden=guideOpen||!!dailyReview||!!nowContext||!!prayerTodayContext||workloadFocused||monthFocused||namedNotesFocused||namedStudyFocused||datedStudyFocused||referenceFocused||targetReviewFocused||protectedReadFocused||deadlineFocusOpen;
  return (
    <View style={styles.root} testID="x-chat-screen">
      <View style={[styles.chatSurface,threadHidden&&styles.threadHidden]} pointerEvents={threadHidden?'none':'auto'} accessibilityElementsHidden={threadHidden} importantForAccessibility={threadHidden?'no-hide-descendants':'auto'} aria-hidden={threadHidden}>
      <BlueHourHeader title="Chat with X" back={{label:'Home',onPress:onHome}} action={{label:'Agenda',onPress:onAgenda}} />
      <View style={styles.memoryRail}>
        <View style={styles.modeRow}>
          <View style={styles.railMode}><View style={styles.modeDot}/><Text style={[styles.chatKicker,styles.modeText]}>{aiConfig ? 'Rules · Local AI optional' : 'Rules · No AI required'}</Text></View>
          <Pressable ref={modeGuideButton} accessibilityRole="button" accessibilityLabel="How X works" accessibilityHint="Read how ordinary chat and optional local AI work, without changing your draft." onPress={()=>{composerRef.current?.blur();Keyboard.dismiss();setGuideOwner(ownerId);}} style={({pressed})=>[styles.modeGuideButton,pressed&&styles.utilityPressed]}><Text style={styles.modeGuideText}>How X works ›</Text></Pressable>
        </View>
        <View style={styles.railActions}>
          <Pressable ref={quickButtonRef} accessibilityRole="button" accessibilityLabel={toolsOpen?'Close quick actions':'Quick actions'}
            accessibilityState={{expanded:toolsOpen}} aria-expanded={toolsOpen} style={({pressed})=>[styles.railButton,toolsOpen&&buttonArt.selected,pressed&&buttonArt.pressed]}
            onPress={()=>{toolsOpen?closeQuickTools(true,true):openQuickTools();}}>
            <Text style={styles.railPrimaryText}>{toolsOpen?'Close actions':'Quick actions'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="X’s memory" style={({pressed})=>[styles.railUtility,pressed&&styles.utilityPressed]} onPress={()=>onMemory()}>
            <Text style={styles.railUtilityText}>X’s memory</Text>
          </Pressable>
          <Pressable ref={historyButtonRef} accessibilityRole="button" accessibilityLabel="Chat history" accessibilityState={{expanded:historyOpen}} aria-expanded={historyOpen}
            style={({pressed})=>[styles.railUtility,historyOpen&&styles.utilitySelected,pressed&&styles.utilityPressed]}
            onPress={()=>{historyOpen?closeChatHistory(true,true):openChatHistory();}}>
            <Text style={styles.railUtilityText}>{historyOpen?'Close history':('History'+(history.mode==='stale'||history.mode==='damaged'?' !':history.mode==='on'?' ✓':''))}</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.feedStage}>
      <BlueHourSkyline style={styles.chatSkyline}/>
      <ScrollView ref={scroll} testID="chat-conversation-feed" style={[styles.feed,auxiliaryOpen&&styles.threadHidden]} contentContainerStyle={styles.feedContent}
        pointerEvents={auxiliaryOpen?'none':'auto'} accessibilityElementsHidden={auxiliaryOpen} importantForAccessibility={auxiliaryOpen?'no-hide-descendants':'auto'} aria-hidden={auxiliaryOpen}
        keyboardShouldPersistTaps="handled" scrollEventThrottle={80} onLayout={event=>{if(Platform.OS!=='web')nativeGeometry.current.view=event.nativeEvent.layout.height;}}
        onScrollBeginDrag={()=>{if(!auxiliaryLive.current){++reviewReturnGesture.current;++latestScrollAttempt.current;webJump.current=null;autoFollow.current=null;pendingScrollRestore.current=null;stickToLatest.current=false;}}}
        onScroll={event=>{const {contentOffset,contentSize,layoutMeasurement}=event.nativeEvent;
          if(Platform.OS!=='web')nativeGeometry.current={y:contentOffset.y,height:contentSize.height,view:layoutMeasurement.height};
          if(auxiliaryLive.current){pinHiddenFeed();return;}
          if(pendingScrollRestore.current)return;
          const node=webFeed();
          if(node){reconcileWebScroll(node);return;}
          const remaining=contentSize.height-layoutMeasurement.height-contentOffset.y;
          if(validFollow(autoFollow.current)){scrollY.current=contentOffset.y;if(remaining<10)setAtLatest(true);return;}
          if(stickToLatest.current&&remaining>=10&&Math.abs(contentOffset.y-Math.min(scrollY.current,Math.max(0,contentSize.height-layoutMeasurement.height)))<=2)return;
          scrollY.current=contentOffset.y;
          const reached=remaining<10;stickToLatest.current=reached;setAtLatest(previous=>previous===reached?previous:reached);}}
        onContentSizeChange={(_width,height)=>{
          if(Platform.OS!=='web')nativeGeometry.current.height=height;
          if(auxiliaryLive.current){pinHiddenFeed();return;}
          if(pendingScrollRestore.current||!stickToLatest.current)return;
          const pulse=autoFollow.current;if(validFollow(pulse)){pulseFollow(pulse,true);return;}
          const node=webFeed();if(node&&departed(node,scrollY.current)){stopFollowing(node);return;}
          beginAutoFollow();
        }}>
        <View testID="chat-thread-content" style={styles.threadContent} accessibilityElementsHidden={auxiliaryOpen} importantForAccessibility={auxiliaryOpen?'no-hide-descendants':'auto'} aria-hidden={auxiliaryOpen}>
        {history.past.length>0&&<View style={styles.savedDivider}><Text style={styles.chatKicker}>Earlier saved messages · read-only</Text>
          {historyCount<history.past.length&&<Pressable accessibilityRole="button" style={styles.link} onPress={()=>{stickToLatest.current=false;setHistoryCount(n=>n+20);}}><Text style={styles.linkText}>Show older messages</Text></Pressable>}
        </View>}
        {priorHistory.map(message=><View key={message.id} testID={'chat-message-'+message.from} style={[styles.message,message.from==='you'?styles.you:styles.x]}>
          <View style={styles.messageByRow}>{message.from==='x'&&<XPortrait size={22} testID="chat-reply-portrait"/>}<Text style={[styles.by,message.from==='x'&&styles.xText]}>{message.from==='you'?'You':'X'} · {new Date(message.at).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone})}</Text></View>
          <Text selectable style={[styles.copy,message.from==='x'&&styles.xText]}>{message.text}</Text>
        </View>)}
        {history.past.length>0&&messages.length>0&&<Text style={styles.chatKicker}>This conversation</Text>}
        {!hasConversation&&!liveTaskFile&&<View style={styles.welcome} testID="chat-empty-welcome">
          <XPortrait size={54} testID="chat-x-portrait"/>
          <View style={styles.welcomeCopy}>
            <Text style={styles.welcomeTitle}>Hey. What’s on your plate?</Text>
            <Text style={styles.intro}>Talk or ask me to plan. You approve changes first.</Text>
          </View>
        </View>}
        {!hasConversation&&!liveTaskFile&&!mixed&&!liveProgress&&!batchRows&&!dailyReview&&!statusReview&&!syllabus.review&&<View style={styles.starters}>
          <Text style={styles.starterTitle}>A few ways to start</Text>
          <View style={styles.starterList}>
          <Pressable accessibilityRole="button" accessibilityLabel="I have 25 minutes free" accessibilityHint="Plan something small, or rest." style={({pressed})=>[styles.starter,styles.starterCare,pressed&&styles.starterPressed]} onPress={()=>quickSubmit('I have 25 minutes free')}>
            <View style={styles.starterEmblem}><HomeQuestGlyph id="rest"/></View><View style={styles.starterCopy}><Text style={styles.starterLabel}>I have 25 minutes free</Text><Text style={styles.starterHint}>Plan something small, or rest.</Text></View>
            <View accessible={false} importantForAccessibility="no" aria-hidden style={styles.rowChevron}/>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="What’s left today?" accessibilityHint="See your actual Agenda." style={({pressed})=>[styles.starter,styles.starterPlan,pressed&&styles.starterPressed]} onPress={()=>quickSubmit('What’s left today?')}>
            <View style={styles.starterEmblem}><HomeQuestGlyph id="agenda"/></View><View style={styles.starterCopy}><Text style={styles.starterLabel}>What’s left today?</Text><Text style={styles.starterHint}>See your actual Agenda.</Text></View>
            <View accessible={false} importantForAccessibility="no" aria-hidden style={styles.rowChevron}/>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Play a game" accessibilityHint="A little break with X." style={({pressed})=>[styles.starter,styles.starterPlay,pressed&&styles.starterPressed]} onPress={()=>quickSubmit('Play a game')}>
            <View style={styles.starterEmblem}><HomeQuestGlyph id="chat"/></View><View style={styles.starterCopy}><Text style={styles.starterLabel}>Play a game</Text><Text style={styles.starterHint}>A little break with X.</Text></View>
            <View accessible={false} importantForAccessibility="no" aria-hidden style={styles.rowChevron}/>
          </Pressable>
          </View>
        </View>}
        {messages.map((message, index) => (
          <View key={index} testID={'chat-message-'+message.from} style={[styles.message, message.from === 'you' ? styles.you : styles.x]}>
            <View style={styles.messageByRow}>{message.from==='x'&&<XPortrait size={22} testID="chat-reply-portrait"/>}<Text style={[styles.by, message.from === 'x' && styles.xText]}>{message.from === 'you' ? 'You' : 'X'}</Text></View>
            <Text selectable style={[styles.copy, message.from === 'x' && styles.xText]}>{message.recall?.some(saved=>!currentRecall(saved))
                ? 'This reply used a note that is no longer available to chat.' : message.text}</Text>
            {message.learningDay&&message.learningDay.owner===ownerId&&message.learningDay.day===today&&message.learningDay.zone===timeZone&&
              profileDayKey(now,timeZone)===today&&(weeklyOverviewContainsDate(today,message.learningDay.targetDay)&&onWeeklyTimeline||laterAgendaOffset(today,message.learningDay.targetDay)!==null&&onLaterAgenda)&&
              <Pressable accessibilityRole="button" style={styles.link} onPress={()=>{const d=message.learningDay!;if(d.owner!==ownerId||d.day!==today||d.zone!==timeZone||profileDayKey(new Date(),timeZone)!==today)return;if(weeklyOverviewContainsDate(today,d.targetDay))onWeeklyTimeline?.(d.targetDay);else onLaterAgenda?.(d.targetDay,true);}}><Text style={styles.linkText}>Open {formatProjectDate(message.learningDay.targetDay)}</Text></Pressable>}
            {message.topicRecall&&message.recall?.length&&message.recall.every(currentRecall)?<View testID="x-topic-memory-results" style={styles.topicMemoryResults}>
              {message.recall.map((note,i)=><View key={note.id} style={styles.topicMemoryRow}>
                <Text style={styles.topicMemoryKicker}>{note.scope==='study'?'Study':note.scope==='routine'?'Routine':note.scope==='rest'?'Rest':'Personal'} · {note.kind==='temporary'?'Temporary':note.kind==='commitment'?'Commitment':'Preference'}</Text>
                <Text selectable style={styles.topicMemoryText}>{note.text}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={'Review memory note '+(i+1)} onPress={()=>void reviewRecalledNote(note)} style={styles.topicMemoryLink}><Text style={styles.topicMemoryLinkText}>Review saved note →</Text></Pressable>
              </View>)}
            </View>:null}
          </View>
        ))}
        {breakMenu&&<View style={styles.aiPanel} testID="x-break-menu">
          <Text accessibilityRole="header" style={styles.draftInfo}>A little break</Text>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>submit('Play riddles')}><Text style={styles.linkText}>Play riddles</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>submit('Two truths and a lie')}><Text style={styles.linkText}>Two truths and a lie</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>submit('Tell me a joke')}><Text style={styles.linkText}>Tell me a joke</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>setBreakMenu(false)}><Text style={styles.linkText}>Not now</Text></Pressable>
        </View>}
        {breakGame&&breakRound(breakGame)&&(()=>{const r=breakRound(breakGame)!;return <View style={styles.aiPanel} testID="x-break-game">
          <Text accessibilityRole="header" style={styles.draftInfo}>{breakGame.kind==='riddles'?'Riddle':'Two truths and a lie'} · Round {breakGame.index+1}</Text>
          <Text style={styles.draftInfo}>{r.prompt}</Text>
          {r.choices.map((choice,index)=><Pressable key={r.id+index} accessibilityRole="button" accessibilityLabel={'Option '+(index+1)+': '+choice}
            disabled={breakGame.choice!==null} accessibilityState={{disabled:breakGame.choice!==null}}
            style={[styles.link,breakGame.choice===index&&styles.primary]} onPress={()=>answerBreak(r.id,index)}><Text style={styles.linkText}>{index+1}. {choice}</Text></Pressable>)}
          {breakGame.choice!==null&&<Text accessibilityLiveRegion="polite" style={styles.draftInfo}>{breakGame.choice===r.answer?'Correct!':'The answer was '+r.choices[r.answer]+'.'}</Text>}
          <Pressable accessibilityRole="button" style={styles.primary} onPress={()=>continueBreak(r.id)}><Text style={styles.primaryText}>{hasNextBreakRound(breakGame)?breakGame.choice===null?'Skip round':'Next round':'Finish game'}</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.link} onPress={closeBreak}><Text style={styles.linkText}>Stop game</Text></Pressable>
        </View>})()}
        {(aiOffer || aiPending) && <View style={styles.aiPanel} accessibilityLiveRegion="polite">
          <Text style={styles.draftInfo}>{aiPending?'Waiting for local AI…':'Send only your last message to '+(aiConfig?.model??'the selected model')+' at '+(aiConfig?.origin??'the local server')+'? Saved memory and account data stay here.'}</Text>
          {!aiPending&&aiOffer&&localConversationRequest(aiOffer)&&<View testID="local-ai-conversation-consent" style={styles.localConversationMessage}>
            <Text style={styles.localConversationKicker}>EXACT MESSAGE TO SEND</Text>
            <Text selectable style={styles.localConversationCopy}>{aiOffer}</Text>
            <Text style={styles.draftInfo}>For casual conversation only. This exchange stays out of LifeQuest’s saved chat and memory. A trusted server may keep its own logs.</Text>
          </View>}
          <View style={styles.examples}>
            {!aiPending && <Pressable accessibilityRole="button" onPress={()=>void useAI()} style={styles.primary}>
              <Text style={styles.primaryText}>Ask local AI</Text>
            </Pressable>}
            <Pressable accessibilityRole="button" onPress={cancelAI} style={styles.link}>
              <Text style={styles.linkText}>{aiPending?'Cancel AI request':'Stay rule-based'}</Text>
            </Pressable>
          </View>
        </View>}
        {!!localConversation&&<View style={styles.aiPanel} testID="local-ai-conversation">
          <Text style={styles.localConversationKicker}>OPTIONAL MODEL · NOT X’S MEMORY</Text>
          <Text accessibilityRole="header" style={styles.localConversationTitle}>Local AI reply · unverified</Text>
          <View style={styles.localConversationMessage}><Text style={styles.localConversationKicker}>YOUR MESSAGE</Text><Text selectable style={styles.localConversationCopy}>{localConversation.message}</Text></View>
          <View style={styles.localConversationReply}><Text selectable accessibilityLiveRegion="polite" style={styles.localConversationReplyText}>{localConversation.reply}</Text></View>
          <Text style={styles.draftInfo}>Your words and reply are not kept in saved chat or memory. No plan or score changed. Another message starts without this exchange.</Text>
          <Pressable accessibilityRole="button" onPress={()=>fillComposer('Talk with local AI: ')} style={styles.primary}><Text style={styles.primaryText}>Ask another message</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={()=>setLocalConversation(null)} style={styles.link}><Text style={styles.linkText}>Close local AI reply</Text></Pressable>
        </View>}
        {!!localQuiz&&<View style={styles.aiPanel} testID="local-ai-practice-question">
          <Text accessibilityRole="header" style={styles.draftInfo}>Local AI practice · unverified</Text>
          <Text style={styles.draftInfo}>{localQuiz.question}</Text>
          {localQuiz.choices.map((choice,index)=><Pressable key={index} accessibilityRole="radio" accessibilityLabel={'Option '+(index+1)+': '+choice}
            aria-checked={quizChoice===index} accessibilityState={{checked:quizChoice===index,disabled:quizChecked}} disabled={quizChecked} style={quizChoice===index?styles.primary:styles.link} onPress={()=>setQuizChoice(index)}>
            <Text style={quizChoice===index?styles.primaryText:styles.linkText}>{quizChoice===index?'✓ ':''}{choice}</Text></Pressable>)}
          {!quizChecked?<Pressable accessibilityRole="button" disabled={quizChoice===null} accessibilityState={{disabled:quizChoice===null}} style={[styles.primary,quizChoice===null&&{opacity:.5}]} onPress={()=>setQuizChecked(true)}><Text style={styles.primaryText}>Check local AI answer</Text></Pressable>:
            <View><Text accessibilityLiveRegion="polite" style={styles.draftInfo}>{quizChoice===localQuiz.correctChoice?'Matched the model’s answer.':'The model expected a different answer.'}</Text>
              <Text style={styles.draftInfo}>Model answer: {localQuiz.choices[localQuiz.correctChoice]}</Text><Text style={styles.draftInfo}>{localQuiz.explanation}</Text><Text style={styles.draftInfo}>Check against your course notes. Not saved to your study history.</Text></View>}
          <Pressable accessibilityRole="button" onPress={()=>{setLocalQuiz(null);setQuizChoice(null);setQuizChecked(false);}} style={styles.link}><Text style={styles.linkText}>Close practice question</Text></Pressable>
        </View>}
        {(routineReview||routineOpening)&&<View style={styles.draft} testID="chat-routine-review">
          <Text accessibilityRole="header" style={styles.draftInfo}>{routineOpening?'Checking saved routine…':routineReview?.request.stop?'Choose the routine to review stopping':'Choose the routine to review'}</Text>
          {routineReview?.sources.map((source,i)=><Pressable key={source.id} accessibilityRole="radio" accessibilityState={{checked:routineReview.selected===source.id,disabled:routineOpening}} aria-checked={routineReview.selected===source.id} disabled={routineOpening} style={routineReview.selected===source.id?styles.primary:styles.link} onPress={()=>setRoutineReview(previous=>previous?{...previous,selected:source.id}:null)}>
            <Text style={routineReview.selected===source.id?styles.primaryText:styles.linkText}>{i+1}. {source.title} · {routineDaysLabel(source.days)} · {source.clock?.slice(0,5)??'No fixed time'} · {source.duration===null?'No length':source.duration+' min'}{source.start?' · Starts '+formatProjectDate(source.start):''}{routineReview.request.stop?' · Effort '+source.effort+'/5'+(source.important?' · Important':''):''}</Text>
          </Pressable>)}
          {routineReview&&<Pressable accessibilityRole="button" disabled={!routineReview.selected||routineOpening} accessibilityState={{disabled:!routineReview.selected||routineOpening}} onPress={()=>{const source=routineReview.sources.find(item=>item.id===routineReview.selected);if(source)void openRoutine(routineReview.request,routineReview.sources,source);}} style={[styles.primary,(!routineReview.selected||routineOpening)&&{opacity:.5}]}><Text style={styles.primaryText}>Review selected routine</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={()=>{closeRoutineReview();say('Closed the routine review. Nothing changed.');}} style={styles.link}><Text style={styles.linkText}>Cancel routine review</Text></Pressable>
        </View>}
        {!!moveChoices.length && <View style={styles.examples}>{moveChoices.map(move=>(
          <Pressable key={move.source.id} accessibilityRole="button" style={({pressed})=>[styles.link,pressed&&buttonArt.pressed]} onPress={()=>openMove(move)}>
            <Text style={styles.linkText}>{move.source.title} · {formatProjectDate(move.source.day)} · {move.source.clock?.slice(0,5) || 'No time set'}{move.archive||move.proposedDetails?(' · '+(move.source.minutes===null?'No length':move.source.minutes+' min')+' · Effort '+move.source.effort+(move.source.important?' · Important':'')):''}</Text>
          </Pressable>
        ))}<Pressable accessibilityRole="button" style={styles.link} onPress={()=>{++moveSerial.current;setMoveChoices([]);say('Okay. Nothing moved.')}}><Text style={styles.linkText}>Cancel task search</Text></Pressable></View>}
        {checkInAdvice&&checkInAdvice.owner===ownerId&&checkInAdvice.day===today&&checkInAdvice.zone===timeZone&&(()=>{
          const {target,startsAt,endsAt}=checkInAdvice.advice,format=(at:number)=>new Date(at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZone});
          const label=target.kind==='task'?'Open saved task':target.kind==='study'?'Open saved study block':'Open saved learning step';
          return <View testID="chat-checkin-advice" style={styles.freeStudyOffer}>
            <Text style={styles.freeStudyKicker}>{checkInAdvice.advice.mode==='direct-gap'?'ONE TASK THAT FITS':'AFTER YOUR ESTIMATED REST'}</Text>
            <Text accessibilityRole="header" style={styles.freeStudyTitle}>{target.kind==='task'?'One possible task':target.kind==='study'?target.exam:target.project}</Text>
            <Text style={styles.freeStudyCopy}>{target.kind==='task'?target.title+' · '+target.minutes:target.kind==='study'?(target.session.topic||target.exam)+' · '+target.session.minutes:target.step.title+' · '+target.step.minutes} min</Text>
            <Text style={styles.freeStudyCopy}>{checkInAdvice.advice.mode==='direct-gap'?'Within your chosen gap (until '+format(endsAt)+').':format(startsAt)+' – '+format(endsAt)+' · estimated only.'} Open the saved entry to review it; nothing starts or gets added.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={checkInAdviceOpening||busy} accessibilityState={{disabled:checkInAdviceOpening||busy}} style={styles.primary} onPress={()=>void openCheckInAdvice(checkInAdvice)}><Text style={styles.primaryText}>{checkInAdviceOpening?'Checking saved plan…':label}</Text></Pressable>
            <Pressable accessibilityRole="button" style={[styles.freeChoiceButton,styles.freeChoiceLeave]} disabled={checkInAdviceOpening} onPress={()=>{keepCheckInAdvice(null);setRestOfferUntil(null);setRestOfferEnds(null);say('Okay. Leave that time for yourself. Nothing changed.');}}><Text style={styles.freeChoiceLeaveLabel}>Keep time free</Text></Pressable>
          </View>;
        })()}
        {studyOffer?.kind==='study'&&offerIsCurrent(studyOffer)&&<View testID="chat-free-study-offer" style={styles.freeStudyOffer}>
          <Text style={styles.freeStudyKicker}>{studyOffer.choice.nearDeadline?'EXAM COMING UP':'ONE STUDY BLOCK'}</Text>
          <Text accessibilityRole="header" style={styles.freeStudyTitle}>{studyOffer.choice.exam}</Text>
          <Text style={styles.freeStudyCopy}>{studyOffer.choice.session.topic||studyOffer.choice.exam} · {studyOffer.choice.session.minutes} min</Text>
          <Text style={styles.freeStudyCopy}>Saved for today · No scheduled time. You choose when to start.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Review study focus" disabled={studyOfferOpening} accessibilityState={{disabled:studyOfferOpening}} style={styles.primary} onPress={()=>void openOfferedStudy(studyOffer)}><Text style={styles.primaryText}>{studyOfferOpening?'Checking saved plan…':'Review study focus'}</Text></Pressable>
          <Pressable accessibilityRole="button" style={[styles.freeChoiceButton,styles.freeChoiceLeave]} onPress={()=>{keepStudyOffer(null);setRestOfferUntil(null);setRestOfferEnds(null);say('Okay. Leave that time for yourself.');}}><Text style={styles.freeChoiceLeaveLabel}>Not now</Text></Pressable>
        </View>}
        {studyOffer?.kind==='learning'&&offerIsCurrent(studyOffer)&&<View testID="chat-free-learning-offer" style={styles.freeStudyOffer}>
          <Text style={styles.freeStudyKicker}>READY LEARNING STEP</Text>
          <Text accessibilityRole="header" style={styles.freeStudyTitle}>{studyOffer.choice.project}</Text>
          <Text style={styles.freeStudyCopy}>{studyOffer.choice.step.title} · {studyOffer.choice.step.minutes} min</Text>
          <Text style={styles.freeStudyCopy}>From your saved path. No scheduled time, automatic checkmark or reward.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open saved learning step" disabled={studyOfferOpening} accessibilityState={{disabled:studyOfferOpening}} style={styles.primary} onPress={()=>void openOfferedStudy(studyOffer)}><Text style={styles.primaryText}>{studyOfferOpening?'Checking saved plan…':'Open saved learning step'}</Text></Pressable>
          <Pressable accessibilityRole="button" style={[styles.freeChoiceButton,styles.freeChoiceLeave]} onPress={()=>{keepStudyOffer(null);setRestOfferUntil(null);setRestOfferEnds(null);say('Okay. Leave that time for yourself.');}}><Text style={styles.freeChoiceLeaveLabel}>Not now</Text></Pressable>
        </View>}
        {restOfferUntil!==null && !!restPreference && <View style={styles.examples}>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>suggestWork(restOfferUntil,true)}><Text style={styles.linkText}>Skip rest this time</Text></Pressable>
          {restOfferEnds!==null&&restAllowedNow()&&makeRestFollowUp(ownerId,today,timeZone,Date.now(),restOfferUntil,restOfferEnds)&&<Pressable accessibilityRole="button" style={styles.link} onPress={requestRestFollow}><Text style={styles.linkText}>Check in after my rest</Text></Pressable>}
        </View>}
        {!!restFollowUp&&<View testID="rest-followup-waiting" style={styles.aiPanel}>
          <Text style={styles.draftInfo}>{remainingReservedRest(restFollowUp.restEndsAt,Date.now())?`Rest check-in in about ${remainingReservedRest(restFollowUp.restEndsAt,Date.now())} min.`:'Waiting for a quiet moment.'}</Text>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>{cancelRestFollow();say('No more check-in for this break.')}}><Text style={styles.linkText}>Cancel rest check-in</Text></Pressable>
        </View>}
        {!!restFollowUpReady&&<View testID="rest-followup-ready" style={styles.aiPanel}>
          <Text style={styles.draftInfo}>Still have time? You decide what to do next.</Text>
          <Pressable accessibilityRole="button" style={styles.primary} onPress={()=>void refreshRestSuggestion(restFollowUpReady)}>
            <Text style={styles.primaryText}>Suggest a task after rest</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>{setRestFollowUpReady(null);say('Okay. Keep the rest of the time for yourself.')}}><Text style={styles.linkText}>Keep resting</Text></Pressable>
        </View>}
        {historyChoice?.kind==='return'&&currentHistoryChoice(historyChoice)&&<View testID="chat-return-choice" style={styles.freeChoicePanel}>
          <Text accessibilityRole="header" style={styles.freeChoiceHeading}>A small fresh start</Text>
          <Text style={styles.freeChoiceHint}>Your saved progress stays. Choose one next step, or leave it for later.</Text>
          {(['Review today','Review the last 3 days','Review one missed study session'] as const).map(label=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
            disabled={offlineAgenda||agendaLoading||busy||!!taskError} accessibilityState={{disabled:offlineAgenda||agendaLoading||busy||!!taskError}}
            style={({pressed})=>[styles.freeChoiceButton,label==='Review today'?styles.freeChoiceRest:styles.freeChoiceWork,(offlineAgenda||agendaLoading||busy||!!taskError)&&{opacity:.5},pressed&&buttonArt.pressed]}
            onPress={()=>{if(historyChoiceRef.current===historyChoice&&currentHistoryChoice(historyChoice))quickSubmit(label);}}><Text style={label==='Review today'?styles.freeChoiceRestLabel:styles.freeChoiceWorkLabel}>{label}</Text></Pressable>)}
          <Pressable accessibilityRole="button" style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceLeave,pressed&&buttonArt.pressed]} onPress={()=>{if(historyChoiceRef.current===historyChoice){keepHistoryChoice(null);say('Alright. You can take your time. Nothing changed.');}}}><Text style={styles.freeChoiceLeaveLabel}>Not now</Text></Pressable>
        </View>}
        {historyChoice&&historyChoice.kind!=='return'&&currentHistoryChoice(historyChoice)&&<View testID="chat-history-choice" style={styles.freeChoicePanel}>
          <Text accessibilityRole="header" style={styles.freeChoiceHeading}>{historyChoice.kind==='period'?'Choose a period':'Choose a past date'}</Text>
          <Text style={styles.freeChoiceHint}>{historyChoice.kind==='period'?'Includes today · Saved records only.':'You can also type a full date or days ago.'}</Text>
          <View style={[styles.freeChoiceRow,historyChoice.kind==='period'&&styles.historyPeriodGrid]}>
            {(historyChoice.kind==='period'?['This week',...progressWindows.map(n=>n+' days')]:['Yesterday','2 days ago']).map(label=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
              disabled={offlineAgenda||agendaLoading||busy||!!taskError} accessibilityState={{disabled:offlineAgenda||agendaLoading||busy||!!taskError}}
              style={({pressed})=>[styles.freeChoiceButton,styles.historyChoiceButton,historyChoice.kind==='period'&&styles.historyPeriodButton,(offlineAgenda||agendaLoading||busy||!!taskError)&&{opacity:.5},pressed&&buttonArt.pressed]}
              onPress={()=>{if(historyChoiceRef.current===historyChoice&&currentHistoryChoice(historyChoice))quickSubmit(label);}}><Text style={[styles.linkText,styles.historyChoiceLabel]}>{label}</Text></Pressable>)}
          </View>
          <Pressable accessibilityRole="button" style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceLeave,pressed&&buttonArt.pressed]} onPress={()=>{if(historyChoiceRef.current===historyChoice){keepHistoryChoice(null);say('Okay. We can leave the history for later.');}}}><Text style={styles.freeChoiceLeaveLabel}>Not now</Text></Pressable>
        </View>}
        {followupChecking&&!taskSpotlight&&<Text accessibilityLiveRegion="polite" style={styles.freeChoiceHint}>Checking your saved tasks…</Text>}
        {taskSpotlight&&verifySpotlightScope(taskSpotlight)&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><TaskSpotlightPanel seed={taskSpotlight} rows={spotlightMatches} allRows={tasks} checking={followupChecking}
          onClose={()=>{if(spotlightRef.current===taskSpotlight){clearListContext();say('Okay. Your saved Agenda is unchanged.');}}}
          onOpen={()=>{
            if(spotlightRef.current!==taskSpotlight||!verifySpotlightScope(taskSpotlight)||!spotlightReady())return;
            if(learningDraftLive.current.input.trim()){say('You still have an unsent message. Send it or clear it before opening Agenda.');return;}
            const current=taskSpotlightRows(learningDraftLive.current.tasks,today,taskSpotlight.kind,new Date());
            if(verifiedFollowup){
              if(followupInvalid||!followupSourceCurrent(verifiedFollowup)||followupController.current)return;
              const controller=new AbortController();followupController.current=controller;setFollowupChecking(true);
              const stillCurrent=()=>followupController.current===controller&&!controller.signal.aborted&&spotlightRef.current===taskSpotlight&&followupSourceCurrent(verifiedFollowup)&&!learningDraftLive.current.input.trim();
              void verifyTodayListReference(verifiedFollowup,stillCurrent,controller.signal).then(ok=>{
                if(followupController.current!==controller||controller.signal.aborted)return;
                const valid=stillCurrent();followupController.current=null;setFollowupChecking(false);
                if(ok&&valid&&onTaskSpotlight?.(taskSpotlight)){keepTaskSpotlight(null);return;}
                setFollowupInvalid(true);say('Your saved task list may have changed. Refresh Agenda and ask again. Nothing changed.');
              });return;
            }
            if(current&&onTaskSpotlight?.(taskSpotlight))keepTaskSpotlight(null);
            else say('I can’t open that view right now. Try again when Agenda is ready.');
          }}/></View>}
        {clockChoice&&currentClockChoice(clockChoice)&&<View testID="chat-task-clock-choice" style={styles.freeChoicePanel}>
          <Text accessibilityRole="header" style={styles.freeChoiceHeading}>Which time did you mean?</Text>
          <Text style={styles.freeChoiceHint}>{clockChoice.am.title} · {formatProjectDate(clockChoice.am.targetDay)}{clockChoice.am.durationMinutes!==null?' · '+clockChoice.am.durationMinutes+' min':''}</Text>
          {clockChoice.am.kind==='routine'&&<Text style={styles.freeChoiceHint}>Repeats: {routineDaysLabel(clockChoice.am.routineDays??[])}</Text>}
          <View style={styles.freeChoiceRow}>
            {[clockChoice.amLabel,clockChoice.pmLabel].map(label=><Pressable key={label} accessibilityRole="button" accessibilityLabel={'Use '+label}
              style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceWork,pressed&&buttonArt.pressed]}
              onPress={()=>{if(clockChoiceRef.current===clockChoice&&currentClockChoice(clockChoice))quickSubmit(label);}}>
              <Text style={styles.freeChoiceWorkLabel}>{label}</Text></Pressable>)}
          </View>
          <Text style={styles.freeChoiceHint}>Pick or type AM or PM. You will still review the task before saving it.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel clock choice" style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceLeave,pressed&&buttonArt.pressed]} onPress={()=>{if(clockChoiceRef.current===clockChoice){keepClockChoice(null);say('Okay. I haven’t added the task.');}}}><Text style={styles.freeChoiceLeaveLabel}>Not now</Text></Pressable>
        </View>}
        {freeUntil !== null && <View testID="chat-free-time-choice" style={styles.freeChoicePanel}>
          <Text accessibilityRole="header" style={styles.freeChoiceHeading}>Your free time</Text>
          <Text style={styles.freeChoiceHint}>A task or study suggestion won’t change your plan.</Text>
          <View style={styles.freeChoiceRow}>
            <Pressable accessibilityRole="button" style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceRest,pressed&&buttonArt.pressed]} onPress={() => resolveWindow('rest')}>
              <Text style={styles.freeChoiceRestLabel}>Rest</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceWork,pressed&&buttonArt.pressed]} onPress={() => resolveWindow('work')}>
              <Text style={styles.freeChoiceWorkLabel}>Suggest a task</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" style={({pressed})=>[styles.freeChoiceButton,styles.freeChoiceLeave,pressed&&buttonArt.pressed]} onPress={() => resolveWindow('leave')}>
            <Text style={styles.freeChoiceLeaveLabel}>Leave it open</Text>
          </Pressable>
        </View>}
        {checkIn && <View key={checkIn.instance} testID="chat-check-in-anchor" ref={!batchRows&&!liveTaskFile&&!liveProgress&&!liveStudyStatus&&!mixed&&!syllabus.review&&!workload?taskReviewAnchor:undefined} collapsable={false}
          onLayout={!batchRows&&!liveTaskFile&&!liveProgress&&!liveStudyStatus&&!mixed&&!syllabus.review&&!workload?event=>{
            taskReviewY.current=event.nativeEvent.layout.y;
            if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
          }:undefined}><DayCheckIn stage={checkIn.stage} checkedInAt={checkIn.at} restPreference={restPreference} values={checkIn.values} previewNonce={checkIn.previewNonce}
          protectedChanged={checkIn.released}
          departureReview={checkIn.stage==='leaving'&&onEarlyDeparture?<EarlyDepartureReview key={checkIn.instance} owner={ownerId} day={today} zone={timeZone} at={checkIn.at} place={checkIn.place} rows={protectedTimes} ready={protectedReady&&!busy&&!agendaLoading&&!taskError} active={active} onSave={onEarlyDeparture} onSaved={title=>{setCheckIn(current=>current?.instance===checkIn.instance?{...current,released:true}:current);say('Saved your early finish for “'+title+'” for this date only. Future days stay the same. Let’s leave time for getting home and resting.');}}/>:undefined}
          onValues={patch=>setCheckIn(current=>current?{...current,values:{...current.values,...patch}}:null)}
          tasks={tasks} cards={projects} timeZone={timeZone} ready={projectsReady && !projectsSaving && protectedReady && !offlineAgenda && !agendaLoading && !busy && !taskError}
          studyBlocks={protectedBlocks} excluded={recentCheckInSuggestions.day === today ? recentCheckInSuggestions.ids : noRecentSuggestions}
          onLeaving={() => submit(checkIn.place?'Leaving '+checkIn.place+' now':'Leaving now')}
          onClose={() => {setCheckIn(null); say(checkIn.released?'Closed your check-in. Your confirmed early finish stays saved.':'Kept your plan as it is.');}}
          onResult={(text, id, advice) => {
            if (id) setRecentCheckInSuggestions(previous => previous.day > today ? previous : {
              day: today,
              ids: new Set(previous.day === today ? [...previous.ids, id] : [id]),
            });
            setCheckIn(null); say(text);
            if(advice&&onOpenCheckInAdvice&&profileDayKey(new Date(),timeZone)===today)keepCheckInAdvice({owner:ownerId,day:today,zone:timeZone,advice});
          }} /></View>}
        {catchUpOpen && <StudyCatchUpReview owner={ownerId} today={today} zone={timeZone} cards={projects} single={catchUpOpen==='single'}
          onClose={() => {setCatchUpOpen(false);say('Kept your original study plan.');}}
          onSave={async (availability,moves,horizon) => {
            if(catchUpOpen==='single'&&moves.length!==1)return 'changed';
            const result=await onSaveCatchUp(availability,moves,horizon);
            if(result==='saved'){setCatchUpOpen(false);say(moves.length===1?'Moved one study session. Your other plans stayed put.':'Moved '+moves.length+' study sessions. Your other plans stayed put.');}
            return result;
          }} />}
        {liveProgress&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatProgressBatchReview review={liveProgress} stale={progressStale} saving={saving||projectsSaving} error={progressReviewError} onChange={changeProgressReview}
          onSave={()=>void saveProgressReview()} onClose={()=>{if(!sendLock.current){setProgressReview(null);setProgressReviewError('');say('Discarded these draft notes. Your saved cards are unchanged.');}}}/></View>}
        {mixed&&<View ref={!batchRows?taskReviewAnchor:undefined} collapsable={false} onLayout={!batchRows?event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }:undefined}><MixedPlanHub tasks={mixed.tasks} cards={mixed.cards} taskResult={mixed.taskResult} cardResult={mixed.cardResult}
          active={mixed.active} stale={mixedStale} busy={saving||busy||!batchReady} missing={mixed.active==='tasks'?!batchRows:!workload}
          onOpen={openMixedGroup} onClose={closeMixedPlan} onMissing={()=>{if(mixed.active)finishMixedGroup(mixed.active,{kind:'unconfirmed'});}}/></View>}
        {workload && <View testID="chat-workload-review-anchor" ref={!mixed?taskReviewAnchor:undefined} collapsable={false} onLayout={!mixed?event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }:undefined}><WorkloadReview rows={workload} saving={saving} ready={projectsReady} error={workloadError || (!projectsReady?'Opening your cards…':'')}
          onChange={(id,update)=>{setWorkloadError('');setWorkload(current=>current?.map(row=>row.id===id?{...row,...update}:row) ?? null);}}
          onSave={()=>void saveWorkload()} onDiscard={()=>{setWorkload(null);relativeWorkloadScope.current=null;finishMixedGroup('cards',{kind:'discarded'});say('Discarded the review. Nothing was saved.');}}/></View>}
        {revisionTarget&&revisionTarget.owner===ownerId&&revisionTarget.day===today&&revisionTarget.zone===timeZone&&projectsReady&&!workload&&!draft&&!batchRows&&!frozenBatch&&!checkIn&&!dailyReview&&!statusReview&&!statusCheck&&!catchUpOpen&&!syllabus.review&&!cardReviewOpen&&!deadlineOpening&&
          recallTargetCurrent&&
          <Pressable accessibilityRole="button" accessibilityLabel={isRecallWeekSeed(revisionTarget)?"Open recall week":isMissedRecallSeed(revisionTarget)?"Open missed recall review":"Open due revision card"} disabled={openingDueRecall||busy||saving}
            style={({pressed})=>[styles.link,pressed&&buttonArt.pressed,(openingDueRecall||busy||saving)&&{opacity:.5}]} onPress={()=>void openDueRecall()}>
            <Text style={styles.linkText}>{openingDueRecall?'Checking saved cards…':isRecallWeekSeed(revisionTarget)?'Open recall week':isMissedRecallSeed(revisionTarget)?'Open missed recall review':'Review '+revisionTarget.original.title}</Text>
          </Pressable>}
        {learningRead&&<View style={styles.draft} testID="chat-learning-read">
          <Text accessibilityRole="header" style={styles.localConversationTitle}>Saved learning paths</Text>
          {!learningReadCurrent?<Text style={styles.error} accessibilityLiveRegion="polite">The saved path or calendar changed. Ask again before opening.</Text>:learningRead.cards.map(card=>{const summary=learningPathSummary(card.learningPath??[]);return <View key={card.id} style={styles.learningReadCard}>
            <Text style={styles.localConversationTitle}>{card.title}</Text><Text style={styles.draftInfo}>{card.dueDate?'Deadline · '+formatProjectDate(card.dueDate):'No deadline'}</Text><Text style={styles.learningReadCount}>{summary.total?summary.complete.length+' / '+summary.total+' checked · '+summary.ready.length+' ready · '+summary.blocked.length+' waiting':'No learning steps saved yet'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={'Open learning path: '+card.title+' · '+(card.dueDate?formatProjectDate(card.dueDate):'No deadline')} disabled={learningReadOpening||busy||saving}
              style={({pressed})=>[styles.primary,pressed&&buttonArt.pressed,(learningReadOpening||busy||saving)&&{opacity:.5}]}
              onPress={async()=>{if(!learningReadCurrent||learningReadLock.current||!onVerifyCards)return;learningReadLock.current=true;setLearningReadOpening(true);
                const serial=++briefSerial.current,scope=briefScope;
                try{const ok=await onVerifyCards(projects);if(serial!==briefSerial.current||scope!==latestBriefScope.current)return;
                 const live=learningDraftLive.current;
                 if(!ok||!live.active||!live.projectsReady||learningReadSaving.current||live.blocked||JSON.stringify(live.projects)!==learningRead.snapshot||profileDayKey(new Date(),timeZone)!==today){setLearningRead(null);say('The saved path changed. Reload Cards and ask again.');return;}
                 setLearningRead(null);onCards(card.id,true,false,true);
                }catch{if(serial===briefSerial.current&&scope===latestBriefScope.current){setLearningRead(null);say('I couldn’t verify that saved path.');}}
                finally{if(serial===briefSerial.current){learningReadLock.current=false;setLearningReadOpening(false);}}
              }}><Text style={styles.primaryText}>{learningReadOpening?'Checking saved path…':'Open learning path'}</Text></Pressable>
          </View>;})}
          <Pressable accessibilityRole="button" disabled={learningReadOpening} style={[styles.link,styles.freeChoiceLeave]} onPress={()=>setLearningRead(null)}><Text style={styles.freeChoiceLeaveLabel}>Close learning paths</Text></Pressable>
        </View>}
        {showCardsLink && !workload && !mixed && !liveProgress && <Pressable accessibilityRole="button" style={({pressed})=>[styles.link,pressed&&buttonArt.pressed]} onPress={()=>onCards()}>
          <Text style={styles.linkText}>Open project cards</Text>
        </Pressable>}
        {chapterTarget&&projects.some(c=>c.id===chapterTarget)&&<Pressable accessibilityRole="button" accessibilityLabel="Open saved syllabus" style={styles.link} onPress={()=>{onCards(chapterTarget,true);setChapterTarget(null)}}><Text style={styles.linkText}>Open saved syllabus</Text></Pressable>}
        {syllabus.review&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatSyllabusReview targets={syllabus.targets} targetId={syllabus.review.targetId} rows={syllabus.review.rows}
          frozen={!!syllabus.frozen} saving={syllabus.saving} error={syllabus.error} onSelect={syllabus.select} onChange={syllabus.change}
          onSave={()=>void syllabus.save()} onDiscard={()=>void syllabus.discard()} onCards={()=>onCards(syllabus.review?.targetId??undefined)}/></View>}
        {!syllabus.review&&!syllabus.loaded&&!!syllabus.error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{syllabus.error}</Text>}
        {!batchReady && !!batchError && <View style={styles.draft}>
          <Text style={styles.error} accessibilityLiveRegion="polite">{batchError}</Text>
          <Pressable accessibilityRole="button" disabled={saving} onPress={()=>void reloadBatch()} style={styles.link}><Text style={styles.linkText}>Reload saved task review</Text></Pressable>
          {batchDamaged&&<>
            <Text style={styles.draftInfo}>This device's retry copy is unreadable. A previous task save might already have reached Agenda. Check your tasks before closing only this local copy.</Text>
            <Pressable accessibilityRole="button" disabled={saving} onPress={onAgenda} style={styles.link}><Text style={styles.linkText}>Check Agenda before closing</Text></Pressable>
            {!damagedConfirm?<Pressable accessibilityRole="button" disabled={saving} onPress={()=>setDamagedConfirm(true)} style={styles.link}><Text style={styles.linkText}>Close damaged retry copy</Text></Pressable>:<>
             <Text style={styles.draftInfo}>Close this exact local copy? No saved task will be removed or automatically added. Review any missing task manually.</Text>
             <Pressable accessibilityRole="button" disabled={saving} onPress={()=>void closeDamagedReview()} style={styles.primary}><Text style={styles.primaryText}>Confirm close damaged copy</Text></Pressable>
             <Pressable accessibilityRole="button" disabled={saving} onPress={()=>setDamagedConfirm(false)} style={styles.link}><Text style={styles.linkText}>Keep damaged copy</Text></Pressable>
            </>}
          </>}
        </View>}
        {nagReceiptContext&&nagReceiptContext.scope.owner===ownerId&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatNagReceiptReview key={nagReceiptContext.serial+':'+(nagReceiptContext.loading?'loading':nagReceiptContext.error?'error':'ready')} scope={nagReceiptContext.scope} review={nagReceiptContext.review} loading={nagReceiptContext.loading} error={nagReceiptContext.error}
          stale={nagReceiptContext.scope.day!==today||nagReceiptContext.scope.zone!==timeZone||profileDayKey(new Date(),timeZone)!==today}
          onRefresh={()=>void openNagReceiptReview(true)} onClose={()=>{closeNagReceiptReview();say('Closed the saved nudge review. Nothing changed.');}}/></View>}
        {studyReminderReview&&studyReminderReview.owner===ownerId&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatStudyReminderReview choices={studyReminderReview.choices} selected={studyReminderReview.selected} result={studyReminderReview.result}
          stale={!projectsReady||studyReminderReview.day!==today||studyReminderReview.zone!==timeZone||studyReminderReview.snapshot!==JSON.stringify(projects)||JSON.stringify(studyReminderReview.source)!==JSON.stringify(studyReminderReadSource)}
          disabled={!!deadlineOpening||busy||agendaLoading||offlineAgenda||projectsSaving||!!taskError}
          onSelect={index=>setStudyReminderReview(current=>current?{...current,selected:index}:null)}
          onCheck={()=>void checkStudyReminderChoice(studyReminderReview)} onSettings={openStudyReminderSettings}
          editing={!!studyReminderReview.edit} editZone={timeZone} committing={saving&&!!studyReminderReview.edit} error={studyReminderEditError}
          onEdit={onSaveStudyReminder&&studyReminderReview.selected!==null&&!studyReminderReview.choices[studyReminderReview.selected].session.complete?()=>void openEditFromDiagnosis(studyReminderReview):undefined}
          editor={studyReminderReview.editorReady&&studyReminderReview.edit&&studyReminderReview.selected!==null?<StudySessionForm key={studyReminderReview.choices[studyReminderReview.selected].cardId+':'+studyReminderReview.choices[studyReminderReview.selected].session.id} session={studyReminderReview.choices[studyReminderReview.selected].session} today={today} deadline={projects.find(card=>card.id===studyReminderReview.choices[studyReminderReview.selected!].cardId)?.dueDate??''} timeZone={timeZone} saving={saving||projectsSaving||!!deadlineOpening} reminderReview={{proposal:studyReminderReview.edit,onCommit:change=>saveStudyReminderEdit(studyReminderReview,change)}} onCancel={()=>{if(!saving){closeDeadlineChoices();say('Cancelled the reminder edit. Nothing changed.');}}}/>:undefined}
          onClose={()=>{if(!saving){const edit=!!studyReminderReview.edit;closeDeadlineChoices();say(edit?'Cancelled the reminder edit. Nothing changed.':'Closed the study reminder check. Nothing changed.');}}}/></View>}
        {chapterEvidence&&chapterEvidence.owner===ownerId&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatChapterPracticeEvidence evidence={chapterEvidence.evidence}
          stale={!projectsReady||chapterEvidence.day!==today||chapterEvidence.zone!==timeZone||chapterEvidence.snapshot!==JSON.stringify(projects)}
          disabled={!!deadlineOpening||busy||agendaLoading||offlineAgenda||projectsSaving||!!taskError}
          onOpen={row=>{const seed=makeNamedRecallSeedForChapter(projects,row.cardId,row.chapterId,ownerId,today,timeZone);if(seed?.questions.length)void openChapterSeed(seed,undefined,chapterEvidence);}}
          onNavigate={()=>{const context=chapterEvidence,keyboard=Platform.OS==='web'&&typeof document!=='undefined'&&!!document.activeElement?.matches(':focus-visible');
            requestAnimationFrame(()=>{if(chapterEvidenceRef.current!==context)return;goToTaskReview();if(keyboard)requestAnimationFrame(()=>{if(chapterEvidenceRef.current===context)(webFeed()?.querySelector('[data-testid="chapter-practice-evidence"] [role="radio"][aria-checked="true"]') as HTMLElement|null)?.focus({preventScroll:true});});});
          }} onClose={()=>{closeDeadlineChoices();say('Closed the practice review. Nothing changed.');}}/></View>}
        {chapterChoices&&chapterChoices.owner===ownerId&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatChapterPlanChoices choices={chapterChoices.choices} selected={chapterChoices.selected} mode={chapterChoices.mode}
          stale={!projectsReady||chapterChoices.day!==today||chapterChoices.zone!==timeZone||chapterChoices.snapshot!==JSON.stringify(projects)}
          disabled={!!deadlineOpening||busy||agendaLoading||offlineAgenda||projectsSaving||!!taskError}
          onSelect={index=>setChapterChoices(current=>current?{...current,selected:index}:null)}
          onOpen={()=>{const seed=chapterChoices.selected===null?null:chapterChoices.choices[chapterChoices.selected];if(seed)void openChapterSeed(seed,chapterChoices);}}
          onClose={()=>{closeDeadlineChoices();say('Closed the chapter choices. Nothing was saved.');}}/></View>}
        {deadlineOpening&&!cardReviewOpen&&<View style={styles.draft}>
          <Text accessibilityLiveRegion="polite" style={styles.draftInfo}>Checking the saved {deadlineOpening==='revision'?'card':reviewLabel(deadlineOpening)}…</Text>
          <Pressable accessibilityRole="button" onPress={()=>{closeDeadlineChoices();say('Closed the '+(reviewLabel(deadlineOpening))+' review. Nothing was saved.');}} style={styles.link}><Text style={styles.linkText}>Close {reviewLabel(deadlineOpening)} review</Text></Pressable>
        </View>}
        {deadlineChoices&&deadlineChoices.owner===ownerId&&<ChatExamDeadlineChoices cards={deadlineChoices.cards} kind={choiceKind(deadlineChoices.intent)} agendaLinkTask={deadlineChoices.intent.kind==='agenda-link'?deadlineChoices.intent.request.taskName:undefined} agendaLinkDate={deadlineChoices.intent.kind==='agenda-link'?deadlineChoices.intent.request.taskDate:undefined} learningDay={deadlineChoices.intent.kind==='learning-task'?today:undefined} checkInOn={deadlineChoices.intent.kind==='check-in'?deadlineChoices.intent.request.checkInOn:undefined} deadline={deadlineChoices.intent.kind==='deadline'?deadlineChoices.intent.request.deadline:(deadlineChoices.intent.kind==='learning-task'||deadlineChoices.intent.kind==='card-next-task')?deadlineChoices.intent.request.targetDay:undefined} nextStep={deadlineChoices.intent.kind==='next-step'?deadlineChoices.intent.request.nextStep:undefined} progressNote={deadlineChoices.intent.kind==='progress'&&!deadlineChoices.intent.request.reportedStudy?deadlineChoices.intent.request.progressNote:undefined} focusMinutes={deadlineChoices.intent.kind==='named-focus'?deadlineChoices.intent.request.minutes:undefined} completionAction={deadlineChoices.intent.kind==='completion'?deadlineChoices.intent.request.action:undefined}
          selected={deadlineChoices.selected} disabled={!!deadlineOpening||busy||agendaLoading||offlineAgenda} stale={deadlineStale}
          onSelect={id=>setDeadlineChoices(current=>current?{...current,selected:id}:null)}
          onOpen={()=>{const card=deadlineChoices.cards.find(item=>item.id===deadlineChoices.selected);if(card&&!deadlineStale){
            void openCardReview(card,deadlineChoices.intent);
          }}}
          onClose={()=>{closeDeadlineChoices();say('Closed the '+(reviewLabel(choiceKind(deadlineChoices.intent)))+' review. Nothing was saved.');}}/>}
        {taskLookup&&active&&<ChatSavedTaskLookup key={taskLookup.serial} owner={taskLookup.owner} today={taskLookup.day} zone={taskLookup.zone} query={taskLookup.query} reported={taskLookup.reported} initialSelectedId={taskLookup.selectedRecordId}
          ready={taskLookup.owner===ownerId&&taskLookup.day===today&&taskLookup.zone===timeZone&&!offlineAgenda&&!agendaLoading&&!busy&&!taskError}
          canOpen={day=>day<today?!!onRecovery:weeklyOverviewContainsDate(today,day)?!!onWeeklyTimeline:laterAgendaOffset(today,day)!==null&&!!onLaterAgenda}
          onReference={row=>{if(lookupSerial.current===taskLookup.serial&&taskLookup.owner===ownerId&&taskLookup.day===today&&taskLookup.zone===timeZone&&active){
            taskReference.current=row?makeTaskReference(referenceScope(taskLookup.serial),row,Date.now()):null;
          }}}
          onOpenRecord={!taskLookup.reported&&onOpenSavedRecord?async(row,childGuard)=>{
            const serial=taskLookup.serial,scope=taskLookup;
            const current=()=>{const live=archiveLive.current;return childGuard()&&lookupSerial.current===serial&&live.active&&live.ownerId===scope.owner&&live.today===scope.day&&live.timeZone===scope.zone&&!live.offlineAgenda&&!live.agendaLoading&&!live.busy&&profileDayKey(new Date(),scope.zone)===scope.day;};
            if(!current())return false;
            setTaskLookup(previous=>previous?.serial===serial?{...previous,selectedRecordId:row.id}:previous);
            return onOpenSavedRecord(row,current);
          }:undefined}
          onClose={()=>{taskReference.current=null;++lookupSerial.current;setTaskLookup(null);}} onOpen={(day,row)=>{
            if(taskLookup.owner!==ownerId||taskLookup.day!==today||taskLookup.zone!==timeZone||offlineAgenda||agendaLoading||busy||taskError||profileDayKey(new Date(),timeZone)!==today)return;
            taskReference.current=null;++lookupSerial.current;setTaskLookup(null);if(day<today)onRecovery?.(day,false,taskLookup.reported&&row?{owner:ownerId,today,zone:timeZone,day,row,reported:taskLookup.reported}:undefined);else if(weeklyOverviewContainsDate(today,day))onWeeklyTimeline?.(day);else if(laterAgendaOffset(today,day)!==null)onLaterAgenda?.(day,true);
          }}/>}
        {statusReview?.batch&&statusReview.batch.index===null&&statusReview.batch.owner===ownerId&&statusReview.batch.zone===timeZone&&statusReview.day===today&&<ChatTaskStatusBatchReview entries={statusReview.batch.entries} confirmed={statusReview.batch.confirmed} day={statusReview.day}
          checking={!!statusCheck||saving||busy} blocked={offlineAgenda||agendaLoading||!!taskError} page={statusReview.batch.page}
          onPage={page=>setStatusReview(previous=>previous?.batch?{...previous,batch:{...previous.batch,page}}:previous)}
          onOpen={index=>setStatusReview(previous=>{const group=previous?.batch,entry=group?.entries[index];if(!previous||!group||!entry||group.owner!==ownerId||group.zone!==timeZone||previous.day!==today||group.confirmed.some(row=>row.index===index)||statusCheck||saving||busy)return previous;return {...previous,request:entry.request,choices:entry.choices,selected:entry.choices.length===1?entry.choices[0].id:null,batch:{...group,index}};})}
          onClose={()=>{setStatusReview(null);say('Closed the task updates. Any individually confirmed changes stay saved.');}}/>}
        {statusReview&&(!statusReview.batch||statusReview.batch.index!==null&&statusReview.batch.owner===ownerId&&statusReview.batch.zone===timeZone&&statusReview.day===today)&&<ChatTaskStatusReview choices={statusReview.choices} selected={statusReview.selected} desired={statusReview.request.desired}
          disabled={saving||busy} blockedReason={today!==statusReview.day?'Your profile day changed. Close this review and open a new one.':agendaLoading||taskError||statusReview.batch&&offlineAgenda?'Agenda could not be verified. Close and refresh it first.':null} today={statusReview.day} onSelect={id=>setStatusReview(current=>current?{...current,selected:id}:null)}
          onConfirm={()=>void confirmTaskStatus()} onClose={()=>{setStatusReview(current=>current?.batch?{...current,choices:[],selected:null,batch:{...current.batch,index:null}}:null);say('Kept your task unchanged.');}}/>}
        {promiseRecap&&active&&<View testID="chat-promise-review-anchor" ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;if(revealNewTaskReview.current){revealNewTaskReview.current=false;focusPromiseReview();}
        }}>{promiseRecap.title?<PromiseProgressPanel owner={ownerId} day={today} zone={timeZone} title={promiseRecap.title} active={!offlineAgenda&&!agendaLoading} onOpen={()=>{setPromiseRecap(false);onPromises?.();}} onClose={()=>setPromiseRecap(false)}/>:<PromiseRecapPanel owner={ownerId} day={today} zone={timeZone} active={!offlineAgenda&&!agendaLoading} onFocusReview={focusPromiseReview} onOpen={()=>{setPromiseRecap(false);onPromises?.();}} onClose={()=>setPromiseRecap(false)}/>}</View>}
        {nameMoment&&active&&<XNameEncounterPanel key={ownerId} owner={ownerId} onClose={()=>setNameMoment(false)}/>}
        {archiveContext&&<ChatProjectArchivePanel key={archiveContext.openedAt+'-'+archiveContext.request.action} request={archiveContext.request} rows={archiveContext.rows} checking={archiveChecking} stale={archiveStale} onOpen={card=>void chooseArchiveTarget(archiveContext,card)} onClose={closeArchiveContext}/>}
        {briefContext&&!briefContext.request.deadlineFocus&&(briefContext.request.range?<ProjectHorizonPanel key={JSON.stringify(briefContext.request)} range={briefContext.request.range} summary={horizonRows} stale={briefStale} onOpen={openBriefCard} onClose={()=>{++briefSerial.current;setBriefContext(null);}}/>:
          <ProjectBriefPanel key={JSON.stringify(briefContext.request)} request={briefContext.request} rows={briefRows} stale={briefStale} onReadRelated={briefContext.request.relatedTasks?readBriefAgenda:undefined} onOpenRelatedRecord={briefContext.request.relatedTasks&&onOpenLinkedRecord?openBriefAgendaRecord:undefined} onOpen={openBriefCard} onClose={()=>{++briefSerial.current;setBriefContext(null);}}/>)}
        {liveStudyStatus&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}>{liveStudyStatus.kind==='chapter'?<ChatChapterUpdateReview draft={liveStudyStatus.draft} selected={liveStudyStatus.selected} stale={studyStatusStale} busy={saving||projectsSaving||busy} error={studyStatusError}
          onSelect={index=>{if(!studyStatusStale&&!saving)setStudyStatus({...liveStudyStatus,selected:index});}} onSave={()=>void saveChapterUpdate()}
          onClose={()=>{if(!saving){setStudyStatus(null);setStudyStatusError('');say('Kept the chapter unchanged.');}}}/>:liveStudyStatus.kind==='learning'?<ChatLearningStatusReview draft={liveStudyStatus.draft} selected={liveStudyStatus.selected} stale={studyStatusStale} busy={saving||projectsSaving||busy} error={studyStatusError}
          onSelect={index=>{if(!studyStatusStale&&!saving)setStudyStatus({...liveStudyStatus,selected:index});}} onSave={()=>void saveLearningStatus()}
          onClose={()=>{if(!saving){setStudyStatus(null);setStudyStatusError('');say('Closed the learning check. Nothing changed.');}}}/>:liveStudyStatus.kind==='learning-date'?<ChatLearningDateReview draft={liveStudyStatus.draft} selected={liveStudyStatus.selected} stale={studyStatusStale} busy={saving||projectsSaving||busy} error={studyStatusError}
          onSelect={index=>{if(!studyStatusStale&&!saving&&!sendLock.current)setStudyStatus({...liveStudyStatus,selected:index});}} onSave={()=>void saveLearningDate()}
          onClose={()=>{if(!saving&&!sendLock.current){setStudyStatus(null);setStudyStatusError('');say('Kept the roadmap target unchanged.');}}}/>:<ChatStudyStatusReview draft={liveStudyStatus.draft} selected={liveStudyStatus.selected} stale={studyStatusStale} busy={saving||projectsSaving||busy} error={studyStatusError}
          onSelect={index=>{if(!studyStatusStale&&!saving)setStudyStatus({...liveStudyStatus,selected:index});}} onSave={choice=>void saveStudyStatus(choice)}
          onClose={()=>{if(!saving){setStudyStatus(null);setStudyStatusError('');say('Closed the study check. Nothing changed.');}}}/>}</View>}
        {!weekContext?.workloadMap&&renderWeekPanel()}

        {offlineAgenda&&!!onOfflineDrafts&&<View style={styles.draft}>
          <Text style={styles.draftInfo}>Live Agenda is unavailable. Saved local drafts can be reviewed when you reconnect.</Text>
          <Pressable accessibilityRole="button" onPress={onOfflineDrafts} style={styles.primary}><Text style={styles.primaryText}>Open offline task drafts</Text></Pressable>
        </View>}
        {liveTaskFile&&<View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><TaskListFilePicker scope={taskFileScope} today={today} disabled={!taskFileReady()} onChoose={importTaskFile}
          onClose={()=>{setTaskFileOpen(null);startFollowing(true);}}/></View>}
        {batchRows && <View ref={taskReviewAnchor} collapsable={false} onLayout={event=>{
          taskReviewY.current=event.nativeEvent.layout.y;
          if(revealNewTaskReview.current){revealNewTaskReview.current=false;goToTaskReview();}
        }}><ChatTaskBatchReview rows={batchRows} calendar={frozenBatch?frozenBatch.calendar:datedBatchScope.current??undefined} frozen={!!frozenBatch} saving={saving||taskAdvisor.checking} blocked={!batchReady} error={batchError} today={today}
          advice={!frozenBatch?<TaskPlanAdvicePanel advisor={taskAdvisor}/>:undefined} saveLabel={taskAdvisor.keep?'Keep and add selected tasks':undefined}
          onChange={(key,patch)=>{setBatchRows(current=>current?.map(row=>row.key===key?{...row,...patch}:row)??null);if(!frozenBatch&&/^(?:Check each title|Enter whole minutes|Choose a date from today|Those dates are no longer valid)/.test(batchError))setBatchError('');}}
          onPark={!frozenBatch&&onParkDraft?parkBatch:undefined} onSave={()=>void saveBatch()} onDiscard={()=>void discardBatch()} onAgenda={onAgenda}/></View>}
        {draft && <View style={styles.draft}>
          <Text style={styles.heading}>Task draft</Text>
          <Text style={styles.freeChoiceHint}>Reviewed · {formatProjectDate(draft.calendar.day)} · {draft.calendar.zone}</Text>
          <TextInput accessibilityLabel="Draft task title" value={draft.title} maxLength={120}
            editable={!saving&&!syllabus.saving} onChangeText={(title) => setDraft({ ...draft, title })} style={styles.input} />
          <Text style={styles.draftInfo}>Estimated minutes (optional)</Text>
          <TextInput accessibilityLabel="Draft task minutes" value={draft.duration} maxLength={4} keyboardType="number-pad" placeholder="Leave blank" editable={!saving&&!syllabus.saving} onChangeText={duration=>{setDraft({...draft,duration});setShowError(false);}} style={styles.input}/>
          <Text style={styles.draftInfo}>{draft.day===today?'Today':formatProjectDate(draft.day)} · No reminder</Text>
          {draft.day!==today&&<Text style={styles.error}>Your profile day changed. Discard and request a new draft for today.</Text>}
          {(!batchReady||!!batchRows)&&<Text style={styles.draftInfo}>Finish the saved task review above before adding this draft.</Text>}
          {showError && <Text accessibilityLiveRegion="polite" style={styles.error}>{batchError||taskError || 'Could not save. Your draft is still here.'}</Text>}
          {!batchRows&&<TaskPlanAdvicePanel advisor={taskAdvisor}/>}
          <View style={styles.examples}>
            <Pressable accessibilityRole="button" disabled={saving || taskAdvisor.checking || busy || !draft.title.trim() || !batchReady || !!batchRows || draft.day!==today}
              accessibilityState={{disabled:saving || taskAdvisor.checking || busy || !draft.title.trim() || !batchReady || !!batchRows || draft.day!==today}}
              style={({pressed})=>[styles.primary,(saving||busy||!draft.title.trim()||!batchReady||!!batchRows||draft.day!==today)&&{opacity:.5},pressed&&buttonArt.pressed]} onPress={() => void saveDraft()}>
              <Text style={styles.primaryText}>{taskAdvisor.checking?'Reviewing…':saving ? 'Saving…' : taskAdvisor.keep?'Keep and add to Agenda':'Add to Agenda'}</Text>
            </Pressable>
            {!!onParkDraft&&<Pressable accessibilityRole="button" disabled={saving||busy||!draft.title.trim()||!batchReady||!!batchRows||draft.day!==today}
              style={[styles.link,(saving||busy||!batchReady||!!batchRows||draft.day!==today)&&{opacity:.5}]} onPress={parkSingle}><Text style={styles.linkText}>Keep draft on device</Text></Pressable>}
            <Pressable accessibilityRole="button" disabled={saving} style={styles.link}
              onPress={() => { setDraft(null); setShowError(false); sayAction({kind:'draft_discarded'}); }}>
              <Text style={styles.linkText}>Discard draft</Text>
            </Pressable>
          </View>
        </View>}
        </View>
      </ScrollView>
      {auxiliaryOpen&&<ScrollView ref={utilityScroll} testID="chat-utility-feed" style={styles.utilityFeed} contentContainerStyle={styles.feedContent} keyboardShouldPersistTaps="handled">
        {auxiliaryOpen&&!!(liveTaskFile||liveProgress||mixed||draft||workload||batchRows||frozenBatch||dailyReview||statusReview||statusCheck||catchUpOpen||checkIn||syllabus.review||routineReview||cardReviewOpen)&&<View style={styles.reviewNotice}><Text style={styles.reviewNoticeText}>Your current review is still open. Return to chat to finish it.</Text><Pressable accessibilityRole="button" onPress={returnToOpenReview} style={styles.reviewNoticeAction}><Text style={styles.railUtilityText}>Return to review</Text></Pressable></View>}
        {toolsOpen&&<ChatQuickTools groups={toolGroups} selected={toolGroup} onSelect={id=>{setToolGroup(id);utilityScroll.current?.scrollTo({y:0,animated:false});}}
          onAction={action=>{closeQuickTools(false);startFollowing();action();}}/>}
        {historyOpen&&renderHistoryPanel()}
      </ScrollView>}
      </View>
      {!!pendingTemplate&&<View style={styles.templateReview} testID="chat-template-review">
        <Text accessibilityLiveRegion="polite" style={styles.linkText}>You have unsent text. Replace it with this template?</Text>
        <View style={styles.examples}>
          <Pressable accessibilityRole="button" style={styles.primary} onPress={()=>useTemplate(pendingTemplate.text,pendingTemplate.hint)}><Text style={styles.primaryText}>Use template</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.link} onPress={()=>{setPendingTemplate(null);requestAnimationFrame(()=>composerRef.current?.focus());}}><Text style={styles.linkText}>Keep writing</Text></Pressable>
        </View>
      </View>}
      {!(historyOpen&&historyBrowse)&&(isPrivateReminderText(input)||isPrivateTaskReminderQuestion(input)||isPrivateCareText(input)||isPrivateAchievementMemoryText(input))&&<View style={styles.templateReview}><Text accessibilityLiveRegion="polite" style={styles.linkText}>Private request. Details stay out of the saved chat draft and open separately for review.</Text></View>}
      {!(historyOpen&&historyBrowse)&&<View style={styles.composer}>
        <TextInput ref={composerRef} accessibilityLabel="Message X" placeholder="Tell X what’s on your plate"
          placeholderTextColor={theme.colors.textMuted} style={[styles.input, styles.flex]}
          value={input} onChangeText={text=>{++reviewReturnGesture.current;setPendingTemplate(null);setInput(text);}} editable={!saving&&!syllabus.saving&&history.mode!=='loading'} maxLength={1500} returnKeyType="send" blurOnSubmit={false}
          onSubmitEditing={event => submit(event.nativeEvent.text)} />
        {/* Keep the feed height fixed when the scroll threshold changes. A
            late scroll event must not move an in-flight review button. */}
        {!auxiliaryOpen&&(liveTaskFile||batchRows||mixed||liveProgress||liveStudyStatus||workload||syllabus.review||checkIn||nagReceiptContext)?<Pressable accessibilityRole="button" accessibilityLabel={nagReceiptContext?'Go to nudge review':batchRows?'Go to task review':liveTaskFile?'Go to task file review':liveProgress?'Go to progress review':liveStudyStatus?(liveStudyStatus.kind==='chapter'?'Go to chapter update':liveStudyStatus.kind==='learning'?'Go to learning check':liveStudyStatus.kind==='learning-date'?'Go to target date review':'Go to study check'):mixed?'Go to mixed plan review':syllabus.review?'Go to syllabus review':workload?'Go to card review':'Go to check-in review'}
          style={({pressed})=>[styles.jumpLatest,pressed&&buttonArt.pressed]} onPress={goToTaskReview}><Text numberOfLines={1} style={styles.jumpLabel}>Review</Text></Pressable>:
          !auxiliaryOpen&&!atLatest&&hasConversation&&<Pressable accessibilityRole="button" accessibilityLabel="Jump to latest message"
          style={({pressed})=>[styles.jumpLatest,pressed&&buttonArt.pressed]} onPress={latestMessage}><Text numberOfLines={1} style={styles.jumpLabel}>↓ Latest</Text></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={liveTaskFile || !input.trim() || saving || syllabus.saving || history.mode==='loading'}
          accessibilityState={{disabled:liveTaskFile || !input.trim() || saving || syllabus.saving || history.mode==='loading'}}
          style={({pressed})=>[styles.primary,(liveTaskFile || !input.trim() || saving || syllabus.saving || history.mode==='loading')&&styles.sendDisabled,pressed&&buttonArt.pressed]} onPress={() => submit(input)}><Text style={[styles.primaryText,(liveTaskFile || !input.trim() || saving || syllabus.saving || history.mode==='loading')&&styles.sendDisabledText]}>Send</Text></Pressable>
      </View>}
      </View>
      {briefContext&&deadlineFocusOpen&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <ProjectDeadlineFocusPanel key={JSON.stringify(briefContext.request)} request={briefContext.request} rows={focusBriefRows??[]} stale={briefStale||!focusBriefRows} onOpen={openBriefCard} onClose={closeDeadlineFocus}/>
      </View>}
      {namedNotes&&namedNotesFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <NamedCardNotesScreen key={JSON.stringify([namedNotes.owner,namedNotes.day,namedNotes.request])} request={namedNotes.request} candidates={namedNotes.rows} day={namedNotes.day} stale={!namedNotesCurrent(namedNotes)} onVerify={()=>verifyNamedNotes(namedNotes)} onClose={()=>{++briefSerial.current;setNamedNotes(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}/>
      </View>}
      {namedStudy&&namedStudyFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <NamedStudyCreditScreen key={JSON.stringify([namedStudy.owner,namedStudy.day,namedStudy.request])} owner={namedStudy.owner} request={namedStudy.request} candidates={namedStudy.rows} day={namedStudy.day} stale={!namedStudyCurrent(namedStudy)}
          onVerify={()=>verifyNamedStudy(namedStudy)} onClose={()=>{++briefSerial.current;setNamedStudy(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}/>
      </View>}
      {datedStudy&&datedStudyFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <DatedStudyHistoryScreen key={JSON.stringify([datedStudy.owner,datedStudy.day,datedStudy.result.day])} owner={datedStudy.owner} result={datedStudy.result} stale={!datedStudyCurrent(datedStudy)}
          onVerify={()=>verifyDatedStudy(datedStudy)} onOpenCard={id=>{if(!datedStudyCurrent(datedStudy)||datedStudyLive.current!==datedStudy||id&&!datedStudy.result.rows.some(row=>row.cardId===id&&row.cardState==='active'))return;setDatedStudy(null);onCards(id,true);}}
          onClose={()=>{++briefSerial.current;setDatedStudy(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}/>
      </View>}
      {referenceContext&&referenceFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <ChatCardReferenceScreen key={referenceContext.referenceId} owner={referenceContext.owner} day={referenceContext.day} zone={referenceContext.zone} request={referenceContext.request} candidates={referenceContext.rows} referenceId={referenceContext.referenceId} stale={!referenceCurrent(referenceContext)}
          onVerify={()=>verifyReference(referenceContext)} onSave={(review,guard)=>onCaptureReference?.(review,()=>guard()&&referenceLive.current===referenceContext&&referenceCurrent(referenceContext))??Promise.resolve({ok:false})}
          onSaved={()=>{if(referenceLive.current!==referenceContext||!archiveLive.current.active||archiveLive.current.ownerId!==referenceContext.owner)return;++briefSerial.current;setReferenceContext(null);say('Saved on that card, on this device. Nothing was opened or marked done.');startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}
          onClose={()=>{++briefSerial.current;setReferenceContext(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}/>
      </View>}
      {targetReview&&targetReviewFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <LearningTargetReviewScreen key={JSON.stringify([targetReview.owner,targetReview.day,targetReview.zone])} rows={targetReview.rows} day={targetReview.day} initialFilter={targetReview.filter} stale={!targetReviewCurrent(targetReview)} onVerify={()=>verifyTargetReview(targetReview)}
          onOpen={(cardId,stepId)=>{if(!targetReviewCurrent(targetReview)||targetReviewLive.current!==targetReview||!targetReview.rows.some(r=>r.canOpen&&r.card.id===cardId&&r.step.id===stepId))return false;setTargetReview(null);onCards(cardId,true,false,true,stepId,'target-review');return true;}}
          onOpenLibrary={()=>{if(!targetReviewCurrent(targetReview)||targetReviewLive.current!==targetReview)return false;setTargetReview(null);onCards(undefined,true);return true;}}
          onClose={()=>{++briefSerial.current;setTargetReview(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}/>
      </View>}
      {protectedRead&&protectedReadFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <ProtectedScheduleReview key={JSON.stringify([protectedRead.owner,protectedRead.day,protectedRead.zone])} result={protectedRead.result} asOf={protectedRead.asOf} stale={!protectedReadCurrent(protectedRead)} onVerify={()=>verifyProtectedRead(protectedRead)}
          onOpenDate={date=>{if(!protectedReadCurrent(protectedRead)||protectedReadRef.current!==protectedRead||!protectedRead.result.rows.some(r=>r.date===date&&r.state!=='unresolved'))return false;
            const offset=(Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
            if(offset>=0&&offset<7&&onWeeklyTimeline){setProtectedRead(null);onWeeklyTimeline(date);return true;}
            if(offset>=7&&offset<14&&onLaterAgenda){setProtectedRead(null);onLaterAgenda(date,true);return true;}
            return false;}}
          onClose={()=>{++briefSerial.current;setProtectedRead(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}/>
      </View>}
      {prayerTodayContext&&active&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <PrayerTodayScreen key={JSON.stringify(prayerTodayContext)} scope={prayerTodayContext} intent={prayerTodayContext.intent} owner={ownerId} today={today} zone={timeZone} active={active} ready={prayerTodayReady}
          onClose={()=>{setPrayerTodayContext(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}
          onTracker={(row,settings)=>{if(!onPrayerTracker?.(row,settings))return false;setPrayerTodayContext(null);return true;}}/>
      </View>}
      {nowContext&&active&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <NowPlanScreen key={JSON.stringify(nowContext)} scope={nowContext} owner={ownerId} today={today} zone={timeZone} active={active} ready={dueReadReady&&!!onVerifyStudyOffer} waiting={!offlineAgenda&&!taskError&&(agendaLoading||!projectsReady||busy||projectsSaving)} now={now} cards={projects} blocks={protectedBlocks} verify={onVerifyStudyOffer??(async()=>false)}
          onClose={()=>{setNowContext(null);startFollowing(true);if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}}
          onTimeline={()=>{if(!dueReadCurrent()||nowContext.owner!==ownerId||nowContext.today!==today||nowContext.zone!==timeZone)return;setNowContext(null);onWeeklyTimeline?.(today);}}
          onAskTime={()=>{setNowContext(null);fillComposer('I have ','Tell me the actual free minutes you have, after your commitments. Rest is an option too.');}}/>
      </View>}
      {monthContext&&<View style={[styles.focusedReviewSurface,!active&&styles.threadHidden]} accessibilityViewIsModal>
        <BlueHourHeader title="30-day overview" back={{label:'Close 30-day overview',visibleLabel:'Chat',onPress:closeMonth}}/>
        {monthScopeCurrent?<MonthPlanPanel active={active} owner={monthContext.owner} today={monthContext.day} zone={monthContext.zone} ready={dueReadReady&&weekCalendarReady}
          tasks={monthTasks} routines={routines} cards={projects} protectedRows={protectedTimes} revision={laterAdviceRevision} verify={onVerifyStudyOffer??(async()=>false)}
          onOpen={date=>{if(!monthScopeCurrent||!dueReadCurrent(true))return;if(weeklyOverviewContainsDate(today,date))onWeeklyTimeline?.(date);else if(laterAgendaOffset(today,date)!==null)onLaterAgenda?.(date,true);}}/>:
          <Text style={styles.draftInfo}>Your calendar changed. Close this overview and ask again for the current 30 dates.</Text>}
      </View>}
      {workloadFocused&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal>
        <BlueHourHeader title="Weekly workload" back={{label:'Close workload map',visibleLabel:'Chat',onPress:closeWeekPanel}}/>
        <ScrollView testID="workload-focused-scroll" contentContainerStyle={styles.feedContent} keyboardShouldPersistTaps="handled">{renderWeekPanel()}</ScrollView>
      </View>}
      {/* Keep Chat mounted, but remove it from the visible and accessible
          surface while one personal check-in is being reviewed. */}
      {dailyReview&&<View style={styles.focusedReviewSurface}>
        <DailyReviewPanel active={active} key={dailyReview.mode+'/'+dailyReview.day} ownerId={ownerId} mode={dailyReview.mode} day={dailyReview.day} today={today}
          timeZone={timeZone} now={now} tasks={tasks} projects={projects} historyProjects={historyProjects} dataReady={projectsReady&&!agendaLoading&&!busy&&!taskError&&(!dailyReview.waitingForCalendar||weekCalendarReady)}
          examCueAllowed={restAllowedNow()&&protectedReady&&!offlineAgenda&&isAppForeground()&&!(restOfferEnds!==null&&restOfferEnds>now.getTime())&&!(restFollowUp&&restFollowUp.restEndsAt>now.getTime())&&!(Platform.OS==='web'&&typeof document!=='undefined'&&document.visibilityState==='hidden')&&!protectedBlocks.some(row=>Date.parse(row.starts_at)<=now.getTime()&&Date.parse(row.ends_at)>now.getTime())}
          verifyCards={onVerifyCards} onReviewCard={(id,overview,stepId)=>onCards(id,true,overview,!!stepId,stepId,stepId?'target-review':undefined)}
          prayerSummary={prayerSummary} protectedTimes={protectedTimes} protectedReady={protectedReady} onTimeline={onWeeklyTimeline?()=>onWeeklyTimeline():undefined}
          onCare={onCareReview?()=>onCareReview({kind:'open'},()=>{}):undefined} onCarryOver={reviewCarryover}
          onYesterday={onRecovery?()=>openCheckinDay('morning'):undefined} onTomorrow={onWeeklyTimeline?()=>openCheckinDay('evening'):undefined}
          onClose={()=>{setDailyReview(null);startFollowing();say('Closed the check-in. Your Agenda stays as it is.');if(Platform.OS==='web')requestAnimationFrame(()=>composerRef.current?.focus());}} onAgenda={onAgenda} onCards={onCards}
          onSaved={()=>say('Saved your private check-in on this device. Nothing was moved or marked.')} />
      </View>}
      {guideOpen&&<View style={styles.focusedReviewSurface} accessibilityViewIsModal><ChatCapabilityGuide configured={!!aiConfig} onClose={closeModeGuide}/></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: blue.night },
  chatSurface:{flex:1,minHeight:0},focusedReviewSurface:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:blue.night},
  topicMemoryResults:{gap:8,marginTop:8},
  topicMemoryRow:{borderRadius:8,padding:10,gap:5,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},
  topicMemoryKicker:{fontSize:11,fontWeight:'800',color:semantic.plan.ink},
  topicMemoryText:{fontSize:14,lineHeight:20,color:semantic.plan.ink},
  topicMemoryLink:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingRight:10},
  topicMemoryLinkText:{fontWeight:'800',fontSize:13,color:semantic.paperLink},
  memoryRail:{gap:3,paddingVertical:5,paddingHorizontal:12,borderBottomWidth:1,borderBottomColor:blue.tileBorder,backgroundColor:blue.night},
  modeRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
  railMode:{flexDirection:'row',alignItems:'center',gap:6,flex:1,minWidth:0},
  modeText:{flexShrink:1},
  modeGuideButton:{minHeight:44,justifyContent:'center',paddingHorizontal:5},
  modeGuideText:{color:blue.paper,fontSize:12,fontWeight:'800',textDecorationLine:'underline'},
  modeDot:{width:6,height:6,borderRadius:3,backgroundColor:blue.gold},
  chatKicker:{color:blue.gold,fontSize:11,fontWeight:'800'},
  railActions:{flexDirection:'row',gap:5,alignItems:'center'},
  railButton:{...buttonArt.tile,minHeight:44,paddingHorizontal:8,flex:1.2,minWidth:0,justifyContent:'center',alignItems:'center'},
  railPrimaryText:{...buttonArt.label,fontSize:12,textAlign:'center'},
  railUtility:{minHeight:44,minWidth:44,flex:1,paddingHorizontal:3,justifyContent:'center',alignItems:'center',borderRadius:5},
  railUtilityText:{color:semantic.secondaryLink,fontSize:12,fontWeight:'700',textAlign:'center'},
  utilitySelected:{backgroundColor:blue.tile,borderWidth:1,borderColor:blue.gold},
  utilityPressed:{opacity:.82,backgroundColor:blue.tile},
  threadContent:{gap:10},
  threadHidden:{opacity:0,...(Platform.OS==='web'?{visibility:'hidden' as const}:{})},
  feedStage:{flex:1,minHeight:0,position:'relative'},
  chatSkyline:{position:'absolute',bottom:0,width:'100%',height:'38%',maxHeight:190,opacity:.48},
  privacyHistoryFeed:{flex:1,minHeight:0,backgroundColor:blue.night},
  utilityFeed:{position:'absolute',top:0,right:0,bottom:0,left:0,backgroundColor:blue.night},
  reviewNotice:{borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:9,gap:4,backgroundColor:blue.tile},
  reviewNoticeText:{color:blue.cream,fontSize:13,lineHeight:18},
  reviewNoticeAction:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:6},
  historyPanel:{backgroundColor:blue.paper,borderRadius:12,padding:12,gap:8,borderWidth:1,borderColor:blue.tileBorder},
  historyHeading:{color:blue.ink,fontWeight:'800',fontSize:17},historyCopy:{color:blue.ink,fontSize:13,lineHeight:18},
  historyStatus:{color:blue.ink,fontSize:13,fontWeight:'800',lineHeight:18,padding:9,borderWidth:1,borderRadius:8},
  historySummary:{padding:8,borderRadius:7,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
  historySummaryText:{color:semantic.plan.ink,fontSize:12,fontWeight:'700'},
  historyReview:{gap:8,padding:10,borderRadius:8,backgroundColor:semantic.deadline.surface,borderWidth:1,borderColor:semantic.deadline.border},
  historyReviewHeading:{color:semantic.deadline.ink,fontSize:16,fontWeight:'800'},
  historyReviewCopy:{color:semantic.deadline.ink,fontSize:13,lineHeight:18,fontWeight:'600'},
  historyReviewNotice:{color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderWidth:1,borderColor:semantic.pending.border,padding:8,borderRadius:7,lineHeight:18,fontSize:13},
  historyDanger:{...buttonArt.danger,minHeight:44,justifyContent:'center',paddingHorizontal:10},historyDangerText:{...buttonArt.dangerLabel},
  historySecondary:{minHeight:44,paddingHorizontal:6,justifyContent:'center',borderBottomWidth:1,borderBottomColor:blue.paperBorder},historySecondaryText:{color:blue.secondary,fontSize:13,fontWeight:'700'},
  savedDivider:{gap:5,paddingVertical:5},
  welcome:{flexDirection:'row',gap:10,alignItems:'center',padding:12,borderRadius:12,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder},
  welcomeCopy:{flex:1,minWidth:0,gap:4},
  welcomeTitle:{color:blue.ink,fontSize:17,lineHeight:22,fontWeight:'800'},
  starters:{gap:6},
  starterTitle:{color:blue.gold,fontSize:12,fontWeight:'800'},
  starterList:{gap:6},
  starter:{minHeight:48,paddingHorizontal:11,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderRadius:8,borderLeftWidth:4},
  starterCare:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderLeftColor:semantic.care.ink},
  starterPlan:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderLeftColor:semantic.plan.ink},
  starterPlay:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderLeftColor:semantic.pending.ink},
  starterPressed:{opacity:.84},
  starterEmblem:{width:36,height:36,borderRadius:7,backgroundColor:'rgba(255,255,255,.5)',borderWidth:1,borderColor:blue.paperBorder,alignItems:'center',justifyContent:'center',flexShrink:0},
  starterCopy:{flex:1,minWidth:0,gap:2},rowChevron:{width:7,height:7,borderRightWidth:2,borderTopWidth:2,borderColor:blue.secondary,transform:[{rotate:'45deg'}],flexShrink:0,marginRight:3},
  starterLabel:{color:blue.ink,fontSize:14,fontWeight:'700'},
  starterHint:{color:blue.secondary,fontSize:12,lineHeight:17},
  templateReview:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:9,gap:7,marginHorizontal:12,marginBottom:5},
  jumpLatest:{...buttonArt.tile,minHeight:44,minWidth:56,paddingHorizontal:7,alignItems:'center',justifyContent:'center'},
  jumpLabel:{...buttonArt.label,fontSize:12},
  heading: { color: theme.colors.textPrimary, fontSize: 17, fontWeight: '700' },
  feed: { flex: 1 },
  feedContent: { padding: 14, gap: 10 },
  intro: { color: blue.secondary, fontSize: 14, lineHeight: 21 },
  examples: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  freeStudyOffer:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,padding:12,gap:8},freeStudyKicker:{color:semantic.plan.ink,fontWeight:'800',fontSize:11,letterSpacing:.6},freeStudyTitle:{color:semantic.plan.ink,fontWeight:'800',fontSize:19},freeStudyCopy:{color:semantic.plan.ink,fontSize:13,lineHeight:19},
  freeChoicePanel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:7},
  freeChoiceHeading:{color:blue.ink,fontSize:15,fontWeight:'800'},freeChoiceHint:{color:blue.secondary,fontSize:12,lineHeight:17},
  freeChoiceRow:{flexDirection:'row',gap:7},
  freeChoiceButton:{...buttonArt.tile,minHeight:44,minWidth:0,paddingHorizontal:8,paddingVertical:6,justifyContent:'center',alignItems:'center'},
  historyChoiceButton:{flex:1},historyPeriodGrid:{flexWrap:'wrap'},historyPeriodButton:{flexBasis:'46%',minHeight:48,flexGrow:1,flexShrink:0},historyChoiceLabel:{textAlign:'center'},
  freeChoiceRest:{flex:1,backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},freeChoiceRestLabel:{color:semantic.care.ink,fontWeight:'800',textAlign:'center'},
  freeChoiceWork:{flex:1,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},freeChoiceWorkLabel:{color:semantic.plan.ink,fontWeight:'800',textAlign:'center'},
  freeChoiceLeave:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.ink},freeChoiceLeaveLabel:{color:semantic.muted.ink,fontWeight:'700',textAlign:'center'},
  link: { ...buttonArt.tile, paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  linkText: { ...buttonArt.label },
  messageByRow:{flexDirection:'row',alignItems:'center',gap:6},
  by: { color: blue.secondary, fontSize: 12, fontWeight: '700',flexShrink:1 },
  copy: { color: blue.ink, fontSize: 15, lineHeight: 22 },
  message: { maxWidth: '89%', padding: 12, borderRadius: 10, gap: 3 },
  you: { alignSelf: 'flex-end', backgroundColor: blue.paper, borderWidth: 1, borderColor: blue.paperBorder, borderBottomRightRadius: 3 },
  xText: { color: semantic.care.ink },
  x: { alignSelf: 'flex-start', backgroundColor: semantic.care.surface, borderWidth: 1, borderColor: semantic.care.border, borderBottomLeftRadius: 3 },
  aiPanel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
  localConversationKicker:{fontSize:11,fontWeight:'800',letterSpacing:.6,color:semantic.plan.ink},
  localConversationTitle:{fontSize:17,fontWeight:'800',color:blue.ink},
  localConversationMessage:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,gap:5},
  localConversationCopy:{fontSize:14,lineHeight:20,color:semantic.plan.ink},
  localConversationReply:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:12},
  localConversationReplyText:{fontSize:15,lineHeight:22,color:semantic.care.ink},
  draft: { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  input: { minHeight: 44, paddingHorizontal: 10, color: theme.colors.textPrimary, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 9, backgroundColor: theme.colors.surface },
  flex: { flex: 1, minWidth: 0 },
  composer: { backgroundColor:blue.tile, flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderColor: theme.colors.border },
  primary: { ...buttonArt.primary, minHeight: 44,   paddingHorizontal: 12, justifyContent: 'center' },
  primaryText: { ...buttonArt.label },
  sendDisabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},
  sendDisabledText:{color:semantic.muted.ink},
  draftInfo:{color:blue.secondary,fontSize:14,lineHeight:21},
  learningReadCard:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:8,gap:5},
  learningReadCount:{color:semantic.care.ink,fontWeight:'700',fontSize:13,lineHeight:19},
  error: { color: theme.colors.errorText },
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
