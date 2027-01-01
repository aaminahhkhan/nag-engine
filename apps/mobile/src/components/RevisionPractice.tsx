import type {RecallWorksheetView} from '@foundation/core';
import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { useEffect,useLayoutEffect,useState,useMemo,useRef,type ComponentRef } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View,type ViewProps } from 'react-native';
import * as Crypto from 'expo-crypto';
import { formatProjectDate, recallQuestionsForDay, revisionDue, revisionLibraryCards, latestRevisionAttempts, type ProjectProgress, type RevisionLibraryFilter, validRevisionChoices, revisionChoiceOrder, revisionResultLabel, exactMissedRevisionRetry, reviewedRevisionSet, sameRevisionQuestion, type RevisionQuestionChange, type ExamChapter, type RevisionAnswer, type RevisionQuestion, type RevisionRound, type PausedRevisionRound } from '@foundation/core';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { theme } from '../theme/theme';
import { blueHourButtons as art } from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';
import RevisionAnswerReview from './RevisionAnswerReview';

const revisionFilters=[{id:'all',label:'All cards',short:'All',tone:semantic.plan},{id:'due',label:'Due cards',short:'Due',tone:semantic.pending},{id:'scheduled',label:'Scheduled cards',short:'Later',tone:semantic.done}] as const;

type Round = {
  questions: readonly RevisionQuestion[];
  position: number;
  revealed: boolean;
  answers: RevisionAnswer[];
  selectedChoice:number|null;
  choiceOrders:Record<string,number[]>;
  id: string;
  day: string;
  timeZone: string;
  logged: boolean;
};

type PauseControl={ownerId:string;cardId:string;saved?:PausedRevisionRound;problem:string|null;verify:()=>Promise<boolean>;onSave:(expected:PausedRevisionRound|undefined,next:PausedRevisionRound|undefined)=>Promise<{ok:boolean;error?:string}>};

export default function RevisionPractice({ questions, chapters, progress, today, timeZone, saving:storeSaving,pause, onChange, onLogResult,verifyRetry,initialOpen=false,preferMissed=false,onOpenBatch,onWorksheet,initialLibraryView,onLibraryViewRestored,batchDisabled=false,onRoundActive,onOpenChange,secondaryEntry=false,forecastDate,forecastStale=false,studyDate,namedScope=false }: {
  questions: readonly RevisionQuestion[];
  chapters: readonly ExamChapter[];
  progress?:readonly ProjectProgress[];
  today: string;
  timeZone: string;
  saving: boolean;pause?:PauseControl;studyDate?:string;namedScope?:boolean;forecastDate?:string;forecastStale?:boolean;initialOpen?:boolean;preferMissed?:boolean;onOpenBatch?:()=>void;onWorksheet?:(view:RecallWorksheetView,questions:readonly RevisionQuestion[])=>void;initialLibraryView?:RecallWorksheetView;onLibraryViewRestored?:()=>void;batchDisabled?:boolean;onRoundActive?:(active:boolean)=>void;onOpenChange?:(open:boolean)=>void;secondaryEntry?:boolean;
  onLogResult: (result:RevisionRound) => Promise<{ok:boolean;error?:string}>;
  verifyRetry:()=>Promise<boolean>;
  onChange: (change:RevisionQuestionChange) => Promise<{ok:boolean;error?:string}>;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  const restricted=!!forecastDate||!!studyDate||namedScope;
  const [open, setOpen] = useState(initialOpen||!!pause?.saved);
  const [pauseBusy,setPauseBusy]=useState(false),[discardPause,setDiscardPause]=useState(false);
  const pauseLock=useRef(false);
  const saving=storeSaving||pauseBusy;
  const [editor, setEditor] = useState<RevisionQuestion | null>(null);
  const [original,setOriginal]=useState<RevisionQuestion|null>(null);
  const [removeOriginal,setRemoveOriginal]=useState<RevisionQuestion|null>(null);
  const removeId=removeOriginal?.id??null;
  const [selection,setSelection]=useState<RevisionQuestion[]|null>(()=>{const list=preferMissed&&!restricted&&progress?latestRevisionAttempts(questions,progress,today)?.missed:null;return list?.length?list.slice(0,500):null;});
  const [chosenOpen,setChosenOpen]=useState(!!selection),[chosenLimit,setChosenLimit]=useState(12);
  const [round, setRound] = useState<Round | null>(null);
  const [answersOpen,setAnswersOpen]=useState(false),[retryUnverified,setRetryUnverified]=useState(false);
  useEffect(()=>{setAnswersOpen(false);setRetryUnverified(false);},[round?.id]);
  const roundScope=useRef({round,questions,today,timeZone,forecastStale});
  roundScope.current={round,questions,today,timeZone,forecastStale};
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [scope,setScope]=useState<string|null>(initialLibraryView?.chapterId??null);
  const [error,setError]=useState('');
  const [query,setQuery]=useState(initialLibraryView?.query??'');
  const [filter,setFilter]=useState<RevisionLibraryFilter>(initialLibraryView?.filter??'all');
  useEffect(()=>{if(initialLibraryView)onLibraryViewRestored?.();},[initialLibraryView,onLibraryViewRestored]);
  const [limit,setLimit]=useState(12);
  const [chaptersOpen,setChaptersOpen]=useState(false),[editorChaptersOpen,setEditorChaptersOpen]=useState(false);
  const filterRefs=useRef<Partial<Record<RevisionLibraryFilter,ComponentRef<typeof Pressable>|null>>>({});
  type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
  const filterKey=(event:KeyEvent,id:RevisionLibraryFilter)=>{
    if(saving||!('key'in event))return;
    const at=revisionFilters.findIndex(item=>item.id===id),key=event.key;
    const next=key==='ArrowRight'||key==='ArrowDown'?(at+1)%revisionFilters.length:key==='ArrowLeft'||key==='ArrowUp'?(at+revisionFilters.length-1)%revisionFilters.length:key==='Home'?0:key==='End'?revisionFilters.length-1:key===' '||key==='Spacebar'||key==='Enter'?at:-1;
    if(next<0)return;event.preventDefault();event.stopPropagation();
    const choice=revisionFilters[next].id;setFilter(choice);resetList();
    requestAnimationFrame(()=>{(filterRefs.current[choice] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});
  };

  function resetList(){setLimit(12);setRemoveOriginal(null);}
  function clearFilters(){setQuery('');setFilter('all');setScope(null);setChaptersOpen(false);resetList();}

  useProjectDraftGuard(open&&!!(editor||removeId||round&&!round.logged||selection?.length));
  // The parent navigation lock must be committed with the round UI,
  // before a newly visible question can be followed by a second tap.
  useLayoutEffect(()=>{onRoundActive?.(!!round&&!round.logged);},[round,onRoundActive]);
  useLayoutEffect(()=>()=>onRoundActive?.(false),[onRoundActive]);
  useLayoutEffect(()=>{onOpenChange?.(open);},[open,onOpenChange]);
  useLayoutEffect(()=>()=>onOpenChange?.(false),[onOpenChange]);
  const current = round?.questions[round.position];
  const editorSource=original?questions.find(q=>q.id===original.id):undefined;
  const editorStale=!!original&&(!editorSource||!sameRevisionQuestion(editorSource,original));
  const removalSource=removeOriginal?questions.find(q=>q.id===removeOriginal.id):undefined;
  const removalStale=!!removeOriginal&&(!removalSource||!sameRevisionQuestion(removalSource,removeOriginal));
  const staleReviewText='This recall card changed since you opened it. Cancel and reopen the saved card.';

  const activeScope=chapters.some(c=>c.id===scope)?scope:null;
  const available=useMemo(()=>forecastStale&&restricted?[]:studyDate?questions:forecastDate?recallQuestionsForDay(questions,today,forecastDate):questions,[questions,today,forecastDate,forecastStale,studyDate,restricted]);
  const scoped=useMemo(()=>revisionLibraryCards(available,today,{chapterId:activeScope,query,filter}),[available,today,activeScope,query,filter]);
  const due=useMemo(()=>scoped.filter(q=>revisionDue(q,today)),[scoped,today]);
  const filtered=!!(activeScope||query.trim()||filter!=='all');
  const shown=scoped.slice(0,limit);
  const selectedSet=useMemo(()=>selection?reviewedRevisionSet(available,selection):null,[available,selection]);
  const selectedIds=useMemo(()=>new Set(selection?.map(q=>q.id)??[]),[selection]);
  const hiddenSelected=selection?.filter(q=>!scoped.some(item=>item.id===q.id)).length??0;
  const toggleQuestion=(question:RevisionQuestion)=>setSelection(previous=>{
    if(!previous)return previous;
    return previous.some(q=>q.id===question.id)?previous.filter(q=>q.id!==question.id):previous.length<500?[...previous,question]:previous;
  });

  const previousAttempts=useMemo(()=>!restricted&&progress?latestRevisionAttempts(questions,progress,today):null,[restricted,progress,questions,today]);
  const libraryTone=due.length?semantic.pending:restricted?semantic.plan:scoped.length?semantic.done:semantic.plan;
  const missed=round?.answers.filter(a=>!a.recalled)??[];
  const retry=round&&!current?exactMissedRevisionRetry(round.answers,questions):null;
  const stale=!!round&&(round.day!==today||round.timeZone!==timeZone||forecastStale);


  async function start(items: readonly RevisionQuestion[]) {
    if(!namedScope){begin(items);return;}
    if(!items.length||saving||forecastStale||pauseLock.current)return;
    const before=roundScope.current;pauseLock.current=true;setPauseBusy(true);
    try{if(!await verifyRetry()||!mounted.current||before.questions!==roundScope.current.questions||before.today!==roundScope.current.today||before.timeZone!==roundScope.current.timeZone||roundScope.current.forecastStale){if(mounted.current)setError('The saved questions or calendar changed. Reopen this practice from Chat.');return;}begin(items);}catch{if(mounted.current)setError('Could not verify your saved questions. Nothing changed.');}finally{pauseLock.current=false;if(mounted.current)setPauseBusy(false);}
  }
  function begin(items: readonly RevisionQuestion[]) {
    if(!items.length||forecastStale||saving||pause?.saved)return;
    setError('');setSelection(null);setAnswersOpen(false);
    const selected=items.slice(0,500);
    setRound({ questions:selected,position:0,revealed:false,selectedChoice:null,choiceOrders:Object.fromEntries(selected.filter(q=>q.choices).map(q=>[q.id,revisionChoiceOrder(q)])),answers:[],logged:false,id:Crypto.randomUUID(),day:today,timeZone });
  }

  async function retryMissed(){
    if(!round?.logged||stale||saving||pauseLock.current||retryUnverified||!retry?.eligible.length)return;
    const source=roundScope.current;
    const still=()=>mounted.current&&roundScope.current.round===source.round&&roundScope.current.questions===source.questions&&roundScope.current.today===source.today&&roundScope.current.timeZone===source.timeZone&&!roundScope.current.forecastStale;
    const refuse=(message:string)=>{if(mounted.current&&roundScope.current.round===source.round){setRetryUnverified(true);setError(message);}};
    pauseLock.current=true;setPauseBusy(true);setError('');
    try{
      if(!await verifyRetry()||!still()){refuse('The saved questions or calendar changed. Reopen your practice library before retrying.');return;}
      begin(retry.eligible);
    }catch{refuse('The saved questions could not be checked. Reopen your practice library before retrying.');}
    finally{pauseLock.current=false;if(mounted.current)setPauseBusy(false);}
  }

  function grade(recalled: boolean) {
    if(saving||pauseLock.current)return;
    setRound(previous => {
      const question = previous?.questions[previous.position];
      if (!previous || !previous.revealed || !question || (question.choices&&previous.selectedChoice===null)) return previous;
      return {
        ...previous,
        position: previous.position + 1,
        revealed: false,selectedChoice:null,
        answers: [...previous.answers,question.choices?{question,recalled:previous.selectedChoice===question.correctChoice,selectedChoice:previous.selectedChoice!}:{question,recalled}],
      };
    });
  }

  async function savePause(){
    if(!pause||!round||round.logged||stale||saving||pauseLock.current)return;
    const next:PausedRevisionRound={version:1,ownerId:pause.ownerId,cardId:pause.cardId,id:round.id,day:round.day,timeZone:round.timeZone,
      questions:[...round.questions],answers:round.answers,revealed:round.revealed,selectedChoice:round.selectedChoice,choiceOrders:round.choiceOrders};
    pauseLock.current=true;setPauseBusy(true);
    try{const result=await pause.onSave(pause.saved,next);
      if(result.ok){setError('');setRound(null);}
      else setError(result.error??'Could not save the pause. Your practice is still open.');
    }finally{pauseLock.current=false;setPauseBusy(false);}
  }
  async function resumePause(){
    if(!pause?.saved||pause.problem||saving||pauseLock.current)return;
    const draft=pause.saved;pauseLock.current=true;setPauseBusy(true);
    try{
      if(!await pause.verify()){setError('The saved card could not be verified. Reload before resuming.');return;}
      setError('');setRound({questions:draft.questions,position:draft.answers.length,answers:draft.answers,revealed:draft.revealed,
        selectedChoice:draft.selectedChoice,choiceOrders:draft.choiceOrders,id:draft.id,day:draft.day,timeZone:draft.timeZone,logged:false});
    }finally{pauseLock.current=false;setPauseBusy(false);}
  }
  async function removePause(){
    if(!pause?.saved||saving||pauseLock.current)return;
    pauseLock.current=true;setPauseBusy(true);
    try{const result=await pause.onSave(pause.saved,undefined);
      if(result.ok){setDiscardPause(false);setError('');}
      else setError(result.error??'Could not confirm removal. The saved pause was kept.');
    }finally{pauseLock.current=false;setPauseBusy(false);}
  }
  async function save() {
    if (!editor || saving || editorStale) return;
    const prompt = editor.prompt.trim();
    const choices=editor.choices?.map(c=>c.trim());
    const answer=choices?choices[editor.correctChoice??-1]??'':editor.answer.trim();
    if(!prompt||!answer||!validRevisionChoices(choices,editor.correctChoice,answer)){
      setError('Enter distinct answer options and choose the correct one.');return;
    }
    const result=await onChange(original?{kind:'edit',original,draft:editor}:{kind:'add',draft:editor});
    if(!result.ok){setError(result.error??'Could not verify this save. Reload the cards before retrying.');return;}
    setError('');setEditor(null);setOriginal(null);
    if(!revisionLibraryCards([{...editor,prompt,answer}],today,{chapterId:activeScope,query,filter}).length)clearFilters();

  }

  // Keep the search input anchored when the visible filter changes. In
  // particular, a zero-match query must not move the missed-attempt panel
  // above the currently focused input on a narrow Android viewport.
  const missedFirst=!available.some(q=>revisionDue(q,today))&&!!previousAttempts?.missed.length&&!selection;
  const searchField=available.length>0&&<TextInput accessibilityLabel="Search recall questions" placeholder="Find a question…" placeholderTextColor={blue.secondary} value={query}
    onChangeText={value=>{setQuery(value);resetList();}} editable={!saving} maxLength={200} style={styles.search}
    autoCorrect={false} autoCapitalize="none" returnKeyType="search" submitBehavior="blurAndSubmit" onSubmitEditing={()=>Keyboard.dismiss()}/>;
  const lastAttemptPanel=!selection&&!restricted&&previousAttempts!=null&&previousAttempts.matched>0&&<View testID="last-missed-recall" style={[styles.lastAttemptPanel,{backgroundColor:previousAttempts.missed.length?semantic.pending.surface:semantic.care.surface,borderColor:previousAttempts.missed.length?semantic.pending.border:semantic.care.border}]}>
            <Text style={[styles.roundKicker,{color:previousAttempts.missed.length?semantic.pending.ink:semantic.care.ink}]}>LAST SAVED ATTEMPTS</Text>
            <Text accessibilityRole="header" style={[styles.lastAttemptTitle,{color:previousAttempts.missed.length?semantic.pending.ink:semantic.care.ink}]}>{previousAttempts.missed.length?previousAttempts.missed.length+' '+(previousAttempts.missed.length===1?'question':'questions')+' to revisit':'No missed results to revisit'}</Text>
            <Text style={[styles.lastAttemptCopy,{color:previousAttempts.missed.length?semantic.pending.ink:semantic.care.ink}]}>Based on the latest recorded answers for {previousAttempts.matched} current {previousAttempts.matched===1?'question':'questions'}. {previousAttempts.withoutResult?previousAttempts.withoutResult+' without a matching result. ':''}Not a measure of overall mastery.</Text>
            {!!previousAttempts.missed.length&&<RecallAction label="Choose missed questions" primary={!due.length} disabled={saving||forecastStale||!!removeId} onPress={()=>{setError('');setRemoveOriginal(null);clearFilters();setSelection(previousAttempts.missed.slice(0,500));setChosenOpen(true);setChosenLimit(12);}}/>}
            {previousAttempts.missed.length>500&&<Text style={styles.copy}>The first 500 are offered for each round. You can choose fewer before practising.</Text>}
          </View>;
  return <View style={styles.panel}>
    {(!studyDate&&!namedScope||!open)&&(!open||!editor&&!removeId&&!round&&!selection)&&<RecallAction primary={!open&&!secondaryEntry} label={open ? 'Close revision practice' : 'Open revision practice'} disabled={saving} onPress={() => {
      if (open) {
        setEditor(null);setOriginal(null);setSelection(null);
        setRound(null);
        setRemoveOriginal(null);
        setError('');setDiscardPause(false);
      }
      setOpen(!open);
    }} />}
    {open && <>
      {forecastStale&&<Text accessibilityLiveRegion="polite" style={styles.error}>{namedScope?'The saved chapter or recall questions changed. Reopen from Chat.':studyDate?'The saved study block or recall date changed. Return to Agenda and reopen it.':'This recall date changed with your profile calendar. Return to the week and choose again.'}</Text>}
      {!!error&&!editor&&!removeOriginal&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {stale&&<Text accessibilityLiveRegion="polite" style={styles.error}>The LifeQuest day or time zone changed. Restart the round before saving its result.</Text>}
      {round ? current ? <>
        <View style={styles.roundHeader}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={styles.headerText}><Text style={styles.roundKicker}>{current.choices?'QUICK QUIZ':'ACTIVE RECALL'}</Text><Text style={styles.roundCount}>Question {round.position + 1} of {round.questions.length}</Text></View></View>
        <View accessibilityLabel="Questions answered" accessibilityRole="progressbar" accessibilityValue={{min:0,max:round.questions.length,now:round.position}} style={styles.track}>
          <View style={[styles.fill,{width:`${round.position/round.questions.length*100}%`}]}/>
        </View>
        <View style={styles.promptCard}><Text style={styles.roundKicker}>QUESTION</Text><Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.prompt}>{current.prompt}</Text></View>
        {current.choices?<View style={styles.question}>
          <Text style={styles.muted}>Choose one answer.</Text>
          {(round.choiceOrders[current.id]??[]).map((i,position)=><Pressable key={i} accessibilityRole="radio" accessibilityState={{checked:round.selectedChoice===i,disabled:round.revealed||saving}}
            accessibilityLabel={'Answer '+String.fromCharCode(65+position)+': '+current.choices![i]} disabled={round.revealed||saving} onPress={()=>setRound(p=>p&&p.position===round.position&&!p.revealed?{...p,selectedChoice:i}:p)}
            style={[styles.choice,round.selectedChoice===i&&styles.chosen,round.revealed&&i===current.correctChoice&&styles.correct,round.revealed&&round.selectedChoice===i&&i!==current.correctChoice&&styles.incorrect]}>
            <Text style={[styles.choiceText,round.revealed&&i===current.correctChoice&&styles.correctText,round.revealed&&round.selectedChoice===i&&i!==current.correctChoice&&styles.incorrectText]}>{String.fromCharCode(65+position)}. {current.choices![i]}{round.revealed&&i===current.correctChoice?' ✓ Correct':round.revealed&&round.selectedChoice===i?' · Your choice':''}</Text>
          </Pressable>)}
          {round.revealed?<>
            <View style={[styles.answerCard,round.selectedChoice!==current.correctChoice&&styles.incorrectCard]}><Text accessibilityLiveRegion="polite" style={[styles.answerTitle,round.selectedChoice!==current.correctChoice&&styles.incorrectText]}>{round.selectedChoice===current.correctChoice?'Correct!':'Not quite.'}</Text><Text style={[styles.answerText,round.selectedChoice!==current.correctChoice&&styles.incorrectText]}>Answer: {current.answer}</Text></View>
            {!!current.explanation&&<Explanation text={current.explanation}/>}
            <RecallAction primary label="Next question" disabled={saving} onPress={()=>grade(false)}/>
          </>:<RecallAction primary label="Check answer" disabled={saving||round.selectedChoice===null} onPress={()=>setRound(p=>p&&p.position===round.position&&p.selectedChoice!==null?{...p,revealed:true}:p)}/>}
        </View>:round.revealed ? <>
          <View style={styles.answerCard}><Text style={styles.answerTitle}>YOUR SAVED ANSWER</Text><Text accessibilityLiveRegion="polite" style={styles.answerText}>{current.answer}</Text></View>
          {!!current.explanation&&<Explanation text={current.explanation}/>}
          <View style={styles.actions}>
            <RecallAction primary grow label="I remembered" disabled={saving} onPress={() => grade(true)} />
            <RecallAction grow label="Practise again" disabled={saving} onPress={() => grade(false)} />
          </View>
        </> : <RecallAction primary label="Reveal answer" disabled={saving} onPress={() => setRound(previous=>previous&&previous.position===round.position?{...previous,revealed:true}:previous)} />}
        {!!pause&&<RecallAction label="Pause & save round" disabled={saving||stale} onPress={()=>void savePause()}/>}
        {round.id===pause?.saved?.id&&<Text style={styles.muted}>Ending without updating keeps your previous saved pause.</Text>}
        <RecallAction label="End round" disabled={saving} onPress={() => {setRound(null);setError('');}} />
      </> : <>
        <View style={styles.resultCard}><Text style={styles.roundKicker}>ROUND FINISHED</Text><Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.resultTitle}>
          {round.questions.length - missed.length} of {round.questions.length} {revisionResultLabel(round.answers)}
        </Text><Text style={styles.resultMeta}>{missed.length?missed.length+' to practise again':'Every question recalled or answered correctly'}</Text></View>
        <Text style={styles.muted}>{round.logged?(namedScope?'Saved to recall history for today. Not-yet-due cards keep their dates; no study credit or rewards were added.':studyDate?'Saved to recall history for today. Not-yet-due cards keep their dates; your study block is unchanged.':'Saved. Due cards now have their next review date.'):'Save to log the result and set the next review dates for cards that were due. Early practice does not advance a date.'}</Text>
        <RecallAction primary label={round.logged ? 'Revision result saved' : 'Log revision result'}
          disabled={saving || round.logged || stale} onPress={() => {
            void onLogResult({id:round.id,day:round.day,timeZone:round.timeZone,answers:round.answers}).then(result => {
              if(result.ok){setError('');setRound(previous => previous === round ? { ...round, logged: true } : previous);}
              else setError(result.error??'Could not save the result. Try again.');
            });
          }} />
        <Pressable accessibilityRole="button" accessibilityLabel={answersOpen?'Hide answer review':'Review answers'} accessibilityState={{expanded:answersOpen,disabled:saving}} disabled={saving} onPress={()=>setAnswersOpen(v=>!v)} style={[styles.recallAction,saving&&styles.recallDisabled]}><Text style={styles.recallLabel}>{answersOpen?'Hide answer review ↑':'Review answers ↓'}</Text></Pressable>
        {answersOpen&&<RevisionAnswerReview key={round.id} answers={round.answers} saved={round.logged} initialMissed disabled={saving} onClose={()=>setAnswersOpen(false)}/>}
        {!!missed.length&&!round.logged&&<Text style={styles.muted}>Save this result before retrying missed questions.</Text>}
        {!!missed.length&&round.logged&&(!retry||retry.unavailable>0)&&<Text accessibilityLiveRegion="polite" style={styles.scheduleNotice}>{retry?retry.unavailable+' '+(retry.unavailable===1?'missed question has':'missed questions have')+' changed or are no longer available. Only matching current questions can be retried.':'The current missed questions could not be verified. Reopen your saved practice library.'}</Text>}
        {!!missed.length && (!studyDate||questions.some(q=>missed.some(a=>a.question.id===q.id))) && <RecallAction label="Retry missed questions" disabled={saving||!round.logged||stale||retryUnverified||!retry?.eligible.length} onPress={()=>void retryMissed()} />}
        {!!pause&&!round.logged&&<RecallAction label="Pause & save round" disabled={saving||stale} onPress={()=>void savePause()}/>}
        <RecallAction label="Back to questions" displayLabel={round.logged?'Back to questions':'Back without saving'} disabled={saving} onPress={() => {setRound(null);setError('');}} />
      </> : pause?.saved ? <View testID="paused-recall-round" style={styles.selectionPanel}>
        <View style={styles.roundHeader}><QuestArtBadge id="cards" tone={semantic.care}/><View style={styles.headerText}><Text style={styles.selectionCopy}>SAVED FOR LATER</Text><Text accessibilityRole="header" style={styles.selectionTitle}>Paused practice</Text></View></View>
        <Text style={styles.selectionCount}>{pause.saved.answers.length} of {pause.saved.questions.length} answered</Text>
        <View accessibilityRole="progressbar" accessibilityLabel="Paused questions answered" accessibilityValue={{min:0,max:pause.saved.questions.length,now:pause.saved.answers.length}} style={styles.track}><View style={[styles.fill,{width:`${pause.saved.answers.length/pause.saved.questions.length*100}%`}]}/></View>
        <Text style={styles.selectionCopy}>Saved on this device · {formatProjectDate(pause.saved.day)}. No result or review dates have been recorded.</Text>
        {!!pause.problem&&<Text accessibilityLiveRegion="polite" style={styles.scheduleNotice}>{pause.problem}</Text>}
        {discardPause?<View style={styles.removalReview}><Text style={styles.removalTitle}>Discard this paused round?</Text><Text style={styles.removalText}>Only unsaved practice will be removed. Your questions, review dates and past results stay.</Text>
          <RecallAction danger label="Confirm discard paused round" disabled={saving} onPress={()=>void removePause()}/><RecallAction label="Keep paused round" disabled={saving} onPress={()=>setDiscardPause(false)}/></View>:<>
          <RecallAction primary label="Resume paused round" disabled={saving||!!pause.problem} onPress={()=>void resumePause()}/>
          <RecallAction label="Discard paused round" disabled={saving} onPress={()=>setDiscardPause(true)}/>
        </>}
      </View> : editor ? <>
        <View style={styles.editorHero}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={styles.headerText}><Text style={styles.roundKicker}>QUESTION EDITOR</Text><Text accessibilityRole="header" style={styles.libraryTitle}>{original?'Edit recall card':'New recall card'}</Text><Text style={styles.heroCopy}>Write the question and the answer you want to learn.</Text></View></View><Text style={styles.fieldLabel}>Question</Text>
        <TextInput accessibilityLabel="Revision question" value={editor.prompt} editable={!saving} multiline
          maxLength={200} style={styles.input} onChangeText={prompt => setEditor({ ...editor, prompt })} />
        <Text style={styles.fieldLabel}>Question type</Text>
        <View style={styles.actions}>
          <RecallAction grow selected={!editor.choices} label="Flashcard type" displayLabel={editor.choices?'Flashcard':'✓ Flashcard'} disabled={saving} onPress={()=>{setError('');setEditor({...editor,choices:undefined,correctChoice:undefined})}}/>
          <RecallAction grow selected={!!editor.choices} label="Multiple choice type" displayLabel={editor.choices?'✓ Multiple choice':'Multiple choice'} disabled={saving} onPress={()=>{if(editor.choices)return;setError('');setEditor({...editor,choices:['','','',''],correctChoice:undefined})}}/>
        </View>
        {editor.choices?<><Text style={styles.muted}>Write four distinct options and select the correct answer.</Text>
          {editor.choices.map((choice,i)=><View key={i} style={styles.optionRow}>
            <TextInput accessibilityLabel={'Option '+String.fromCharCode(65+i)} value={choice} editable={!saving} multiline maxLength={200} style={[styles.input,styles.optionInput]}
              onChangeText={text=>setEditor(p=>p?.choices?{...p,choices:p.choices.map((c,j)=>j===i?text:c)}:p)}/>
            <Pressable accessibilityRole="radio" accessibilityLabel={'Correct option '+String.fromCharCode(65+i)} accessibilityState={{checked:editor.correctChoice===i,disabled:saving}} disabled={saving}
              onPress={()=>setEditor(p=>p?{...p,correctChoice:i}:p)} style={[styles.choice,editor.correctChoice===i&&styles.chosen]}>
              <Text style={styles.choiceText}>{editor.correctChoice===i?'✓ Correct':'Correct?'}</Text>
            </Pressable>
          </View>)}
        </>:<>
          <Text style={styles.fieldLabel}>Answer</Text>
          <TextInput accessibilityLabel="Revision answer" value={editor.answer} editable={!saving} multiline
            maxLength={600} style={styles.input} onChangeText={answer => setEditor({ ...editor, answer })} />
        </>}
        <Text style={styles.fieldLabel}>Explanation (optional, shown after answering)</Text>
        <TextInput accessibilityLabel="Revision explanation" value={editor.explanation??''} editable={!saving} multiline
          maxLength={800} placeholder="Why is this correct? Add a short reason or example." style={[styles.input,styles.explanationInput]} onChangeText={explanation=>setEditor({...editor,explanation})}/>
        {!!chapters.length&&<>
          <Text style={styles.fieldLabel}>Link to a chapter (optional)</Text>
          {chapters.length>3&&<RecallAction label="Choose question chapter" displayLabel={editor.chapterId?(chapters.find(c=>c.id===editor.chapterId)?.title??'Choose chapter'):'No chapter · choose'} disabled={saving} expanded={editorChaptersOpen} onPress={()=>setEditorChaptersOpen(v=>!v)}/>}
          {(chapters.length<=3||editorChaptersOpen)&&<View style={styles.actions}>
            <RecallAction grow label="No chapter" displayLabel={editor.chapterId?'No chapter':'✓ No chapter'} selected={!editor.chapterId} disabled={saving} onPress={()=>{setEditor({...editor,chapterId:undefined});setEditorChaptersOpen(false);}}/>
            {chapters.map(c=><RecallAction grow key={c.id} label={'Link question to '+c.title} displayLabel={(editor.chapterId===c.id?'✓ ':'')+c.title} selected={editor.chapterId===c.id} disabled={saving} onPress={()=>{setEditor({...editor,chapterId:c.id});setEditorChaptersOpen(false);}}/>)}
          </View>}
        </>}
        {original?.schedule&&<Text style={styles.scheduleNotice}>Changing the question or answer resets its review schedule. Past results are retained.</Text>}
        {(editorStale||!!error)&&<Text accessibilityLiveRegion="polite" style={styles.editorError}>{editorStale?staleReviewText:error}</Text>}
        <View style={styles.actions}>
          <RecallAction primary grow label="Save question" disabled={saving || editorStale || !editor.prompt.trim() || (editor.choices?editor.correctChoice===undefined||editor.choices.some(c=>!c.trim()):!editor.answer.trim())}
            onPress={() => void save()} />
          <RecallAction grow label="Cancel question edit" disabled={saving} onPress={() => {setEditor(null);setOriginal(null);setError('');}} />
        </View>
      </> : <>
        <View testID="revision-card-library" style={styles.library}>
          {missedFirst&&lastAttemptPanel}
          {!selection&&<View style={[styles.libraryHero,{backgroundColor:libraryTone.surface,borderColor:libraryTone.border}]}><View style={styles.roundHeader}><QuestArtBadge id="cards" tone={libraryTone}/><View style={styles.headerText}><Text style={[styles.roundKicker,{color:libraryTone.ink}]}>STUDY DESK</Text><Text accessibilityRole="header" style={[styles.libraryTitle,{color:libraryTone.ink}]}>{namedScope?'Your saved questions':studyDate?'Chapter recall':forecastDate?'Selected date recall':'Your recall cards'}</Text></View></View>
            {searchField}
            <Text accessibilityLiveRegion="polite" style={[styles.dueCount,{color:libraryTone.ink}]}>{due.length} due · {scoped.length} total</Text>
            <Text style={[styles.heroCopy,{color:libraryTone.ink}]}>{namedScope?'Early practice keeps the original review dates.':studyDate?('Only this chapter’s questions due by '+formatProjectDate(studyDate)+'. ' +(studyDate>today?'Early reviews do not advance future review dates.':'Your study block stays unchanged.')):forecastDate?('Questions scheduled for '+formatProjectDate(forecastDate)+'. '+(forecastDate===today?'Only currently due cards are included.':'Early practice keeps the original dates.')):questions.length?'Review due cards, practise a whole filter, or choose a few yourself.':'Add your first question and answer to start practising.'}</Text>
            {!selection&&!!due.length&&<RecallAction primary label="Review due cards" disabled={saving} onPress={()=>{setRemoveOriginal(null);start(due)}}/>}
            {!selection&&!!scoped.length&&filter!=='due'&&(!restricted||!due.length)&&<RecallAction primary={!due.length&&!missedFirst} label={namedScope?'Practise early':'Start revision'} disabled={saving} onPress={()=>{setRemoveOriginal(null);void start(scoped)}}/>}
            {!selection&&!!available.length&&<RecallAction label="Choose questions" disabled={saving||forecastStale} onPress={()=>{setError('');setRemoveOriginal(null);setSelection([]);setChosenOpen(false);setChosenLimit(12);}}/>}
            {!selection&&scoped.length>500&&<Text style={[styles.heroCopy,{color:libraryTone.ink}]}>Each round covers up to 500 cards. Filter for smaller rounds.</Text>}
          </View>}
          {!missedFirst&&lastAttemptPanel}
          {selection&&<View testID="revision-selection-review" style={styles.selectionPanel}>
            <View style={styles.selectionHeading}><Text accessibilityRole="header" style={styles.selectionTitle}>Your practice set</Text><Text accessibilityLiveRegion="polite" style={styles.selectionCount}>{selection.length} selected</Text></View>
            <Text style={styles.selectionCopy}>Tap cards to choose them. Search and filters won't remove your choices. Answers stay hidden until you practise.</Text>
            {!!hiddenSelected&&<Text style={styles.selectionCopy}>{hiddenSelected} selected outside this filter.</Text>}
            {!!selection.length&&<RecallAction label="Review chosen questions" displayLabel={chosenOpen?'Hide chosen questions':'Review chosen questions ('+selection.length+')'} expanded={chosenOpen} onPress={()=>setChosenOpen(v=>!v)} disabled={saving}/>}
            {chosenOpen&&!!selection.length&&<View testID="revision-chosen-list" style={styles.chosenList}>
              {selection.slice(0,chosenLimit).map((question,index)=><View key={question.id} style={styles.chosenRow}>
                <Text style={styles.chosenLabel}>{index+1}. {question.prompt}</Text><RecallAction label={'Remove from practice set: '+question.prompt} displayLabel="Remove" disabled={saving} onPress={()=>setSelection(previous=>previous?.filter(q=>q.id!==question.id)??null)}/>
              </View>)}
              {selection.length>chosenLimit&&<RecallAction label="Show more chosen questions" disabled={saving} onPress={()=>setChosenLimit(n=>n+12)}/>}
            </View>}

            {selection.length>=500&&<Text style={styles.selectionCopy}>500-card limit reached. Remove a card before adding another.</Text>}
            {!!selection.length&&!selectedSet&&<Text accessibilityLiveRegion="polite" style={styles.scheduleNotice}>One or more selected cards changed. Clear your selection and choose again.</Text>}
            <RecallAction primary label={namedScope&&selection.some(q=>!revisionDue(q,today))?'Practise selected (includes early)':'Start selected practice'} disabled={saving||forecastStale||!selectedSet} onPress={()=>{const exact=reviewedRevisionSet(available,selection);if(exact&&!forecastStale)start(exact);else setError('The selected cards changed. Choose again.');}}/>
            <View style={styles.actions}><RecallAction grow label="Clear selection" disabled={saving||!selection.length} onPress={()=>{setSelection([]);setChosenOpen(false);setChosenLimit(12);}}/><RecallAction grow label="Cancel selection" disabled={saving} onPress={()=>{setSelection(null);setError('');}}/></View>
          </View>}
          {removeOriginal&&!removalSource&&<View style={styles.removalReview}><Text accessibilityLiveRegion="polite" style={styles.removalText}>This recall card is no longer saved. The old removal review cannot be confirmed.</Text><RecallAction label="Dismiss removal review" onPress={()=>{setRemoveOriginal(null);setError('');}}/></View>}
          {!selection&&!restricted&&<View style={styles.actions}>
            <RecallAction grow label="Add question" primary={!questions.length} disabled={saving} onPress={()=>{setError('');setRemoveOriginal(null);setOriginal(null);setEditorChaptersOpen(false);setEditor({id:Crypto.randomUUID(),prompt:'',answer:'',chapterId:activeScope??undefined});}}/>
            {!!onOpenBatch&&<RecallAction grow label="Add several recall cards" disabled={saving||!!removeId||batchDisabled} onPress={onOpenBatch}/>}
          </View>}
          {restricted&&!available.length&&!forecastStale&&<Text style={styles.empty}>{namedScope?'No authored questions in these chapters.':studyDate?'No questions remain due for this chapter on this study date.':'No questions remain on this saved recall date.'}</Text>}
          {!!available.length&&<>
            {selection&&searchField}
            {!restricted&&<View accessibilityRole="radiogroup" accessibilityLabel="Filter recall cards" style={styles.filterRow}>
              {revisionFilters.map(item=><Pressable key={item.id} ref={node=>{filterRefs.current[item.id]=node;}} {...(Platform.OS==='web'?{tabIndex:filter===item.id?0:-1,onKeyDown:(event:KeyEvent)=>filterKey(event,item.id)}:{})} accessibilityRole="radio" accessibilityLabel={item.label} accessibilityState={{checked:filter===item.id,disabled:saving}} aria-checked={filter===item.id} disabled={saving} onPress={()=>{setFilter(item.id);resetList();}} style={[styles.filter,filter===item.id&&{backgroundColor:item.tone.surface,borderColor:item.tone.ink,borderBottomColor:item.tone.ink}]}><Text style={[styles.filterText,filter===item.id&&{color:item.tone.ink,fontWeight:'800'}]}>{filter===item.id?'✓ ':''}{item.short}</Text></Pressable>)}
            </View>}
            {!studyDate&&!namedScope&&!!chapters.length&&<>
              {chapters.length>3&&<RecallAction label="Choose chapter" displayLabel={activeScope?('Chapter: '+chapters.find(c=>c.id===activeScope)?.title):'Choose chapter'} disabled={saving} onPress={()=>setChaptersOpen(o=>!o)} expanded={chaptersOpen}/>}
              {(chapters.length<=3||chaptersOpen)&&<View style={styles.chapterList}>
                <RecallAction grow label="All chapters" displayLabel={activeScope?'All chapters':'✓ All chapters'} disabled={saving} selected={!activeScope} onPress={()=>{setScope(null);setChaptersOpen(false);resetList();}}/>
                {chapters.map(c=><RecallAction grow key={c.id} label={'Revision chapter '+c.title} displayLabel={(activeScope===c.id?'✓ ':'')+c.title} disabled={saving} selected={activeScope===c.id} onPress={()=>{setScope(c.id);setChaptersOpen(false);resetList();}}/>)}
              </View>}
            </>}
            {filtered&&<RecallAction label="Clear recall filters" disabled={saving} onPress={clearFilters}/>}
            <View style={styles.listHeader}><Text style={styles.title}>Question library</Text><Text style={styles.muted}>{shown.length} of {scoped.length}</Text></View>
            {!!onWorksheet&&!restricted&&!selection&&!removeId&&scoped.length>0&&<RecallAction label="Save practice sheet" disabled={saving||batchDisabled} onPress={()=>onWorksheet({chapterId:activeScope,query,filter},scoped)}/>}

            <View testID="revision-card-list" style={styles.questionList}>
              {!scoped.length&&<Text accessibilityLiveRegion="polite" style={styles.empty}>No matching recall cards.</Text>}
              {shown.map(question=>{const isDue=revisionDue(question,today),tone=isDue?semantic.pending:semantic.done;return <View testID="revision-library-row" style={[styles.libraryRow,{borderLeftColor:tone.ink}]} key={question.id}>
                <View style={styles.rowMeta}><Text style={[styles.badge,{backgroundColor:tone.surface,color:tone.ink,borderColor:tone.border}]}>{isDue?'Due for review':question.schedule?'Next review: '+formatProjectDate(question.schedule.dueOn):'New card'}</Text>
                  {!!question.choices&&<Text style={styles.typeBadge}>Quiz</Text>}</View>
                {!!question.chapterId&&<Text style={styles.muted}>{chapters.find(c=>c.id===question.chapterId)?.title}</Text>}
                <Text style={styles.cardPrompt}>{question.prompt}</Text>
                {!!question.explanation&&<Text style={styles.muted}>Explanation saved · revealed after answering</Text>}
                {selection?<Pressable accessibilityRole="checkbox" aria-checked={selectedIds.has(question.id)} accessibilityLabel={'Select question: '+question.prompt} accessibilityState={{checked:selectedIds.has(question.id),disabled:saving||selection.length>=500&&!selectedIds.has(question.id)}} disabled={saving||selection.length>=500&&!selectedIds.has(question.id)} onPress={()=>toggleQuestion(question)} style={[styles.selectionChoice,selectedIds.has(question.id)&&styles.selectionChecked]}><Text style={styles.selectionChoiceText}>{selectedIds.has(question.id)?'✓ Selected':'□ Select question'}</Text></Pressable>:removeId===question.id?<View style={styles.removalReview}><Text style={styles.removalTitle}>Remove this recall card?</Text><Text style={styles.removalText}>{removeOriginal?.prompt}</Text><Text style={styles.removalText}>It won't appear in future practice. Past results stay in progress history.</Text>{(removalStale||!!error)&&<Text accessibilityLiveRegion="polite" style={styles.editorError}>{removalStale?staleReviewText:error}</Text>}
                  <View style={styles.actions}><RecallAction grow danger label="Confirm remove question" disabled={saving||removalStale} onPress={()=>{if(!removeOriginal||removalStale)return;void onChange({kind:'remove',original:removeOriginal}).then(result=>{if(result.ok){setRemoveOriginal(null);setError('');}else setError(result.error??'Could not verify the removal. Reload the cards.');});}}/>
                    <RecallAction grow label="Keep question" disabled={saving} onPress={()=>{setRemoveOriginal(null);setError('');}}/></View></View>:
                  <View style={styles.libraryActions}><RecallAction rowMinWidth={74} primary label={(namedScope&&!isDue?'Practise early: ':'Practice only: ')+question.prompt} displayLabel={namedScope&&!isDue?'Practise early':'Practise'} disabled={saving} onPress={()=>{setRemoveOriginal(null);void start([question]);}}/>
                    {!restricted&&<><RecallAction rowMinWidth={44} label={'Edit question: '+question.prompt} displayLabel="Edit" disabled={saving} onPress={()=>{setError('');setOriginal(question);setEditorChaptersOpen(false);setEditor(question);}}/>
                    <RecallAction rowMinWidth={70} label={'Remove question: '+question.prompt} displayLabel="Remove" disabled={saving} onPress={()=>{setError('');setRemoveOriginal(question);}}/></>}</View>}
              </View>;})}
              {shown.length<scoped.length&&<RecallAction label={'Show more questions ('+Math.min(12,scoped.length-shown.length)+')'} disabled={saving} onPress={()=>setLimit(n=>n+12)}/>}
            </View>
            <Text style={styles.muted}>Cards stay on this device. Due reviews repeat after 1, 3, 7, 14 and 30 days; missed due cards return tomorrow.</Text>
          </>}
        </View>
      </>}
    </>}
  </View>;
}

function RecallAction({label,displayLabel,primary=false,danger=false,grow=false,rowMinWidth,selected=false,expanded,disabled=false,onPress}:{label:string;displayLabel?:string;primary?:boolean;danger?:boolean;grow?:boolean;rowMinWidth?:number;selected?:boolean;expanded?:boolean;disabled?:boolean;onPress:()=>void}){
 const styles=usePaletteStyles(paletteBase_styles);
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,...(selected?{selected:true}:{}),...(expanded!==undefined?{expanded}:{})}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.recallAction,primary&&styles.recallPrimary,danger&&styles.recallDanger,selected&&styles.recallSelected,grow&&styles.actionGrow,rowMinWidth!==undefined&&[styles.libraryAction,{minWidth:rowMinWidth}],rowMinWidth!==undefined&&primary&&styles.libraryPractice,disabled&&styles.recallDisabled,pressed&&styles.recallPressed]}><Text style={[styles.recallLabel,primary&&styles.recallPrimaryLabel,danger&&styles.recallDangerLabel,selected&&styles.recallSelectedLabel,rowMinWidth!==undefined&&primary&&styles.libraryPracticeLabel]}>{displayLabel??label}</Text></Pressable>;
}

function Explanation({text}:{text:string}){
  const styles=usePaletteStyles(paletteBase_styles);
return <View style={styles.explanation}><Text style={styles.title}>Why?</Text><Text accessibilityLiveRegion="polite" style={styles.copy}>{text}</Text></View>}

const styles = StyleSheet.create({
  panel: { padding: 10, gap: 8, backgroundColor: blue.paper, borderWidth: 1, borderColor: blue.paperBorder, borderRadius: 12 },
  error:{fontSize:14,color:theme.colors.errorText},
  track:{height:8,borderRadius:5,backgroundColor:blue.paperBorder,overflow:'hidden'},
  fill:{height:8,backgroundColor:blue.ember,borderRadius:5},
  title: { fontSize: 16, fontWeight: '700', color: blue.ink },
  muted: { fontSize: 13, color: blue.secondary },
  copy: { fontSize: 15, color: blue.ink, lineHeight: 21 },
  input: { minHeight: 44, padding: 8, borderWidth: 1, borderColor: blue.paperBorder, borderRadius: 8, color: blue.ink, backgroundColor: theme.colors.surface },
  editorError:{backgroundColor:semantic.deadline.surface,color:semantic.deadline.ink,borderColor:semantic.deadline.border,borderWidth:1,borderRadius:7,padding:8,fontSize:13,lineHeight:19,fontWeight:'700'},
  editorHero:{flexDirection:'row',alignItems:'center',gap:9,padding:12,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10},
  fieldLabel:{fontSize:13,color:blue.ink,fontWeight:'800',marginTop:3},
  scheduleNotice:{fontSize:13,lineHeight:19,color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:7,padding:9},
  selectionPanel:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10,padding:10,gap:8},
  selectionHeading:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:5},
  selectionTitle:{fontSize:17,fontWeight:'800',color:semantic.care.ink},selectionCount:{fontSize:13,fontWeight:'800',color:semantic.care.ink},
  selectionCopy:{fontSize:13,lineHeight:18,color:semantic.care.ink},
  chosenList:{gap:5},chosenRow:{flexDirection:'row',alignItems:'center',gap:6,borderTopWidth:1,borderTopColor:semantic.care.border,paddingTop:5},chosenLabel:{flex:1,minWidth:0,color:semantic.care.ink,fontSize:13,fontWeight:'700',lineHeight:18},
  selectionChoice:{minHeight:48,borderRadius:7,borderWidth:1,borderColor:semantic.care.border,backgroundColor:theme.colors.surface,justifyContent:'center',paddingHorizontal:10},
  selectionChecked:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomWidth:3,borderBottomColor:semantic.care.ink},
  selectionChoiceText:{fontSize:14,fontWeight:'800',color:semantic.care.ink},
  removalReview:{backgroundColor:semantic.deadline.surface,borderWidth:1,borderColor:semantic.deadline.border,borderRadius:8,padding:10,gap:7},
  removalTitle:{fontSize:15,fontWeight:'800',color:semantic.deadline.ink},removalText:{fontSize:13,lineHeight:19,color:semantic.deadline.ink},
  explanation:{backgroundColor:semantic.plan.surface,borderRadius:8,padding:10,gap:4,borderWidth:1,borderColor:blue.paperBorder},
  explanationInput:{minHeight:76,textAlignVertical:'top'},
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // Reserve real label widths instead of three equal 30% bases. The row
  // can wrap at larger accessibility fonts, never squeeze a word to fit.
  libraryActions:{flexDirection:'row',flexWrap:'wrap',gap:4},
  libraryAction:{flexGrow:1,flexShrink:0,flexBasis:'auto',paddingHorizontal:6},
  libraryPractice:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},
  libraryPracticeLabel:{color:semantic.plan.ink,fontWeight:'800'},
  question: { borderTopWidth: 1, borderTopColor: blue.paperBorder, paddingTop: 6,gap:6 },
  choice:{...art.tile,minHeight:48,justifyContent:'center',paddingHorizontal:8,paddingVertical:6},
  chosen:{...art.primary},
  correct:{backgroundColor:semantic.done.surface,borderColor:semantic.done.ink,borderBottomColor:semantic.done.ink},
  incorrect:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.ink,borderBottomColor:semantic.deadline.ink},
  correctText:{color:semantic.done.ink},incorrectText:{color:semantic.deadline.ink},
  choiceText:{...art.label,textAlign:'left'},
  library:{gap:10},libraryHero:{padding:12,gap:8,backgroundColor:semantic.plan.surface,borderRadius:12,borderWidth:1,borderColor:semantic.plan.border},
  roundHeader:{flexDirection:'row',alignItems:'center',gap:9},headerText:{flex:1,minWidth:0,gap:3},roundKicker:{fontSize:11,fontWeight:'800',letterSpacing:1,color:semantic.plan.ink},
  libraryTitle:{fontSize:20,fontWeight:'800',color:semantic.plan.ink},dueCount:{fontSize:19,fontWeight:'800',color:semantic.plan.ink},heroCopy:{fontSize:13,lineHeight:18,color:semantic.plan.ink},
  search:{minHeight:48,paddingHorizontal:10,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:theme.colors.surface,color:blue.ink,fontSize:14},
  lastAttemptPanel:{borderWidth:1,borderRadius:10,padding:12,gap:6},lastAttemptTitle:{fontSize:19,lineHeight:24,fontWeight:'800'},lastAttemptCopy:{fontSize:13,lineHeight:19},
  filterRow:{flexDirection:'row',gap:6},filter:{...art.tile,minHeight:48,flex:1,justifyContent:'center',alignItems:'center',padding:6},filterText:{...art.label,fontSize:13,textAlign:'center'},
  chapterList:{flexDirection:'row',flexWrap:'wrap',gap:5},listHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},questionList:{gap:9},empty:{fontSize:14,lineHeight:21,color:blue.secondary,padding:9,backgroundColor:semantic.muted.surface,borderRadius:8},
  libraryRow:{borderWidth:1,borderLeftWidth:4,borderColor:blue.paperBorder,borderRadius:10,padding:10,backgroundColor:theme.colors.surface,gap:6},rowMeta:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},
  badge:{borderWidth:1,borderRadius:5,paddingVertical:3,paddingHorizontal:6,fontSize:12,fontWeight:'800'},typeBadge:{fontSize:12,color:semantic.plan.ink,backgroundColor:semantic.plan.surface,borderRadius:5,paddingHorizontal:7,paddingVertical:4},
  cardPrompt:{color:blue.ink,fontSize:16,fontWeight:'800',lineHeight:21},
  recallAction:{minHeight:48,borderWidth:1,borderRadius:6,borderColor:blue.paperBorder,backgroundColor:theme.colors.surface,alignItems:'center',justifyContent:'center',paddingHorizontal:8,paddingVertical:7},
  recallLabel:{color:blue.secondary,fontSize:14,fontWeight:'700',textAlign:'center'},recallPrimary:{...art.primary},recallPrimaryLabel:{...art.label},recallDanger:{...art.danger},recallDangerLabel:{...art.dangerLabel},
  recallSelected:{...art.selected},recallSelectedLabel:{...art.selectedLabel},recallDisabled:{opacity:.5},recallPressed:{...art.pressed},actionGrow:{flexGrow:1,flexBasis:'30%'},
  roundCount:{fontSize:16,fontWeight:'800',color:blue.ink},promptCard:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderRadius:12,borderWidth:1,padding:14,gap:7},
  prompt:{fontSize:21,lineHeight:28,fontWeight:'800',color:semantic.plan.ink},answerCard:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border,borderWidth:1,borderRadius:10,padding:12,gap:6},answerTitle:{fontSize:13,fontWeight:'800',color:semantic.done.ink},answerText:{fontSize:17,lineHeight:24,color:semantic.done.ink},
  incorrectCard:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},resultCard:{backgroundColor:semantic.pending.surface,borderRadius:12,borderWidth:1,borderColor:semantic.pending.border,padding:14,gap:6},resultTitle:{fontSize:22,lineHeight:28,fontWeight:'800',color:semantic.pending.ink},resultMeta:{fontSize:14,lineHeight:20,color:semantic.pending.ink},
  optionRow:{flexDirection:'row',gap:6,alignItems:'center'},optionInput:{flex:1,minWidth:80},
});

const paletteBase_styles=styles;
