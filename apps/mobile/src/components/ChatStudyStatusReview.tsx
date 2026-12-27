import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,studySessionClock,type StudyStatusReview,type StudyStatusChoice} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons} from '../theme/blueHourButtons';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ChatStudyStatusReview({draft,selected,onSelect,onSave,onClose,stale,busy,error}:{draft:StudyStatusReview;selected:number|null;onSelect:(index:number)=>void;onSave:(choice:StudyStatusChoice)=>void;onClose:()=>void;stale:boolean;busy:boolean;error:string}){
 const styles=usePaletteStyles(base);
 const art=usePaletteStyles(blueHourButtons);
 return <View style={styles.panel} testID="chat-study-status-review">
  <Text style={styles.eyebrow}>X · STUDY RECORD</Text>
  <Text accessibilityRole="header" style={styles.title}>{draft.request.complete?'Mark a study session?':'Undo a study check?'}</Text>
  <Text style={styles.copy}>{draft.choices.length>1?'Choose the exact saved session. ':'Check the saved session below. '}{draft.request.complete?'The planned minutes will count as studied on '+formatProjectDate(draft.day)+'.':'Only today’s saved study check will be undone.'} No extra Coins or XP.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>The saved study plan or calendar changed. Close this review and ask again.</Text>:draft.choices.map((c,i)=><Pressable key={JSON.stringify([c.cardId,c.session.id])} accessibilityRole="radio" aria-checked={selected===i} accessibilityState={{checked:selected===i,disabled:busy}} accessibilityLabel={`Session ${i+1}: ${c.session.topic||c.title}, ${c.title}, ${formatProjectDate(c.session.day)}, ${c.session.minutes} minutes, ${studySessionClock(c.session)??'untimed'}`} disabled={busy} onPress={()=>onSelect(i)} style={[styles.option,selected===i&&styles.selected]}>
    <Text style={styles.optionTitle}>{selected===i?'✓ ':''}{c.session.topic||c.title}</Text>
    <Text style={styles.copy}>{c.title} · {formatProjectDate(c.session.day)} · {c.session.minutes} min</Text>
    <Text style={styles.copy}>{studySessionClock(c.session)??'No fixed time'} · {c.session.onAgenda?'Linked to Agenda':'On exam card'} · {c.session.complete?'Studied':'Not marked'}</Text>
  </Pressable>)}
  {!!error&&<Text role="alert" style={styles.copy}>{error}</Text>}
  <Pressable accessibilityRole="button" disabled={stale||busy||selected===null} accessibilityState={{disabled:stale||busy||selected===null}} onPress={()=>selected!==null&&onSave(draft.choices[selected])} style={[art.primary,styles.action,(stale||busy||selected===null)&&styles.disabled]}><Text style={art.label}>{busy?'Saving…':draft.request.complete?'Mark selected session studied':'Undo selected study check'}</Text></Pressable>
  <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={[art.tile,styles.action]}><Text style={art.label}>Close study check</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{...review.panel,gap:9},eyebrow:review.eyebrow,title:review.heading,copy:review.body,
 option:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8,minHeight:44,padding:10,gap:3},
 selected:{backgroundColor:semantic.done.surface,borderColor:semantic.done.ink,borderWidth:2,padding:9},optionTitle:{...review.heading,fontSize:16,lineHeight:22},
 action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6},disabled:{opacity:.5}
});
