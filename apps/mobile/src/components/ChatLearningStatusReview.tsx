import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,learningStatusBlocker,learningStatusLabel,type LearningStatusReview} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons} from '../theme/blueHourButtons';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ChatLearningStatusReview({draft,selected,onSelect,onSave,onClose,stale,busy,error}:{draft:LearningStatusReview;selected:number|null;onSelect:(index:number)=>void;onSave:()=>void;onClose:()=>void;stale:boolean;busy:boolean;error:string}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(blueHourButtons);
 const blocked=selected===null||!!learningStatusBlocker(draft.choices[selected],draft.request,draft.day);
 return <View style={styles.panel} testID="chat-learning-status-review">
  <Text style={styles.eyebrow}>X · LEARNING PATH</Text>
  <Text accessibilityRole="header" style={styles.title}>{draft.request.complete?'Complete a learning step?':'Undo a learning step?'}</Text>
  <Text style={styles.copy}>{draft.choices.length>1?'Choose the exact project and step.':'Check the saved step below.'} This changes your learning path only, not Agenda, study minutes or rewards.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>The path or calendar changed. Close this review and ask again.</Text>:draft.choices.map((c,i)=>{
   const blocker=learningStatusBlocker(c,draft.request,draft.day);
   return <Pressable key={c.cardId} accessibilityRole="radio" aria-checked={selected===i} accessibilityState={{checked:selected===i,disabled:busy}} accessibilityLabel={`Step ${i+1}: ${c.step.title}, ${c.title}, ${c.dueDate||'no deadline'}, ${blocker||'available'}`} disabled={busy} onPress={()=>onSelect(i)} style={[styles.option,selected===i&&styles.selected]}>
    <Text style={styles.optionTitle}>{selected===i?'✓ ':''}{c.step.title}</Text>
    <Text style={styles.copy}>{c.title}{c.dueDate?' · '+formatProjectDate(c.dueDate):' · No deadline'}</Text>
    <Text style={styles.copy}>{learningStatusLabel(c)} · {c.step.completedOn?'Completed '+formatProjectDate(c.step.completedOn):'Not completed'}</Text>
    {!!c.requires.length&&<Text style={styles.copy}>Prerequisites: {c.requires.join(', ')}</Text>}
    <Text style={blocker?styles.blocker:styles.ready}>{blocker||'Ready to '+(draft.request.complete?'complete':'undo')}</Text>
   </Pressable>;
  })}
  {!stale&&!!error&&<Text role="alert" style={styles.copy}>{error}</Text>}
  <Pressable accessibilityRole="button" disabled={stale||busy||blocked} accessibilityState={{disabled:stale||busy||blocked}} onPress={onSave} style={[art.primary,styles.action,(stale||busy||blocked)&&styles.disabled]}><Text style={art.label}>{busy?'Saving…':draft.request.complete?'Complete selected step':'Undo selected step'}</Text></Pressable>
  <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={[art.tile,styles.action]}><Text style={art.label}>Close learning check</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{...review.panel,gap:9},eyebrow:review.eyebrow,title:review.heading,copy:review.body,
 option:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8,minHeight:44,padding:10,gap:3},
 selected:{backgroundColor:semantic.done.surface,borderColor:semantic.done.ink,borderWidth:2,padding:9},optionTitle:{...review.heading,fontSize:16,lineHeight:22},
 ready:{...review.body,color:semantic.done.ink,fontWeight:'600'},blocker:{...review.body,fontWeight:'600'},
 action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6},disabled:{opacity:.5}
});
