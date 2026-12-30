import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,projectArchiveSummary,type ProjectCard} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {theme} from '../theme/theme';

type Props={card:ProjectCard;mode:'view'|'archive'|'restore';saving:boolean;ready:boolean;stale?:boolean;onAction:()=>void;onCancel:()=>void;onStudyRecord?:()=>void;studyRecordDisabled?:boolean};
export default function ProjectArchivePanel({card,mode,saving,ready,stale,onAction,onCancel,onStudyRecord,studyRecordDisabled}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art),summary=projectArchiveSummary(card);
 const [showNotes,setShowNotes]=useState(false),[limit,setLimit]=useState(8);
 const reviewing=mode!=='view',restoring=mode==='restore';
 const action=mode==='view'?'Restore card':restoring?'Restore this card':'Archive this card';
 const records=[['Progress records',summary.notes],['Completed study',summary.studyDone],['Open study',summary.studyOpen],['Learning steps',summary.steps],['Chapters',summary.chapters],['Recall cards',summary.recall],['Reference links',summary.references]] as const;
 const usedRecords=records.filter(([,count])=>count>0);
 const notes=[...card.progress].sort((a,b)=>b.date.localeCompare(a.date));
 const button=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled||saving} accessibilityState={{disabled:disabled||saving}} onPress={fn} style={({pressed})=>[styles.button,primary?buttons.primary:buttons.tile,(disabled||saving)&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={styles.panel} testID={reviewing?'project-archive-review':'project-archived-detail'}>
  <View style={styles.inkCard}><Text style={styles.eyebrow}>{card.kind==='exam'?'EXAM':'PROJECT'} · {mode==='archive'?'ARCHIVE REVIEW':mode==='restore'?'RESTORE REVIEW':'ARCHIVED'}</Text>
   <Text accessibilityRole="header" style={styles.heading}>{card.title}</Text>
   <Text style={styles.copy}>{card.dueDate?'Saved deadline: '+formatProjectDate(card.dueDate):'No saved deadline'}</Text>
   {!!card.archived&&<Text style={styles.copy}>Archived {formatProjectDate(card.archived.day)} · {card.archived.zone}</Text>}
   {card.completed&&<Text style={styles.copy}>Previously marked complete</Text>}
  </View>
  <Text style={styles.body}>{mode==='archive'?'Put this card aside without marking it complete. Its deadline, pending study and recall stop appearing in active planning. Saved notes and history stay on this device.':mode==='restore'?(card.kind==='exam'?'Return this card to its previous open or completed status. Pending study dates and topics stay as written, but old times and study alerts will be cleared. Choose new times when you’re ready.':'Return this card to its previous open or completed status. Your saved learning steps, progress and next step stay as written. Nothing is automatically scheduled or marked.'):'This card is out of active planning, not deleted or completed by archiving. Historical study and progress are retained. Restore it whenever you need it.'}</Text>
  {reviewing&&<View style={styles.effects}><Text style={styles.smallTitle}>{restoring?'Before restoring':'What will pause'}</Text>
   {card.kind==='exam'&&!!(summary.linkedOpen||summary.clocks||summary.alerts)?<>
    <Text style={styles.copy}>{summary.linkedOpen} linked open study block{summary.linkedOpen===1?'':'s'} · {summary.clocks} saved clock{summary.clocks===1?'':'s'} · {summary.alerts} study alert{summary.alerts===1?'':'s'}{restoring?' to clear if still pending':' to take out of the active schedule'}</Text>
    <Text style={styles.copy}>{restoring?'No alert will be enabled by restoring. Past dates may need catch-up review.':'Existing task and private reminders outside this card are unchanged. Study alerts reconcile with the saved archive.'}</Text>
   </>:<Text style={styles.copy}>{restoring?'No saved work is marked complete or scheduled by restoring.':card.kind==='project'?'The project deadline and unfinished learning steps leave active planning. Your progress and other tasks stay unchanged.':'There are no open linked study times or alert preferences to pause. Other tasks and reminders stay unchanged.'}</Text>}
  </View>}
  {reviewing?<View style={styles.actions}>{stale&&<Text style={styles.error}>The exact saved card or profile calendar changed. Cancel and open a new review.</Text>}{button(action,onAction,true,!ready||!!stale)}{button(restoring?'Keep archived':'Keep card active',onCancel)}</View>:<>
   {button(action,onAction,true,!ready)}{button('Back to archived cards',onCancel)}
   {!!card.nextStep&&<View style={styles.details}><Text style={styles.smallTitle}>Saved next step</Text><Text style={styles.body}>{card.nextStep}</Text></View>}
   <View style={styles.details}><Text style={styles.smallTitle}>Records kept</Text>
    <View style={styles.grid}>{usedRecords.map(([label,count])=><View style={styles.record} key={label}><Text style={styles.count}>{count}</Text><Text style={styles.copy}>{label}</Text></View>)}</View>
    {!usedRecords.length&&!summary.hasFile&&<Text style={styles.copy}>No progress or study records yet. The saved card is retained.</Text>}
    {summary.hasFile&&<Text style={styles.copy}>Saved file clue retained.</Text>}
    {onStudyRecord&&button('Open study record',onStudyRecord,false,!ready||!!studyRecordDisabled)}
    {!!notes.length&&button(showNotes?'Hide saved notes':'Read saved notes',()=>setShowNotes(v=>!v))}
    {showNotes&&notes.slice(0,limit).map(n=><View key={n.id} style={styles.note}><Text style={styles.copy}>{formatProjectDate(n.date)}</Text><Text style={styles.body}>{n.note}</Text>{n.reportedStudyMinutes!==undefined&&<Text style={styles.copy}>{n.reportedStudyMinutes} min self-reported study · separate from checked study and timers</Text>}</View>)}
    {showNotes&&notes.length>limit&&button('Show more notes',()=>setLimit(n=>n+8))}
   </View>
  </>}
 </View>;
}
const base=StyleSheet.create({
 panel:{gap:12,padding:12,borderWidth:1,borderRadius:12,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted},
 inkCard:{gap:5,padding:12,borderRadius:10,borderWidth:1,borderColor:semantic.muted.border,backgroundColor:semantic.muted.surface},
 eyebrow:{fontSize:12,fontWeight:'800',letterSpacing:.5,color:semantic.muted.ink},
 heading:{fontSize:22,lineHeight:28,fontWeight:'800',color:semantic.muted.ink},body:{fontSize:15,lineHeight:21,color:theme.colors.textPrimary},
 copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},effects:{padding:10,gap:5,borderWidth:1,borderColor:semantic.pending.border,borderRadius:9,backgroundColor:semantic.pending.surface},
 smallTitle:{fontSize:15,fontWeight:'800',color:theme.colors.textPrimary},actions:{gap:8},button:{minHeight:46,paddingHorizontal:9,paddingVertical:6,justifyContent:'center',alignItems:'center'},disabled:{opacity:.55},
 details:{padding:10,borderRadius:9,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface,gap:8},grid:{flexDirection:'row',flexWrap:'wrap',gap:6},
 record:{flexBasis:'45%',flexGrow:1,padding:7,borderRadius:7,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,gap:2},count:{fontSize:19,fontWeight:'800',color:semantic.plan.ink},note:{borderTopWidth:1,borderTopColor:theme.colors.border,paddingTop:7,gap:3},error:{fontSize:14,color:theme.colors.errorText},
});
