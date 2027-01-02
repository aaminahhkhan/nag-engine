import {Pressable,StyleSheet,Text,View} from 'react-native';
import {chapterCurrentLabel,chapterUpdateLabel,chapterUpdateUnchanged,formatProjectDate,type ChapterUpdateReview} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons} from '../theme/blueHourButtons';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ChatChapterUpdateReview({draft,selected,onSelect,onSave,onClose,stale,busy,error}:{draft:ChapterUpdateReview;selected:number|null;onSelect:(index:number)=>void;onSave:()=>void;onClose:()=>void;stale:boolean;busy:boolean;error:string}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(blueHourButtons),unchanged=selected===null||chapterUpdateUnchanged(draft.choices[selected],draft.request);
 return <View style={styles.panel} testID="chat-chapter-update-review">
  <Text style={styles.eyebrow}>X · EXAM CHAPTER</Text>
  <Text accessibilityRole="header" style={styles.title}>Update your chapter?</Text>
  <View style={styles.next}><Text style={styles.eyebrow}>YOUR NEW CHOICE</Text><Text style={styles.optionTitle}>{chapterUpdateLabel(draft.request.change)}</Text></View>
  <Text style={styles.copy}>{draft.choices.length>1?'Choose the exact subject and exam.':'Check the saved chapter first.'} This is your own study preference or progress, not a score or completed study session.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>The chapter or calendar changed. Close this review and ask again.</Text>:draft.choices.map((c,i)=><Pressable key={JSON.stringify([c.cardId,c.chapter.id])} accessibilityRole="radio" aria-checked={selected===i} accessibilityState={{checked:selected===i,disabled:busy}} accessibilityLabel={`Chapter ${i+1}: ${c.chapter.title}, ${c.chapter.subject}, ${c.title}, ${chapterCurrentLabel(c.chapter,draft.request.change.field)}`} disabled={busy} onPress={()=>onSelect(i)} style={[styles.option,selected===i&&styles.selected]}>
    <Text style={styles.optionTitle}>{selected===i?'✓ ':''}{c.chapter.title}</Text><Text style={styles.copy}>{c.chapter.subject} · {c.title}{c.dueDate?' · '+formatProjectDate(c.dueDate):''}</Text>
    <Text style={styles.copy}>Current {chapterCurrentLabel(c.chapter,draft.request.change.field).toLowerCase()}</Text>
    {chapterUpdateUnchanged(c,draft.request)&&<Text style={styles.copy}>Already set. Nothing to change.</Text>}
  </Pressable>)}
  {!stale&&!!error&&<Text role="alert" style={styles.copy}>{error}</Text>}
  <Pressable accessibilityRole="button" disabled={stale||busy||unchanged} accessibilityState={{disabled:stale||busy||unchanged}} onPress={onSave} style={[art.primary,styles.action,(stale||busy||unchanged)&&styles.disabled]}><Text style={art.label}>{busy?'Saving…':'Save selected chapter update'}</Text></Pressable>
  <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={[art.tile,styles.action]}><Text style={art.label}>Keep chapter unchanged</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{...review.panel,gap:8},eyebrow:review.eyebrow,title:review.heading,copy:review.body,
 next:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:8,gap:3},
 option:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8,minHeight:44,padding:9,gap:3},
 selected:{backgroundColor:semantic.done.surface,borderColor:semantic.done.ink,borderWidth:2,padding:8},optionTitle:{...review.heading,fontSize:16,lineHeight:22},
 action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6},disabled:{opacity:.5}
});
