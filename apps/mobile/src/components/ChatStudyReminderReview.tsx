import {useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,studySessionClock,type StudyReminderChoice,type StudyReminderDiagnosis} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';
import {blueHourButtons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
const PAGE=5;
export default function ChatStudyReminderReview({choices,selected,result,stale,disabled,onSelect,onCheck,onSettings,onClose}:{choices:StudyReminderChoice[];selected:number|null;result:StudyReminderDiagnosis|null;stale:boolean;disabled:boolean;onSelect:(n:number)=>void;onCheck:()=>void;onSettings:()=>void;onClose:()=>void}){
 const styles=usePaletteStyles(base),[page,setPage]=useState(0),start=page*PAGE,end=Math.min(choices.length,start+PAGE);
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const activate=(e:KeyEvent,index:number)=>{if(disabled||!('key'in e)||typeof e.key!=='string')return;
  const key=e.key,length=end-start,next=key==='ArrowRight'||key==='ArrowDown'?start+(index-start+1)%length:key==='ArrowLeft'||key==='ArrowUp'?start+(index-start+length-1)%length:key==='Home'?start:key==='End'?end-1:['Enter',' ','Spacebar'].includes(key)?index:null;
  if(next===null)return;e.preventDefault();e.stopPropagation();onSelect(next);
  if(next!==index&&Platform.OS==='web'&&typeof document!=='undefined')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="study-reminder-option-'+next+'"]')?.focus());};
 return <View testID="study-reminder-review" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.title}>Study reminder check</Text>
  <Text style={styles.copy}>Your saved study plan and phone settings. No alerts are changed.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>Your saved study plan, settings or calendar changed. Close and ask again.</Text>:result?<View style={[styles.result,result.attention?styles.warn:styles.info]} testID="study-reminder-diagnosis">
    <Text accessibilityRole="header" style={styles.topic}>{result.title}</Text><Text style={styles.copy}>{result.exam} · {formatProjectDate(result.day)} · {result.zone}</Text>
    <Text style={styles.copy}>{result.minutes} min · {result.linked?'In Agenda':'Cards only'} · {result.clock}</Text>
    <Text style={styles.plan}>{result.plan}</Text><Text style={styles.copy}>{result.settings}</Text><Text style={styles.copy}>{result.phone}</Text>
    <Text style={styles.copy}>{result.note}</Text>
   </View>:<>
   <Text style={styles.copy}>Choose the exact study block, not a same-name task.</Text>
   <Text accessibilityLiveRegion="polite" style={styles.copy}>{start+1}–{end} of {choices.length} matches</Text>
   <View accessibilityRole="radiogroup" accessibilityLabel="Choose exact study block" style={styles.choices}>{choices.slice(start,end).map((c,i)=>{const index=start+i,s=c.session,clock=studySessionClock(s);return <Pressable key={c.cardId+':'+s.id} testID={'study-reminder-option-'+index} accessibilityRole="radio" accessibilityLabel={`Study reminder ${c.ordinal}: ${c.exam}, ${s.topic||c.exam}, ${formatProjectDate(s.day)}, ${clock||'Untimed'}`} accessibilityState={{checked:selected===index,disabled}} aria-checked={selected===index} {...(Platform.OS==='web'?{tabIndex:(selected!==null&&selected>=start&&selected<end?selected:index===start?start:-1)===index?0:-1,onKeyDown:(e:KeyEvent)=>activate(e,index)}:{})} disabled={disabled} onPress={()=>onSelect(index)} style={[styles.option,selected===index&&styles.selected]}>
    <Text style={styles.topic}>{selected===index?'✓ ':''}{c.ordinal}. {s.topic||c.exam}</Text><Text style={styles.copy}>{c.exam} · {formatProjectDate(s.day)} · {clock||'Untimed'}</Text><Text style={styles.copy}>{s.complete?'Marked studied':s.reminderTime?'Reminder saved':'No reminder chosen'} · {s.minutes} min</Text>
   </Pressable>;})}</View>
   {choices.length>PAGE&&<View style={styles.row}><Pressable accessibilityRole="button" disabled={disabled||page===0} onPress={()=>setPage(p=>p-1)} style={[styles.action,(disabled||page===0)&&styles.disabled]}><Text style={styles.label}>Previous matches</Text></Pressable><Pressable accessibilityRole="button" disabled={disabled||end===choices.length} onPress={()=>setPage(p=>p+1)} style={[styles.action,(disabled||end===choices.length)&&styles.disabled]}><Text style={styles.label}>More matches</Text></Pressable></View>}
   {selected!==null&&<Text style={styles.copy}>Selected: match {selected+1}</Text>}
   <Pressable accessibilityRole="button" disabled={disabled||selected===null} onPress={onCheck} style={[styles.action,styles.primary,(disabled||selected===null)&&styles.disabled]}><Text style={styles.label}>{disabled?'Checking saved reminder…':'Check selected study reminder'}</Text></Pressable>
  </>}
  {!!result&&!stale&&<Pressable accessibilityRole="button" disabled={disabled} onPress={onSettings} style={[styles.action,styles.primary,disabled&&styles.disabled]}><Text style={styles.label}>Open reminder settings</Text></Pressable>}
  <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}><Text style={styles.label}>Close study reminder check</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{padding:12,borderRadius:14,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted,gap:8},title:{fontSize:18,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:14,lineHeight:19,color:theme.colors.textSecondary},
 topic:{fontSize:16,fontWeight:'800',color:theme.colors.textPrimary},plan:{fontSize:15,lineHeight:20,fontWeight:'700',color:theme.colors.textPrimary},result:{borderRadius:9,borderWidth:1,padding:10,gap:8},info:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},warn:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
 choices:{gap:8},option:{minHeight:44,gap:3,padding:10,borderRadius:8,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface},selected:{borderWidth:2,borderColor:theme.colors.textPrimary,padding:9},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},action:{...blueHourButtons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:10},primary:{...blueHourButtons.primary},label:{...blueHourButtons.label},disabled:{opacity:.5}
});
