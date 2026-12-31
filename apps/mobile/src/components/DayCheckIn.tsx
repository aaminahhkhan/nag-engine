import { useEffect, useRef, useState,type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { parseCheckInMinutes, planDayCheckIn,makeCheckInAdvice,type CheckInAdvice,freeTimeStudyKey,freeTimeLearningKey,type ProjectCard, type CheckInStage, type CheckInValues, type HomeTaskItem, type NamedStudyBlock } from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';

export default function DayCheckIn({stage, checkedInAt, tasks, studyBlocks,cards=[], timeZone, ready, onLeaving, onClose, onResult, excluded, restPreference=0, values, onValues, previewNonce=0,departureReview,protectedChanged=false}: {
  stage: CheckInStage; checkedInAt: number; tasks: HomeTaskItem[];
  studyBlocks: readonly NamedStudyBlock[]; cards?:readonly ProjectCard[];timeZone: string; ready: boolean;
  onLeaving: () => void; onClose: () => void; onResult: (text: string, suggestedId?: string, advice?:CheckInAdvice|null) => void;
  excluded: ReadonlySet<string>; restPreference?:number;
  departureReview?:ReactNode;protectedChanged?:boolean;
  values:CheckInValues;onValues:(values:Partial<CheckInValues>)=>void;previewNonce?:number;
}) {
  const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
  const {travel,rest,window}=values;
  const handledPreview=useRef(0);
  const [error, setError] = useState('');
  function preview() {
    if (!ready) {
      setError("I can’t check your Agenda and study plans right now. You can still choose Just rest.");
      return;
    }
    const trip = stage === 'home' ? 0 : parseCheckInMinutes(travel, 240);
    const breakTime = parseCheckInMinutes(rest, 240);
    const workWindow = parseCheckInMinutes(window, 240);
    if (trip === null || breakTime === null || workWindow === null) {
      setError('Enter 0 to 240 minutes for each estimate. Use 0 if you don’t need that time.');
      return;
    }
    const plan = planDayCheckIn(tasks, {checkedInAt:new Date(checkedInAt), now:new Date(),
      travel:trip, rest:breakTime, window:workWindow, exclude:excluded, timeZone, studyBlocks,cards});
    const show = (date: Date) => date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZone});
    if (plan.kind === 'invalid') {
      setError('I couldn’t read the check-in time. Nothing was changed.'); return;
    }
    if (plan.kind === 'expired') {
      onResult('That check-in has expired. Tell me when you’re leaving or when you’re home.'); return;
    }
    if (plan.kind === 'no_window') {
      onResult('There’s no work window left in that estimate. I’m leaving the time open. Nothing moved.'); return;
    }
    const lead = stage === 'leaving' ? 'Estimated home at '+show(plan.arrival)+'. ' : '';
    if (plan.kind === 'unknown_time') {
      onResult(lead+'I can’t confirm the time for “'+plan.task.title+'”. I’m leaving the time open. Nothing moved.'); return;
    }
    if (plan.kind === 'commitment') {
      onResult(lead+'“'+plan.task.title+'” conflicts with that plan. I won’t move it or add another task.'); return;
    }
    const open = show(plan.startsAt)+' to '+show(plan.endsAt);
    const boundary = plan.next ? ' before “'+plan.next.title+'”' : '';
    const advice=makeCheckInAdvice(plan,tasks,{at:checkedInAt,travel:trip,rest:breakTime,window:workWindow,excluded});
    if(plan.choice.kind==='focus_in_progress'){
      onResult(lead+'Your focus timer for “'+plan.choice.title+'” overlaps that time. I won’t add another suggestion. Nothing moved.');return;
    }
    if(plan.choice.kind==='study_clock_review'){
      onResult(lead+'A saved study time needs review. I’m leaving the time open. Nothing moved.');return;
    }
    if(plan.choice.kind==='study'){
      const choice=plan.choice,topic=choice.session.topic||choice.exam;
      onResult(lead+'After rest, '+open+' is open'+boundary+'. If you want to study, “'+topic+'” ('+choice.session.minutes+' min) from '+choice.exam+' fits. '+(choice.nearDeadline?'That exam is close. ':'')+'This is your saved block, not a new appointment. Nothing moved.',freeTimeStudyKey(choice.cardId,choice.session.id),advice);return;
    }
    if(plan.choice.kind==='learning'){
      const choice=plan.choice;
      onResult(lead+'After rest, '+open+' is open'+boundary+'. If you want to learn, “'+choice.step.title+'” ('+choice.step.minutes+' min) from '+choice.project+' fits. It is a saved ready step, not a new appointment. Nothing moved.',freeTimeLearningKey(choice.cardId,choice.step.id),advice);return;
    }
    if (plan.choice.kind !== 'task') {
      onResult(lead+'After rest, you have '+open+boundary+'. Nothing on your flexible list fits. No need to fill it.'); return;
    }
    onResult(lead+'After rest, '+open+' is open'+boundary+'. If you want to work, “'+
      plan.choice.task.title+'” fits ('+plan.choice.task.duration_min+' min). No tasks or reminders changed.', plan.choice.task.id,advice);
  }

  useEffect(()=>{if(previewNonce>handledPreview.current){handledPreview.current=previewNonce;preview();}},[previewNonce]);
  useEffect(()=>setError(''),[travel,rest,window]);

  const action=(label:string,onPress:()=>void,kind:'primary'|'care'|'secondary'='secondary')=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({pressed})=>[styles.action,kind==='primary'?art.primary:kind==='care'?styles.careAction:art.tile,pressed&&art.pressed]}><Text style={kind==='care'?styles.careLabel:art.label}>{label}</Text></Pressable>;
  const estimate=(key:keyof CheckInValues,label:string,accessibleLabel:string,tone:typeof meaning.plan|typeof meaning.care|typeof meaning.pending)=>
    <View style={[styles.estimate,{backgroundColor:tone.surface,borderColor:tone.border}]}>
      <View style={styles.labelBlock}><Text style={[styles.estimateLabel,{color:tone.ink}]}>{label}</Text><Text style={[styles.unit,{color:tone.ink}]}>minutes</Text></View>
      <TextInput accessibilityLabel={accessibleLabel} placeholder="—" value={values[key]} onChangeText={value=>onValues({[key]:value})}
        keyboardType="number-pad" maxLength={3} style={[styles.input,{borderColor:tone.border}]} placeholderTextColor={blue.secondary}/>
    </View>;
  if (stage === 'tentative') return <View style={styles.box}>
    <Text style={styles.note}>Nothing moves for a maybe. Tell X when you actually leave.</Text>
    <View style={styles.row}>
      <View style={styles.cell}>{action('Leaving now',onLeaving,'primary')}</View>
      <View style={styles.cell}>{action('Keep my plan',onClose)}</View>
    </View>
  </View>;
  return <View style={styles.box} testID="travel-rest-check-in">
    <View style={styles.heading}><QuestArtBadge id="rest" tone={meaning.care} compact inset/><Text accessibilityRole="header" style={styles.title}>{stage === 'home' ? 'Home check-in' : 'Leaving check-in'}</Text></View>
    <Text style={styles.note}>Protect travel and rest first. Enter 0 if you need no time. X only suggests work if you ask.</Text>
    {departureReview}
    {stage === 'leaving' && estimate('travel','Travel home','Travel minutes',meaning.plan)}
    {!!restPreference && rest===String(restPreference) && <Text style={styles.note}>Your usual rest time is filled in. Change it if today is different.</Text>}
    {estimate('rest','Rest','Rest minutes',meaning.care)}
    {estimate('window','Free time after rest','Free minutes after rest',meaning.pending)}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {action('See what fits',preview,'primary')}
    <View style={styles.row}>
      <View style={styles.cell}>{action('Just rest',() => onResult(protectedChanged?'Take the time to rest. Your confirmed early finish stays saved; no task or reminder changed.':'Take the time to rest. Nothing moved and no reminder was added.'),'care')}</View>
      <View style={styles.cell}>{action('Cancel check-in',onClose)}</View>
    </View>
  </View>;
}

const base = StyleSheet.create({
  box:{gap:8,padding:12,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,backgroundColor:blue.paper},
  heading:{flexDirection:'row',alignItems:'center',gap:7},
  title:{color:blue.ink,fontWeight:'800',fontSize:17,flex:1,minWidth:0},
  note:{color:blue.secondary,fontSize:13,lineHeight:19},
  row:{flexDirection:'row',gap:7},
  cell:{flex:1,minWidth:0},
  estimate:{flexDirection:'row',alignItems:'center',gap:8,padding:7,borderWidth:1,borderRadius:8},
  labelBlock:{flex:1,minWidth:0,gap:2},
  estimateLabel:{fontWeight:'800',fontSize:14,lineHeight:19},
  unit:{fontSize:11,lineHeight:14},
  input:{width:72,minHeight:44,paddingHorizontal:8,textAlign:'center',color:blue.ink,borderRadius:6,borderWidth:1,backgroundColor:'#fffaf0',fontWeight:'700',fontSize:15},
  action:{minHeight:44,paddingHorizontal:7,paddingVertical:6,alignItems:'center',justifyContent:'center'},
  careAction:{...buttons.tile,backgroundColor:meaning.care.surface,borderColor:meaning.care.ink,borderBottomColor:meaning.care.ink},
  careLabel:{color:meaning.care.ink,fontWeight:'800'},
  error:{color:blue.ember,fontWeight:'700',fontSize:13,lineHeight:18},
});
