import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import { useEffect,useRef,useState,type ComponentRef } from 'react';
import * as Crypto from 'expo-crypto';
import {useReviewedTaskCreation} from '../lib/useReviewedTaskCreation';
import {useTaskPlanAdvice,type TaskAdviceContext} from '../lib/useTaskPlanAdvice';
import TaskPlanAdvicePanel from './TaskPlanAdvicePanel';
import {validReviewedTaskDate,type ReviewedTaskCreation,type ReviewedTaskCreationOutcome,type ChatTaskCreationDraft,type CreationPrivateResult,type RoutineEditProjection,type ChatRoutineProposal} from '@foundation/core';
import {
  Keyboard,Modal,Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { quickTaskTime, validReminderTime, uniqueWallTimeDate, catchUpDays, ISO_WEEKDAYS, WEEKDAY_LABELS, normalizeRoutineDays, routineDaysLabel, reviewRoutineClocks, profileDayKey, formatProjectDate, type EditableTask } from '@foundation/core';
import type { CreateTaskInput } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';

type AddTaskModalProps = {
  visible: boolean;
  adviceContext?:TaskAdviceContext;
  owner?:string;
  initialDraft?:ChatTaskCreationDraft;
  remindersEnabled?:boolean;
  initialAgendaDate?:string;
  initialRoutineProposal?:ChatRoutineProposal;
  onReviewedSeriesSaved?:(request:ReviewedTaskCreation)=>void;
  initialCalendarReview?:{day:string;timeZone:string};
  onPrepareSeries?:(request:ReviewedTaskCreation)=>Promise<RoutineEditProjection|null>;
  onReviewedSaved?:(request:ReviewedTaskCreation)=>void;
  onReviewedSubmit?:(request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>;
  onReviewedStatus?:(request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>;
  onReviewedCancel?:(request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>;
  onConflictMessage?:(request:ReviewedTaskCreation)=>string|undefined;
  onVerifyCreation?:(request:ReviewedTaskCreation,phase:'first'|'retry')=>Promise<CreationPrivateResult|null>;
  onVerifyDraftSource?:()=>Promise<string|null>;
  task?: EditableTask | null;
  timeZone: string;
  today?:string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CreateTaskInput) => Promise<boolean>;
};

const routineTemplates = [
  { id: 'meal', label: 'Meal window', title: 'Meal break' },
  { id: 'water', label: 'Hydration reminder', title: 'Drink water' },
] as const;
type RoutineTemplate = (typeof routineTemplates)[number];

export default function AddTaskModal({
  visible,adviceContext,remindersEnabled,
  owner,onPrepareSeries,onReviewedSubmit,onReviewedStatus,onReviewedCancel,onVerifyCreation,onVerifyDraftSource,onConflictMessage,initialDraft,initialAgendaDate,initialCalendarReview,onReviewedSaved,initialRoutineProposal,onReviewedSeriesSaved,
  task,
  timeZone,
  today,
  busy,
  error,
  onClose,
  onSubmit,
}: AddTaskModalProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const [title, setTitle] = useState(task?.title ?? initialDraft?.title ?? '');
  const [kind, setKind] = useState<'one_off' | 'routine'>(task?.kind ?? initialDraft?.kind ?? 'one_off');
  const [routineDays, setRoutineDays] = useState<number[]>(initialRoutineProposal?.days ?? task?.routineDays ?? initialDraft?.routineDays ?? (task?.kind === 'routine' ? [] : [...ISO_WEEKDAYS]));
  const [effort, setEffort] = useState(String(task?.effort ?? initialDraft?.effort ?? 2));
  const routineEdit=task?.kind==='routine';
  const originalClock=task?.routineScheduleTime!==undefined?task.routineScheduleTime:task?.schedule_time;
  const [scheduleTime, setScheduleTime] = useState(initialRoutineProposal?.clock!==undefined?(initialRoutineProposal.clock??''):originalClock?.slice(0, 5) ?? initialDraft?.clock ?? '');
  const [clockReview] = useState(()=>initialCalendarReview??({day:today??profileDayKey(new Date(),timeZone),timeZone}));
  const [targetDay,setTargetDay]=useState(initialDraft?.targetDay??initialAgendaDate??clockReview.day??'');
  const [quickSelection, setQuickSelection] = useState<{ at: number; timeZone: string } | null>(null);
  const [duration, setDuration] = useState(task?.duration_min ? String(task.duration_min) : initialDraft?.durationMinutes!=null?String(initialDraft.durationMinutes):'');
  const [important, setImportant] = useState(task?.important ?? initialDraft?.important ?? false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [template, setTemplate] = useState<RoutineTemplate | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [preparing,setPreparing]=useState(false),prepLock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;}},[]);
  const sourceIdentity=initialDraft?.learningSource?[initialDraft.learningSource.original.id,initialDraft.learningSource.step?.id??null,initialDraft.learningSource.day,initialDraft.learningSource.zone]:initialDraft?.cardNextSource?[initialDraft.cardNextSource.original.id,initialDraft.cardNextSource.nextTaskTitle,initialDraft.cardNextSource.day,initialDraft.cardNextSource.zone]:null;
  const formIdentity=JSON.stringify({title,kind,routineDays,effort,scheduleTime,targetDay,duration,important,today,timeZone,owner,sourceIdentity});
  const latestForm=useRef(formIdentity);latestForm.current=formIdentity;
  const recovery=useReviewedTaskCreation(task&&!routineEdit?undefined:owner,onReviewedSubmit,{status:onReviewedStatus,cancel:onReviewedCancel,verify:onVerifyCreation,conflictMessage:onConflictMessage,today,zone:timeZone});
  const adviceDay=kind==='routine'&&validReviewedTaskDate(targetDay,clockReview.day??'')?
    Array.from({length:7},(_,i)=>new Date(Date.parse(targetDay+'T00:00:00Z')+i*86400000)).find(date=>routineDays.includes(date.getUTCDay()||7))?.toISOString().slice(0,10)??targetDay:targetDay;
  const advisor=useTaskPlanAdvice({owner,today:today??clockReview.day??'',zone:timeZone,active:visible&&!task&&!template&&!!onReviewedSubmit&&recovery.ready,
    revision:formIdentity,inputs:[{title,day:adviceDay,duration,kind}],context:adviceContext});
  const formScroll=useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(()=>{if(advisor.report?.notes.length){Keyboard.dismiss();requestAnimationFrame(()=>formScroll.current?.scrollToEnd({animated:false}));}},[advisor.report]);


  function resetForm() {
    setTitle('');
    setKind('one_off');
    setRoutineDays([...ISO_WEEKDAYS]);
    setEffort('2');
    setScheduleTime('');
    setQuickSelection(null);
    setDuration('');
    setTargetDay(initialAgendaDate??clockReview.day??'');
    setImportant(false);
    setTemplatesOpen(false);
    setTemplate(null);
    setLocalError(null);
  }

  function handleClose() {
    if (busy||recovery.busy||prepLock.current) return;
    resetForm();
    onClose();
  }

  function applyTemplate(next: RoutineTemplate) {
    setTitle(value => !value.trim() || value === template?.title ? next.title : value);
    setKind('routine');
    setEffort('1');
    setDuration(value => next.id === 'water' && !value ? '1'
      : template?.id === 'water' && next.id === 'meal' && value === '1' ? '' : value);
    setTemplate(next);
    setLocalError(null);
    setTemplatesOpen(false);
  }

  function setTwoMinutesFromNow() {
    if(!task&&targetDay!==clockReview.day){setLocalError('The +2-minute shortcut is only for today. Choose the future time yourself.');return;}
    const target = quickTaskTime(new Date(), timeZone);
    if ('error' in target) {
      setLocalError(target.error === 'tomorrow'
        ? 'The shortcut would fall tomorrow in your LifeQuest time zone.'
        : target.error === 'ambiguous'
          ? 'Clocks are changing in your LifeQuest time zone. Choose another time.'
          : 'Check your LifeQuest time zone before using this shortcut.');
      return;
    }
    setScheduleTime(target.time);
    setQuickSelection({ at: target.at, timeZone });
    setLocalError(null);
  }

  async function handleSave() {
    if(prepLock.current||busy||recovery.busy)return;
    const trimmed = title.trim();
    const parsedEffort = Number(effort);
    if (!trimmed||trimmed.length>120) {
      setLocalError('Enter a task title between 1 and 120 characters.');
      return;
    }
    if (!Number.isInteger(parsedEffort) || parsedEffort < 1 || parsedEffort > 5) {
      setLocalError('Effort must be a number from 1 to 5.');
      return;
    }
    if (quickSelection && (quickSelection.timeZone !== timeZone || quickSelection.at <= Date.now())) {
      setLocalError('That quick reminder time has passed. Choose a fresh time.');
      return;
    }
    const selectedDays = normalizeRoutineDays(routineDays);
    if (kind === 'routine' && !selectedDays) {
      setLocalError('Choose at least one day for this routine.');
      return;
    }
    const time = scheduleTime.trim();
    if ((template || time) && !validReminderTime(time)) {
      setLocalError('Enter a valid time in 24-hour format (e.g. 14:30).');
      return;
    }

    if(initialDraft?.reminderRequested){
      if(!time){setLocalError('Choose an exact reminder time, or close this draft and add an untimed task.');return;}
      if(kind==='one_off'){
        const at=uniqueWallTimeDate(targetDay,time,timeZone);
        if(!at||at.getTime()<=Date.now()){setLocalError('Choose a future reminder time that exists in your LifeQuest time zone.');return;}
      }
    }

    const durationText = duration.trim();
    if (template && !durationText) {
      setLocalError('Enter the length of your break in minutes.');
      return;
    }
    const durationMinutes = durationText ? Number(durationText) : null;
    if (durationMinutes !== null && (!/^\d+$/.test(durationText)
      || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440)) {
      setLocalError('Enter a duration from 1 to 1440 minutes, or leave it blank.');
      return;
    }

    setLocalError(null);
    if((!task||routineEdit)&&(!clockReview.day||clockReview.timeZone!==timeZone||(today&&today!==clockReview.day))){
      setLocalError('Your calendar changed. Close this editor and review the task again.');return;
    }
    if((!task||routineEdit)&&owner&&onReviewedSubmit){
      if(!recovery.ready||!clockReview.day)return;
      if(!routineEdit&&!validReviewedTaskDate(targetDay,clockReview.day)){setLocalError('Choose a date from today through the next 365 days (YYYY-MM-DD).');return;}
      if(routineEdit&&(!task.routineRevision||!task.routineDays||task.routineStartDate===undefined)){setLocalError('Refresh Agenda to open an exact routine review.');return;}
      // The source card is part of this draft, not ordinary advisory
      // information. Validate it before an asynchronous plan check can be
      // retired by a peer edit, leaving the user with an unexplained no-op.
      const cardDerived=!!(initialDraft?.learningSource||initialDraft?.cardNextSource);
      const checkDraftSource=async()=>{
        if(!cardDerived)return true;
        if(!onVerifyDraftSource){setLocalError('The saved card step cannot be verified. Close this draft and ask X again.');return false;}
        prepLock.current=true;setPreparing(true);
        try{
          const problem=await onVerifyDraftSource();
          if(!alive.current||latestForm.current!==formIdentity)return false;
          if(problem){setLocalError(problem);return false;}return true;
        }catch{if(alive.current&&latestForm.current===formIdentity)setLocalError('The saved card step could not be verified. Close this draft and ask X again.');return false;}
        finally{prepLock.current=false;if(alive.current)setPreparing(false);}
      };
      if(cardDerived&&!await checkDraftSource())return;
      if(!task&&!template&&advisor.enabled){
        Keyboard.dismiss();
        const proceed=await advisor.beforeSave();
        if(!alive.current||latestForm.current!==formIdentity)return;
        if(!proceed){if(cardDerived)await checkDraftSource();return;}
      }
      let request:ReviewedTaskCreation={owner,id:Crypto.randomUUID(),day:clockReview.day,zone:clockReview.timeZone,
       task:{title:trimmed,kind,effort:parsedEffort,important,duration:durationMinutes,clock:time||null,days:kind==='routine'?selectedDays!:null,...(routineEdit?{series:{id:task.task_id,revision:task.routineRevision!,start:task.routineStartDate!,title:task.title,effort:task.effort,important:task.important,duration:task.duration_min??null,clock:originalClock??null,days:normalizeRoutineDays(task.routineDays)!}}:time?{conflict_policy:'check' as const}:{}),...(!routineEdit&&targetDay!==clockReview.day?{target_day:targetDay}:{}),...((initialDraft?.learningSource||initialDraft?.cardNextSource)?{distinct_title:true as const}:{})}};
      if(routineEdit){
        if(!onPrepareSeries){setLocalError('Routine schedule review is unavailable. Refresh Agenda.');return;}
        prepLock.current=true;setPreparing(true);Keyboard.dismiss();
        try{
          const projection=await onPrepareSeries(request);
          if(!alive.current)return;
          if(!projection||latestForm.current!==formIdentity){setLocalError('This routine changed. Close the form, refresh Agenda, and try again.');return;}
          request={...request,task:{...request.task,projection_token:projection.token,conflict_policy:'check'}};
        }catch{if(alive.current)setLocalError('Could not review this routine. Try again when connected.');return;}
        finally{prepLock.current=false;if(alive.current)setPreparing(false);}
      }
      if(await recovery.confirm(request)){if(request.task.series)onReviewedSeriesSaved?.(request);else onReviewedSaved?.(request);resetForm();onClose();}
      return;
    }
    const ok = await onSubmit({
      title: trimmed,
      kind,
      effort: parsedEffort,
      important,
      scheduleTime: time,
      durationMinutes,
      routineDays: kind === 'routine' ? selectedDays! : undefined,
      routineReview:routineEdit&&clockReview.day?{day:clockReview.day,timeZone:clockReview.timeZone}:undefined,
      calendarReview:!task&&clockReview.day?{day:clockReview.day,timeZone:clockReview.timeZone}:undefined,
    });
    if (ok) {
      resetForm();
      onClose();
    }
  }

  const displayError = localError || recovery.notice || error;
  const futureStart=routineEdit&&task.routineStartDate&&clockReview.day&&task.routineStartDate>clockReview.day?task.routineStartDate:null;
  const previewBase=futureStart?new Date(Date.parse(futureStart+'T00:00:00Z')-86400000).toISOString().slice(0,10):clockReview.day;
  const futureReview=routineEdit&&previewBase?reviewRoutineClocks(previewBase,routineDays,scheduleTime.trim(),clockReview.timeZone):[];

  if((!task||routineEdit)&&owner&&recovery.conflict&&!recovery.pending){
    const review=recovery.conflict,original=review.request;
    const keep=async()=>{
      const request:ReviewedTaskCreation={...original,id:Crypto.randomUUID(),...(review.kind==='private'?{private_overlap_ack:true as const,...(review.ackToken?{private_ack_token:review.ackToken}:{})}:{}),
        task:{...original.task,...(review.kind==='remote'?{conflict_policy:'allow' as const}:{})}};
      if(await recovery.confirm(request)){if(request.task.series)onReviewedSeriesSaved?.(request);else onReviewedSaved?.(request);resetForm();onClose();}
    };
    return <Modal visible={visible} transparent animationType={initialDraft?.learningSource?.selectedStepId?'none':'fade'} onRequestClose={handleClose}>
      <View style={styles.backdrop}><ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <View style={styles.header}><Text style={styles.title}>{review.kind==='private'?'Private time overlap':'Agenda time overlap'}</Text><Pressable accessibilityRole="button" disabled={recovery.busy} onPress={handleClose} style={styles.closeButton}><Text style={styles.closeText}>Close</Text></Pressable></View>
        <View testID="conflict-review-card" style={[styles.recoveryCard,styles.conflictCard]}>
          <Text style={[styles.label,styles.conflictInk]}>{original.task.title}</Text>
          <Text style={[styles.hint,styles.conflictInk]}>{original.task.series?'Future schedule from ':''}{formatProjectDate(original.task.series?(original.task.series.start&&original.task.series.start>original.day?original.task.series.start:new Date(Date.parse(original.day+'T00:00:00Z')+86400000).toISOString().slice(0,10)):original.task.target_day??original.day)} · {original.zone}</Text>
          <Text style={[styles.hint,styles.conflictInk]}>{original.task.kind==='routine'?routineDaysLabel(original.task.days??[]):'One-off'} · {original.task.clock} · {original.task.duration===null?'No length':original.task.duration+' min'}</Text>
          <Text style={[styles.hint,styles.conflictInk]}>{review.kind==='private'?(review.message??'This time overlaps a saved study or private commitment.'):review.message??(original.private_overlap_ack?'You reviewed private time. This second check shows it also overlaps a saved scheduled task or routine.':'This time overlaps a saved scheduled task or routine.')} {original.task.series?'Review covers 365 days of changed routine times. '+(original.task.duration!==original.task.series.duration?'The new length also affects today’s pending entry. ':'')+'Later clock gaps still need review. ':original.task.kind==='routine'?'Review covers the first 365 days from the routine start. Later clock gaps still need review. ':''}You can choose a new time or keep this exact time. Other commitments will not move.</Text>
        </View>
        <Pressable accessibilityRole="button" disabled={recovery.busy} onPress={recovery.clearConflict} style={[styles.submitBtn,recovery.busy&&styles.conflictDisabled]}><Text style={[styles.submitText,recovery.busy&&styles.conflictDisabledText]}>Choose another time</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={recovery.busy} onPress={()=>void keep()} style={[styles.conflictOverride,recovery.busy&&styles.conflictDisabled]}><Text style={[styles.conflictOverrideText,recovery.busy&&styles.conflictDisabledText]}>Keep overlapping time</Text></Pressable>
      </ScrollView></View>
    </Modal>;
  }

  // Recovery is a separate read-only view: never let edits silently replace
  // an uncertain request, including after an app restart or account switch.
  if((!task||routineEdit)&&owner&&(!recovery.ready||recovery.pending)){
    const saved=recovery.pending;
    return <Modal visible={visible} transparent animationType={initialDraft?.learningSource?.selectedStepId?'none':'fade'} onRequestClose={handleClose}>
      <View style={styles.backdrop}><ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <View style={styles.header}><Text style={styles.title}>{!recovery.ready&&!recovery.notice?'Opening task editor…':'Check task save'}</Text>
          <Pressable accessibilityRole="button" disabled={recovery.busy} onPress={handleClose} style={styles.closeButton}><Text style={styles.closeText}>Close</Text></Pressable></View>
        {saved&&<View style={styles.recoveryCard}>
          <Text style={styles.label}>{saved.task.series?'Edit existing routine · ':''}{saved.task.title}</Text>
          <Text style={styles.hint}>{formatProjectDate(saved.task.target_day??saved.day)} · {saved.zone}</Text>
          <Text style={styles.hint}>{saved.task.kind==='routine'?routineDaysLabel(saved.task.days??[]):'One-off'} · {saved.task.clock??'Any time'} · {saved.task.duration===null?'No length':saved.task.duration+' min'}</Text>
          <Text style={styles.hint}>Effort {saved.task.effort}/5 · {saved.task.important?'Important':'Normal'}</Text>
          <Text style={styles.hint}>{saved.task.series?'Check the exact edit to the existing series. Closing keeps this recovery for later.':'Check the same save without creating a duplicate. Closing keeps this recovery for later.'}</Text>
        </View>}
        {!!recovery.notice&&<Text accessibilityLiveRegion="polite" style={styles.errorText}>{recovery.notice}</Text>}
        {recovery.damaged&&<Pressable accessibilityRole="button" disabled={recovery.busy} onPress={()=>void recovery.discardDamaged()} style={styles.templateButton}><Text style={buttonArt.label}>{recovery.discard?'Confirm close damaged recovery':'Close damaged recovery'}</Text></Pressable>}
        {!recovery.ready?!!recovery.notice&&<Pressable accessibilityRole="button" disabled={recovery.busy} onPress={recovery.reload} style={styles.submitBtn}><Text style={styles.submitText}>Reload task recovery</Text></Pressable>:
         saved&&<><Pressable accessibilityRole="button" disabled={recovery.busy} onPress={()=>void recovery.confirm(saved).then(ok=>{if(ok){if(saved.task.series)onReviewedSeriesSaved?.(saved);else onReviewedSaved?.(saved);resetForm();onClose();}})} style={styles.submitBtn}><Text style={styles.submitText}>{recovery.busy?'Checking…':'Retry same task'}</Text></Pressable>
         {onReviewedCancel&&(!recovery.cancelReview?<Pressable accessibilityRole="button" disabled={recovery.busy} onPress={()=>recovery.setCancelReview(true)} style={styles.templateButton}><Text style={buttonArt.label}>Close unsaved task review</Text></Pressable>:<>
          <Text style={styles.hint}>Close this exact request only if it has not saved. If it already saved, the task stays in Agenda.</Text>
          <Pressable accessibilityRole="button" disabled={recovery.busy} onPress={()=>void recovery.confirm(saved,true).then(ok=>{if(ok){if(saved.task.series)onReviewedSeriesSaved?.(saved);else onReviewedSaved?.(saved);resetForm();onClose();}})} style={styles.templateButton}><Text style={buttonArt.label}>Confirm close task review</Text></Pressable>
         </>)}</>}
      </ScrollView></View>
    </Modal>;
  }

  const templateContent=<View style={styles.templateSection}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: templatesOpen }}
              aria-expanded={templatesOpen} disabled={busy} onPress={() => setTemplatesOpen(open => !open)}
              style={styles.templateToggle}>
              <Text style={styles.templateToggleLabel}>{template ? `Template: ${template.label}` : 'Meal or hydration templates'}</Text>
            </Pressable>
            {templatesOpen && <View style={styles.templateOptions}>
              {routineTemplates.map(option => (
                <Pressable key={option.id} accessibilityRole="button" disabled={busy}
                  onPress={() => applyTemplate(option)} style={styles.templateButton}>
                  <Text style={buttonArt.label}>{option.label}</Text>
                </Pressable>
              ))}
              {template && <Pressable accessibilityRole="button" disabled={busy}
                onPress={() => { setTemplate(null); setTemplatesOpen(false); setLocalError(null); }}
                style={styles.templateButton}>
                <Text style={buttonArt.label}>Use standard task fields</Text>
              </Pressable>}
            </View>}
            {template && <Text style={styles.hint}>
              {template.id === 'meal'
                ? 'Choose a time and how long to keep free. Choose the days to repeat, or choose One-off.'
                : 'Choose a time for a short water break. Choose the days to repeat, or choose One-off.'}
            </Text>}
          </View>;
  const taskTypeFields=<>          <View style={styles.row}>
            {!task && !initialDraft?.learningSource && !initialDraft?.cardNextSource && <View style={styles.flexOne}>
              <Text style={styles.label}>Type</Text>
              <View style={styles.segment}>
                <Pressable
                  accessibilityRole="radio"
                  aria-checked={kind === 'one_off'}
                  accessibilityState={{ checked: kind === 'one_off' }}
                  onPress={() => setKind('one_off')}
                  style={[styles.segmentBtn, kind === 'one_off' && styles.segmentBtnSelected]}
                >
                  <Text style={[styles.segmentText, kind === 'one_off' && styles.segmentTextSelected]}>
                    One-off
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="radio"
                  aria-checked={kind === 'routine'}
                  accessibilityState={{ checked: kind === 'routine' }}
                  onPress={() => setKind('routine')}
                  style={[styles.segmentBtn, kind === 'routine' && styles.segmentBtnSelected]}
                >
                  <Text style={[styles.segmentText, kind === 'routine' && styles.segmentTextSelected]}>
                    Routine
                  </Text>
                </Pressable>
              </View>
            </View>}

            <View style={styles.effortCol}>
              <Text style={styles.label}>Effort (1-5)</Text>
              <TextInput
                accessibilityLabel="Effort"
                keyboardType="number-pad"
                maxLength={1}
                onChangeText={setEffort}
                style={[styles.input, styles.effortInput]}
                value={effort}
              />
            </View>
          </View>

          {kind === 'routine' && <View style={styles.repeatSection}>
            <Text accessibilityRole="header" style={styles.label}>Repeat · {routineDaysLabel(routineDays)}</Text>
            <View style={styles.presetRow}>
              {([{name:'Every day',days:[...ISO_WEEKDAYS]}, {name:'Weekdays',days:[1,2,3,4,5]}, {name:'Weekends',days:[6,7]}]).map(preset=>
                <Pressable key={preset.name} accessibilityRole="button" accessibilityState={{selected:routineDays.join(',')===preset.days.join(',')}} disabled={busy}
                  onPress={()=>{setRoutineDays(preset.days);setLocalError(null);}}
                  style={[styles.repeatPreset,routineDays.join(',')===preset.days.join(',')&&buttonArt.selected]}>
                  <Text style={[buttonArt.label,routineDays.join(',')===preset.days.join(',')&&buttonArt.selectedLabel]}>{preset.name}</Text>
                </Pressable>)}
            </View>
            <View style={styles.weekdays}>
              {ISO_WEEKDAYS.map(day=>{
                const checked=routineDays.includes(day);
                return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={WEEKDAY_LABELS[day-1]} accessibilityState={{checked}} aria-checked={checked} disabled={busy}
                  onPress={()=>{setRoutineDays(before=>ISO_WEEKDAYS.filter(value=>value===day?!before.includes(day):before.includes(value)));setLocalError(null);}}
                  style={[styles.weekday,checked&&buttonArt.selected]}>
                  <Text style={[buttonArt.label,checked&&buttonArt.selectedLabel]}>{checked?"✓ ":""}{WEEKDAY_LABELS[day-1].slice(0,3)}</Text>
                </Pressable>;
              })}
            </View>
            <Text style={styles.hint}>{task?'Today’s existing entry stays. Future dates follow your chosen days.':'Each selected day gets its own entry. Alerts follow your reminder settings.'}</Text>
          </View>}

  </>;
  return (
    <Modal visible={visible} transparent animationType={initialDraft?.learningSource?.selectedStepId?'none':'fade'} onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheetFrame}>
          <View style={[styles.header,styles.stickyHeader]}>
            <Text style={styles.title}>{task ? 'Edit task' : 'New task'}</Text>
            <Pressable accessibilityRole="button" onPress={handleClose} style={styles.closeButton}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView ref={formScroll} pointerEvents={preparing?'none':'auto'} style={styles.formBody} contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
          {initialAgendaDate&&!task&&!initialDraft&&<View style={styles.xDraftIntro} testID="selected-date-task-intro">
            <Text style={styles.xDraftKicker}>AGENDA · SELECTED DATE</Text>
            <Text accessibilityRole="header" style={styles.xDraftHeading}>{validReviewedTaskDate(targetDay,clockReview.day??'')?'New task for '+formatProjectDate(targetDay):'Check the task date'}</Text>
            <Text style={styles.xDraftCopy}>Opened from {formatProjectDate(initialAgendaDate)}. Check or change the date before saving; nothing has been added yet.</Text>
          </View>}
          {initialDraft&&!task&&<View style={styles.xDraftIntro} testID={initialDraft.learningSource?'learning-task-intro':initialDraft.cardNextSource?'card-next-task-intro':initialDraft.reminderRequested?'task-reminder-draft-intro':initialDraft.practiceRoutine?'practice-routine-intro':undefined}>
            <Text style={styles.xDraftKicker}>{initialDraft.learningSource?(initialDraft.learningSource.selectedStepId?'YOUR LEARNING PLAN':'X · LEARNING PLAN'):initialDraft.cardNextSource?'X · CARD TO AGENDA':initialDraft.reminderRequested?'X · TASK REMINDER':initialDraft.practiceRoutine?'X · PRACTICE HABIT':'X · YOUR PLAN'}</Text>
            <Text accessibilityRole="header" style={styles.xDraftHeading}>{(initialDraft.learningSource??initialDraft.cardNextSource)?.original.title??(initialDraft.reminderRequested?'Review the reminder':initialDraft.practiceRoutine?'Make time to learn':'Check the details')}</Text>
            <Text style={styles.xDraftCopy}>{initialDraft.learningSource?(initialDraft.learningSource.selectedStepId?'Selected ready step from your saved path. Review the date (a future target date is prefilled when valid). This is a separate Agenda task; it will not check off the learning step.':'Next ready step from your saved path. Choose its day and effort. This is a separate Agenda task; it will not check off the learning step.'):initialDraft.cardNextSource?'Your saved next step. Choose its day, effort and estimate. This adds a separate task, not a card progress entry.':initialDraft.reminderRequested?'This adds a timed Agenda task, not a separate alarm. Phone alerts follow your Settings, quiet hours and device permission.':initialDraft.practiceRoutine?'Choose the days and length. Leave the clock blank for flexible practice and no timed alert. This is an Agenda task, not recorded study progress.':'Nothing is saved yet. Make it yours before adding it.'}</Text>
            {initialDraft.reminderRequested&&<Text style={styles.xDraftHeading} testID="task-reminder-when">{validReviewedTaskDate(targetDay,clockReview.day??'')?formatProjectDate(targetDay):'Choose date'} · {validReminderTime(scheduleTime.trim())?scheduleTime.trim():'Choose time'} · {clockReview.timeZone}</Text>}
            {initialDraft.reminderRequested&&<Text testID="task-reminder-delivery" style={styles.xDraftCopy}>{remindersEnabled===false?'Reminders are off in Settings. Saving won’t turn them on.':Platform.OS==='web'?'This browser does not post phone alerts.':'No phone alarm is confirmed yet.'}</Text>}
          </View>}
          {initialRoutineProposal&&task&&<Text style={styles.hint}>Routine review from X. Check future days and time before saving. Today’s saved entry stays.</Text>}
          <View style={styles.titleFields}>
          <Text style={styles.label}>Title</Text>
          <TextInput
            accessibilityLabel="Task title"
            editable={!initialDraft?.learningSource&&!initialDraft?.cardNextSource}
            onChangeText={setTitle}
            placeholder="e.g. gym, read 20 pages"
            placeholderTextColor={theme.colors.textMuted}
            style={styles.input}
            value={title}
          />
          </View>

          {!initialDraft?.reminderRequested&&taskTypeFields}

          {!task&&owner&&clockReview.day&&<View style={styles.dateFields}>
            <Text style={styles.label}>{kind==='routine'?'Routine starts on':'Task date'}</Text>
            <View style={styles.dateRow}>
              <TextInput accessibilityLabel="Task date" placeholder="YYYY-MM-DD" value={targetDay} onChangeText={value=>{setTargetDay(value);setQuickSelection(null);setLocalError(null);}} maxLength={10} style={[styles.input,styles.dateInput]}/>
              {[{label:'Today',day:clockReview.day},{label:'Tomorrow',day:new Date(Date.parse(clockReview.day+'T00:00:00Z')+86400000).toISOString().slice(0,10)}].map(choice=><Pressable key={choice.label} accessibilityRole="button" accessibilityState={{selected:targetDay===choice.day}} onPress={()=>{setTargetDay(choice.day);setQuickSelection(null);setLocalError(null);}} style={[styles.datePreset,targetDay===choice.day&&buttonArt.selected]}><Text style={[buttonArt.label,targetDay===choice.day&&buttonArt.selectedLabel]}>{choice.label}</Text></Pressable>)}
            </View>
            {!initialDraft?.reminderRequested&&<Text style={styles.hint}>Up to 365 days ahead · Agenda → Later tasks.</Text>}
          </View>}
          {(!task||routineEdit) && <>
          <View style={styles.scheduleFields}>
          <Text style={styles.label}>{template ? 'Time in your LifeQuest time zone (HH:MM)' : initialDraft?.reminderRequested?'Reminder time (HH:MM)':'Time (HH:MM, optional)'}</Text>
          <View style={styles.dateRow}>
          <TextInput
            accessibilityLabel="Schedule time"
            onChangeText={value => { setScheduleTime(value); setQuickSelection(null); setLocalError(null); }}
            placeholder={initialDraft?.reminderRequested?"e.g. 18:00":"No fixed time"}
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input,styles.dateInput]}
            value={scheduleTime}
          />
          {!template&&!routineEdit && <Pressable accessibilityRole="button" disabled={!task&&targetDay!==clockReview.day} accessibilityState={{disabled:!task&&targetDay!==clockReview.day}} onPress={setTwoMinutesFromNow} style={[styles.quickBtn,!task&&targetDay!==clockReview.day&&styles.disabled]}>
              <Text style={styles.quickBtnText}>+2 min</Text>
          </Pressable>}
          </View>
          {!task&&clockReview.day&&<Text style={styles.hint}>{!validReviewedTaskDate(targetDay,clockReview.day)?'Check task date · ':''}{clockReview.timeZone} · Alerts follow Settings.</Text>}
          </View>
          {initialDraft?.reminderRequested&&clockReview.day&&validReviewedTaskDate(targetDay,clockReview.day)&&!catchUpDays(clockReview.day).includes(targetDay)&&<Text style={styles.reviewWarning}>This date is outside the current seven-day alert window. Reopen LifeQuest closer to the date to sync phone alerts.</Text>}
          {routineEdit&&<View style={styles.routineReview} testID="routine-clock-review">
            <Text style={styles.label}>Future routine review</Text>
            <Text style={styles.hint}>Saved clock: {originalClock?.slice(0,5)||'Any time'} · Proposed: {scheduleTime.trim()||'Any time'}</Text>
            <Text style={styles.hint}>{futureStart?'Starts '+formatProjectDate(futureStart)+' in '+clockReview.timeZone+'.':'Starts tomorrow in '+clockReview.timeZone+'.'} Today’s existing clock and recorded results stay as they are. Individually repaired days keep their own clock unless you remove that repeat day. Changing length also affects today’s pending entry. Review covers the next 365 days of changed timings.</Text>
            {futureReview.map(row=><Text key={row.day} style={row.available?styles.hint:styles.reviewWarning}>{formatProjectDate(row.day)} · {row.available?(row.clock||'Any time'):'Time needs review · no alarm'}</Text>)}
          </View>}
          </>}

          {initialDraft?.reminderRequested&&taskTypeFields}

          <View style={styles.detailFields}>
          <View style={styles.detailDuration}>
              <Text style={styles.label}>{template ? 'Break length in minutes' : 'Work time (min, optional)'}</Text>
              <TextInput
                accessibilityLabel={template ? 'Break length in minutes' : 'Work time in minutes'}
                keyboardType="number-pad"
                maxLength={4}
                onChangeText={setDuration}
                placeholder="e.g. 30"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.input}
                value={duration}
              />
              <Text style={styles.hint}>{template ? 'Reserves this time in your plan.' : scheduleTime ? 'Leave blank for a start reminder only.' : 'Helps X plan free time.'}</Text>
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="Mark as important (urgent)"
            accessibilityState={{ checked: important }} aria-checked={important}
            onPress={() => setImportant((v) => !v)}
            style={styles.checkRow}
          >
            <View style={[styles.checkbox, important && styles.checkboxChecked]}>
              {important && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.checkLabel}>Mark as important (urgent)</Text>
          </Pressable>
          </View>

          {!task&&!initialDraft?.learningSource&&!initialDraft?.cardNextSource&&templateContent}
          {!recovery.pending&&!recovery.conflict&&<TaskPlanAdvicePanel advisor={advisor}/>}

          </ScrollView>
          <View style={styles.stickyFooter}>
          {!!displayError && (
            <View style={styles.errorBox}>
              <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                {displayError}
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={busy||recovery.busy||preparing||advisor.checking}
            onPress={() => void handleSave()}
            style={({ pressed }) => [
              styles.submitBtn,
              busy && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.submitText}>{preparing||advisor.checking?'Reviewing…':busy ? 'Saving…' : task ? 'Save changes' : advisor.keep?'Keep and add task':'Add task'}</Text>
          </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 28, 24, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: theme.layout.phoneWidth - 24,
    flexGrow: 0,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  sheetFrame: {
    width:'100%',maxWidth:theme.layout.phoneWidth-24,maxHeight:'100%',flexShrink:1,overflow:'hidden',
    backgroundColor:theme.colors.surface,borderRadius:theme.radii.lg,borderWidth:1,borderColor:theme.colors.border,
  },
  stickyHeader:{paddingHorizontal:12,paddingTop:8,paddingBottom:8,borderBottomWidth:1,borderColor:theme.colors.border,marginBottom:0},
  formBody:{flexGrow:0,flexShrink:1,minHeight:0},
  formContent:{paddingHorizontal:12,paddingVertical:8,gap:6},
  stickyFooter:{paddingHorizontal:12,paddingTop:6,paddingBottom:8,borderTopWidth:1,borderColor:theme.colors.border},
  sheetContent: {
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xxs,
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
  },
  closeButton: { ...buttonArt.tile,
    minHeight:44,justifyContent:'center',padding: theme.spacing.xs,
  },
  closeText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  label: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
    marginBottom: theme.spacing.xxs,
  },
  hint: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.sm,
    marginTop: theme.spacing.xxs,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surfaceMuted,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    paddingHorizontal: theme.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    alignItems: 'flex-end',
  },
  flexOne: { flex: 1 },
  effortCol: { width: 84 },
  effortInput: { textAlign: 'center' },
  segment: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    overflow: 'hidden',
  },
  segmentBtn: { ...buttonArt.tile,
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnSelected: { ...buttonArt.selected },
  segmentText: { ...buttonArt.label,
    fontSize: theme.typography.size.sm,
  },
  segmentTextSelected: { ...buttonArt.selectedLabel },
  conflictCard:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
  conflictInk:{color:semantic.pending.ink},
  conflictOverride:{...buttonArt.tile,minHeight:48,paddingHorizontal:12,alignItems:'center',justifyContent:'center',backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderBottomColor:semantic.pending.ink},
  conflictOverrideText:{color:semantic.pending.ink,fontWeight:'800',fontSize:theme.typography.size.base},
  conflictDisabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},
  conflictDisabledText:{color:semantic.muted.ink},
  recoveryCard: {gap:theme.spacing.xxs,padding:theme.spacing.sm,backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1,borderRadius:theme.radii.sm},
  xDraftIntro:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:theme.radii.sm,padding:theme.spacing.sm,gap:3},
  xDraftKicker:{color:semantic.plan.ink,fontSize:theme.typography.size.xs,fontWeight:'800',letterSpacing:1},
  xDraftHeading:{color:semantic.plan.ink,fontSize:theme.typography.size.lg,fontWeight:'800'},
  xDraftCopy:{color:semantic.plan.ink,fontSize:theme.typography.size.sm},
  titleFields:{gap:2},
  dateFields:{gap:3,padding:7,borderWidth:1,borderColor:semantic.plan.border,borderRadius:theme.radii.sm,backgroundColor:semantic.plan.surface},
  scheduleFields:{gap:3,paddingHorizontal:7},
  dateRow:{flexDirection:'row',alignItems:'center',gap:5},
  dateInput:{flex:1,minWidth:0,paddingHorizontal:7},
  datePreset:{...buttonArt.tile,minHeight:44,paddingHorizontal:7,justifyContent:'center'},
  detailFields:{flexDirection:'row',alignItems:'center',gap:8,padding:7,borderWidth:1,borderColor:semantic.pending.border,borderRadius:theme.radii.sm,backgroundColor:semantic.pending.surface},
  detailDuration:{flex:1,minWidth:0},
  templateToggle:{...buttonArt.tile,minHeight:44,paddingHorizontal:10,justifyContent:'center',backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},
  templateToggleLabel:{...buttonArt.label,color:semantic.care.ink},
  templateSection: { gap: theme.spacing.xxs },
  templateOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  templateButton: { ...buttonArt.tile, minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
  repeatSection: {gap:theme.spacing.xs},
  presetRow: {flexDirection:'row',flexWrap:'wrap',gap:theme.spacing.xs},
  repeatPreset: {...buttonArt.tile,minHeight:44,paddingHorizontal:10,justifyContent:'center'},
  weekdays: {flexDirection:'row',flexWrap:'wrap',gap:theme.spacing.xs},
  weekday: {...buttonArt.tile,width:58, minHeight:44,paddingHorizontal:6,alignItems:'center',justifyContent:'center'},
  quickBtn: { ...buttonArt.tile,
    minHeight:44,minWidth:60,justifyContent:'center',alignItems:'center',paddingHorizontal:theme.spacing.sm,
  },
  quickBtnText: { ...buttonArt.label,
    fontSize: theme.typography.size.xs,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap:6,flex:1,minWidth:0,minHeight:44,paddingVertical:4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: theme.colors.borderAccent,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: theme.colors.primary,
  },
  checkmark: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  checkLabel: {
    flex:1,minWidth:0,color: theme.colors.textPrimary,
    fontSize: theme.typography.size.md,
  },
  errorBox: {
    backgroundColor: theme.colors.errorBg,
    borderColor: theme.colors.errorBorder,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.sm,
  },
  errorText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
  },
  submitBtn: { ...buttonArt.primary,
    minHeight: 48,

    alignItems: 'center',
    justifyContent: 'center',
    marginTop: theme.spacing.xs,
  },
  submitText: { ...buttonArt.label,
    fontSize: theme.typography.size.base,
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
  routineReview:{gap:5,padding:10,borderRadius:8,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface},
  reviewWarning:{fontSize:12,color:theme.colors.errorText,lineHeight:18},
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
