import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type ChatChapterPlanSeed} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
const PAGE=5;
export default function ChatChapterPlanChoices({choices,selected,disabled,stale,onSelect,onOpen,onClose}:{
 choices:ChatChapterPlanSeed[];selected:number|null;disabled:boolean;stale:boolean;
 onSelect:(index:number)=>void;onOpen:()=>void;onClose:()=>void;
}){
 const styles=usePaletteStyles(base),[page,setPage]=useState(0);
 const start=page*PAGE,end=Math.min(start+PAGE,choices.length);
 return <View style={styles.panel} testID="chat-chapter-plan-choices">
  <Text accessibilityRole="header" style={styles.title}>Which saved syllabus?</Text>
  <Text style={styles.copy}>Choose the exam and subject with every requested chapter available. You’ll review study time next.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>Your saved chapters or calendar changed. Close and ask again.</Text>:<>
   <Text style={styles.copy}>{start+1}–{end} of {choices.length} matches</Text>
   {choices.slice(start,end).map((seed,i)=>{
    const index=start+i,subject=seed.syllabusChapters[0].subject,card=seed.original;
    const names=seed.syllabusChapters.map(c=>c.title).join(' · ');
    return <Pressable key={index} accessibilityRole="radio" accessibilityLabel={`Syllabus ${index+1}: ${card.title}, ${subject}, ${formatProjectDate(card.dueDate!)}`} accessibilityState={{checked:selected===index,disabled}} aria-checked={selected===index} disabled={disabled} onPress={()=>onSelect(index)} style={[styles.option,selected===index&&styles.selected]}>
     <Text style={styles.optionTitle}>{selected===index?'✓ ':''}{index+1}. {card.title}</Text><Text style={styles.subject}>{subject} · {formatProjectDate(card.dueDate!)}</Text><Text style={styles.copy}>{names}</Text>
    </Pressable>;
   })}
   {choices.length>PAGE&&<View style={styles.row}>
    <Pressable accessibilityRole="button" disabled={disabled||page===0} onPress={()=>setPage(p=>p-1)} style={[styles.tile,(disabled||page===0)&&styles.disabled]}><Text style={styles.label}>Previous matches</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={disabled||end===choices.length} onPress={()=>setPage(p=>p+1)} style={[styles.tile,(disabled||end===choices.length)&&styles.disabled]}><Text style={styles.label}>More matches</Text></Pressable>
   </View>}
   {selected!==null&&<Text style={styles.copy}>Selected: {choices[selected].original.title} · {choices[selected].syllabusChapters[0].subject} (match {selected+1})</Text>}
  </>}
  <Pressable accessibilityRole="button" disabled={disabled||stale||selected===null} onPress={onOpen} style={[styles.tile,styles.primary,(disabled||stale||selected===null)&&styles.disabled]}><Text style={styles.label}>Review selected chapters</Text></Pressable>
  <Pressable accessibilityRole="button" onPress={onClose} style={styles.tile}><Text style={styles.label}>Close chapter choices</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1,borderRadius:14,padding:12,gap:8},
 title:{fontSize:17,fontWeight:'700',color:theme.colors.textPrimary},
 copy:{fontSize:14,lineHeight:20,color:theme.colors.textSecondary},
 subject:{fontSize:14,fontWeight:'600',color:theme.colors.textPrimary},
 optionTitle:{fontSize:15,fontWeight:'700',color:theme.colors.textPrimary},
 option:{minHeight:44,gap:3,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,padding:10,backgroundColor:theme.colors.surface},
 selected:{borderColor:theme.colors.textPrimary,borderWidth:2,padding:9},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},tile:{...blueHourButtons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:12},
 primary:{...blueHourButtons.primary},label:{...blueHourButtons.label},disabled:{opacity:.5}
});
