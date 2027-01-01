import {useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {chapterConfidenceLabels,formatProjectDate,type ChapterPracticeEvidence,type ChapterPracticeRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';
import {blueHourButtons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
const PAGE=4;
export default function ChatChapterPracticeEvidence({evidence,stale,disabled,onOpen,onClose,onNavigate}:{evidence:ChapterPracticeEvidence;stale:boolean;disabled:boolean;onOpen:(row:ChapterPracticeRow)=>void;onClose:()=>void;onNavigate:()=>void}){
 const styles=usePaletteStyles(base),[all,setAll]=useState(evidence.signals===0),[page,setPage]=useState(0);
 const rows=all?evidence.rows:evidence.rows.filter(r=>r.signal),start=page*PAGE,end=Math.min(start+PAGE,rows.length);
 const select=(value:boolean)=>{if(disabled)return;setAll(value);setPage(0);onNavigate();};
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const filterKey=(event:KeyEvent,value:boolean)=>{
  if(disabled||!('key'in event))return;const key=event.key;
  const next=key==='ArrowLeft'||key==='ArrowUp'||key==='ArrowRight'||key==='ArrowDown'?!value:key==='Home'?false:key==='End'?true:key===' '||key==='Spacebar'||key==='Enter'?value:null;
  if(next===null)return;event.preventDefault();event.stopPropagation();select(next);
 };

 return <View testID="chapter-practice-evidence" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.title}>Chapter practice review</Text>
  <Text style={styles.copy}>Saved answers, due dates and your confidence. Not a mastery score.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>Your saved chapters or calendar changed. Close and ask again.</Text>:<>
   <View style={styles.summary}><Text style={styles.summaryTitle}>{evidence.signals} of {evidence.rows.length} chapters have practice signals</Text><Text style={styles.copy}>Due cards, a latest missed answer or your own “Needs practice” label.</Text></View>
   {!!evidence.unverifiedCards&&<Text style={styles.copy}>{evidence.unverifiedCards} saved exam(s) could not be verified and are not counted.</Text>}
   <View accessibilityRole="radiogroup" accessibilityLabel="Practice evidence filter" style={styles.row}>{([false,true] as const).map(value=><Pressable key={String(value)} accessibilityRole="radio" accessibilityState={{checked:all===value,disabled}} aria-checked={all===value} {...(Platform.OS==='web'?{tabIndex:all===value?0:-1,onKeyDown:(event:KeyEvent)=>filterKey(event,value)}:{})} disabled={disabled} onPress={()=>select(value)} style={[styles.filter,all===value&&styles.selected]}><Text style={styles.label}>{value?'All chapters':'Practice signals'}</Text></Pressable>)}</View>
   {rows.length?<Text accessibilityLiveRegion="polite" style={styles.copy}>{start+1}–{end} of {rows.length} chapters</Text>:<Text style={styles.copy}>{evidence.rows.length?'No confirmed practice signals. Some chapters may still have no matching results.':'No saved chapters to review yet.'}</Text>}
   {rows.slice(start,end).map(r=><View key={r.cardId+':'+r.chapterId} testID={`chapter-practice-row-${r.ordinal}`} style={styles.card}>
    <Text style={styles.meta}>{r.ordinal}. {r.cardTitle}{r.deadline?' · '+formatProjectDate(r.deadline):''}</Text>
    <Text accessibilityRole="header" style={styles.chapter}>{r.subject}: {r.title}</Text>
    <Text style={styles.due}>{r.questions===null?'Question dates unverified':r.questions===0?'No authored questions':r.due+' due · '+r.questions+' saved '+(r.questions===1?'question':'questions')}</Text>
    {r.questions!==0&&<Text style={styles.copy}>{r.results?r.results.missed+' missed · '+r.results.recalled+' recalled/correct · '+r.results.withoutMatch+' no matching result':'Latest results unverified'}</Text>}
    <Text style={styles.copy}>Your confidence: {r.confidence?chapterConfidenceLabels[r.confidence]:'Not recorded'}</Text>
    <Text style={styles.copy}>{r.studied} min studied · {r.reviewed?'Marked reviewed':r.remaining+' min unplanned'}</Text>
    {!!r.questions&&r.due!==null&&r.results!==null&&<Pressable accessibilityRole="button" accessibilityLabel={'Open chapter practice: '+r.ordinal+'. '+r.cardTitle+', '+r.subject+': '+r.title} disabled={disabled} onPress={()=>onOpen(r)} style={[styles.action,styles.primary,disabled&&styles.disabled]}><Text style={styles.label}>Open saved recall</Text></Pressable>}
   </View>)}
   {rows.length>PAGE&&<View style={styles.row}><Pressable accessibilityRole="button" disabled={disabled||page===0} onPress={()=>{setPage(p=>p-1);onNavigate();}} style={[styles.action,(disabled||page===0)&&styles.disabled]}><Text style={styles.label}>Previous chapters</Text></Pressable><Pressable accessibilityRole="button" disabled={disabled||end===rows.length} onPress={()=>{setPage(p=>p+1);onNavigate();}} style={[styles.action,(disabled||end===rows.length)&&styles.disabled]}><Text style={styles.label}>More chapters</Text></Pressable></View>}
  </>}
  <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}><Text style={styles.label}>Close practice review</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{padding:12,borderRadius:14,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted,gap:8},
 title:{fontSize:18,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:14,lineHeight:19,color:theme.colors.textSecondary},
 summary:{padding:10,borderRadius:9,gap:4,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},
 summaryTitle:{fontSize:15,fontWeight:'800',color:semantic.plan.ink},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},filter:{...blueHourButtons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:10,flexGrow:1},selected:{...blueHourButtons.primary},
 card:{borderColor:theme.colors.border,borderWidth:1,borderRadius:9,backgroundColor:theme.colors.surface,padding:10,gap:4},
 meta:{color:theme.colors.textSecondary,fontSize:12,fontWeight:'600'},chapter:{fontSize:16,fontWeight:'800',color:theme.colors.textPrimary},
 due:{fontWeight:'700',color:semantic.pending.ink,fontSize:14},action:{...blueHourButtons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:10},primary:{...blueHourButtons.primary},label:{...blueHourButtons.label},disabled:{opacity:.5}
});
