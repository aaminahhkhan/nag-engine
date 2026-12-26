import {useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {catchUpDays,formatProjectDate,proposeStudyCatchUp,studyMinutes,type CatchUpAvailability,type CatchUpMove,type ProjectCard,type StudyHorizon} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';

type Review={horizon:StudyHorizon;availability:CatchUpAvailability[];moves:CatchUpMove[];left:number};
const key=(move:CatchUpMove)=>JSON.stringify([move.cardId,move.sessionId]);

export default function StudyCatchUpReview({owner,today,zone,cards,single=false,onSave,onClose}:{
 owner:string;today:string;zone:string;cards:ProjectCard[];single?:boolean;
 onSave:(availability:CatchUpAvailability[],moves:CatchUpMove[],horizon:StudyHorizon)=>Promise<'saved'|'changed'|'protected'|'error'>;
 onClose:()=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttonArt);
 const scope=useRef(JSON.stringify([owner,today,zone])),currentScope=JSON.stringify([owner,today,zone]);
 const stale=scope.current!==currentScope;
 const [values,setValues]=useState<Record<string,string>>({});
 const [review,setReview]=useState<Review|null>(null);
 const [unchecked,setUnchecked]=useState<Set<string>>(new Set());
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const locked=useRef(false),[horizon,setHorizon]=useState<StudyHorizon>(single?14:7);
 const [dayIndex,setDayIndex]=useState(0);
 const days=catchUpDays(today,horizon),visibleDays=single?days.slice(dayIndex,dayIndex+1):days;
 const selected=review?.moves.filter(move=>!unchecked.has(key(move)))??[];
 const remaining=(review?.left??0)+(review?.moves.length??0)-selected.length;
 const label=(day:string)=>day===today?'Today':formatProjectDate(day);
 const availabilityMinutes=(raw:string)=>!raw.trim()||/^0+$/.test(raw.trim())?0:studyMinutes(raw.trim(),240);
 const entered=visibleDays.map(day=>availabilityMinutes(values[day]??''));
 const validMinutes=entered.every(n=>n!==null);
 const total=entered.reduce<number>((sum,n)=>sum+(n??0),0);
 const populated=entered.filter(n=>n!==null&&n>0).length;

 const action=(name:string,fn:()=>void,primary=false,disabled=false)=><Pressable
   accessibilityRole="button" accessibilityLabel={name} accessibilityState={{disabled:disabled||busy}}
   disabled={disabled||busy} onPress={fn}
   style={({pressed})=>[styles.action,primary&&art.primary,(disabled||busy)&&styles.disabled,pressed&&art.pressed]}>
   <Text style={[primary?art.label:styles.actionLabel,(disabled||busy)&&styles.disabledLabel]}>{name}</Text>
 </Pressable>;

 function reviewPlan(){
  setError('');
  if(stale){setError('Your account date or time zone changed. Close this review and start again.');return;}
  const availability:CatchUpAvailability[]=[];
  for(const day of visibleDays){
   const value=values[day]?.trim();if(!value||/^0+$/.test(value))continue;
   const minutes=studyMinutes(value,240);
   if(minutes===null){setError('Use a whole number from 0 to 240 for each day.');return;}
   availability.push({day,minutes});
  }
  if(!availability.length){setError('No time entered. Leave your schedule as-is, or enter free minutes for a day.');return;}
  const proposal=proposeStudyCatchUp(cards,today,availability,horizon);
  const moves=single?proposal.moves.slice(0,1):proposal.moves;
  setUnchecked(new Set());setReview({availability,horizon,moves,left:proposal.left+proposal.moves.length-moves.length});
 }

 async function save(){
  if(!review||!selected.length||(single&&selected.length!==1)||locked.current||stale)return;
  locked.current=true;setBusy(true);setError('');
  try{
   const result=await onSave(review.availability,selected,review.horizon);
   if(result==='changed')setError('Your study plan or private commitments changed. Go back and review a fresh draft. Nothing moved.');
   if(result==='protected')setError('Your private calendar is not ready. Check protected time in Agenda and try again. Nothing moved.');
   if(result==='error')setError('Couldn’t save the moves. Your review is still here.');
  }catch{setError('Couldn’t save the moves. Your review is still here.');}
  finally{setBusy(false);locked.current=false;}
 }

 return <View testID="study-catch-up-review" style={styles.panel}>
  <View style={styles.hero}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={styles.heroCopy}>
    <Text style={styles.kicker}>{review?'STEP 2 OF 2 · REVIEW':'STEP 1 OF 2 · YOUR TIME'}</Text>
    <Text accessibilityRole="header" style={styles.title}>{review?(single?'Review one move':'Review the moves'):(single?'One small study step':'Catch up on missed study')}</Text>
    <Text style={styles.copy}>{review?'Nothing moves until you save.':single?'One session is enough for now.':'Choose only the minutes you can actually spare.'}</Text>
  </View></View>
  {stale?<View style={styles.warning}><Text accessibilityLiveRegion="polite" style={styles.warningText}>Your account date or time zone changed. Close this review and start again. Nothing moved.</Text>{action('Leave it as is',onClose)}</View>:!review?<>
   <Text style={styles.copy}>{single?'Choose one date and spare minutes after class, travel and rest. X keeps a five-minute buffer. Only the chosen date is reviewed.':'Enter free minutes after classes, travel and existing plans. Blank days stay free. X leaves a five-minute buffer on each chosen day.'}</Text>
   <View style={styles.summary} testID="catch-up-time-summary">
    <Text style={styles.summaryValue}>{validMinutes?total+' min':'Check minutes'}</Text>
    <Text style={styles.summaryText}>{validMinutes?populated+' '+(populated===1?'day':'days')+' with time entered':'Use 0–240 whole minutes per day.'}</Text>
   </View>
   <View style={styles.weekTitle}><Text accessibilityRole="header" style={styles.section}>{single?'Choose one date':'Next '+horizon+' days'}</Text>
    <Text style={styles.weekNote}>Profile dates</Text></View>
   {single&&<View style={styles.singleDayNav}>
    <Pressable accessibilityRole="button" accessibilityLabel="Previous study date" disabled={busy||dayIndex===0} accessibilityState={{disabled:busy||dayIndex===0}} onPress={()=>{setDayIndex(i=>Math.max(0,i-1));setError('');}} style={({pressed})=>[styles.dayArrow,(busy||dayIndex===0)&&styles.disabled,pressed&&art.pressed]}><Text style={styles.actionLabel}>‹</Text></Pressable>
    <Text style={styles.selectedDay}>{formatProjectDate(days[dayIndex]??today)}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Next study date" disabled={busy||dayIndex>=days.length-1} accessibilityState={{disabled:busy||dayIndex>=days.length-1}} onPress={()=>{setDayIndex(i=>Math.min(days.length-1,i+1));setError('');}} style={({pressed})=>[styles.dayArrow,(busy||dayIndex>=days.length-1)&&styles.disabled,pressed&&art.pressed]}><Text style={styles.actionLabel}>›</Text></Pressable>
   </View>}
   <View style={styles.week}>
    {visibleDays.map((day,index)=>{
     const value=values[day]??'',valid=availabilityMinutes(value);
     return <View key={day}>
      {index===7&&<Text accessibilityRole="header" style={styles.section}>Second week</Text>}
      <View style={[styles.line,valid!==null&&valid>0&&styles.lineFilled]}>
       <View style={styles.dayText}><Text style={styles.date}>{label(day)}</Text>{day===today&&!single&&<Text style={styles.small}>{formatProjectDate(day)}</Text>}</View>
       <TextInput style={[styles.field,valid===null&&styles.badField]} keyboardType="number-pad" maxLength={3} placeholder="0 min" placeholderTextColor={blue.secondary}
        accessibilityLabel={'Free minutes '+label(day)} value={value} editable={!busy}
        onChangeText={v=>{setError('');setValues(current=>({...current,[day]:v}));}}/>
      </View>
     </View>
    })}
   </View>
   {!single&&action(horizon===7?'Show second week':'Show one week',()=>{setError('');setHorizon(horizon===7?14:7);})}
   {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
   {action(single?'Review one session':'Review catch-up plan',reviewPlan,true)}
   {action('Leave it as is',onClose)}
  </>:<>
   <View style={styles.summary} testID="catch-up-move-summary">
    <Text style={styles.summaryValue}>{selected.length} selected · {selected.reduce((sum,move)=>sum+move.minutes,0)} min</Text>
    <Text style={styles.summaryText}>{single?'Only this session will move. No new time or reminder.':'Only these sessions will move. No new times or reminders.'}</Text>
   </View>
   <Text style={styles.copy}>{review.moves.length?(single?'Only one fitting session is suggested. You can leave it unchanged.':'Choose which sessions to move. Everything else stays as saved.'):'No missed session fits those minutes before its deadline. Nothing needs to move.'}</Text>
   {!!remaining&&<View style={styles.warning}><Text style={styles.warningText}>{remaining} {remaining===1?'session stays':'sessions stay'} open. No need to fit them all in.</Text></View>}
   {review.moves.map(move=>{
    const id=key(move),checked=!unchecked.has(id);
    return <Pressable key={id} style={[styles.move,checked&&styles.moveSelected]} accessibilityRole="checkbox" aria-checked={checked}
     accessibilityState={{checked,disabled:busy}} accessibilityLabel={'Move '+move.title} disabled={busy} onPress={()=>setUnchecked(current=>{
      const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;
     })}>
     <View style={[styles.check,checked&&styles.checkSelected]}><Text style={[styles.checkMark,checked&&styles.checkMarkSelected]}>{checked?'✓':''}</Text></View>
     <View style={styles.moveCopy}>
      <Text style={styles.moveTitle}>{move.title} · {move.minutes} min</Text>
      <View style={styles.dateRoute}><Text style={styles.from}>{formatProjectDate(move.from)}</Text><Text style={styles.arrow}>→</Text><Text style={styles.to}>{label(move.to)}</Text></View>
      {(move.reminderTime||move.plannedTime)&&<Text style={styles.small}>Clears old {move.reminderTime??move.plannedTime} {move.reminderTime?'reminder':'study time'}. New session is untimed.</Text>}
     </View>
    </Pressable>
   })}
   {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
   {!!review.moves.length&&action(busy?'Saving…':single?'Save this study move':'Save selected moves',()=>void save(),true,!selected.length)}
   {action('Change available time',()=>{setReview(null);setError('');})}
   {action('Leave it as is',onClose)}
  </>}
 </View>;
}

const base=StyleSheet.create({
 panel:{padding:12,gap:10,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,backgroundColor:blue.paper},
 hero:{flexDirection:'row',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,padding:10,gap:8},heroCopy:{flex:1,minWidth:0,gap:3},
 kicker:{color:semantic.plan.ink,fontSize:10,fontWeight:'800',letterSpacing:.5},title:{fontWeight:'800',color:semantic.plan.ink,fontSize:17,lineHeight:21},
 copy:{color:blue.ink,lineHeight:19,fontSize:13},small:{color:blue.secondary,fontSize:12,lineHeight:17},section:{fontWeight:'800',color:blue.ink,fontSize:15,lineHeight:20},
 summary:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:9,padding:10,gap:3},summaryValue:{color:semantic.care.ink,fontSize:18,lineHeight:23,fontWeight:'800'},summaryText:{color:semantic.care.ink,fontSize:12,lineHeight:17},
 singleDayNav:{flexDirection:'row',alignItems:'center',gap:8},selectedDay:{flex:1,minWidth:0,textAlign:'center',fontSize:14,fontWeight:'800',color:semantic.plan.ink},dayArrow:{...buttonArt.tile,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',padding:4,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},
 weekTitle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'},weekNote:{fontSize:11,color:blue.secondary},week:{gap:6},
 line:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,padding:6,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8},
 lineFilled:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},dayText:{flex:1,minWidth:0,gap:2,paddingHorizontal:3},date:{color:blue.ink,fontSize:14,fontWeight:'700'},
 field:{minHeight:48,width:82,borderWidth:1,borderRadius:7,paddingHorizontal:9,borderColor:semantic.plan.border,backgroundColor:'#fffaf0',color:blue.ink,fontSize:16},badField:{borderColor:semantic.deadline.ink},
 move:{minHeight:58,borderWidth:1,borderColor:semantic.muted.border,backgroundColor:semantic.muted.surface,borderRadius:9,padding:10,flexDirection:'row',gap:8,alignItems:'flex-start'},moveSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},
 check:{width:24,height:24,borderRadius:6,borderWidth:2,borderColor:semantic.muted.ink,alignItems:'center',justifyContent:'center'},checkSelected:{backgroundColor:semantic.care.ink,borderColor:semantic.care.ink},checkMark:{fontSize:16,color:semantic.muted.ink,fontWeight:'900'},checkMarkSelected:{color:'#fff'},
 moveCopy:{flex:1,minWidth:0,gap:5},moveTitle:{fontWeight:'800',color:blue.ink,fontSize:14,lineHeight:19},dateRoute:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},from:{fontSize:12,color:semantic.muted.ink},arrow:{color:semantic.plan.ink,fontWeight:'800'},to:{fontSize:13,fontWeight:'800',color:semantic.plan.ink,backgroundColor:semantic.plan.surface,borderRadius:5,padding:4},
 warning:{backgroundColor:semantic.pending.surface,borderWidth:1,borderColor:semantic.pending.border,borderRadius:8,padding:10,gap:6},warningText:{color:semantic.pending.ink,fontSize:13,lineHeight:19,fontWeight:'700'},
 action:{...buttonArt.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,minHeight:48,alignItems:'center',justifyContent:'center',padding:8},
 actionLabel:{color:semantic.plan.ink,fontWeight:'700'},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},disabledLabel:{color:semantic.muted.ink},
 error:{color:semantic.deadline.ink,backgroundColor:semantic.deadline.surface,borderWidth:1,borderColor:semantic.deadline.border,borderRadius:8,padding:10,lineHeight:19},
});
