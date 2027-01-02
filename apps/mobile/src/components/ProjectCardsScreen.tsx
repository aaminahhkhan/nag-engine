import RoadmapDeadlinePanel from './RoadmapDeadlinePanel';
import {roadmapDeadlineRows,reviewRoadmapDeadline,type RoadmapDeadlineChoice,type RoadmapDeadlineRow} from '@foundation/core';
import {verifyChatChapterPlanSeed} from '@foundation/core';
import ProjectCompletionReview from './ProjectCompletionReview';
import {applyProjectCompletionReview,verifyChatCardCompletionSeed,projectCompletionSummary,type ChatCardCompletionSeed} from '@foundation/core';
import NamedStudyCreditScreen from './NamedStudyCreditScreen';
import NamedCardNotesScreen from './NamedCardNotesScreen';
import {studyCreditRead,type NamedStudyCreditRequest} from '@foundation/core';
import type {SelectedLearningTaskReceipt} from '@foundation/core';
import RecallWorksheetScreen from './RecallWorksheetScreen';
import {recallWorksheetCandidates,verifyRecallWorksheetSeed,type RecallWorksheetSelection,type RecallWorksheetView} from '@foundation/core';
import StudyReminderNotice from './StudyReminderNotice';
import type {StudyAlertStatus} from '../lib/studyReminderReconciliation';
import QuestArtBadge from './QuestArtBadge';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type ComponentRef,type Ref} from 'react';
import CardCalendarScreen,{type CalendarChoice} from './CardCalendarScreen';
import ProjectCardLibrary,{type ProjectLibraryFilter} from './ProjectCardLibrary';
import ProjectCardStatus from './ProjectCardStatus';
import ProjectCheckInField from './ProjectCheckInField';
import ProjectArchivePanel from './ProjectArchivePanel';
import {ProjectDraftContext} from './ProjectDraftGuard';
import { AppState, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { addChapterSession, applyRevisionRound, applyRevisionQuestionChange, applySyllabusReview, applyReviewedChapter, applyLearningChange, applyLearningRoadmap, profileDayKey, checkProjectEdit, reviewDeadlineMoves, studySessionsAfterDeadline, formatProjectDate, sortProjectCards, updateCardFocus, applyFocusLogReview, validateProject, validProjectDate, validProjectCheckInChange, verifyChatCardReviewSeed, verifyChatCardProgressSeed, verifyChatCardFileSeed, type ChatCardFileSeed, applyChatCardProgress, validChatProgressNote, type ChatCardProgressSeed, type ChatCardEditSeed, type ChatCardReviewSeed, verifyChatLearningRoadmapSeed, type ChatLearningRoadmapSeed, type LearningRoadmapReview, type ProjectCard, type ProjectLibrarySort, type ProjectInput, applyProjectProgressChange,parseReportedStudyMinutes,validProjectProgressDate,verifyChatArchiveSeed,type ChatArchiveSeed } from '@foundation/core';
import type { useProjectCards } from '../lib/useProjectCards';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import { theme } from '../theme/theme';
import WeeklyStudyPlan from './WeeklyStudyPlan';
import CardFocusTimer from './CardFocusTimer';
import LearningPathPanel from './LearningPathPanel';
import LearningRoadmapEditor from './LearningRoadmapEditor';
import RevisionBatchEditor from './RevisionBatchEditor';
import {applyRevisionBatch,verifyChatRevisionBatchSeed,type ChatRevisionBatchSeed,type RevisionBatchReview} from '@foundation/core';
import RevisionPractice from './RevisionPractice';
import DueRecallQueuePanel from './DueRecallQueuePanel';
import RecallWeekPanel from './RecallWeekPanel';
import {dueRecallQueue,verifyDueRecallSeed,recallWeek,eligibleRecallCards,isRecallWeekSeed,verifyRecallWeekSeed,isMissedRecallSeed,verifyMissedRecallSeed,missedRecallQueue,type RecallNavigationSeed,type RevisionRound,type PausedRevisionRound,applyRevisionPause,pausedRevisionProblem} from '@foundation/core';
import ExamSyllabus from './ExamSyllabus';
import SyllabusStudyReview from './SyllabusStudyReview';
import ProjectEvidence from './ProjectEvidence';
import ProjectAchievementEvidence from './ProjectAchievementEvidence';
import {applyProjectAchievementLinkChange} from '@foundation/core';
import SelectedTextEvidence,{selectedTextPickerAvailable} from './SelectedTextEvidence';
import ProjectProgressHistory from './ProjectProgressHistory';
import ProjectReferenceLinks from './ProjectReferenceLinks';
import ProjectAgendaLinks,{type ProjectAgendaLinkReview} from './ProjectAgendaLinks';
import ChatProjectAgendaLinkReview from './ChatProjectAgendaLinkReview';
import {verifyChatProjectTaskLinkSeed,chatProjectTaskLinkCandidateMatches,projectTaskLinkFromRow,type ChatProjectTaskLinkSeed} from '@foundation/core';
import {applyProjectTaskLinkChange} from '@foundation/core';
import FolderEvidenceReview from './FolderEvidenceReview';
import {folderPickerAvailable} from './FolderMetadataPicker';
import ProjectCardRecoveryPanel from './ProjectCardRecoveryPanel';
import FocusedSectionTabs from './FocusedSectionTabs';
import DeadlineMoveLoadPanel from './DeadlineMoveLoadPanel';
import {deadlineMoveLoad,type DeadlineMoveLoad} from '@foundation/core';

type CardNotesReview={owner:string;day:string;zone:string;active:ProjectCard[];library:ProjectCard[]};
type StudyRecordReview={owner:string;day:string;zone:string;view:string;original:ProjectCard;active:ProjectCard[];library:ProjectCard[];request:NamedStudyCreditRequest;origin:'records'|'archive'};
type CardSection='overview'|'plan'|'practice'|'records';
type OrdinaryCardReview={owner:string;day:string;zone:string;original:ProjectCard|null};
type CardEditing={id:string|null;form:ProjectInput;ordinary?:OrdinaryCardReview;onlyCheckIn?:true};
const changedCardDraft='This card changed while you were editing. Your draft is still here; cancel and reopen the saved card before editing it again.';
const changedCardCalendar='The profile day or time zone changed. Cancel this draft and start again.';
function ordinaryCardMatches(review:OrdinaryCardReview,cards:readonly ProjectCard[]):boolean{
  if(!review.original)return true;
  const matches=cards.filter(card=>card.id===review.original!.id);
  return matches.length===1&&JSON.stringify(matches[0])===JSON.stringify(review.original);
}
const blank: ProjectInput = { title: '', kind: 'exam', dueDate: '', nextStep: '' };

function Action({ label, visibleLabel, compact=false, comfortable=false, stretch=false, controlRef, onPress, primary, disabled, danger=false, secondary=false }: {
  label: string; controlRef?:Ref<ComponentRef<typeof Pressable>>; visibleLabel?:string; compact?:boolean; comfortable?:boolean; stretch?:boolean; onPress: () => void; primary?: boolean; disabled?: boolean; danger?:boolean; secondary?:boolean;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  return <Pressable ref={controlRef} accessibilityRole="button" accessibilityLabel={visibleLabel?label:undefined} disabled={disabled} onPress={onPress}
    style={[styles.action,compact&&styles.libraryTool,comfortable&&styles.reviewTouch,stretch&&styles.stretchAction, primary && styles.primary, secondary&&styles.secondaryAction, danger&&styles.dangerAction, disabled && styles.disabled]}>
    <Text style={[danger?styles.dangerText:primary?styles.primaryText:secondary?styles.secondaryText:styles.actionText,compact&&styles.libraryToolText]}>{visibleLabel??label}</Text>
  </Pressable>;
}

export default function ProjectCardsScreen({ projects, today, profileReady=true, libraryHydrating=false, onHome, onAgenda, selectedCardId, initialCardOverview=false,initialRelatedAgenda=false, initialLearningPath=false,initialLearningStepId,initialLearningStepOrigin,returnToFreeAgenda=false, returnToTimeline=false,returnToLater=false,returnToCheckin=false,initialFolderReview=false,initialDeadlineSeed,initialRoadmapSeed,initialRevisionSeed,initialDueRecallSeed,initialArchiveSeed,onArchiveSaved,onPlanLearningStep,learningTaskReceipt,onOpenLearningDate,learningPlanActionsReady,onOpenLinkedRecord }: {
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?:StudyAlertStatus }; today: string; profileReady?:boolean; libraryHydrating?:boolean; onHome: () => void; onAgenda: () => void; selectedCardId?:string; initialCardOverview?:boolean;initialRelatedAgenda?:boolean;onOpenLinkedRecord?:(card:ProjectCard,row:import('@foundation/core').ProjectTaskRead,guard:()=>boolean)=>Promise<boolean>; initialLearningPath?:boolean; initialLearningStepId?:string;initialLearningStepOrigin?:'target-review'|'agenda-task';returnToFreeAgenda?:boolean; returnToTimeline?:boolean;returnToLater?:boolean;returnToCheckin?:boolean;initialFolderReview?:boolean;initialDeadlineSeed?:ChatCardReviewSeed; initialRoadmapSeed?:ChatLearningRoadmapSeed; initialRevisionSeed?:ChatRevisionBatchSeed; initialDueRecallSeed?:RecallNavigationSeed; initialArchiveSeed?:ChatArchiveSeed; onArchiveSaved?:(seed:ChatArchiveSeed)=>void;onPlanLearningStep?:(card:ProjectCard,stepId:string)=>Promise<{ok:boolean;message?:string}>;learningTaskReceipt?:SelectedLearningTaskReceipt;onOpenLearningDate?:(receipt:SelectedLearningTaskReceipt)=>boolean;learningPlanActionsReady?:boolean;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  // A multiline editor must not rely on Android's Back key to hide the IME.
  // Keep this action in the fixed header, even on a short/narrow viewport.
  const [keyboardVisible,setKeyboardVisible]=useState(()=>Platform.OS!=='web'&&Keyboard.isVisible());
  useEffect(()=>{
    if(Platform.OS==='web')return;
    const shown=Keyboard.addListener('keyboardDidShow',()=>setKeyboardVisible(true));
    const hidden=Keyboard.addListener('keyboardDidHide',()=>setKeyboardVisible(false));
    setKeyboardVisible(Keyboard.isVisible());
    return()=>{shown.remove();hidden.remove();};
  },[]);
  const { cards, ready, saving, error, write, retryLoad, changeStudy } = projects;
  const focusScope=useRef({owner:projects.ownerId,today,zone:projects.timeZone,profileReady});focusScope.current={owner:projects.ownerId,today,zone:projects.timeZone,profileReady};
  const [focusCard,setFocusCard] = useState(selectedCardId);
  const [worksheet,setWorksheet]=useState<RecallWorksheetSelection|null>(null);
  const [worksheetRestore,setWorksheetRestore]=useState<{cardId:string;view:RecallWorksheetView}|null>(null);
  const worksheetLive=useRef({owner:projects.ownerId,day:today,zone:projects.timeZone,profileReady,ready,saving,cards:projects.cards,verify:projects.verifyCurrent});
  worksheetLive.current={owner:projects.ownerId,day:today,zone:projects.timeZone,profileReady,ready,saving,cards:projects.cards,verify:projects.verifyCurrent};
  const consumeWorksheetRestore=useCallback(()=>setWorksheetRestore(null),[]);
  useEffect(()=>{if(worksheetRestore&&worksheetRestore.cardId!==focusCard)setWorksheetRestore(null);},[focusCard,worksheetRestore]);

  const initialArchiveValid=ready&&profileReady&&verifyChatArchiveSeed(initialArchiveSeed,projects.ownerId,today,projects.timeZone,projects.allCards);
  const [archiveReview,setArchiveReview]=useState<(ChatArchiveSeed&{fromChat?:boolean})|null>(()=>initialArchiveValid&&initialArchiveSeed?{...initialArchiveSeed,fromChat:true}:null);
  const archivedCard=focusCard?projects.allCards.find(c=>c.id===focusCard&&c.archived):undefined;
  const [recordReviewActive,setRecordReviewActive]=useState(false);
  const [achievementEvidenceOpen,setAchievementEvidenceOpen]=useState(false);
  const initialSyllabusSeed=initialDeadlineSeed&&'syllabusChapters'in initialDeadlineSeed?initialDeadlineSeed:undefined;
  const initialSyllabusValid=ready&&profileReady&&verifyChatChapterPlanSeed(initialSyllabusSeed,projects.ownerId,today,projects.timeZone,cards);
  const [chapterPlanSeed,setChapterPlanSeed]=useState(()=>initialSyllabusValid?initialSyllabusSeed:undefined);
  const [detailSection,setDetailSection]=useState<CardSection>(initialSyllabusSeed?'plan':initialArchiveSeed||initialCardOverview||initialDeadlineSeed&&'completionAction'in initialDeadlineSeed?'overview':initialLearningPath?'plan':cards.find(c=>c.id===selectedCardId)?.focusSession?'practice':returnToTimeline||selectedCardId?'plan':'overview');
  const focusedChapterPlan=!!chapterPlanSeed&&chapterPlanSeed.original.id===focusCard&&detailSection==='plan';
  const [practiceNotice,setPracticeNotice]=useState('');
  useLayoutEffect(()=>setPracticeNotice(''),[focusCard]);
  const shownCards=focusCard?cards.filter(card=>card.id===focusCard):[];
  const [folderOpen,setFolderOpen]=useState(initialFolderReview);
  const [childDrafts,setChildDrafts]=useState<ReadonlySet<symbol>>(()=>new Set());
  const registerDraft=useCallback((id:symbol,active:boolean)=>setChildDrafts(previous=>{if(previous.has(id)===active)return previous;const next=new Set(previous);if(active)next.add(id);else next.delete(id);return next;}),[]);
  const [draftReset,setDraftReset]=useState(0);
  const [leave,setLeave]=useState<{label:string;run:()=>void}|null>(null);
  // A Chat seed is a one-time unsaved navigation draft, never a delayed
  // mutation. Refuse it in full if any authored identity has changed.
  const [chatAgendaLink,setChatAgendaLink]=useState<ChatProjectTaskLinkSeed|undefined>(()=>initialDeadlineSeed&&'agendaLinkQuery'in initialDeadlineSeed?initialDeadlineSeed:undefined);
  const [openSavedAgendaLinks,setOpenSavedAgendaLinks]=useState<string|null>(initialRelatedAgenda?selectedCardId??null:null);
  const initialCompletionSeed=initialDeadlineSeed&&'completionAction'in initialDeadlineSeed?initialDeadlineSeed:undefined;
  const initialCompletion=ready&&profileReady?verifyChatCardCompletionSeed(initialCompletionSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const [completionReview,setCompletionReview]=useState<ChatCardCompletionSeed|null>(()=>initialCompletion&&initialCompletionSeed?initialCompletionSeed:null);
  const [completionNotice,setCompletionNotice]=useState(''),[completionError,setCompletionError]=useState(''),[completionOpening,setCompletionOpening]=useState(false);
  const [completionClockExpired,setCompletionClockExpired]=useState(false);
  useEffect(()=>{
    setCompletionClockExpired(false);
    if(!completionReview)return;
    // The focused review can remain open while the parent data view is idle.
    // Check the actual profile day independently, including on foreground.
    const check=()=>{if(profileDayKey(new Date(),completionReview.zone)!==completionReview.day)setCompletionClockExpired(true);};
    check();const timer=setInterval(check,1000);
    const foreground=AppState.addEventListener('change',state=>{if(state==='active')check();});
    return()=>{clearInterval(timer);foreground.remove();};
  },[completionReview]);
  const completionLive=useRef({review:completionReview,focusCard,cards,ready,profileReady,verify:projects.verifyCurrent});
  completionLive.current={review:completionReview,focusCard,cards,ready,profileReady,verify:projects.verifyCurrent};
  const completionMounted=useRef(false),completionLock=useRef(false);
  useEffect(()=>{completionMounted.current=true;return()=>{completionMounted.current=false;};},[]);
  const completionCalendar=(seed:ChatCardCompletionSeed)=>completionMounted.current&&focusScope.current.profileReady&&focusScope.current.owner===seed.owner&&focusScope.current.today===seed.day&&focusScope.current.zone===seed.zone&&profileDayKey(new Date(),seed.zone)===seed.day;
  const completionStale=!!completionReview&&(completionClockExpired||!ready||!profileReady||focusScope.current.owner!==completionReview.owner||today!==completionReview.day||projects.timeZone!==completionReview.zone||profileDayKey(new Date(),completionReview.zone)!==completionReview.day||!verifyChatCardCompletionSeed(completionReview,projects.ownerId,today,projects.timeZone,cards));
  const initialFileSeed=initialDeadlineSeed&&'fileReview'in initialDeadlineSeed?initialDeadlineSeed:undefined;
  const initialFileCard=ready&&profileReady?verifyChatCardFileSeed(initialFileSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const initialProgressSeed=initialDeadlineSeed&&'progressNote'in initialDeadlineSeed?initialDeadlineSeed:undefined;
  const initialEditSeed=initialDeadlineSeed&&('deadline'in initialDeadlineSeed||'nextStep'in initialDeadlineSeed||'checkInOn'in initialDeadlineSeed)?initialDeadlineSeed:undefined;
  const initialProgress=ready?verifyChatCardProgressSeed(initialProgressSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const initialForm=ready?verifyChatCardReviewSeed(initialEditSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const initialRoadmapText=ready?verifyChatLearningRoadmapSeed(initialRoadmapSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const [chatRoadmap,setChatRoadmap]=useState<ChatLearningRoadmapSeed|undefined>(()=>initialRoadmapText?initialRoadmapSeed:undefined);
  const [roadmapNotice,setRoadmapNotice]=useState('');
  const initialRevisionText=ready?verifyChatRevisionBatchSeed(initialRevisionSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const [revisionEditor,setRevisionEditor]=useState<{id:string;original:ProjectCard;seed?:ChatRevisionBatchSeed}|null>(()=>initialRevisionText&&initialRevisionSeed?{id:initialRevisionSeed.original.id,original:initialRevisionSeed.original,seed:initialRevisionSeed}:null);
  const [revisionNotice,setRevisionNotice]=useState(''),[revealRevision,setRevealRevision]=useState<string|null>(null);
  const [revisionOpen,setRevisionOpen]=useState(false);
  const initialWeek=ready&&isRecallWeekSeed(initialDueRecallSeed)&&verifyRecallWeekSeed(initialDueRecallSeed,projects.ownerId,today,projects.timeZone,cards);
  const missedSeed=isMissedRecallSeed(initialDueRecallSeed)?initialDueRecallSeed:undefined;
  const [missedSeedPending,setMissedSeedPending]=useState(!!missedSeed);
  const initialDueCard=ready&&!isRecallWeekSeed(initialDueRecallSeed)&&!isMissedRecallSeed(initialDueRecallSeed)?verifyDueRecallSeed(initialDueRecallSeed,projects.ownerId,today,projects.timeZone,cards):null;
  const [dueQueueOpen,setDueQueueOpen]=useState(!!initialDueCard||initialWeek),[dueCardId,setDueCardId]=useState<string|null>(initialDueCard?.id??null),[dueRoundActive,setDueRoundActive]=useState(false);
  const [missedScope,setMissedScope]=useState<{owner:string;day:string;zone:string}|null>(null);
  const missedStale=!!missedScope&&(!profileReady||!ready||missedScope.owner!==projects.ownerId||missedScope.day!==today||missedScope.zone!==projects.timeZone);
  const missedReview=useMemo(()=>ready&&profileReady?missedRecallQueue(cards,today):{rows:[],matched:0,unverified:0},[ready,profileReady,cards,today]);
  const missedTotal=missedReview.rows.reduce((n,row)=>n+row.missed,0);
  const [weekOpen,setWeekOpen]=useState(initialWeek),[weekDay,setWeekDay]=useState(today);
  const [forecastScope,setForecastScope]=useState<{day:string;anchor:string;zone:string;owner:string}|null>(null);
  const forecastStale=!!forecastScope&&(forecastScope.anchor!==today||forecastScope.zone!==projects.timeZone||forecastScope.owner!==projects.ownerId||!profileReady);
  const dueRows=useMemo(()=>ready?dueRecallQueue(cards,today):[],[ready,cards,today]);
  const weekRows=useMemo(()=>ready&&weekOpen?recallWeek(cards,today):[],[ready,weekOpen,cards,today]);
  const dueTotal=dueRows.reduce((n,row)=>n+row.due,0);
  const recallCards=useMemo(()=>eligibleRecallCards(cards),[cards]);
  const dueCard=dueCardId?recallCards.find(card=>card.id===dueCardId):undefined;
  const hasRecall=recallCards.length>0;

  const [revealLearningPath,setRevealLearningPath]=useState<string|null>(initialLearningPath?selectedCardId??null:null);
  const [learningPathReviewEpoch,setLearningPathReviewEpoch]=useState(0);
  const [calendarTarget,setCalendarTarget]=useState<{cardId:string;stepId:string}|null>(null);
  const [revealSyllabus,setRevealSyllabus]=useState<string|null>(null);
  const [chatDeadline,setChatDeadline]=useState<ChatCardEditSeed|undefined>(()=>initialForm?initialEditSeed:undefined);
  const [editing, setEditing] = useState<CardEditing | null>(()=>
    initialForm&&initialEditSeed?{id:initialEditSeed.original.id,form:initialForm}:null);
  const deadlineKind=chatDeadline?.original.kind??editing?.ordinary?.original?.kind??'exam';
  const nextStepOnly=!!chatDeadline&&'nextStep'in chatDeadline;
  const checkInOnly=!!editing?.onlyCheckIn||!!chatDeadline&&'checkInOn'in chatDeadline;
  const projectDateOnly=!!chatDeadline&&!nextStepOnly&&!checkInOnly&&deadlineKind==='project';
  const chatDeadlineStale=!!chatDeadline&&(!ready||!verifyChatCardReviewSeed(chatDeadline,projects.ownerId,today,projects.timeZone,cards));
  const ordinaryReview=editing?.ordinary;
  const checkInOriginal=checkInOnly?(chatDeadline?.original??ordinaryReview?.original):null;
  const ordinaryCalendarCurrent=(review:OrdinaryCardReview)=>focusScope.current.profileReady&&
    focusScope.current.owner===review.owner&&focusScope.current.today===review.day&&focusScope.current.zone===review.zone&&
    profileDayKey(new Date(),review.zone)===review.day;
  const ordinaryCalendarStale=!!ordinaryReview&&!ordinaryCalendarCurrent(ordinaryReview);
  const ordinaryCardStale=!!ordinaryReview&&ready&&!ordinaryCardMatches(ordinaryReview,cards);
  const ordinaryStale=ordinaryCalendarStale||ordinaryCardStale;
  const openOrdinaryReview=(original:ProjectCard|null):OrdinaryCardReview=>({owner:projects.ownerId,day:today,zone:projects.timeZone,original});
  const sameChatCalendar=(seed:ChatCardReviewSeed)=>focusScope.current.owner===seed.owner&&focusScope.current.today===seed.day&&
    focusScope.current.zone===seed.zone&&profileDayKey(new Date(),seed.zone)===seed.day;

  const [progress, setProgress] = useState<{ id: string; note: string; entryId:string; owner:string;day:string;noteDate?:string;reportedMinutes?:string;zone:string;seed?:ChatCardProgressSeed;fileSource?:boolean;fileChatSeed?:ChatCardFileSeed;original?:ProjectCard } | null>(()=>initialFileCard&&initialFileSeed?{id:initialFileCard.id,note:'',entryId:Crypto.randomUUID(),owner:initialFileSeed.owner,day:initialFileSeed.day,zone:initialFileSeed.zone,original:initialFileCard,fileChatSeed:initialFileSeed}:initialProgress&&initialProgressSeed?{id:initialProgress.id,note:initialProgressSeed.progressNote,entryId:Crypto.randomUUID(),owner:initialProgressSeed.owner,day:initialProgressSeed.day,zone:initialProgressSeed.zone,seed:initialProgressSeed,...(initialProgressSeed.reportedStudy?{reportedMinutes:String(initialProgressSeed.reportedStudy.minutes),noteDate:initialProgressSeed.reportedStudy.date,original:initialProgress}:{})}:null);
  const progressNoteDate=progress?.noteDate??progress?.day??'';
  const progressDateValid=!!progress&&validProjectProgressDate(progressNoteDate,progress.day);
  const reportedMode=progress?.reportedMinutes!==undefined;
  const reportedMinutes=reportedMode?parseReportedStudyMinutes(progress!.reportedMinutes!):null;
  const progressMinutesValid=!reportedMode||reportedMinutes!==null;
  const canChooseProgressDate=!!progress&&(!progress.seed||reportedMode)&&!progress.fileChatSeed&&!progress.fileSource;
  const progressStale=!!progress&&(!ready||!profileReady||progress.owner!==projects.ownerId||progress.day!==today||progress.zone!==projects.timeZone||!!progress.seed&&!verifyChatCardProgressSeed(progress.seed,projects.ownerId,today,projects.timeZone,cards)||!!progress.fileChatSeed&&!verifyChatCardFileSeed(progress.fileChatSeed,projects.ownerId,today,projects.timeZone,cards));
  const [fileReviewOpen,setFileReviewOpen]=useState(()=>!!initialFileCard&&selectedTextPickerAvailable());
  const previousProgressId=useRef(progress?.entryId);
  useEffect(()=>{if(previousProgressId.current!==progress?.entryId){previousProgressId.current=progress?.entryId;setFileReviewOpen(false);}},[progress?.entryId]);
  const fileOriginalCurrent=!!progress?.original&&!progress.original.completed&&cards.filter(c=>c.id===progress.id&&JSON.stringify(c)===JSON.stringify(progress.original)).length===1;
  const fileReviewScope=JSON.stringify([progress?.entryId,progress?.owner,progress?.day,progress?.noteDate??null,progress?.zone,progress?.original??null,fileOriginalCurrent,progressStale]);
  const [progressNotice,setProgressNotice]=useState('');
  const [validation, setValidation] = useState(()=>initialArchiveSeed&&!initialArchiveValid?'The saved card or profile calendar changed. Ask X for a fresh archive review. Nothing was saved.':initialDeadlineSeed&&!('agendaLinkQuery'in initialDeadlineSeed)&&!initialForm&&!initialProgress&&!initialFileCard&&!initialCompletion&&!initialSyllabusValid?('The '+initialDeadlineSeed.original.kind+' or profile calendar changed. Open a new review from Chat. Nothing was saved.'):initialRoadmapSeed&&!initialRoadmapText?'The project or profile calendar changed. Open a new review from Chat. Nothing was saved.':initialRevisionSeed&&!initialRevisionText?'The saved card or profile calendar changed. Open a new review from Chat. Nothing was saved.':initialDueRecallSeed&&!missedSeed&&!initialDueCard&&!initialWeek?'The saved recall card or profile calendar changed. Ask X for a fresh review. Nothing was saved.':'');
  // A route selected from Chat may mount while the profile/calendar is
  // briefly refreshing. Keep the exact seed private and unavailable until
  // owner/day/zone and saved source bytes are verified, then open once.
  useEffect(()=>{
    if(!missedSeedPending||!missedSeed)return;
    const refusal='The saved recall results or calendar changed. Return to Chat and ask again. Nothing was saved.';
    if(!ready&&error){setValidation(refusal);setMissedSeedPending(false);return;}
    if(!ready||!profileReady||libraryHydrating||saving)return;
    let alive=true;
    const exact=()=>{const live=focusScope.current;return alive&&live.profileReady&&live.owner===missedSeed.owner&&live.today===missedSeed.day&&live.zone===missedSeed.zone&&profileDayKey(new Date(),live.zone)===live.today&&verifyMissedRecallSeed(missedSeed,live.owner,live.today,live.zone,cards);};
    void (async()=>{try{
      if(!exact()||!await projects.verifyCurrent(cards)||!exact()){if(alive){setValidation(refusal);setMissedSeedPending(false);}return;}
      setMissedScope({owner:missedSeed.owner,day:missedSeed.day,zone:missedSeed.zone});setDueQueueOpen(true);setDueCardId(null);setFocusCard(undefined);setValidation('');setMissedSeedPending(false);
    }catch{if(alive){setValidation(refusal);setMissedSeedPending(false);}}})();
    return()=>{alive=false;};
  },[missedSeedPending,missedSeed,ready,profileReady,libraryHydrating,saving,error,cards,projects.ownerId,projects.timeZone,today,projects.verifyCurrent]);
  const [moveDates,setMoveDates]=useState<Record<string,string>>({});
  const [deadlineReview,setDeadlineReview]=useState<{original:ProjectCard;next:ProjectCard;dates:Record<string,string>;owner:string;day:string;zone:string;load:DeadlineMoveLoad}|null>(null);
  const [roadmapDeadlineReview,setRoadmapDeadlineReview]=useState<{original:ProjectCard;value:ProjectInput;rows:RoadmapDeadlineRow[];owner:string;day:string;zone:string}|null>(null);
  const currentRoadmapDeadline=useRef(roadmapDeadlineReview);currentRoadmapDeadline.current=roadmapDeadlineReview;
  const roadmapDeadlineBusy=useRef(false);
  const liveDeadlineLoad=useMemo(()=>deadlineReview?deadlineMoveLoad(cards,deadlineReview.original,deadlineReview.next):null,[cards,deadlineReview]);
  const deadlineLoadStale=!!deadlineReview&&liveDeadlineLoad?.fingerprint!==deadlineReview.load.fingerprint;
  const clearMoves=()=>{setMoveDates({});setDeadlineReview(null);setRoadmapDeadlineReview(null);};
  const activeFocusCard = cards.find(card => card.focusSession)?.id;
  const editCard = cards.find(card => card.id === editing?.id);
  const conflicts = studySessionsAfterDeadline(editCard, editing?.form.dueDate.trim() ?? '');
  const roadmapConflicts=useMemo(()=>editing?.form.kind==='project'?roadmapDeadlineRows(editCard,editing.form.dueDate.trim(),today):[],[editCard,editing?.form.kind,editing?.form.dueDate,today]);
  const roadmapDeadlineStale=!!roadmapDeadlineReview&&(!ready||!profileReady||roadmapDeadlineReview.owner!==projects.ownerId||roadmapDeadlineReview.day!==today||roadmapDeadlineReview.zone!==projects.timeZone||cards.filter(c=>c.id===roadmapDeadlineReview.original.id&&JSON.stringify(c)===JSON.stringify(roadmapDeadlineReview.original)).length!==1);
  const updateForm = (field: Partial<ProjectInput>) => {
    setValidation('');
    setDeadlineReview(null);setRoadmapDeadlineReview(null);
    if (field.dueDate !== undefined || field.kind !== undefined) setMoveDates({});
    setEditing(current => current ? { ...current, form: { ...current.form, ...field } } : current);
  };

  async function saveCard() {
    if (!editing) return;
    const seed=chatDeadline,ordinary=editing.ordinary;
    if(ordinary&&(!ordinaryCalendarCurrent(ordinary)||!ordinaryCardMatches(ordinary,cards))){
      setValidation(!ordinaryCalendarCurrent(ordinary)?changedCardCalendar:changedCardDraft);return;
    }
    if(seed&&(chatDeadlineStale||!sameChatCalendar(seed)||editing.id!==seed.original.id)){
      setValidation('The saved '+deadlineKind+' or profile calendar changed. Open a fresh review. Nothing was saved.');return;
    }
    if(editing.onlyCheckIn){
      const original=ordinary?.original,checkInOn=editing.form.checkInOn;
      if(!original||!ordinary||original.completed||original.archived||typeof checkInOn!=='string'||!validProjectCheckInChange(checkInOn,original.checkInOn,today)){setValidation('Choose a real follow-up date from today through the next 365 days, or clear it.');return;}
      let changed=false;
      const ok=await write(existing=>{
        if(!ordinaryCardMatches(ordinary,existing))return existing;
        changed=true;return existing.map(card=>card.id===original.id?{...card,checkInOn}:card);
      },()=>ordinaryCalendarCurrent(ordinary));
      if(!changed){setValidation(changedCardDraft);return;}
      if(ok){setEditing(null);setFocusCard(original.id);setDetailSection('overview');setValidation('');clearMoves();}
      return;
    }
    const result = validateProject(editing.form);
    if ('error' in result) { setValidation(result.error); return; }
    if(ordinary&&!validProjectCheckInChange(result.value.checkInOn,ordinary.original?.checkInOn,today)){
      setValidation('Choose an X check-in date from today through the next 365 days, or clear it.');return;
    }
    // The only editable field of a Chat deadline draft is the date. Keep exact authored strings.
    const value=seed?{...result.value,title:seed.original.title,kind:seed.original.kind,...('checkInOn'in seed?{dueDate:seed.original.dueDate,nextStep:seed.original.nextStep}:'nextStep'in seed?{dueDate:seed.original.dueDate}:{nextStep:seed.original.nextStep})}:result.value;
    if(seed&&'checkInOn'in seed&&(value.checkInOn===undefined||!validProjectCheckInChange(value.checkInOn,seed.original.checkInOn,today)||editing.form.title!==seed.original.title||editing.form.kind!==seed.original.kind||editing.form.dueDate!==seed.original.dueDate||editing.form.nextStep!==seed.original.nextStep)){
      setValidation('Choose a valid follow-up date from today through the next 365 days, or clear it. Other card details stay unchanged.');return;
    }
    if(seed&&'deadline'in seed&&(!validProjectDate(value.dueDate)||value.dueDate<today||editing.form.title!==seed.original.title||editing.form.kind!==seed.original.kind||editing.form.nextStep!==seed.original.nextStep)){
      setValidation('Choose a real '+deadlineKind+' date today or later. Other card details stay unchanged.');return;
    }
    if(seed&&'nextStep'in seed&&(!value.nextStep||/[\r\n]/.test(value.nextStep)||editing.form.title!==seed.original.title||editing.form.kind!==seed.original.kind||editing.form.dueDate!==seed.original.dueDate)){
      setValidation('Enter a next step of up to 200 characters on one line. Other card details stay unchanged.');return;
    }
    const id = editing.id ?? Crypto.randomUUID();
    if(conflicts.length){
      if(!editCard){setValidation('Open the current exam again.');return;}
      const reviewed=reviewDeadlineMoves(editCard,value,moveDates,today);
      if('error' in reviewed){setValidation(reviewed.error);return;}
      const load=deadlineMoveLoad(cards,editCard,reviewed.card);
      if(!load){setValidation('The saved study cards could not be checked. Reopen the exam before reviewing dates.');return;}
      Keyboard.dismiss();
      setDeadlineReview({original:editCard,next:reviewed.card,dates:{...moveDates},owner:projects.ownerId,day:today,zone:projects.timeZone,load});
      setValidation('');return;
    }
    if(value.kind==='project'&&editCard){
      const rows=roadmapDeadlineRows(editCard,value.dueDate,today);
      if(!rows){setValidation('The saved learning path could not be verified. Reopen the project before changing its deadline.');return;}
      if(rows.length){Keyboard.dismiss();setRoadmapDeadlineReview({original:editCard,value,rows,owner:projects.ownerId,day:today,zone:projects.timeZone});setValidation('');return;}
    }
    let blocker = '';
    const ok = await write(existing => {
      if(ordinary&&!ordinaryCardMatches(ordinary,existing)){blocker=changedCardDraft;return existing;}
      if (!editing.id) return [...existing, { ...value, id, progress: [] }];
      const latest = existing.find(card => card.id === id);
      if (!latest) { blocker = 'This card is no longer available.'; return existing; }
      if(seed&&!verifyChatCardReviewSeed(seed,projects.ownerId,today,projects.timeZone,existing)){
        blocker='The saved '+deadlineKind+' changed. Open a new review. Nothing was saved.';return existing;
      }
      const affected=value.kind==='project'?roadmapDeadlineRows(latest,value.dueDate,today):[];
      if(!affected||affected.length){blocker='Review the affected roadmap targets before changing this deadline.';return existing;}
      blocker = checkProjectEdit(latest, value) ?? '';
      if (blocker) return existing;
      return existing.map(card => card.id === id ? { ...card, ...value } : card);
    },()=>ordinary?ordinaryCalendarCurrent(ordinary):!seed||sameChatCalendar(seed));
    if (blocker) { setValidation(blocker); return; }
    if (ok) { setFocusCard(id);setDetailSection('overview');setEditing(null);setChatDeadline(undefined); setValidation(''); clearMoves(); }
  }

  async function confirmRoadmapDeadline(choices:Record<string,RoadmapDeadlineChoice>){
    const plan=roadmapDeadlineReview,seed=chatDeadline,ordinary=editing?.ordinary;
    if(!plan||roadmapDeadlineBusy.current||saving||roadmapDeadlineStale||ordinaryStale||chatDeadlineStale)return;
    const guard=()=>currentRoadmapDeadline.current===plan&&focusScope.current.profileReady&&focusScope.current.owner===plan.owner&&focusScope.current.today===plan.day&&focusScope.current.zone===plan.zone&&profileDayKey(new Date(),plan.zone)===plan.day&&(!ordinary||ordinaryCalendarCurrent(ordinary))&&(!seed||sameChatCalendar(seed));
    if(!guard()){setValidation('The profile calendar changed. Reopen the review. Nothing was saved.');return;}
    const preview=reviewRoadmapDeadline(plan.original,plan.value,choices,plan.day);
    if('error'in preview){setValidation(preview.error);return;}
    roadmapDeadlineBusy.current=true;setValidation('');
    try{
      let blocker='';let changed=false;
      const ok=await write(existing=>{
        const same=existing.filter(c=>c.id===plan.original.id);
        if(same.length!==1||JSON.stringify(same[0])!==JSON.stringify(plan.original)||ordinary&&!ordinaryCardMatches(ordinary,existing)||seed&&!verifyChatCardReviewSeed(seed,plan.owner,plan.day,plan.zone,existing)){
          blocker='The saved project changed. Reopen the review. Nothing was saved.';return existing;
        }
        const fresh=reviewRoadmapDeadline(same[0],plan.value,choices,plan.day);
        if('error'in fresh){blocker=fresh.error;return existing;}
        if(JSON.stringify(fresh.card)!==JSON.stringify(preview.card)){blocker='The reviewed targets changed. Nothing was saved.';return existing;}
        changed=true;return existing.map(c=>c.id===plan.original.id?fresh.card:c);
      },guard);
      if(blocker){setValidation(blocker);return;}
      if(ok&&changed&&guard()){setFocusCard(plan.original.id);setDetailSection('plan');setRevealLearningPath(plan.original.id);setLearningPathReviewEpoch(v=>v+1);setEditing(null);setChatDeadline(undefined);setValidation('');clearMoves();}
      else if(!ok&&currentRoadmapDeadline.current===plan)setValidation('Could not confirm the saved project. Reload Cards before retrying. Nothing was intentionally overwritten.');
    }finally{roadmapDeadlineBusy.current=false;}
  }

  async function confirmDeadline() {
    const plan=deadlineReview,seed=chatDeadline;
    if(!plan)return;
    if(deadlineLoadStale){setDeadlineReview(null);setValidation('The study load on your chosen dates changed. Review the dates again; nothing was saved.');return;}
    if(seed&&(chatDeadlineStale||!sameChatCalendar(seed))){setDeadlineReview(null);setValidation('The saved '+deadlineKind+' or profile calendar changed. Open a fresh review. Nothing was saved.');return;}
    const guard=()=> (!editing?.ordinary||ordinaryCalendarCurrent(editing.ordinary))&&focusScope.current.owner===plan.owner&&focusScope.current.today===plan.day&&
      focusScope.current.zone===plan.zone&&profileDayKey(new Date(),plan.zone)===plan.day&&(!seed||sameChatCalendar(seed));
    if(!guard()){setDeadlineReview(null);setValidation('The profile calendar changed. Review the deadline again.');return;}
    let blocker='';
    const ok=await write(existing=>{
      const matches=existing.filter(card=>card.id===plan.original.id);
      const latest=matches[0];
      if(matches.length!==1||!latest||JSON.stringify(latest)!==JSON.stringify(plan.original)||seed&&!verifyChatCardReviewSeed(seed,projects.ownerId,today,projects.timeZone,existing)){
        blocker='The saved exam changed. Cancel and reopen before reviewing again.';return existing;
      }
      const fresh=reviewDeadlineMoves(latest,plan.next,plan.dates,plan.day);
      if('error' in fresh){blocker=fresh.error;return existing;}
      const load=deadlineMoveLoad(existing,latest,fresh.card);
      if(!load||load.fingerprint!==plan.load.fingerprint){blocker='The study load on your chosen dates changed. Review the dates again; nothing was saved.';return existing;}
      return existing.map(card=>card.id===latest.id?(seed?{...fresh.card,title:seed.original.title,nextStep:seed.original.nextStep}:fresh.card):card);
    },guard);
    if(blocker){setDeadlineReview(null);setValidation(blocker);return;}
    if(ok){setFocusCard(plan.original.id);setDetailSection('plan');setEditing(null);setChatDeadline(undefined);clearMoves();setValidation('');}
  }

  async function saveProgress() {
    if (!progress || !validChatProgressNote(progress.note)||!progressDateValid||!progressMinutesValid) return;
    const seed=progress.seed??(progress.fileChatSeed?{owner:progress.owner,day:progress.day,zone:progress.zone,original:progress.fileChatSeed.original,progressNote:progress.note.trim()}:undefined),entry={id:progress.entryId,date:progressNoteDate,note:progress.note.trim()};
    const guard=()=>focusScope.current.owner===progress.owner&&focusScope.current.today===progress.day&&focusScope.current.zone===progress.zone&&focusScope.current.profileReady&&profileDayKey(new Date(),progress.zone)===progress.day;
    if(progressStale||!guard()||seed&&(!sameChatCalendar(seed)||seed.original.id!==progress.id||(!reportedMode&&entry.date!==seed.day))){
      setValidation('The saved card or profile calendar changed. Open a new review. Nothing was saved.');return;
    }
    let blocker='';
    const ok=await write(existing=>{
      if(seed&&!reportedMode){
        const result=applyChatCardProgress(seed,projects.ownerId,today,projects.timeZone,existing,progress.note,entry.id);
        if('error'in result){blocker=result.error;return existing;}
        return result.cards;
      }
      const matches=existing.filter(card=>card.id===progress.id);
      if(seed&&reportedMode&&!verifyChatCardProgressSeed(seed,projects.ownerId,today,projects.timeZone,existing)){blocker='The saved card changed. Open a fresh review. Nothing was saved.';return existing;}
      if(matches.length!==1||progress.original&&JSON.stringify(matches[0])!==JSON.stringify(progress.original)){blocker='This saved card changed. Open a fresh review. Nothing was saved.';return existing;}
      const result=applyProjectProgressChange(matches[0],{kind:'add',id:entry.id,day:entry.date,recordedOn:progress.day,note:entry.note,...(reportedMode&&reportedMinutes!==null?{reportedStudyMinutes:reportedMinutes}:{})});
      if('error'in result){blocker=result.error;return existing;}
      return result.card===matches[0]?existing:existing.map(card=>card.id===progress.id?result.card:card);
    },guard);
    if(blocker){setValidation(blocker);return;}
    if(ok){if(reportedMode)Keyboard.dismiss();setFocusCard(progress.id);setProgress(null);setValidation('');setDetailSection('records');setProgressNotice((reportedMode?'Self-reported study saved for ':'Progress note saved for ')+formatProjectDate(entry.date)+'. No tasks or rewards changed.');}
  }
  const beginProgress=(card:ProjectCard,reportStudy=false)=>askLeave(reportStudy?'log study time':'log progress',()=>{setProgressNotice('');setValidation('');setFileReviewOpen(false);setProgress({id:card.id,note:'',entryId:Crypto.randomUUID(),owner:projects.ownerId,day:today,zone:projects.timeZone,original:card,...(reportStudy?{reportedMinutes:''}:{})});setEditing(null);setChatDeadline(undefined);clearMoves();});

  async function saveLearningRoadmap(review:LearningRoadmapReview){
    let changed=false,blocker='';
    const guard=()=>focusScope.current.owner===review.owner&&focusScope.current.today===review.day&&focusScope.current.zone===review.zone&&profileDayKey(new Date(),review.zone)===review.day;
    if(!guard())return {ok:false,error:'The account or profile calendar changed. Open a new roadmap review.'};
    const ok=await write(existing=>{
      const matches=existing.filter(item=>item.id===review.original.id);
      if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(review.original)){blocker='The saved project changed. Reload before reviewing the roadmap again.';return existing;}
      const result=applyLearningRoadmap(matches[0],review.rows,review.chain,review.day);
      if('error'in result){blocker=result.error;return existing;}
      changed=true;return existing.map(item=>item.id===review.original.id?result.card:item);
    },guard);
    return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local write; reload before retrying.':!changed?'This project is no longer available.':undefined)};
  }

  async function saveRevisionBatch(review:RevisionBatchReview){
    let changed=false,blocker='';
    const guard=()=>focusScope.current.owner===review.owner&&focusScope.current.today===review.day&&focusScope.current.zone===review.zone&&profileDayKey(new Date(),review.zone)===review.day;
    if(!guard())return {ok:false,error:'The account or profile calendar changed. Open a new recall review.'};
    const ok=await write(existing=>{
      const matches=existing.filter(item=>item.id===review.original.id);
      if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(review.original)){blocker='The saved card changed. Reload before reviewing the recall cards again.';return existing;}
      const result=applyRevisionBatch(matches[0],review.rows,review.chapterId,review.day);
      if('error'in result){blocker=result.error;return existing;}
      changed=true;return existing.map(item=>item.id===review.original.id?result.card:item);
    },guard);
    return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local write; reload before retrying.':!changed?'This card is no longer available.':undefined)};
  }
  async function saveRevisionRound(cardId:string,round:RevisionRound,onlyActive=false){
    const forecast=onlyActive?forecastScope:null,missed=onlyActive?missedScope:null;
    const guard=()=>focusScope.current.owner===projects.ownerId&&focusScope.current.today===round.day&&focusScope.current.zone===round.timeZone&&profileDayKey(new Date(),round.timeZone)===round.day&&
      (!forecast||focusScope.current.profileReady&&focusScope.current.owner===forecast.owner&&focusScope.current.today===forecast.anchor&&focusScope.current.zone===forecast.zone)&&
      (!missed||focusScope.current.profileReady&&focusScope.current.owner===missed.owner&&focusScope.current.today===missed.day&&focusScope.current.zone===missed.zone);
    if(!guard())return {ok:false,error:'The LifeQuest day or time zone changed. Restart the round before saving its result.'};
    let blocker='',found=false;
    const ok=await write(existing=>{
      const matches=existing.filter(item=>item.id===cardId);
      if(matches.length!==1||onlyActive&&matches[0].completed){blocker='That saved card is no longer available. Open a new round.';return existing;}
      const result=applyRevisionRound(matches[0],round,round.day,round.timeZone);
      if('error'in result){blocker=result.error;return existing;}
      found=true;return result.card===matches[0]?existing:existing.map(item=>item.id===cardId?result.card:item);
    },guard);
    return {ok:ok&&found,error:blocker||undefined};
  }
  async function saveRecallPause(cardId:string,expected:PausedRevisionRound|undefined,next:PausedRevisionRound|undefined){
    const owner=projects.ownerId,day=today,zone=projects.timeZone;
    const guard=()=>focusScope.current.profileReady&&focusScope.current.owner===owner&&focusScope.current.today===day&&focusScope.current.zone===zone&&profileDayKey(new Date(),zone)===day;
    if(!guard())return {ok:false,error:'Your account or calendar changed. Reopen the card.'};
    let blocker='',found=false;
    const ok=await write(existing=>{
      const matches=existing.filter(item=>item.id===cardId);
      if(matches.length!==1){blocker='The saved card is no longer available.';return existing;}
      const result=applyRevisionPause(matches[0],expected,next,owner,day,zone);
      if('error'in result){blocker=result.error;return existing;}
      found=true;return result.card===matches[0]?existing:existing.map(item=>item.id===cardId?result.card:item);
    },guard);
    return {ok:ok&&found,error:blocker||(!ok?'Could not confirm the exact pause. Reload before trying again.':undefined)};
  }
  function renderRevisionPractice(card:ProjectCard,fromQueue=false){
    return <RevisionPractice key={(fromQueue?'queue:':'card:')+card.id+(fromQueue&&forecastScope?':'+forecastScope.day:'')} forecastDate={fromQueue?forecastScope?.day:undefined} forecastStale={fromQueue&&(forecastStale||missedStale)} initialOpen={revealRevision===card.id||fromQueue&&!!missedScope} preferMissed={fromQueue&&!!missedScope&&!missedStale}
      onRoundActive={fromQueue?setDueRoundActive:undefined} onOpenChange={fromQueue?undefined:setRevisionOpen} secondaryEntry={!fromQueue&&!!card.focusSession}
      initialLibraryView={!fromQueue&&worksheetRestore?.cardId===card.id?worksheetRestore.view:undefined} onLibraryViewRestored={consumeWorksheetRestore}
      onWorksheet={fromQueue||card.focusSession?undefined:(view,questions)=>askLeave('open a private practice sheet',()=>{
        const eligible=recallWorksheetCandidates(card,view,today);
        if(!ready||!profileReady||saving||!eligible?.length||JSON.stringify(eligible.map(q=>q.id))!==JSON.stringify(questions.map(q=>q.id))||profileDayKey(new Date(),projects.timeZone)!==today)return;
        setWorksheet({original:card,view,eligibleIds:eligible.map(q=>q.id),owner:projects.ownerId,day:today,zone:projects.timeZone});
      })}

      batchDisabled={!!editing||!!progress||!!deadlineReview||!!chatDeadline}
      onOpenBatch={card.completed||fromQueue&&!!forecastScope?undefined:()=>askLeave('open the recall card editor',()=>{setMissedScope(null);setDueQueueOpen(false);setDueCardId(null);setDueRoundActive(false);setFocusCard(card.id);setRevisionNotice('');setRevisionEditor({id:card.id,original:card});setValidation('');clearMoves();})}
      questions={card.revisionQuestions??[]} chapters={card.chapters??[]} progress={card.progress} today={today} timeZone={projects.timeZone} saving={saving}
      pause={fromQueue?undefined:{ownerId:projects.ownerId,cardId:card.id,saved:card.pausedRevision,
        problem:card.pausedRevision?(!profileReady?'Waiting for your profile calendar.':pausedRevisionProblem(card.pausedRevision,card,projects.ownerId,today,projects.timeZone)):null,
        onSave:(expected,next)=>saveRecallPause(card.id,expected,next),
        verify:async()=>{const owner=projects.ownerId,day=today,zone=projects.timeZone;
          const guard=()=>focusScope.current.profileReady&&focusScope.current.owner===owner&&focusScope.current.today===day&&focusScope.current.zone===zone&&profileDayKey(new Date(),zone)===day;
          return guard()&&await projects.verifyCurrent(projects.cards)&&guard();}}}
      verifyRetry={async()=>{
        const owner=projects.ownerId,day=today,zone=projects.timeZone,cards=projects.cards;
        const guard=()=>focusScope.current.profileReady&&focusScope.current.owner===owner&&focusScope.current.today===day&&focusScope.current.zone===zone&&profileDayKey(new Date(),zone)===day;
        return guard()&&await projects.verifyCurrent(cards)&&guard();
      }}
      onLogResult={round=>saveRevisionRound(card.id,round,fromQueue)}
      onChange={async change=>{
        const owner=projects.ownerId, guard=()=>focusScope.current.owner===owner;
        let found=false,blocker='';
        const ok=await write(existing=>{
          const matches=existing.filter(item=>item.id===card.id);
          if(matches.length!==1){blocker='This saved card is no longer available.';return existing;}
          const result=applyRevisionQuestionChange(matches[0],change);
          if('error'in result){blocker=result.error;return existing;}
          found=true;return result.card===matches[0]?existing:existing.map(item=>item.id===card.id?result.card:item);
        },guard);
        return {ok:ok&&found,error:blocker||undefined};
      }}/>;
  }
  const leaveDueQueue=()=>{setMissedScope(null);setForecastScope(null);setWeekOpen(false);setDueQueueOpen(false);setDueCardId(null);setDueRoundActive(false);setFocusCard(undefined);};
  const editorOpen=!!editing||!!progress||!!chatRoadmap||!!revisionEditor||!!archiveReview;
  const [calendarOpen,setCalendarOpen]=useState(false),[calendarChoice,setCalendarChoice]=useState<CalendarChoice>({period:'next30',scope:'all-dates',kind:'all'});
  const calendarVisible=calendarOpen&&!focusCard&&!dueQueueOpen&&!folderOpen&&!editorOpen;
  const [cardNotesReview,setCardNotesReview]=useState<CardNotesReview|null>(null);
  const libraryOpen=!missedSeedPending&&!calendarOpen&&!focusCard&&!dueQueueOpen&&!folderOpen&&!editorOpen;
  const detailOpen=ready&&!!focusCard&&!dueQueueOpen&&!folderOpen&&!editorOpen&&shownCards.length===1;
  const [libraryFilter,setLibraryFilter]=useState<ProjectLibraryFilter>('all'),[libraryQuery,setLibraryQuery]=useState(''),[librarySort,setLibrarySort]=useState<ProjectLibrarySort>('deadline'),[libraryPage,setLibraryPage]=useState(0);
  useLayoutEffect(()=>{setLibraryPage(0);},[libraryFilter,libraryQuery,librarySort]);
  // Card rows can change height when the authenticated profile calendar
  // first arrives (e.g. Calendar unavailable -> 40 days left). Keep direct
  // row selection disabled through that transition and the layout frame.
  // After an actual failed/offline load the local library remains readable.
  const [librarySettled,setLibrarySettled]=useState(false);
  useLayoutEffect(()=>{
    setLibrarySettled(false);
    if(!libraryOpen||!ready||libraryHydrating)return;
    const frame=requestAnimationFrame(()=>setLibrarySettled(true));
    return()=>cancelAnimationFrame(frame);
  },[libraryOpen,ready,libraryHydrating,profileReady,today,projects.timeZone]);
  const [libraryPeerChanged,setLibraryPeerChanged]=useState(false);
  const libraryPeerChangedRef=useRef(false),libraryReloadLock=useRef<readonly ProjectCard[]|null>(null);
  const libraryLiveCards=useRef<readonly ProjectCard[]>(projects.allCards);libraryLiveCards.current=projects.allCards;
  const libraryPeerSnapshot=useRef<readonly ProjectCard[]|null>(null),libraryPeerEpoch=useRef(0);
  const [libraryReloadPending,setLibraryReloadPending]=useState(false);
  useEffect(()=>{
    if(Platform.OS!=='web'||typeof window==='undefined')return;
    const key='@lifequest/project-cards/v1/'+projects.ownerId;
    const changed=(event:StorageEvent)=>{if(event.key===key||event.key===null){libraryPeerEpoch.current++;libraryPeerSnapshot.current=libraryLiveCards.current;libraryPeerChangedRef.current=true;setLibraryPeerChanged(true);}};
    window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
  },[projects.ownerId]);
  useEffect(()=>{
    if(libraryReloadLock.current&&(!ready||projects.allCards!==libraryReloadLock.current)){
      libraryReloadLock.current=null;setLibraryReloadPending(false);
    }
  },[ready,projects.allCards]);
  // An ordinary editor may already have reloaded the exact document after a
  // refused save. Unblock the library only after verifying that fresh read,
  // never because another tab merely sent a change notification.
  useEffect(()=>{
    if(!libraryOpen||!ready||saving||!libraryPeerChanged||projects.allCards===libraryPeerSnapshot.current)return;
    const epoch=libraryPeerEpoch.current;let active=true;
    void projects.verifyCurrent(projects.cards).then(ok=>{
      if(active&&ok&&epoch===libraryPeerEpoch.current){libraryPeerChangedRef.current=false;setLibraryPeerChanged(false);}
    });
    return()=>{active=false;};
  },[libraryOpen,ready,saving,libraryPeerChanged,projects.allCards,projects.cards,projects.verifyCurrent]);
  const libraryReady=libraryOpen&&ready&&!libraryHydrating&&librarySettled&&!saving&&!libraryReloadPending;
  const libraryInteractive=libraryReady&&!libraryPeerChanged;
  const reloadLibrary=()=>{if(!libraryReady||libraryReloadLock.current)return;libraryReloadLock.current=projects.allCards;setLibraryReloadPending(true);libraryPeerChangedRef.current=false;setLibraryPeerChanged(false);retryLoad();};


  const scroll=useRef<ComponentRef<typeof ScrollView>>(null),libraryOffset=useRef(0),restoringOffset=useRef<number|null>(null);
  const libraryTop=useRef(0);
  const changeLibraryPage=useCallback((page:number,move:boolean)=>{
    setLibraryPage(page);
    if(move){libraryOffset.current=libraryTop.current;scroll.current?.scrollTo({y:libraryTop.current,animated:false});}
  },[]);

  useLayoutEffect(()=>{if(deadlineReview||roadmapDeadlineReview)scroll.current?.scrollTo({y:0,animated:false});},[deadlineReview,roadmapDeadlineReview]);
  useEffect(()=>{setAchievementEvidenceOpen(false);},[focusCard,detailSection,projects.ownerId]);
  useLayoutEffect(()=>{if(achievementEvidenceOpen)scroll.current?.scrollTo({y:0,animated:false});},[achievementEvidenceOpen]);
  const viewKey=cardNotesReview?'notes-review':calendarVisible?'calendar':libraryOpen?'library':folderOpen?'folder':dueQueueOpen?'recall:'+(dueCardId??(weekOpen?'week':'today')):editing?'edit:'+(editing.id??'new'):progress?'note:'+progress.id:chatRoadmap?'roadmap:'+chatRoadmap.original.id:revisionEditor?'batch:'+revisionEditor.id:archiveReview?'archive-review:'+archiveReview.original.id:archivedCard?'archived:'+archivedCard.id:'detail:'+(focusCard??'unavailable')+':'+detailSection;
  useLayoutEffect(()=>{
    const offset=libraryOpen?libraryOffset.current:0;restoringOffset.current=offset;
    scroll.current?.scrollTo({y:offset,animated:false});
    const frame=requestAnimationFrame(()=>{scroll.current?.scrollTo({y:offset,animated:false});restoringOffset.current=null;});
    return()=>{cancelAnimationFrame(frame);restoringOffset.current=null;};
  },[viewKey,libraryOpen]);

  const hasDraft=editorOpen||childDrafts.size>0;
  const askLeave=(label:string,run:()=>void)=>{if(saving||dueRoundActive||leave)return;if(hasDraft)setLeave({label,run});else run();};
  const discardAndLeave=()=>{
    if(!leave||saving)return;
    const run=leave.run;setLeave(null);setEditing(null);setProgress(null);setChatDeadline(undefined);setChatRoadmap(undefined);setRevisionEditor(null);setArchiveReview(null);setValidation('');clearMoves();setChapterPlanSeed(undefined);setDraftReset(n=>n+1);setChildDrafts(new Set());run();
  };
  const openLibrary=()=>{setCalendarTarget(null);setCompletionNotice('');setRevealSyllabus(null);setRevealLearningPath(null);setArchiveReview(null);setDetailSection('overview');setFocusCard(undefined);setProgressNotice('');setFolderOpen(false);setChatDeadline(undefined);setRoadmapNotice('');setRevisionNotice('');setValidation('');clearMoves();};
  const beginNew=()=>{setCalendarTarget(null);setArchiveReview(null);setCalendarOpen(false);setDetailSection('overview');setFocusCard(undefined);setChatDeadline(undefined);setChatRoadmap(undefined);setRoadmapNotice('');setRevisionNotice('');clearMoves();setEditing({id:null,form:{...blank},ordinary:openOrdinaryReview(null)});setProgress(null);setValidation('');};
  const openArchiveReview=(original:ProjectCard,action:'archive'|'restore')=>askLeave(action==='archive'?'archive this card':'restore this card',()=>{setValidation('');setArchiveReview({original,action,owner:projects.ownerId,day:today,zone:projects.timeZone});});
  const archiveGuard=(review:NonNullable<typeof archiveReview>)=>focusScope.current.owner===review.owner&&focusScope.current.today===review.day&&focusScope.current.zone===review.zone&&focusScope.current.profileReady&&profileDayKey(new Date(),review.zone)===review.day;
  const archiveStale=!!archiveReview&&(!archiveGuard(archiveReview)||!ready||!projects.allCards.some(c=>c.id===archiveReview.original.id&&JSON.stringify(c)===JSON.stringify(archiveReview.original)));
  const confirmArchive=async()=>{
    const review=archiveReview;if(!review||archiveStale||saving)return;
    const result=await projects.changeArchive(review.original,review.action,{day:review.day,zone:review.zone},()=>archiveGuard(review));
    if(!result.ok){setValidation(result.error??'Nothing changed. Open a fresh review.');return;}
    setArchiveReview(null);setFocusCard(undefined);setCalendarOpen(false);setDetailSection('overview');setLibraryQuery('');
    setLibraryFilter(review.action==='archive'?'archived':review.original.completed?'complete':'all');
    setValidation('');setArchiveNotice(review.action==='archive'?'Card archived. Your original records are retained.':'Card restored. Pending study clocks and alerts have not been reinstated.');
    if(review.fromChat)onArchiveSaved?.(review);
  };
  const openCompletionReview=(card:ProjectCard)=>askLeave('review this card status',()=>{
    if(completionLock.current||!ready||!profileReady||saving||!projects.ownerId)return;
    const seed:ChatCardCompletionSeed={owner:projects.ownerId,day:today,zone:projects.timeZone,original:card,completionAction:card.completed?'reopen':'complete'};
    completionLock.current=true;setCompletionOpening(true);setValidation('');setCompletionNotice('');setCompletionError('');
    void (async()=>{try{
      if(!completionCalendar(seed)||!await projects.verifyCurrent(cards)||!completionCalendar(seed)||completionLive.current.focusCard!==card.id||!verifyChatCardCompletionSeed(seed,seed.owner,seed.day,seed.zone,completionLive.current.cards)){
        if(completionMounted.current&&completionLive.current.focusCard===card.id)setValidation('The saved card or profile calendar changed. Cancel and open a fresh review.');return;
      }
      Keyboard.dismiss();setCompletionReview(seed);
    }catch{if(completionMounted.current)setValidation('Could not confirm the exact saved card. Reload before trying again.');}
    finally{completionLock.current=false;if(completionMounted.current)setCompletionOpening(false);}})();
  });
  const confirmCompletion=async()=>{
    const review=completionReview;if(!review||completionLock.current||saving||completionStale)return;
    const guard=()=>completionCalendar(review)&&completionLive.current.review===review&&completionLive.current.focusCard===review.original.id;
    if(!guard()){setCompletionError('The saved card or profile calendar changed. Cancel and open a fresh review.');return;}
    completionLock.current=true;setCompletionError('');let blocker='',changed=false;
    try{
      const ok=await write(existing=>{const result=applyProjectCompletionReview(review,focusScope.current.owner,focusScope.current.today,focusScope.current.zone,existing);if('error'in result){blocker=result.error;return existing;}changed=true;return result.cards;},guard);
      if(!completionMounted.current||completionLive.current.review!==review)return;
      if(!ok||!changed){setCompletionError(blocker||'Could not confirm the exact saved card. Reload before trying again.');return;}
      setCompletionReview(null);setValidation('');setDetailSection('overview');setCompletionNotice(review.completionAction==='complete'?'Card marked complete. Your original records are retained.':'Card reopened. Your original records are retained.'+(projectCompletionSummary(review.original).pendingClocks?' Old pending study times and alerts were cleared.':''));
    }finally{completionLock.current=false;}
  };
  const [archiveNotice,setArchiveNotice]=useState('');
  const [studyRecord,setStudyRecord]=useState<StudyRecordReview|null>(null);
  const [openingStudy,setOpeningStudy]=useState(false),studyOpening=useRef(false),studyMounted=useRef(false);
  const studyScope=useRef({owner:projects.ownerId,day:today,zone:projects.timeZone,view:viewKey,focusCard,profileReady,ready,saving,active:cards,library:projects.allCards,verify:projects.verifyCurrent});
  studyScope.current={owner:projects.ownerId,day:today,zone:projects.timeZone,view:viewKey,focusCard,profileReady,ready,saving,active:cards,library:projects.allCards,verify:projects.verifyCurrent};
  useEffect(()=>{studyMounted.current=true;return()=>{studyMounted.current=false;};},[]);
  const studyCurrent=(review:StudyRecordReview)=>{
    const live=studyScope.current;
    return studyMounted.current&&live.profileReady&&live.ready&&!live.saving&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&profileDayKey(new Date(),review.zone)===review.day&&live.view===review.view&&live.focusCard===review.original.id&&live.active===review.active&&live.library===review.library&&live.library.filter(c=>c.id===review.original.id).length===1&&live.library.some(c=>c===review.original);
  };
  const verifyStudyRecord=async(review:StudyRecordReview)=>studyCurrent(review)&&await studyScope.current.verify(review.active).catch(()=>false)&&studyCurrent(review);
  const openStudyRecord=(card:ProjectCard,origin:StudyRecordReview['origin'])=>askLeave('read saved study time',()=>{
    if(studyOpening.current||!ready||!profileReady||saving||!projects.ownerId)return;
    const range=studyCreditRead('Study time this week',today);
    if(!range||range.kind!=='range')return;
    const review:StudyRecordReview={owner:projects.ownerId,day:today,zone:projects.timeZone,view:viewKey,original:card,active:cards,library:projects.allCards,request:{kind:'named',title:card.title,cardKind:card.kind,range},origin};
    studyOpening.current=true;setOpeningStudy(true);setValidation('');
    void verifyStudyRecord(review).then(ok=>{
      if(!studyMounted.current||studyScope.current.view!==review.view||studyScope.current.owner!==review.owner)return;
      if(ok){Keyboard.dismiss();setStudyRecord(review);}
      else setValidation('Saved study records could not be verified. Reload Cards before opening them again.');
    }).finally(()=>{studyOpening.current=false;if(studyMounted.current)setOpeningStudy(false);});
  });

  // The ordinary Cards library can read the same private notes as X Chat.
  // The full account document (including archived cards) must still match
  // before opening or changing the period/filter/page.
  const [openingNotes,setOpeningNotes]=useState(false);
  const notesButtonRef=useRef<ComponentRef<typeof Pressable>>(null);
  const notesOpening=useRef(false),notesMounted=useRef(false),notesEpoch=useRef(0),notesReturnFocus=useRef(false);
  const notesScope=useRef({owner:projects.ownerId,day:today,zone:projects.timeZone,profileReady,libraryInteractive,active:cards,library:projects.allCards,review:cardNotesReview,verify:projects.verifyCurrent});
  notesScope.current={owner:projects.ownerId,day:today,zone:projects.timeZone,profileReady,libraryInteractive,active:cards,library:projects.allCards,review:cardNotesReview,verify:projects.verifyCurrent};
  useEffect(()=>{notesMounted.current=true;return()=>{notesMounted.current=false;++notesEpoch.current;};},[]);
  const notesCurrent=(review:CardNotesReview)=>{
    const live=notesScope.current;
    return notesMounted.current&&live.profileReady&&live.libraryInteractive&&!libraryPeerChangedRef.current&&live.owner===review.owner&&live.day===review.day&&live.zone===review.zone&&profileDayKey(new Date(),review.zone)===review.day&&live.active===review.active&&live.library===review.library;
  };
  const verifyCardNotes=async(review:CardNotesReview)=>notesCurrent(review)&&await notesScope.current.verify(review.active).catch(()=>false)&&notesCurrent(review);
  const openCardNotes=()=>askLeave('read saved progress notes',()=>{
    if(notesOpening.current||!libraryInteractive||!profileReady||!projects.ownerId)return;
    const review:CardNotesReview={owner:projects.ownerId,day:today,zone:projects.timeZone,active:cards,library:projects.allCards};
    const epoch=++notesEpoch.current;notesOpening.current=true;setOpeningNotes(true);setValidation('');
    void verifyCardNotes(review).then(ok=>{
      if(!notesMounted.current||epoch!==notesEpoch.current||!notesScope.current.libraryInteractive||notesScope.current.owner!==review.owner)return;
      if(ok){Keyboard.dismiss();setCardNotesReview(review);}
      else setValidation('Saved progress notes could not be verified. Reload Cards before opening them again.');
    }).finally(()=>{notesOpening.current=false;if(notesMounted.current&&epoch===notesEpoch.current)setOpeningNotes(false);});
  });
  const closeCardNotes=()=>{++notesEpoch.current;notesReturnFocus.current=true;setCardNotesReview(null);};
  useLayoutEffect(()=>{
    if(cardNotesReview||!notesReturnFocus.current)return;
    notesReturnFocus.current=false;
    if(Platform.OS==='web'&&typeof document!=='undefined'&&document.visibilityState==='visible'){
      const frame=requestAnimationFrame(()=>{(notesButtonRef.current as unknown as {focus?:(opts:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});});
      return()=>cancelAnimationFrame(frame);
    }
  },[cardNotesReview]);
  const saveAgendaLink=async(card:ProjectCard,review:ProjectAgendaLinkReview,childGuard:()=>boolean,seed?:ChatProjectTaskLinkSeed)=>{
    const owner=projects.ownerId,day=today,zone=projects.timeZone,expected=cards;
    const seedCurrent=(existing:readonly ProjectCard[])=>!seed||!!verifyChatProjectTaskLinkSeed(seed,owner,day,zone,existing)&&review.action==='add'&&!!review.candidate&&chatProjectTaskLinkCandidateMatches(seed,review.candidate,owner)&&JSON.stringify(projectTaskLinkFromRow(review.candidate,owner))===JSON.stringify(review.link);
    const guard=()=>childGuard()&&focusScope.current.profileReady&&focusScope.current.owner===owner&&focusScope.current.today===day&&focusScope.current.zone===zone&&profileDayKey(new Date(),zone)===day&&seedCurrent(worksheetLive.current.cards);
    if(!guard()||review.original.id!==card.id||!await projects.verifyCurrent(expected)||!guard())return {ok:false,error:'The saved card or calendar changed. Reload it before trying again.'};
    let changed=false,blocker='';
    const ok=await write(existing=>{
      if(!seedCurrent(existing)){blocker='The saved card or link request changed. Nothing was linked.';return existing;}
      const result=applyProjectTaskLinkChange(existing,review.original,owner,review.link,review.action);
      if('error'in result){blocker=result.error;return existing;}
      changed=true;return result.cards;
    },guard);
    return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local card. Reload before retrying.':undefined)};
  };
  if(chatAgendaLink){
    const seed=chatAgendaLink,card=ready&&profileReady&&!projects.error?verifyChatProjectTaskLinkSeed(seed,projects.ownerId,today,projects.timeZone,cards):null;
    const verify=async()=>{
      const origin=worksheetLive.current;
      const current=()=>{const live=worksheetLive.current;return live.ready&&live.profileReady&&!live.saving&&live.cards===origin.cards&&live.owner===seed.owner&&live.day===seed.day&&live.zone===seed.zone&&profileDayKey(new Date(),seed.zone)===seed.day&&!!verifyChatProjectTaskLinkSeed(seed,live.owner,live.day,live.zone,live.cards);};
      return current()&&await origin.verify(origin.cards)&&current();
    };
    return <ChatProjectAgendaLinkReview key={seed.original.id+'-named-agenda-link'} seed={seed} card={card} ready={ready&&profileReady&&!projects.error} saving={saving}
      verify={verify} onChange={(review,guard)=>card?saveAgendaLink(card,review,guard,seed):Promise.resolve({ok:false,error:'The saved card changed. Nothing was linked.'})}
      onClose={onHome} onOpenCard={()=>{setFocusCard(seed.original.id);setDetailSection('overview');setOpenSavedAgendaLinks(seed.original.id);setValidation('');setChatAgendaLink(undefined);}}/>;
  }
  if(completionReview)return <ProjectCompletionReview key={completionReview.original.id+'-'+completionReview.completionAction} review={completionReview} stale={completionStale} saving={saving} error={completionError} onConfirm={()=>void confirmCompletion()} onCancel={()=>{if(!saving&&!completionLock.current){setCompletionReview(null);setCompletionError('');setValidation('');}}}/>;
  if(cardNotesReview)return <NamedCardNotesScreen key={JSON.stringify([cardNotesReview.owner,cardNotesReview.day,cardNotesReview.zone])} request={{kind:'all',window:'week',basis:'dated'}} candidates={cardNotesReview.library} day={cardNotesReview.day} origin="cards" stale={!notesCurrent(cardNotesReview)} onVerify={async()=>notesScope.current.review===cardNotesReview&&await verifyCardNotes(cardNotesReview)} onClose={closeCardNotes}/>;
  if(studyRecord)return <NamedStudyCreditScreen key={studyRecord.original.id} owner={studyRecord.owner} day={studyRecord.day} request={studyRecord.request} candidates={[studyRecord.original]} origin={studyRecord.origin} stale={!studyCurrent(studyRecord)} onVerify={()=>verifyStudyRecord(studyRecord)} onClose={()=>setStudyRecord(null)}/>;

  if(worksheet){
    const verify=async()=>{
      // Android's folder chooser may temporarily hold the ordinary profile
      // refresh. Wait only for the current matching calendar to be ready.
      for(let attempt=0;attempt<16;attempt++){
        const live=worksheetLive.current;
        if(live.owner!==worksheet.owner||live.day!==worksheet.day||live.zone!==worksheet.zone||profileDayKey(new Date(),live.zone)!==worksheet.day)return false;
        if(live.ready&&live.profileReady&&!live.saving){
          const matches=live.cards.filter(c=>c.id===worksheet.original.id);
          if(matches.length!==1||!verifyRecallWorksheetSeed(worksheet,matches[0],live.owner,live.day,live.zone)||!await live.verify(live.cards))return false;
          const after=worksheetLive.current,card=after.cards.find(c=>c.id===worksheet.original.id);
          return !!card&&after.ready&&after.profileReady&&!after.saving&&verifyRecallWorksheetSeed(worksheet,card,after.owner,after.day,after.zone)&&profileDayKey(new Date(),after.zone)===worksheet.day;
        }
        await new Promise(resolve=>setTimeout(resolve,125));
      }
      return false;
    };
    return <RecallWorksheetScreen key={worksheet.original.id} seed={worksheet} verify={verify} onBack={()=>{setWorksheetRestore({cardId:worksheet.original.id,view:worksheet.view});setRevealRevision(worksheet.original.id);setDetailSection('practice');setWorksheet(null);}}/>;
  }
  const renderSyllabusPlanner=(card:ProjectCard)=>card.kind==='exam'&&!card.completed&&!!card.chapters?.length&&
    <SyllabusStudyReview cards={cards} card={card} today={today} zone={projects.timeZone} saving={saving}
      initialSelection={chapterPlanSeed?.original.id===card.id?chapterPlanSeed.syllabusChapters:undefined} onDismissInitial={()=>setChapterPlanSeed(undefined)}
      onSave={async review=>{
        let blocker='';
        const owner=projects.ownerId,day=today,zone=projects.timeZone;
        const guard=()=>focusScope.current.profileReady&&focusScope.current.owner===owner&&focusScope.current.today===day&&focusScope.current.zone===zone&&profileDayKey(new Date(),zone)===day;
        if(!guard())return {ok:false,error:'The profile day or zone changed. Open a fresh study review.'};
        const ok=await write(existing=>{
          if(chapterPlanSeed?.original.id===card.id&&!verifyChatChapterPlanSeed(chapterPlanSeed,owner,day,zone,existing)){
            blocker='The saved chapters changed. Ask X for a fresh review. Nothing was saved.';return existing;
          }
          const result=applySyllabusReview(existing,card.id,review,day,zone);
          if('error'in result){blocker=result.error;return existing;}return result.cards;
        },guard);
        if(ok&&!blocker)setChapterPlanSeed(undefined);
        return {ok:ok&&!blocker,error:blocker||undefined};
      }}/>;
  return <ProjectDraftContext.Provider value={registerDraft}><View style={styles.root}>
    <BlueHourHeader title={archiveReview?(archiveReview.action==='archive'?"Archive card":"Restore card"):archivedCard?"Archived card":dueQueueOpen?"Recall practice":calendarVisible?"Card calendar":"Project cards"} back={{label:calendarVisible?'Cards':returnToLater?'Saved plan':returnToFreeAgenda?'Agenda':returnToCheckin||initialDeadlineSeed||initialRoadmapSeed||initialRevisionSeed||initialDueRecallSeed?'Chat':'Home',onPress:()=>calendarVisible?setCalendarOpen(false):askLeave(returnToLater?'return to saved plan':returnToFreeAgenda?'return to Agenda':returnToCheckin||initialDeadlineSeed||initialRoadmapSeed||initialRevisionSeed||initialDueRecallSeed?'return to Chat':'return Home',returnToFreeAgenda?onAgenda:onHome),disabled:saving||dueRoundActive||!!leave}}
      action={keyboardVisible?{label:'Hide keyboard',visibleLabel:'Done typing',onPress:()=>Keyboard.dismiss()}:(!missedSeedPending&&!calendarVisible&&!dueQueueOpen&&!folderOpen&&!editorOpen&&!archivedCard&&(!libraryOpen||libraryFilter!=='archived'))?{label:'New card',primary:libraryOpen,onPress:()=>askLeave('start a new card',beginNew),disabled:!ready||saving||!!leave}:undefined} />
    {ordinaryStale&&!leave&&<View style={styles.staleCardBanner} testID="stale-ordinary-card-banner">
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.staleCardMessage}>{ordinaryCalendarStale?changedCardCalendar:changedCardDraft}</Text>
      <Action label="Cancel" secondary disabled={saving} onPress={()=>{Keyboard.dismiss();setEditing(null);setChatDeadline(undefined);setValidation('');clearMoves();}}/>
    </View>}
    {leave&&<View style={styles.leavePanel} accessibilityRole="alert" testID="project-draft-leave"><Text accessibilityRole="header" style={styles.heading}>Leave this unfinished draft?</Text><Text style={styles.copy}>Your saved card will stay unchanged. The current unsaved choices will be lost if you {leave.label}.</Text><Action label="Keep editing" onPress={()=>setLeave(null)}/><Action label="Discard draft and continue" danger onPress={discardAndLeave}/></View>}
    {detailOpen&&!leave&&<FocusedSectionTabs label="Card sections" selected={detailSection} disabled={saving}
      sections={[{id:'overview',label:'Overview',accessibleLabel:'Card overview'},{id:'plan',label:'Plan',accessibleLabel:'Card plan'},{id:'practice',label:'Practise',accessibleLabel:'Card practice'},{id:'records',label:'Records',accessibleLabel:'Card records'}]}
      onSelect={next=>{if(next!==detailSection)askLeave('switch card sections',()=>{setValidation('');setDetailSection(next);});}}/>}
    {folderOpen&&ready?<View style={[styles.folderStage,leave&&styles.hidden]} accessibilityElementsHidden={!!leave} importantForAccessibility={leave?'no-hide-descendants':'auto'} aria-hidden={!!leave}>
      <FolderEvidenceReview key={'folder-'+draftReset} projects={projects} today={today} onClose={()=>askLeave('close the folder review',openLibrary)}/>
    </View>:<ScrollView ref={scroll} scrollEventThrottle={16} onScroll={({nativeEvent})=>{if(libraryOpen&&restoringOffset.current===null)libraryOffset.current=nativeEvent.contentOffset.y;}} onContentSizeChange={()=>{if(restoringOffset.current!==null)scroll.current?.scrollTo({y:restoringOffset.current,animated:false});}} style={leave?styles.hidden:undefined} accessibilityElementsHidden={!!leave} importantForAccessibility={leave?'no-hide-descendants':'auto'} aria-hidden={!!leave} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {missedSeedPending&&<View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>Checking saved recall results</Text><Text style={styles.copy}>Waiting for your saved cards and profile calendar. No practice has started.</Text></View>}
      {libraryOpen&&libraryFilter!=='archived'&&<View style={styles.libraryTools} testID="card-library-tools">
      <Action label={returnToLater?"Back to saved plan":returnToTimeline?"Back to Timeline":"Open Agenda"} visibleLabel={returnToLater?"Saved plan":returnToTimeline?"Timeline":"Agenda"} compact secondary onPress={()=>askLeave(returnToLater?'return to saved plan':'open Agenda',onAgenda)} disabled={saving}/>
      {ready&&<Action label="Open card calendar" visibleLabel="Calendar" compact secondary disabled={saving||!profileReady} onPress={()=>setCalendarOpen(true)}/>}
      {ready&&(cards.length>0||folderPickerAvailable())&&<Action label="Check project files" visibleLabel="File clues" compact secondary onPress={()=>setFolderOpen(true)} disabled={saving}/>}
      {ready&&<Action label="Review progress notes" visibleLabel={openingNotes?"Checking…":"Notes"} controlRef={notesButtonRef} compact secondary onPress={openCardNotes} disabled={!libraryInteractive||!profileReady||openingNotes}/>}</View>}
      {ready&&libraryOpen&&libraryFilter==='archived'&&<Action label="Review progress notes" visibleLabel={openingNotes?"Checking…":"Progress notes"} controlRef={notesButtonRef} secondary onPress={openCardNotes} disabled={!libraryInteractive||!profileReady||openingNotes}/>}
      {!!focusCard&&!archivedCard&&!dueQueueOpen&&!folderOpen&&!editorOpen&&!focusedChapterPlan&&<View style={styles.row}><Action label={calendarOpen?"Back to card calendar":"Show all cards"} secondary onPress={()=>askLeave(calendarOpen?'return to card calendar':'show all cards',openLibrary)} disabled={saving}/><Action label={returnToLater?"Back to saved plan":returnToTimeline?"Back to Timeline":"Open Agenda"} secondary onPress={()=>askLeave(returnToLater?'return to saved plan':'open Agenda',onAgenda)} disabled={saving}/></View>}
      {ready && !dueQueueOpen && !editorOpen && !!focusCard && !shownCards.length && !archivedCard && <Text accessibilityLiveRegion="polite" style={styles.muted}>This card is no longer available.</Text>}
      {!!projects.reminderStatus && (!deadlineReview||projects.reminderStatus.tone==='warning') && ((!archiveReview&&!archivedCard)||projects.reminderStatus.tone==='warning') && (!detailOpen||detailSection!=='plan'||shownCards[0]?.kind!=='exam'||shownCards[0]?.completed) && <StudyReminderNotice status={projects.reminderStatus}/>}
      {!!error && (!projects.recovery||editorOpen||dueQueueOpen||calendarVisible) && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!ready&&!projects.recovery&&<Text style={styles.muted}>{error ? 'Cards unavailable.' : 'Loading cards…'}</Text>}
      {!ready&&!!error&&!projects.recovery&&<><Text style={styles.copy}>Your saved bytes have not been replaced. Export Plans and notes from Your data & privacy in Settings to keep a private copy.</Text><Action label="Try again" onPress={retryLoad} disabled={saving}/></>}
      {(!!projects.recovery||!!projects.retainedCopy||!!projects.recoveryNotice)&&!editorOpen&&!detailOpen&&!dueQueueOpen&&!calendarVisible&&<ProjectCardRecoveryPanel projects={projects}/>}
      {folderOpen&&<Action label="Show all cards" secondary onPress={()=>askLeave('return to cards',openLibrary)} disabled={saving}/>}
      {calendarVisible&&<CardCalendarScreen projects={projects} today={today} profileReady={profileReady} choice={calendarChoice} onChoice={setCalendarChoice} onClose={()=>setCalendarOpen(false)} onOpen={(id,type,stepId)=>{setArchiveNotice('');setValidation('');setFocusCard(id);setDetailSection(type==='check-in'?'overview':'plan');setCalendarTarget(type==='target'&&stepId?{cardId:id,stepId}:null);setRevealLearningPath(type==='target'?id:null);setRevealRevision(null);}}/>}
      {ready&&libraryOpen&&libraryFilter!=='archived'&&hasRecall&&<View style={styles.card}>
        <View style={styles.detailHeadingRow}><QuestArtBadge id="cards" tone={semantic.prayer}/><Text style={[styles.heading,{flex:1,minWidth:0}]}>Recall practice</Text></View>
        <Text style={styles.copy}>{dueTotal?dueTotal+' due across '+dueRows.length+(dueRows.length===1?' saved card.':' saved cards.'):'Nothing is due today.'}</Text>
        <View style={styles.row}><Action label="Open today's recall queue" primary disabled={saving} onPress={()=>{setMissedScope(null);setWeekOpen(false);setDueQueueOpen(true);setDueCardId(null);setDueRoundActive(false);}}/>
        <Action label="View recall week" disabled={saving} onPress={()=>{setMissedScope(null);setForecastScope(null);setWeekOpen(true);setDueQueueOpen(true);setDueCardId(null);setDueRoundActive(false);}}/></View>
        {!!missedTotal&&<Action label={'Revisit missed questions ('+missedTotal+')'} disabled={saving||!profileReady} onPress={()=>{setMissedScope({owner:projects.ownerId,day:today,zone:projects.timeZone});setForecastScope(null);setWeekOpen(false);setDueQueueOpen(true);setDueCardId(null);setDueRoundActive(false);}}/>}
      </View>}
      {dueQueueOpen&&<>
        {!dueCardId&&<View style={styles.recallNav}>
          <View style={styles.recallNavCell}><Action secondary label="Close recall queue" disabled={saving||dueRoundActive} onPress={leaveDueQueue}/></View>
          <View style={styles.recallNavCell}><Action label={missedScope||weekOpen?"Today's recall queue":"View recall week"} disabled={saving} onPress={()=>{setForecastScope(null);if(missedScope){setMissedScope(null);setWeekOpen(false);}else setWeekOpen(value=>!value);}}/></View>
        </View>}
        {!dueCardId&&(missedScope?(missedStale?<Text accessibilityLiveRegion="polite" style={styles.error}>The account or profile calendar changed. Close this review and reopen it.</Text>:<DueRecallQueuePanel mode="missed" rows={missedReview.rows} unverified={missedReview.unverified} disabled={saving||!profileReady} onOpen={id=>{if(!missedStale&&missedReview.rows.some(row=>row.id===id)){setDueCardId(id);setDueRoundActive(false);}}}/>):weekOpen?<RecallWeekPanel week={weekRows} selectedDay={weekDay} onSelectDay={setWeekDay} disabled={!ready||saving||!profileReady} onOpen={(id,day)=>{if(profileReady&&weekRows.some(entry=>entry.day===day&&entry.rows.some(row=>row.id===id))){setForecastScope({day,anchor:today,zone:projects.timeZone,owner:projects.ownerId});setDueCardId(id);setDueRoundActive(false);}}} />:
          <DueRecallQueuePanel rows={dueRows} disabled={!ready||saving} onOpen={id=>{if(dueRows.some(row=>row.id===id)){setForecastScope(null);setDueCardId(id);setDueRoundActive(false);}}}/>)}
        {!!dueCardId&&<>
          <Action secondary label={missedScope?"Back to missed review":weekOpen?"Back to recall week":"Back to recall queue"} disabled={saving||dueRoundActive} onPress={()=>{setForecastScope(null);setDueCardId(null);setDueRoundActive(false);}}/>
          {dueRoundActive&&<Text style={styles.muted}>End or save this round before switching cards.</Text>}
          {!ready||!dueCard||missedStale?<Text accessibilityLiveRegion="polite" style={styles.error}>This saved recall card is no longer available. Return to the queue.</Text>:<View style={styles.card}>
            <Text style={styles.label}>{dueCard.kind==='exam'?'Exam':'Project'} · {missedScope?'Missed recall':'Recall queue'}</Text>
            <Text style={styles.heading} accessibilityRole="header">{dueCard.title}</Text>
            <Text style={styles.copy}>{missedScope?'Choose current questions from the latest saved missed answers.':forecastScope?('Selected recall date: '+formatProjectDate(forecastScope.day)+'. '+(forecastScope.day===forecastScope.anchor?'Today includes overdue and unreviewed questions.':'Only questions on this date are included.')):((dueRows.find(row=>row.id===dueCard.id)?.due??0)+' due today.')} Your questions, answers and review dates are saved only on this device.</Text>
            {renderRevisionPractice(dueCard,true)}
            <Action label="Open full card" disabled={saving||dueRoundActive} onPress={()=>{setForecastScope(null);setMissedScope(null);setDueQueueOpen(false);setDueCardId(null);setDueRoundActive(false);setFocusCard(dueCard.id);setDetailSection('practice');}}/>
          </View>}
        </>}
      </>}
      {ready&&libraryOpen&&!!archiveNotice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{archiveNotice}</Text>}
      {ready&&libraryOpen&&<ProjectCardLibrary cards={projects.allCards} today={profileReady?today:null} filter={libraryFilter} query={libraryQuery} sort={librarySort} page={libraryPage} onSort={setLibrarySort} onPage={changeLibraryPage} onLayout={event=>{libraryTop.current=event.nativeEvent.layout.y;}} reloadDisabled={!libraryReady} onReload={reloadLibrary} peerChanged={libraryPeerChanged} onFilter={setLibraryFilter} onQuery={value=>{setLibraryQuery(value);libraryOffset.current=0;}} disabled={!libraryInteractive} preparing={libraryHydrating||!librarySettled||libraryReloadPending} onOpen={(id,match)=>{if(!libraryInteractive||libraryPeerChangedRef.current||libraryReloadLock.current)return;const selected=cards.find(card=>card.id===id),chapter=match?.kind==='chapter',step=match?.kind==='learning-step';setArchiveNotice('');setValidation('');setFocusCard(id);setDetailSection(libraryFilter==='followups'?'overview':selected?.focusSession?'practice':selected&&(chapter||step)?'plan':'overview');setRevealSyllabus(chapter?id:null);setRevealLearningPath(step?id:null);setRevealRevision(null);}}/>}
      {archiveReview&&<ProjectArchivePanel key={archiveReview.original.id+'-'+archiveReview.action} card={archiveReview.original} mode={archiveReview.action} ready={ready&&profileReady} stale={archiveStale} saving={saving} onAction={()=>void confirmArchive()} onCancel={()=>{setArchiveReview(null);setValidation('');}}/>}
      {!archiveReview&&ready&&archivedCard&&<ProjectArchivePanel key={archivedCard.id} card={archivedCard} mode="view" ready={ready&&profileReady} saving={saving} onAction={()=>openArchiveReview(archivedCard,'restore')} onStudyRecord={()=>openStudyRecord(archivedCard,'archive')} studyRecordDisabled={openingStudy||!profileReady} onCancel={()=>{openLibrary();setCalendarOpen(false);setLibraryFilter('archived');}}/>}
      {!!roadmapNotice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{roadmapNotice}</Text>}
      {!!revisionNotice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{revisionNotice}</Text>}
      {revisionEditor&&<View style={styles.card}>
        <Text style={styles.heading}>Recall cards for {revisionEditor.original.title}</Text>
        <RevisionBatchEditor card={cards.find(card=>card.id===revisionEditor.id)??revisionEditor.original} owner={projects.ownerId} today={today} zone={projects.timeZone}
          ready={ready&&cards.filter(card=>card.id===revisionEditor.id).length===1} saving={saving} initialSeed={revisionEditor.seed}
          onClose={()=>{setFocusCard(revisionEditor.id);setDetailSection('practice');setRevealRevision(revisionEditor.id);setRevisionEditor(null);setRevisionNotice('Recall card review closed. Nothing was saved.');}}
          onSave={async review=>{const result=await saveRevisionBatch(review);if(result.ok){setFocusCard(review.original.id);setDetailSection('practice');setRevealRevision(review.original.id);setRevisionEditor(null);setRevisionNotice('Recall cards saved. Start a practice round whenever you like.');}return result;}}/>
      </View>}
      {chatRoadmap&&<View style={styles.roadmapStage}>
        <Text style={styles.heading}>Learning roadmap for {chatRoadmap.original.title}</Text>
        <LearningRoadmapEditor card={cards.find(card=>card.id===chatRoadmap.original.id)??chatRoadmap.original} owner={projects.ownerId} today={today} zone={projects.timeZone}
          ready={ready&&cards.some(card=>card.id===chatRoadmap.original.id)} saving={saving} initialSeed={chatRoadmap}
          onClose={()=>{setChatRoadmap(undefined);setRoadmapNotice('Roadmap closed. Nothing was saved.');}}
          onSave={async review=>{const result=await saveLearningRoadmap(review);if(result.ok){setFocusCard(review.original.id);setDetailSection('plan');setRevealLearningPath(review.original.id);setChatRoadmap(undefined);setRoadmapNotice('Learning roadmap saved. No tasks or rewards were added.');}return result;}}/>
      </View>}
      {editing && <View style={styles.card} testID={checkInOnly?'card-check-in-review':nextStepOnly?'card-next-step-review':projectDateOnly?'project-date-review':ordinaryReview?'ordinary-card-editor':undefined}>
        {!deadlineReview&&!roadmapDeadlineReview&&<>
        <Text accessibilityRole="header" style={styles.heading}>{checkInOnly?(editing.onlyCheckIn?'Review X check-in':'Review check-in from Chat'):nextStepOnly?'Review next step from Chat':chatDeadline?'Review '+deadlineKind+' date from Chat':editing.id ? 'Edit card' : 'New card'}</Text>
        {chatDeadline&&!checkInOnly&&<Text style={styles.muted}>Current date: {chatDeadline.original.dueDate?formatProjectDate(chatDeadline.original.dueDate):'Not set'}. {nextStepOnly?'Only the next step can change.':projectDateOnly?(roadmapConflicts?.length?'Only the project date and explicitly reviewed personal target dates can change.':'Only the project date can change.'):'Only the exam date and reviewed study moves can change.'}</Text>}
        {chatDeadlineStale&&<Text accessibilityLiveRegion="polite" style={styles.error}>The saved {deadlineKind} or profile calendar changed. Cancel and open a fresh review. Nothing was saved.</Text>}
        {checkInOnly&&checkInOriginal?<View style={styles.ordinaryFields}>
          <View style={[styles.editorIdentity,deadlineKind==='exam'?styles.examHero:styles.projectHero]}>
            <Text style={styles.label}>{deadlineKind==='exam'?'EXAM':'PROJECT'}</Text>
            <Text style={styles.heading}>{checkInOriginal.title}</Text>
            <Text style={styles.muted}>Current check-in: {checkInOriginal.checkInOn?formatProjectDate(checkInOriginal.checkInOn):'Not set'}</Text>
            <Text style={styles.muted}>Deadline: {checkInOriginal.dueDate?formatProjectDate(checkInOriginal.dueDate):'Not set'}. Only the check-in date can change.</Text>
          </View>
          <ProjectCheckInField initialOpen value={editing.form.checkInOn} today={today} disabled={saving||chatDeadlineStale||ordinaryStale||!profileReady} onChange={checkInOn=>updateForm({checkInOn})}/>
        </View>:ordinaryReview?<View style={styles.ordinaryFields}>
          <View style={[styles.editorIdentity,editing.form.kind==='exam'?styles.examHero:styles.projectHero]}>
            <View style={styles.detailHeadingRow}><QuestArtBadge id={editing.form.kind==='exam'?'cards':'plan'} tone={editing.form.kind==='exam'?semantic.plan:semantic.care}/><View style={styles.detailHeadingCopy}><Text style={styles.label}>{editing.form.kind==='exam'?'EXAM':'PROJECT'}</Text><Text style={styles.copy}>{editing.form.kind==='exam'?'Prepare for an exam':'Work toward a goal'}</Text></View></View>
            <View style={styles.editorTypeRow}>
              {(['exam','project'] as const).map(kind=><Pressable key={kind} accessibilityRole="button" accessibilityLabel={kind==='exam'?'Exam':'Project'} aria-pressed={editing.form.kind===kind} accessibilityState={{selected:editing.form.kind===kind,disabled:saving||ordinaryStale}} disabled={saving||ordinaryStale}
                onPress={()=>updateForm({kind})} style={[styles.action,styles.editorType,editing.form.kind===kind?styles.primary:styles.secondaryAction,saving||ordinaryStale?styles.disabled:undefined]}><Text style={editing.form.kind===kind?styles.primaryText:styles.secondaryText}>{kind==='exam'?'Exam':'Project'}</Text></Pressable>)}
            </View>
            <Text style={styles.label}>Name</Text>
            <TextInput accessibilityLabel="Card name" value={editing.form.title} onChangeText={title=>updateForm({title})} placeholder={editing.form.kind==='exam'?'e.g. Networks exam':'e.g. Portfolio website'} placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={100} editable={!saving&&!ordinaryStale}/>
          </View>
          <View style={[styles.editorSection,styles.editorDate]}><Text style={styles.editorDateLabel}>Deadline (optional)</Text>
            <TextInput accessibilityLabel="Deadline" value={editing.form.dueDate} onChangeText={dueDate=>updateForm({dueDate})} placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={10} editable={!saving&&!ordinaryStale}/>
            {validProjectDate(today)&&<View style={styles.editorTypeRow}>
              {([{label:'Today',value:today},{label:'Tomorrow',value:new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10)},{label:'Clear date',value:''}]).map(choice=><Pressable key={choice.label} accessibilityRole="button" accessibilityLabel={choice.label} disabled={saving||ordinaryStale||!profileReady} accessibilityState={{disabled:saving||ordinaryStale||!profileReady}} onPress={()=>updateForm({dueDate:choice.value})} style={[styles.action,styles.editorDateAction,styles.secondaryAction,saving||ordinaryStale?styles.disabled:undefined]}><Text style={styles.secondaryText}>{choice.label}</Text></Pressable>)}
            </View>}
            <Text style={styles.muted}>{validProjectDate(editing.form.dueDate)?formatProjectDate(editing.form.dueDate):editing.form.dueDate?'Use a real date.':'Leave blank for an open-ended goal.'}</Text>
            <View style={styles.importanceRow}><Pressable accessibilityRole="checkbox" accessibilityLabel="Mark card important" aria-checked={editing.form.important===true} accessibilityState={{checked:editing.form.important===true,disabled:saving||ordinaryStale}}
              disabled={saving||ordinaryStale} onPress={()=>updateForm({important:editing.form.important!==true})}
              style={[styles.action,styles.importanceAction,editing.form.important===true&&styles.importanceSelected,saving||ordinaryStale?styles.disabled:undefined]}>
              <Text style={styles.importanceLabel}>{editing.form.important===true?'✓ Important':'☆ Mark important'}</Text>
            </Pressable>
            <Text style={styles.importanceHint}>Earlier deadlines stay first.</Text></View>
          </View>
          <View style={[styles.editorSection,styles.editorNext]}><Text style={styles.editorNextLabel}>Next step (optional)</Text>
            <TextInput accessibilityLabel="Next step" value={editing.form.nextStep} onChangeText={nextStep=>updateForm({nextStep})} placeholder={editing.form.kind==='exam'?'e.g. Review subnetting':'e.g. Sketch the first screen'} placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={200} editable={!saving&&!ordinaryStale}/>
            <Text style={styles.muted}>One small step. This does not create an Agenda task.</Text>
          </View>
          <ProjectCheckInField key={editing.id??'new'} value={editing.form.checkInOn} today={today} disabled={saving||ordinaryStale||!profileReady} onChange={checkInOn=>updateForm({checkInOn})}/>
        </View>:<>
        {(projectDateOnly||nextStepOnly)?<View style={styles.field}><Text style={styles.label}>{deadlineKind==='project'?'Project':'Exam'}</Text><Text style={styles.copy}>{editing.form.title}</Text>{nextStepOnly?<Text style={styles.muted}>Current next step: {chatDeadline.original.nextStep||'Not set'}</Text>:!!editing.form.nextStep&&<Text style={styles.muted}>Next: {editing.form.nextStep}</Text>}</View>:<>
        <Text style={styles.label}>Card type: {editing.form.kind === 'exam' ? 'Exam' : 'Project'}</Text>
        <View style={styles.row}>
          <Action label="Exam" onPress={() => updateForm({ kind: 'exam' })} primary={editing.form.kind === 'exam'} disabled={!!chatDeadline} />
          <Action label="Project" onPress={() => updateForm({ kind: 'project' })} primary={editing.form.kind === 'project'} disabled={!!chatDeadline} />
        </View>
        <Text style={styles.label}>Name</Text>
        <TextInput accessibilityLabel="Card name" value={editing.form.title} onChangeText={title => updateForm({title})}
          placeholder="e.g. NCST exam" placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={100} editable={!saving&&!chatDeadline} /></>}
        {!nextStepOnly&&<><Text style={styles.label}>{chatDeadline?'Deadline':'Deadline (optional)'}</Text>
        <TextInput accessibilityLabel="Deadline" value={editing.form.dueDate} onChangeText={dueDate => updateForm({dueDate})}
          placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={styles.input} maxLength={10} editable={!saving} /></>}
        {!projectDateOnly&&<><Text style={styles.label}>{nextStepOnly?'New next step':'Next step (optional)'}</Text>
        <TextInput accessibilityLabel="Next step" value={editing.form.nextStep} onChangeText={nextStep => updateForm({nextStep})}
          placeholder="e.g. Practice recursion questions" placeholderTextColor={theme.colors.textMuted} style={[styles.input,nextStepOnly&&styles.multiline]} multiline={nextStepOnly} maxLength={200} editable={!saving&&(!chatDeadline||nextStepOnly)} /></>}
        </>}
        {!!roadmapConflicts?.length&&<View style={[styles.editorSection,styles.editorDate]} testID="roadmap-deadline-conflict-summary">
          <Text style={styles.editorDateLabel}>{roadmapConflicts.length} open roadmap target{roadmapConflicts.length===1?'':'s'} after the new deadline</Text>
          <Text style={styles.muted}>Review which personal dates to keep or move before saving. Nothing changes yet.</Text>
        </View>}
        {!!conflicts.length && <View style={styles.field}>
          <Text style={styles.label}>Study sessions after the new deadline</Text>
          <Text style={styles.muted}>Choose a new date for each unfinished session. Review them together with the exam date before anything changes.</Text>
          {conflicts.map(session => <View key={session.id} style={styles.entry}>
            <Text style={styles.copy}>{formatProjectDate(session.day)} · {session.topic || 'Study session'} · {session.minutes} min</Text>
            {(session.plannedTime||session.reminderTime)&&<Text style={styles.muted}>Old time: {session.plannedTime??session.reminderTime}{session.reminderTime?' · Reminder will be removed':''}. Pick a new time later if you want one.</Text>}
            {editing.form.kind==='exam'&&!editCard?.completed&&<>
              <Text style={styles.label}>New study date</Text>
              <TextInput accessibilityLabel={`New date for ${session.topic||'Study session'} on ${session.day}`} value={moveDates[session.id]??''}
                onChangeText={day=>{setMoveDates(prev=>({...prev,[session.id]:day}));setDeadlineReview(null);setValidation('');}}
                placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={styles.input} editable={!saving&&!ordinaryStale&&!chatDeadlineStale} maxLength={10}/>
              <Action label={`Use exam date for ${session.topic||'Study session'}`} disabled={saving||ordinaryStale||chatDeadlineStale}
                onPress={()=>{setMoveDates(prev=>({...prev,[session.id]:editing.form.dueDate.trim()}));setDeadlineReview(null);setValidation('');}}/>
            </>}
          </View>)}
        </View>}
        </>}
        {deadlineReview&&<View style={styles.field} testID="deadline-move-review">
          <Text style={styles.heading} accessibilityRole="header">Review exam and study changes</Text>
          <View style={[styles.editorSection,styles.editorDate]}>
            <Text style={styles.editorDateLabel}>{deadlineReview.next.title}</Text>
            <Text style={styles.copy}>Exam: {formatProjectDate(deadlineReview.original.dueDate)||'No date'} → {formatProjectDate(deadlineReview.next.dueDate)}</Text>
            {deadlineReview.next.title!==deadlineReview.original.title&&<Text style={styles.muted}>Name changed from {deadlineReview.original.title}.</Text>}
            {deadlineReview.next.important!==deadlineReview.original.important&&<Text style={styles.muted}>Importance: {deadlineReview.next.important===true?'Important':'Normal'}</Text>}
            {deadlineReview.next.nextStep!==deadlineReview.original.nextStep&&<Text style={styles.muted}>Next step: {deadlineReview.next.nextStep||'Cleared'}</Text>}
          </View>
          <DeadlineMoveLoadPanel load={deadlineReview.load} stale={deadlineLoadStale}/>
          <Text style={styles.label}>Study sessions moving</Text>
          {studySessionsAfterDeadline(deadlineReview.original,deadlineReview.next.dueDate).map(session=><View style={[styles.editorSection,styles.editorNext]} key={session.id}>
            <Text style={styles.copy}>{session.topic||'Study session'} · {session.minutes} min</Text>
            <Text style={styles.muted}>{formatProjectDate(session.day)} → {formatProjectDate(deadlineReview.dates[session.id].trim())}</Text>
            <Text style={styles.muted}>{session.reminderTime?'Old reminder and time removed.':session.plannedTime?'Old planned time removed.':'No time or reminder added.'}</Text>
          </View>)}
          <Text style={styles.muted}>Completed study and other sessions stay unchanged. These moves and the exam date save together.</Text>
          {chatDeadlineStale&&<Text accessibilityLiveRegion="polite" style={styles.error}>The saved exam or profile calendar changed. Cancel and open a fresh review. Nothing was saved.</Text>}
          <Action label="Confirm exam and study moves" primary disabled={saving||!ready||chatDeadlineStale||ordinaryStale||deadlineLoadStale} onPress={()=>void confirmDeadline()}/>
          <View style={styles.row}><Action label="Back to date choices" secondary disabled={saving||ordinaryStale||chatDeadlineStale} onPress={()=>setDeadlineReview(null)}/>{!ordinaryStale&&<Action label="Cancel" disabled={saving} onPress={()=>{setEditing(null);setChatDeadline(undefined);setValidation('');clearMoves();}}/>}</View>
        </View>}
        {roadmapDeadlineReview&&<RoadmapDeadlinePanel original={roadmapDeadlineReview.original} value={roadmapDeadlineReview.value} rows={roadmapDeadlineReview.rows} today={roadmapDeadlineReview.day} stale={roadmapDeadlineStale||ordinaryStale||chatDeadlineStale} saving={saving} onConfirm={choices=>void confirmRoadmapDeadline(choices)}
          onBack={()=>{setRoadmapDeadlineReview(null);setValidation('');}} onCancel={()=>{setEditing(null);setChatDeadline(undefined);setValidation('');clearMoves();}}/>}
        {!!validation && <Text accessibilityLiveRegion="polite" style={styles.error}>{validation}</Text>}
        {!deadlineReview&&!roadmapDeadlineReview&&<View style={ordinaryReview?styles.editorFooter:styles.row}>
          <Action label={saving ? 'Saving…' : conflicts.length?'Review exam and study moves':roadmapConflicts?.length?'Review affected roadmap targets':checkInOnly?(editing.form.checkInOn?'Save check-in date':'Clear check-in date'):nextStepOnly?'Save next step':chatDeadline?'Save '+deadlineKind+' date':'Save card'} primary comfortable={checkInOnly} disabled={saving||!ready||chatDeadlineStale||ordinaryStale} onPress={() => void saveCard()} />
          {!ordinaryStale&&<Action label="Cancel" comfortable={checkInOnly} disabled={saving} onPress={() => { setEditing(null);setChatDeadline(undefined); setValidation(''); clearMoves(); }} />}
        </View>}
      </View>}
        {progress&&<View style={styles.card} testID={progress.seed&&!progress.fileSource&&!reportedMode?'chat-card-progress-review':'project-progress-editor'}><Text accessibilityRole="header" style={styles.heading}>{progress.fileSource?'Review note from your file':progress.fileChatSeed?'Review file for saved card':reportedMode?'Log study outside the planner':progress.seed?'Review progress note from Chat':'Log progress'}</Text><Text style={styles.muted}>{reportedMode?((progress.original??progress.seed?.original)?.kind==='exam'?'Exam · ':'Project · '):''}{progress.seed?.original.title??cards.find(card=>card.id===progress.id)?.title??'Saved card'}</Text>
          <Text style={styles.muted}>{reportedMode?'Your own estimate, separate from checked study and focus timers. No tasks or rewards change.':'A note only. Your deadline, tasks and rewards stay the same.'}</Text>
          {reportedMode&&<View style={[styles.editorSection,styles.editorStudyMinutes]}><Text style={styles.editorStudyMinutesLabel}>How many minutes?</Text><TextInput accessibilityLabel="Self-reported study minutes" value={progress.reportedMinutes} onChangeText={reportedMinutes=>{setProgress({...progress,reportedMinutes});setValidation('');}} style={styles.input} maxLength={4} keyboardType="numeric" placeholder="e.g. 45" editable={!saving&&!progressStale}/><Text style={styles.copy}>Whole minutes, 1–1440. Do not enter the same work twice.</Text>{!!progress.reportedMinutes&&!progressMinutesValid&&<Text accessibilityRole="alert" style={styles.error}>Enter whole study minutes from 1 to 1440.</Text>}</View>}
          {canChooseProgressDate&&!fileReviewOpen?<View style={[styles.editorSection,styles.editorDate]} testID="progress-note-date">
            <Text style={styles.editorDateLabel}>{reportedMode?'Date studied':'Date of your note'}</Text>
            {progress.noteDate===undefined?<><Text style={styles.copy}>{formatProjectDate(progress.day)} · Today</Text><Action label="Record an earlier day" secondary disabled={saving||progressStale} onPress={()=>{setProgress({...progress,noteDate:new Date(Date.parse(progress.day+'T00:00:00Z')-86400000).toISOString().slice(0,10)});setValidation('');}}/></>:<>
              <TextInput accessibilityLabel={reportedMode?"Date studied":"Date of progress note"} value={progress.noteDate} onChangeText={noteDate=>{setProgress({...progress,noteDate});setValidation('');}} style={styles.input} maxLength={10} placeholder="YYYY-MM-DD" editable={!saving&&!progressStale}/>
              {progressDateValid?<Text style={styles.copy}>Dated {formatProjectDate(progressNoteDate)} · recorded {formatProjectDate(progress.day)}.</Text>:<Text accessibilityRole="alert" style={styles.error}>Choose a real note date no later than today.</Text>}
              {!reportedMode&&<Text style={styles.muted}>Your own recollection, not a measured study session.</Text>}
              <Action label="Use today instead" secondary disabled={saving||progressStale} onPress={()=>{setProgress({...progress,noteDate:undefined});setValidation('');}}/>
            </>}
          </View>:<Text style={styles.muted}>{formatProjectDate(progress.day)}</Text>}
          {progressStale&&<Text accessibilityLiveRegion="polite" style={styles.error}>The saved card or profile calendar changed. Cancel and open a fresh review. Nothing was saved.</Text>}
          {progress.fileChatSeed&&!selectedTextPickerAvailable()&&<Text style={styles.muted}>This build cannot choose a local text file. You can type a note instead; nothing has been read.</Text>}
          {!reportedMode&&!progress.seed&&progress.noteDate===undefined&&selectedTextPickerAvailable()&&fileOriginalCurrent&&<SelectedTextEvidence
            key={progress.entryId} scope={fileReviewScope} open={fileReviewOpen} onOpen={setFileReviewOpen}
            disabled={saving||progressStale||!!progress.note.trim()} onChoose={(line,captured)=>{
             if(captured!==fileReviewScope||!progress.original||!fileOriginalCurrent||progressStale||!validChatProgressNote(line))return;
             const seed:ChatCardProgressSeed={owner:progress.owner,day:progress.day,zone:progress.zone,original:progress.original,progressNote:line};
             if(!verifyChatCardProgressSeed(seed,projects.ownerId,today,projects.timeZone,cards)){setValidation('The saved card changed. Open a fresh review. Nothing was saved.');return;}
             setProgress({...progress,note:line,seed,fileSource:true});setValidation('');
            }}/> }
          {fileReviewOpen&&!fileOriginalCurrent&&<><Text style={styles.error}>This saved card changed. Reopen the progress editor to review a file.</Text><Action label="Cancel file review" onPress={()=>setFileReviewOpen(false)}/></>}
          {!fileReviewOpen&&<>
          {progress.fileSource&&<Text style={styles.muted}>Only this reviewed note will be stored with your card. You can edit it before saving.</Text>}
          {reportedMode&&<Text style={styles.heading}>What did you study?</Text>}
          <TextInput accessibilityLabel="Progress note" value={progress.note} onChangeText={note => {setValidation('');setProgress({...progress,note});}}
            placeholder={reportedMode?"What did you study?":"What moved forward? What got in the way?"} placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, styles.multiline]} maxLength={400} editable={!saving&&!progressStale} multiline />
          <View style={styles.row}>
            <Action label={reportedMode?"Save self-reported study":"Save progress"} visibleLabel={reportedMode?"Save study log":undefined} comfortable={reportedMode} stretch={reportedMode} primary disabled={!validChatProgressNote(progress.note)||!progressDateValid||!progressMinutesValid||saving||!ready||progressStale} onPress={() => void saveProgress()} />
            <Action label={reportedMode?"Cancel study log":"Cancel note"} visibleLabel={reportedMode?"Cancel":undefined} comfortable={reportedMode} disabled={saving} onPress={() => {setProgress(null);setValidation('');}} />
          </View></>}
        </View>}
      {!!completionNotice&&!editorOpen&&detailSection==='overview'&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{completionNotice}</Text>}
      {!!progressNotice&&!editorOpen&&!recordReviewActive&&detailSection==='records'&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{progressNotice}</Text>}
      {!editing && !!validation && <Text accessibilityLiveRegion="polite" style={styles.error}>{validation}</Text>}

      {sortProjectCards(chatRoadmap||revisionEditor||dueQueueOpen||folderOpen?[]:shownCards).map((card: ProjectCard) => <View key={card.id+'-'+draftReset} testID="project-card-detail" style={[styles.card,editorOpen&&styles.hidden]} accessibilityElementsHidden={editorOpen} importantForAccessibility={editorOpen?'no-hide-descendants':'auto'} aria-hidden={editorOpen}>
        <View style={[styles.detailHero,(focusedChapterPlan||detailSection==='records'||detailSection==='practice'&&(revisionOpen||!!card.focusSession))&&styles.compactRecallHero,card.completed?styles.doneHero:card.kind==='exam'?styles.examHero:styles.projectHero]}>
          <View style={styles.detailHeadingRow}><QuestArtBadge id={card.completed?'achievements':card.kind==='exam'?'cards':'plan'} tone={card.completed?semantic.done:card.kind==='exam'?semantic.plan:semantic.care} inset/><View style={styles.detailHeadingCopy}><Text style={[styles.label,card.completed?styles.doneInk:card.kind==='exam'?styles.examInk:styles.projectInk]}>{card.kind === 'exam' ? 'Exam' : 'Project'}{card.completed ? ' · Complete' : ''}</Text>
          <Text style={[styles.detailHeading,(focusedChapterPlan||detailSection==='records'||detailSection==='practice'&&(revisionOpen||!!card.focusSession))&&styles.compactRecallTitle,card.completed?styles.doneInk:card.kind==='exam'?styles.examInk:styles.projectInk]} accessibilityRole="header">{card.title}</Text></View></View>
          {!(detailSection==='records'||detailSection==='practice'&&(revisionOpen||!!card.focusSession))&&<>
          <ProjectCardStatus card={card} today={profileReady?today:null} showProgress={detailSection==='overview'}/>
          {!focusedChapterPlan&&<Text style={[styles.copy,styles.nextStep,card.completed?styles.doneInk:card.kind==='exam'?styles.examInk:styles.projectInk]}>{card.nextStep ? `Next: ${card.nextStep}` : 'No next step set'}</Text>}
          </>}
        </View>
        {detailSection==='overview'&&<View style={styles.row}>
          <Action label={`Edit ${card.title}`} disabled={saving} onPress={() => askLeave('edit this card',()=>{setChatDeadline(undefined);clearMoves();setEditing({id:card.id,form:{title:card.title,kind:card.kind,dueDate:card.dueDate,nextStep:card.nextStep,important:card.important,checkInOn:card.checkInOn},ordinary:openOrdinaryReview(card)});setProgress(null);setValidation('');})} />
          <Action label="Log progress" primary disabled={saving} onPress={()=>beginProgress(card)} />
          <Action label={card.completed ? 'Reopen' : 'Mark complete'} disabled={saving||completionOpening||!ready||!profileReady||childDrafts.size>0} onPress={()=>openCompletionReview(card)} />
        </View>}
        {detailSection==='overview'&&!card.completed&&!card.archived&&<Action label="Review X check-in" secondary disabled={saving||!ready||!profileReady||childDrafts.size>0} onPress={()=>askLeave('review this check-in',()=>{setChatDeadline(undefined);clearMoves();setEditing({id:card.id,form:{title:card.title,kind:card.kind,dueDate:card.dueDate,nextStep:card.nextStep,important:card.important,checkInOn:card.checkInOn??''},ordinary:openOrdinaryReview(card),onlyCheckIn:true});setProgress(null);setValidation('');})}/>}
        {detailSection==='overview'&&<ProjectAgendaLinks key={card.id+'-agenda-links'} card={card}
          scope={{owner:projects.ownerId,today,zone:projects.timeZone}} ready={ready&&profileReady&&!projects.error} saving={saving}
          initialOpen={openSavedAgendaLinks===card.id}
          onOpenRecord={onOpenLinkedRecord?(row,guard)=>childDrafts.size||editorOpen?Promise.resolve(false):onOpenLinkedRecord(card,row,guard):undefined}
          onChange={(review,childGuard)=>saveAgendaLink(card,review,childGuard)}/>}
        {detailSection==='overview'&&<View style={styles.cardSummary}>
          <Text style={styles.label}>AT A GLANCE</Text>
          <Text style={styles.copy}>{card.kind==='exam'?(card.chapters?.length??0)+' chapters · '+(card.studyPlan?.sessions.length??0)+' study blocks':(card.learningPath?.length??0)+' learning steps'}</Text>
          <Text style={styles.muted}>{card.revisionQuestions?.length??0} recall cards · {card.progress.length} progress notes{card.fileEvidence?' · File clue saved':''}{card.references?.length?' · '+card.references.length+' reference '+(card.references.length===1?'link':'links'):''}</Text>
          {!!card.focusSession&&<Action label="View active focus" primary disabled={saving} onPress={()=>askLeave('open focus practice',()=>setDetailSection('practice'))}/>}
          {card.focusSession?<Text style={styles.muted}>Log or discard the focus session before archiving.</Text>:<Action label="Archive card" secondary disabled={saving||!ready||!profileReady||childDrafts.size>0} onPress={()=>openArchiveReview(card,'archive')}/>}
        </View>}
        {detailSection==='plan'&&<>
        {initialSyllabusSeed?.original.id===card.id&&renderSyllabusPlanner(card)}
        {card.kind==='exam'&&<ExamSyllabus card={card} initialOpen={revealSyllabus===card.id} today={today} timeZone={projects.timeZone} saving={saving}
          onSave={async(chapter,expected)=>{
            let blocker='',changed=false;
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              const result=applyReviewedChapter(item,expected,chapter,today);
              if('error'in result){blocker=result.error;return item;}
              changed=true;return result.card;
            }));
            return {ok:ok&&changed,error:blocker||(!changed?'This exam is no longer available.':undefined)};
          }}
          onRemove={async expected=>{
            let blocker='',changed=false;
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              const result=applyReviewedChapter(item,expected,null,today);
              if('error'in result){blocker=result.error;return item;}
              changed=true;return result.card;
            }));
            return {ok:ok&&changed,error:blocker||(!changed?'This exam is no longer available.':undefined)};
          }}
          onPlan={async(expected,sessionId,day,minutes,reviewDay,zone)=>{
            if(reviewDay!==today||zone!==projects.timeZone||profileDayKey(new Date(),zone)!==reviewDay)return {ok:false,error:'The LifeQuest calendar changed. Open a new study block review.'};
            let blocker='';
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              if(JSON.stringify(item.chapters?.find(c=>c.id===expected.id))!==JSON.stringify(expected)){blocker='That chapter changed. Reopen the study review.';return item;}
              const result=addChapterSession(item,expected.id,sessionId,day,minutes,today);
              if('error'in result){blocker=result.error;return item;}return result.card;
            }));
            return {ok:ok&&!blocker,error:blocker||undefined};
          }}/>}
        {initialSyllabusSeed?.original.id!==card.id&&renderSyllabusPlanner(card)}
        {card.kind === 'exam' && !card.completed && <WeeklyStudyPlan plan={card.studyPlan} reminderStatus={projects.reminderStatus}
          deadline={card.dueDate} today={today} timeZone={projects.timeZone} saving={saving}
          onChange={(sessionId, change) => changeStudy({cardId:card.id, sessionId}, change, today)}
          onSave={change => write(existing => existing.map(item => item.id === card.id
            ? { ...item, studyPlan: change(item.studyPlan ?? { targetMinutes: 0, sessions: [] }) } : item))} />}
        {card.kind==='project'&&<LearningPathPanel key={card.id+':'+learningPathReviewEpoch} card={card} initialOpen={revealLearningPath===card.id} initialSelectedStepId={calendarTarget?.cardId===card.id?calendarTarget.stepId:selectedCardId===card.id?initialLearningStepId:undefined} initialSelectionOrigin={calendarTarget?.cardId===card.id?'target-review':selectedCardId===card.id?initialLearningStepOrigin:undefined} owner={projects.ownerId} today={today} zone={projects.timeZone} ready={ready&&profileReady} saving={saving}
          onPlanStep={onPlanLearningStep?step=>onPlanLearningStep(card,step.id):undefined} planReceipt={learningTaskReceipt} onOpenPlannedDate={onOpenLearningDate} planActionReady={learningPlanActionsReady}
          onChange={async(change,reviewDay,reviewZone)=>{
            let changed=false,blocker='';
            const guard=()=>focusScope.current.owner===projects.ownerId&&focusScope.current.today===reviewDay&&focusScope.current.zone===reviewZone&&profileDayKey(new Date(),reviewZone)===reviewDay;
            if(!guard())return {ok:false,error:'The profile day or zone changed. Reopen this learning review.'};
            const ok=await write(existing=>existing.map(item=>{
              if(item.id!==card.id)return item;
              const result=applyLearningChange(item,change,reviewDay);if('error'in result){blocker=result.error;return item;}changed=true;return result.card;
            }),guard);
            return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local write; reload before retrying.':!changed?'This project is no longer available.':undefined)};
          }}
          onBatchChange={saveLearningRoadmap} onReload={retryLoad}/>}
        {card.kind==='exam'&&card.completed&&<Text style={styles.muted}>This card is complete. Reopen it from Overview to plan new study sessions.</Text>}
        </>}
        {detailSection==='practice'&&<>
        {!!practiceNotice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{practiceNotice}</Text>}
        {!card.focusSession&&renderRevisionPractice(card)}
        {(!card.completed || card.focusSession) && (!revisionOpen||!!card.focusSession) && <CardFocusTimer card={card} today={today} zone={projects.timeZone} disabled={saving}
          anotherCardActive={!!activeFocusCard && activeFocusCard !== card.id}
          onAction={async action=>{
            setPracticeNotice('');let changed=false;
            const guard=()=>focusScope.current.owner===projects.ownerId&&focusScope.current.zone===projects.timeZone;
            const ok=await write(existing=>{
              const day=profileDayKey(new Date(),projects.timeZone);if(!day)return existing;
              const next=updateCardFocus(existing,card.id,action,day,Date.now());changed=next!==existing;return next;
            },guard);
            return ok&&changed;
          }}
          onLog={async focusReview=>{
            let blocker='',changed=false;
            const guard=()=>focusScope.current.owner===projects.ownerId&&focusScope.current.today===focusReview.reviewDay&&focusScope.current.zone===focusReview.zone&&profileDayKey(new Date(),focusReview.zone)===focusReview.reviewDay;
            if(!guard())return {ok:false,error:'The profile day or time zone changed. Reopen the focus review.'};
            const ok=await write(existing=>{
              const result=applyFocusLogReview(existing,focusReview,focusScope.current.today,focusScope.current.zone,Date.now());
              if('error'in result){blocker=result.error;return existing;}
              changed=result.cards!==existing;return result.cards;
            },guard);
            if(ok&&changed)setPracticeNotice('Focus session saved. Open Records to see your log.');
            return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local save; your timer remains available after reload.':undefined)};
          }}/>}
        {!!card.focusSession&&renderRevisionPractice(card)}
        </>}
        {detailSection==='records'&&<>
        {!recordReviewActive&&!achievementEvidenceOpen&&<>
        <View style={styles.studyRecordEntry}><View><Text style={styles.heading}>Study record</Text><Text style={styles.copy}>Checked time, focus timers and personal estimates stay separate.</Text></View>
          <View style={styles.studyRecordActions}><View style={styles.studyRecordAction}><Action label="Open study record" visibleLabel="View record" comfortable primary disabled={openingStudy||saving||!ready||!profileReady} onPress={()=>openStudyRecord(card,'records')}/></View>
          <View style={styles.studyRecordAction}><Action label="Log study outside the planner" visibleLabel="Log study time" secondary comfortable disabled={saving||!ready||!profileReady} onPress={()=>beginProgress(card,true)}/></View></View>
        </View>
        <ProjectEvidence key={card.id} saved={card.fileEvidence} title={card.title} zone={projects.timeZone} disabled={saving}
          scope={JSON.stringify([projects.ownerId,today,projects.timeZone,card.id,card.title,card.fileEvidence??null])}
          onChange={async(fileEvidence,prior,scope)=>{
            const expectedOwner=projects.ownerId,expectedDay=today,expectedZone=projects.timeZone;
            const guard=()=>focusScope.current.owner===expectedOwner&&focusScope.current.today===expectedDay&&focusScope.current.zone===expectedZone&&profileDayKey(new Date(),expectedZone)===expectedDay;
            if(!guard()||scope!==JSON.stringify([expectedOwner,expectedDay,expectedZone,card.id,card.title,prior??null]))return false;
            let changed=false;
            const ok=await write(existing=>{
              const current=existing.find(item=>item.id===card.id);
              if(!current||existing.filter(item=>item.id===card.id).length!==1||current.title!==card.title||
                JSON.stringify(current.fileEvidence??null)!==JSON.stringify(prior??null))return existing;
              changed=true;return existing.map(item=>item.id===card.id?{...item,fileEvidence}:item);
            },guard);
            return ok&&changed;
          }}/>
        </>}
        {!recordReviewActive&&<ProjectAchievementEvidence key={projects.ownerId+':'+card.id+'-achievement-links'} owner={projects.ownerId} day={today} zone={projects.timeZone} original={card} disabled={saving||!ready||!profileReady} open={achievementEvidenceOpen} onOpenChange={setAchievementEvidenceOpen}
          verifyCard={()=>projects.verifyCurrent(cards)}
          onChange={async(review,source,sourceCurrent)=>{
            const expectedOwner=review.owner,expectedDay=review.day,expectedZone=review.zone;
            const guard=()=>focusScope.current.profileReady&&focusScope.current.owner===expectedOwner&&focusScope.current.today===expectedDay&&focusScope.current.zone===expectedZone&&profileDayKey(new Date(),expectedZone)===expectedDay&&(!sourceCurrent||sourceCurrent());
            if(!guard()||review.original.id!==card.id||review.action==='add'&&!source)return {ok:false,error:'This card or calendar changed. Reopen the review.'};
            let changed=false,blocker='';
            const ok=await write(existing=>{
              const result=applyProjectAchievementLinkChange(existing,review.original,expectedOwner,review.link,review.action);
              if('error'in result){blocker=result.error;return existing;}
              changed=true;return result.cards;
            },guard,source);
            return {ok:ok&&changed,error:blocker||(!ok?'The saved card or source memory changed. Reload before retrying; nothing was overwritten.':undefined)};
          }}/>}
        {!recordReviewActive&&!achievementEvidenceOpen&&<>
        <ProjectReferenceLinks key={card.id+'-refs'} saved={card.references} disabled={saving}
          scope={JSON.stringify([projects.ownerId,card.id,card.title,card.references??[]])}
          onChange={async(next,prior,scope)=>{
            const expectedOwner=projects.ownerId;
            const guard=()=>focusScope.current.owner===expectedOwner;
            if(!guard()||scope!==JSON.stringify([expectedOwner,card.id,card.title,prior]))return false;
            let changed=false;
            const ok=await write(existing=>{
              const current=existing.find(item=>item.id===card.id);
              if(!current||existing.filter(item=>item.id===card.id).length!==1||current.title!==card.title||
                JSON.stringify(current.references??[])!==JSON.stringify(prior))return existing;
              changed=true;
              return existing.map(item=>item.id===card.id?{...item,references:next}:item);
            },guard);
            return ok&&changed;
          }}/>
        </>}
        {!achievementEvidenceOpen&&<ProjectProgressHistory key={card.id+'-history'} entries={card.progress} ready={ready&&profileReady} saving={saving} scope={JSON.stringify([projects.ownerId,today,projects.timeZone,card.id])} otherDraftActive={childDrafts.size>0&&!recordReviewActive} onReviewActive={setRecordReviewActive} onAdd={()=>beginProgress(card)}
          onChange={async change=>{
            const owner=projects.ownerId,day=today,zone=projects.timeZone,guard=()=>focusScope.current.owner===owner&&focusScope.current.today===day&&focusScope.current.zone===zone&&focusScope.current.profileReady&&profileDayKey(new Date(),zone)===day;
            let found=false,blocker='';
            const ok=await write(existing=>{
              const matches=existing.filter(item=>item.id===card.id);
              if(matches.length!==1){blocker='The saved project or exam is unavailable.';return existing;}
              const result=applyProjectProgressChange(matches[0],change);
              if('error'in result){blocker=result.error;return existing;}
              found=true;return result.card===matches[0]?existing:existing.map(item=>item.id===card.id?result.card:item);
            },guard);
            return {ok:ok&&found,error:blocker||undefined};
          }}/>}
        </>}
      </View>)}
    </ScrollView>}
  </View></ProjectDraftContext.Provider>;
}

const styles = StyleSheet.create({
  studyRecordEntry:{gap:8,padding:10,borderWidth:1,borderColor:semantic.plan.border,borderRadius:10,backgroundColor:semantic.plan.surface},studyRecordActions:{flexDirection:'row',gap:6},studyRecordAction:{flex:1,minWidth:0},
  root:{flex:1,minHeight:0,backgroundColor:theme.colors.surface},
  content:{padding:14,gap:12},
  hidden:{display:'none'},
  folderStage:{flex:1,minHeight:0},
  leavePanel:{margin:14,gap:12,padding:16,borderRadius:14,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted},
  learningFocusReceipt:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:8,gap:4},learningFocusReceiptText:{fontSize:14,lineHeight:20,color:semantic.care.ink,fontWeight:'800'},
  detailHero:{borderWidth:1,borderRadius:12,padding:12,gap:5},compactRecallHero:{padding:8},compactRecallTitle:{fontSize:17,lineHeight:22},doneHero:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},examHero:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},projectHero:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},doneInk:{color:semantic.done.ink},examInk:{color:semantic.plan.ink},projectInk:{color:semantic.care.ink},detailHeading:{fontWeight:'800',fontSize:22,lineHeight:28},detailHeadingRow:{flexDirection:'row',alignItems:'center',gap:10},detailHeadingCopy:{flex:1,minWidth:0,gap:2},nextStep:{fontWeight:'700'},
  cardSummary:{borderTopWidth:1,borderColor:theme.colors.border,paddingTop:10,gap:6},
  roadmapStage:{gap:7,minWidth:0},
  card:{backgroundColor:theme.colors.surfaceMuted,borderWidth:1,borderColor:theme.colors.border,
    borderRadius:14,padding:14,gap:7},
  heading:{fontSize:18,fontWeight:'700',color:theme.colors.textPrimary},
  muted:{fontSize:14,color:theme.colors.textSecondary,lineHeight:20},
  copy:{fontSize:15,color:theme.colors.textPrimary,lineHeight:22},
  label:{fontSize:13,fontWeight:'700',color:theme.colors.textSecondary},
  input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,
    backgroundColor:theme.colors.surface,color:theme.colors.textPrimary,paddingHorizontal:10},
  multiline:{minHeight:74,paddingTop:8},
  libraryTools:{flexDirection:'row',gap:5},libraryTool:{flex:1,minWidth:0,paddingHorizontal:4,alignItems:'center'},libraryToolText:{fontSize:12,textAlign:'center'},
  row:{flexDirection:'row',flexWrap:'wrap',gap:5},recallNav:{flexDirection:'row',gap:7},recallNavCell:{flex:1,minWidth:0},
  field:{gap:6},
  ordinaryFields:{gap:10},editorIdentity:{borderRadius:10,borderWidth:1,padding:10,gap:7},
  editorSection:{borderRadius:10,borderWidth:1,padding:10,gap:6},
  editorDate:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},editorStudyMinutes:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},editorStudyMinutesLabel:{fontSize:14,fontWeight:'800',color:semantic.care.ink},
  editorNext:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},
  importanceRow:{flexDirection:'row',alignItems:'center',gap:8},importanceHint:{flex:1,minWidth:0,fontSize:12,lineHeight:17,color:semantic.pending.ink},
  importanceAction:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderBottomColor:semantic.pending.border,alignSelf:'flex-start',minWidth:44},importanceSelected:{borderColor:semantic.pending.ink,borderBottomColor:semantic.pending.ink},importanceLabel:{color:semantic.pending.ink,fontSize:13,fontWeight:'800'},
  editorDateLabel:{fontSize:14,fontWeight:'800',color:semantic.pending.ink},
  editorNextLabel:{fontSize:14,fontWeight:'800',color:semantic.care.ink},
  editorTypeRow:{flexDirection:'row',gap:6},editorType:{flex:1,minWidth:0,alignItems:'center'},
  editorDateAction:{flex:1,minWidth:0,paddingHorizontal:4,alignItems:'center'},
  staleCardBanner:{paddingHorizontal:12,paddingVertical:8,gap:5,backgroundColor:semantic.pending.surface,borderBottomWidth:1,borderBottomColor:semantic.pending.border},
  staleCardMessage:{color:semantic.pending.ink,fontSize:14,lineHeight:19,fontWeight:'700'},
  editorFooter:{flexDirection:'row',gap:8,flexWrap:'wrap',paddingTop:3},

  action:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',paddingHorizontal:9 },
  reviewTouch:{minHeight:48,minWidth:48},stretchAction:{flex:1,minWidth:0,alignItems:"center"},
  actionText:{ ...buttonArt.label },
  primary:{ ...buttonArt.primary },
  secondaryAction:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},secondaryText:{...buttonArt.label,color:semantic.plan.ink},
  primaryText:{ ...buttonArt.label },
  dangerAction:{backgroundColor:theme.colors.surface,borderColor:theme.colors.errorText},
  dangerText:{...buttonArt.label,color:theme.colors.errorText},
  disabled:{opacity:0.55},
  error:{color:theme.colors.errorText},
  entry:{borderLeftWidth:2,borderLeftColor:theme.colors.border,paddingLeft:8},
});

const paletteBase_styles=styles;
