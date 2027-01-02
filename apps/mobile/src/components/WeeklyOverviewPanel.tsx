import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useMemo,useRef,useState} from 'react';
import LargeAgendaRows,{useLargeAgendaRows} from './LargeAgendaRows';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,outstandingDaySections,dayWorkload,weeklyPlanCopy,type WeeklyOverviewDay,type WeeklyOverviewEntry} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {timelineEntryTone} from '../theme/timelineSemantics';
import {canSaveArchive,saveReviewedLocalFile} from '../lib/archiveFile';

export default function WeeklyOverviewPanel({days,zone,stale,selectedDay,initialExpanded,compactWorkload=false,outstanding=false,workloadMap=false,onClose,onTimeline,onCards,verifyCopy}:{
 days:WeeklyOverviewDay[];zone:string;stale:boolean;selectedDay?:string;initialExpanded?:string;compactWorkload?:boolean;outstanding?:boolean;workloadMap?:boolean;onClose:()=>void;onTimeline:(date?:string)=>void;onCards?:()=>void;verifyCopy?:()=>Promise<boolean>;
}){
 const buttons=usePaletteStyles(paletteBase_buttons);
 const styles=usePaletteStyles(paletteBase_styles);
 const [expanded,setExpanded]=useState<string|null>(selectedDay??initialExpanded??null);
 const [showRecorded,setShowRecorded]=useState(false);
 const [copyReview,setCopyReview]=useState<{day?:string;includeProtected:boolean}|null>(null);
 const [copyStatus,setCopyStatus]=useState(''),[copySaving,setCopySaving]=useState(false);
 const [copyPreviewPage,setCopyPreviewPage]=useState<number|null>(null);
 const reviewedCopySource=useRef<{bytes:string;zone:string}|null>(null);
 const copyLock=useRef(false),mounted=useRef(true);
 const reviewBytes=useMemo(()=>JSON.stringify(days),[days]);
 const copyLive=useRef({bytes:reviewBytes,zone,stale,copyReview});copyLive.current={bytes:reviewBytes,zone,stale,copyReview};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;}},[]);
 const sourceMatches=!!reviewedCopySource.current&&reviewedCopySource.current.bytes===reviewBytes&&reviewedCopySource.current.zone===zone;
 const preview=copyReview&&sourceMatches&&weeklyPlanCopy(days,zone,copyReview);
 const textLines=preview&&copyPreviewPage!==null?preview.text.split('\n'):[];
 const previewPages=Math.max(1,Math.ceil(textLines.length/24));
 function chooseCopyScope(scope:{day?:string;includeProtected:boolean}){setCopyStatus('');setCopyPreviewPage(null);setCopyReview(scope);}
 function closeCopy(){setCopyReview(null);setCopyStatus('');setCopyPreviewPage(null);reviewedCopySource.current=null;}

 async function saveCopy(){
  if(copyLock.current||!copyReview||!preview||stale||!verifyCopy||!sourceMatches)return;
  const snapshot=copyLive.current;copyLock.current=true;setCopySaving(true);setCopyStatus('');
  const ownedReview=()=>mounted.current&&copyLive.current.zone===snapshot.zone&&copyLive.current.copyReview===snapshot.copyReview;
  const valid=()=>ownedReview()&&!copyLive.current.stale&&copyLive.current.bytes===snapshot.bytes;
  const guard=async()=>{if(!ownedReview()||!await verifyCopy()||!valid())throw Error('The saved plan changed. Close this review and refresh before saving.');};
  try{
   const result=await saveReviewedLocalFile(preview.text,preview.filename,'text/plain',guard);
   if(mounted.current)setCopyStatus(result==='cancelled'?'No file saved.':result==='saved'?'Plan saved in the chosen folder.':'Plan download started.');
  }catch(e){if(mounted.current)setCopyStatus(e instanceof Error?e.message:'Could not save this plan.');}
  finally{copyLock.current=false;if(mounted.current)setCopySaving(false);}
 }

 const shown=selectedDay?days.filter(d=>d.day===selectedDay):days;
 const focusedDate=selectedDay??expanded??undefined;
 const expandedRows=useLargeAgendaRows(JSON.stringify([zone,expanded]),days.find(d=>d.day===expanded)?.entries??[]);
 const dueSections=outstanding&&shown[0]?outstandingDaySections(shown[0]):null;
 const dueRows=useLargeAgendaRows(JSON.stringify([zone,selectedDay,'due']),dueSections?.work??[]);
 const recordedRows=useLargeAgendaRows(JSON.stringify([zone,selectedDay,'recorded']),dueSections?.recorded??[]);

 const loads=days.map(dayWorkload);
 const maxLoad=Math.max(1,...loads.map(d=>d.taskMinutes+d.studyMinutes));
 const total=loads.reduce((acc,d)=>({task:acc.task+d.taskMinutes,study:acc.study+d.studyMinutes,unknown:acc.unknown+d.unknownCount,open:acc.open+d.openCount}),{task:0,study:0,unknown:0,open:0});
 const unavailable=stale||days.length!==7||!shown.length;
 const action=(label:string,onPress:()=>void,primary=false,hint?:string)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
  onPress={onPress} style={({pressed})=>[primary?styles.primary:styles.button,pressed&&buttons.pressed]}><Text style={primary?buttons.label:styles.buttonLabel}>{label}</Text></Pressable>;
 const renderActions=()=> <View style={styles.actionGroup} testID="week-overview-actions">
    <Text style={styles.actionHint}>{focusedDate?'Open '+formatProjectDate(focusedDate)+' in Agenda':workloadMap?'Choose a date above, or open all dates in Agenda.':'Choose a day below, or open all dates in Agenda.'}</Text>
    {action('Open Agenda timeline',()=>onTimeline(focusedDate),true,focusedDate?'Open only '+formatProjectDate(focusedDate):'Open the full timeline')}
    {!!onCards&&action('Open study and project cards',onCards)}
   </View>;
 const renderRow=(row:WeeklyOverviewEntry)=>{
       const tone=timelineEntryTone(row);const ink=tone?{color:tone.ink}:undefined;
       return <View key={row.key} testID={'week-entry-'+row.source} style={[styles.detail,tone?{backgroundColor:tone.surface,borderColor:tone.border,borderLeftColor:tone.ink}:styles.taskDetail]}>
        <Text style={[styles.date,ink]}>{row.time??(row.clockNeedsReview?'Clock needs review':row.source==='deadline'?'Due this date':row.source==='check-in'?'Follow-up day':row.source==='roadmap'?'Target date':'No time chosen')} · {row.title}</Text>
        <Text style={[styles.copy,ink]}>{row.detail}{row.duration!=null?' · '+row.duration+' min':''}{row.status==='done'?' · Checked':row.status==='skipped'?' · Skipped':''}</Text>
        {row.endTime&&<Text style={[styles.detailNote,ink]}>Until {row.endTime}</Text>}
        {row.source==='study'&&row.linkedToAgenda===false&&<Text style={[styles.detailNote,ink]}>In Cards only · not linked to Agenda</Text>}
       </View>;
 };
 return <View style={[styles.panel,compactWorkload&&styles.compactWorkloadPanel]} testID={workloadMap?"weekly-workload-map":outstanding?"outstanding-day-overview":selectedDay?"dated-life-overview":"weekly-life-overview"}>
  {(!compactWorkload||unavailable)&&<View style={styles.header}>
   <View style={styles.headerRow}><Text style={styles.kicker}>SAVED PLAN · READ ONLY</Text>{!workloadMap&&<Pressable accessibilityRole="button" accessibilityLabel={selectedDay?'Close day overview':'Close weekly overview'} onPress={onClose} style={styles.close}><Text style={styles.buttonLabel}>Close</Text></Pressable>}</View>
   <Text accessibilityRole="header" style={styles.title}>{workloadMap?"Your weekly workload":outstanding?"Still open today":selectedDay?"Your plan for "+formatProjectDate(selectedDay):"Your next seven days"}</Text>
   {!unavailable&&<Text style={styles.copy}>{selectedDay?'Saved times · '+zone:formatProjectDate(days[0].day)+' – '+formatProjectDate(days[6].day)+' · '+zone}</Text>}
   <Text style={styles.copy}>{workloadMap?'Saved open task and study estimates only. Classes, rest, reminders and deadlines stay separate.':outstanding?'Saved work for this date only. Prayer, recall practice and care tracking are separate. Fixed time is not unfinished work.':'Nothing moves here. Prayer tracking is separate; study not linked to Agenda stays in Cards.'}</Text>
  </View>}
  {unavailable?<View style={styles.warning}><Text accessibilityRole="alert" style={styles.copy}>Your saved calendar changed or couldn’t load. Close this and ask again after refreshing.</Text></View>:<>
   {workloadMap&&<View testID="workload-summary" style={styles.workHero}>
    {compactWorkload&&<><Text accessibilityRole="header" style={styles.workHeading}>Your weekly workload</Text><Text style={styles.workDate}>{formatProjectDate(days[0].day)} – {formatProjectDate(days[6].day)} · {zone}</Text></>}
    <Text style={styles.workLabel}>KNOWN ESTIMATES · NEXT 7 DAYS</Text>
    <Text accessibilityRole="header" style={styles.workTotal}>{total.task+total.study} min</Text>
    <Text style={styles.workLabel}>{total.task} min tasks · {total.study} min study</Text>
    {total.unknown>0&&<Text style={styles.workWarning}>{total.unknown} open {total.unknown===1?'item needs':'items need'} an estimate</Text>}
    <View style={styles.legend}><Text style={styles.taskLegend}>● Tasks</Text><Text style={styles.studyLegend}>● Study</Text></View>
    <Text style={styles.workLabel}>{compactWorkload?'Estimates, not available time. Saved entries may overlap. Unsaved work and routines not yet in Agenda are excluded. Fixed time and deadlines are separate.':'Bars compare known minutes, not capacity or available time. Saved entries may overlap; unsaved work and future routines not yet in Agenda are not counted.'}</Text>
   </View>}
   {!focusedDate&&!workloadMap&&renderActions()}
   {outstanding&&shown[0]?(()=>{
    const {work,schedule,recorded,checkIns=[],roadmapTargets=[],taskCount,studyCount,deadlineCount}=outstandingDaySections(shown[0]);
    return <View style={styles.dueBody}>
     <View style={styles.dueHero}><Text accessibilityRole="header" style={styles.dueTitle}>{work.length?work.length+' open '+(work.length===1?'item':'items'):'No open saved work'}</Text>
      <Text style={styles.dueCopy}>{taskCount} task{taskCount===1?'':'s'} · {studyCount} study · {deadlineCount} deadline{deadlineCount===1?'':'s'}</Text>
      <Text style={styles.dueCopy}>{work.length?'These are saved for today, not a suggested workload.':'This doesn’t mean all of your time is free.'}</Text>
     </View>
     {dueRows.visible.map(renderRow)}<LargeAgendaRows shown={dueRows.visible.length} total={dueRows.total} long={dueRows.long} showMore={dueRows.showMore}/>
     {checkIns.length>0&&<View style={styles.dueSchedule}><Text accessibilityRole="header" style={styles.date}>Chosen X check-ins</Text><Text style={styles.copy}>Optional follow-ups, not open work.</Text>{checkIns.map(renderRow)}</View>}
     {roadmapTargets.length>0&&<View style={styles.dueSchedule}><Text accessibilityRole="header" style={styles.date}>Roadmap targets</Text><Text style={styles.copy}>Personal goals, not booked time or task checkmarks.</Text>{roadmapTargets.map(renderRow)}</View>}
     {schedule.length>0&&<View style={styles.dueSchedule}><Text accessibilityRole="header" style={styles.date}>Fixed time & reminders</Text><Text style={styles.copy}>Saved schedule, not a completion check.</Text>{schedule.map(renderRow)}</View>}
     {renderActions()}
     {recorded.length>0&&<View style={styles.dueSchedule}>
      {action((showRecorded?'Hide':'Show')+' checked or skipped ('+recorded.length+')',()=>setShowRecorded(v=>!v))}
      {showRecorded&&<>{recordedRows.visible.map(renderRow)}<LargeAgendaRows shown={recordedRows.visible.length} total={recordedRows.total} long={recordedRows.long} showMore={recordedRows.showMore}/></>}
     </View>}
    </View>;
   })():shown.map(day=>{
    const isOpen=expanded===day.day;
    const load=loads.find(row=>row.day===day.day)!;
    return <View key={day.day} style={[styles.day,workloadMap&&styles.compactDay,isOpen&&styles.daySelected]} testID={'week-day-'+day.day}>
     <Pressable accessibilityRole="button" accessibilityLabel={'Details for '+formatProjectDate(day.day)} aria-expanded={isOpen} accessibilityState={{expanded:isOpen}}
      onPress={()=>setExpanded(v=>v===day.day?null:day.day)} style={[styles.dayHead,isOpen&&styles.dayHeadSelected]}>
       <Text style={[styles.date,isOpen&&styles.selectedInk]}>{formatProjectDate(day.day)}{day.day===days[0].day?' · Today':''}</Text>
       <View style={styles.dayRight}>{workloadMap&&<Text style={[styles.loadLabel,isOpen&&styles.selectedInk]}>{load.openCount?load.taskMinutes+load.studyMinutes+' min known':'No task/study'}</Text>}<Text style={[styles.date,isOpen&&styles.selectedInk]}>{isOpen?'−':'+'}</Text></View>
     </Pressable>
     {focusedDate===day.day&&!workloadMap&&renderActions()}
     {workloadMap&&<View style={styles.workRow} testID={'workload-'+day.day}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.bar}>
       <View style={[styles.taskBar,{width:(100*load.taskMinutes/maxLoad)+'%'}]}/><View style={[styles.studyBar,{width:(100*load.studyMinutes/maxLoad)+'%'}]}/>
      </View>
      <Text style={styles.copy}>{load.openCount?load.taskMinutes+' min tasks · '+load.studyMinutes+' min study':'No open task or study estimates'}</Text>
      {!!load.unknownCount&&<Text style={styles.workWarning}>{load.unknownCount} without an estimate</Text>}
      {(day.protectedWindows>0||day.deadlines>0||!!day.checkIns||!!day.roadmapTargets)&&<Text style={styles.copy}>{day.protectedWindows} protected or reminder {day.protectedWindows===1?'entry':'entries'} · {day.deadlines} deadline{day.deadlines===1?'':'s'}{day.checkIns?' · '+day.checkIns+' X check-in'+(day.checkIns===1?'':'s'):''}{day.roadmapTargets?' · '+day.roadmapTargets+' roadmap target'+(day.roadmapTargets===1?'':'s'):''}</Text>}
     </View>}
     {focusedDate===day.day&&workloadMap&&renderActions()}
     {day.entries.length===0?(!workloadMap||isOpen?<Text style={styles.empty}>No saved entries</Text>:null):<>
      {!workloadMap&&<View style={styles.summaries}>
       <View style={styles.taskSummary}><Text style={styles.taskSummaryText}>{day.openTasks} open task{day.openTasks===1?'':'s'} · {day.checkedTasks} checked{day.skippedTasks?' · '+day.skippedTasks+' skipped':''}</Text></View>
       <View style={styles.planSummary}><Text style={styles.planSummaryText}>{day.studyBlocks} study block{day.studyBlocks===1?'':'s'} · {day.studyMinutes} min left · {day.protectedWindows} protected · {day.deadlines} deadline{day.deadlines===1?'':'s'}{day.checkIns?' · '+day.checkIns+' X check-in'+(day.checkIns===1?'':'s'):''}{day.roadmapTargets?' · '+day.roadmapTargets+' roadmap target'+(day.roadmapTargets===1?'':'s'):''}</Text></View>
      </View>}
      {isOpen&&<>{expandedRows.visible.map(renderRow)}<LargeAgendaRows shown={expandedRows.visible.length} total={expandedRows.total} long={expandedRows.long} showMore={expandedRows.showMore}/></>}
     </>}
    </View>;
   })}
   {workloadMap&&!focusedDate&&renderActions()}
  </>}
  {!unavailable&&!outstanding&&!workloadMap&&verifyCopy&&canSaveArchive&&<View style={styles.copySection} testID="weekly-plan-copy">
   {!copyReview?action('Save plan as text',()=>{reviewedCopySource.current={bytes:reviewBytes,zone};chooseCopyScope({day:selectedDay,includeProtected:false});}):<>
    <Text accessibilityRole="header" style={styles.date}>Save a private plan copy</Text>
    <Text style={styles.copy}>{copyReview.day?formatProjectDate(copyReview.day):formatProjectDate(days[0].day)+' – '+formatProjectDate(days[6].day)} · {zone}</Text>
    <Text style={styles.copy}>Task, study, deadline and roadmap target titles and saved status are included. Nothing is uploaded. Keep this file private if it contains personal information.</Text>
    {!selectedDay&&<View style={styles.copyChoices}>
     <Pressable accessibilityRole="radio" accessibilityState={{checked:!copyReview.day,disabled:copySaving||!sourceMatches}} disabled={copySaving||!sourceMatches} onPress={()=>{chooseCopyScope({...copyReview,day:undefined});}} style={[styles.button,!copyReview.day&&styles.dayHeadSelected]}><Text style={styles.buttonLabel}>All 7 days</Text></Pressable>
     {!!expanded&&<Pressable accessibilityRole="radio" accessibilityState={{checked:copyReview.day===expanded,disabled:copySaving||!sourceMatches}} disabled={copySaving||!sourceMatches} onPress={()=>{chooseCopyScope({...copyReview,day:expanded});}} style={[styles.button,copyReview.day===expanded&&styles.dayHeadSelected]}><Text style={styles.buttonLabel}>{formatProjectDate(expanded)}</Text></Pressable>}
    </View>}
    <Pressable accessibilityRole="checkbox" accessibilityLabel="Include protected time titles" accessibilityState={{checked:copyReview.includeProtected,disabled:copySaving||!sourceMatches}} disabled={copySaving||!sourceMatches} onPress={()=>{chooseCopyScope({...copyReview,includeProtected:!copyReview.includeProtected});}} style={styles.button}><Text style={styles.buttonLabel}>{copyReview.includeProtected?'☑':'☐'} Include protected time titles</Text></Pressable>
    <Text style={styles.copy}>Private reminders, prayers and X check-ins are never included.</Text>
    {preview?<View style={styles.copyPreview}><Text style={styles.date}>{preview.count} saved {preview.count===1?'entry':'entries'} · text file</Text><Text style={styles.copy}>{preview.filename}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:copyPreviewPage!==null}} onPress={()=>setCopyPreviewPage(p=>p===null?0:null)} style={styles.button}><Text style={styles.buttonLabel}>{copyPreviewPage===null?'Preview copied text':'Hide copied text'}</Text></Pressable>
      {copyPreviewPage!==null&&<View testID="plan-copy-text-preview" style={styles.copyTextBox}><Text selectable style={styles.copyText}>{textLines.slice(copyPreviewPage*24,(copyPreviewPage+1)*24).join('\n')}</Text>
       {previewPages>1&&<View style={styles.copyChoices}><Text style={styles.copy}>Page {copyPreviewPage+1} of {previewPages}</Text><Pressable accessibilityRole="button" disabled={copyPreviewPage===0} accessibilityState={{disabled:copyPreviewPage===0}} onPress={()=>setCopyPreviewPage(p=>Math.max(0,(p??0)-1))} style={styles.button}><Text style={styles.buttonLabel}>Previous page</Text></Pressable><Pressable accessibilityRole="button" disabled={copyPreviewPage>=previewPages-1} accessibilityState={{disabled:copyPreviewPage>=previewPages-1}} onPress={()=>setCopyPreviewPage(p=>Math.min(previewPages-1,(p??0)+1))} style={styles.button}><Text style={styles.buttonLabel}>Next page</Text></Pressable></View>}
      </View>}
     </View>:<Text accessibilityRole="alert" style={styles.copy}>{sourceMatches?'This plan is unavailable or too large to save. Open a smaller date range.':'The saved plan changed. Close this review and refresh before saving.'}</Text>}
    <Pressable accessibilityRole="button" disabled={copySaving||!preview} accessibilityState={{disabled:copySaving||!preview}} onPress={()=>void saveCopy()} style={[styles.primary,(copySaving||!preview)&&{opacity:0.5}]}><Text style={buttons.label}>{copySaving?'Checking saved plan…':'Confirm save text file'}</Text></Pressable>
    {copyStatus!==''&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{copyStatus}</Text>}
    <Pressable accessibilityRole="button" disabled={copySaving} onPress={closeCopy} style={styles.button}><Text style={styles.buttonLabel}>Close copy review</Text></Pressable>
   </>}
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 compactWorkloadPanel:{borderWidth:0,padding:0,backgroundColor:blue.night},workHeading:{fontSize:18,lineHeight:23,color:semantic.plan.ink,fontWeight:'800'},workDate:{fontSize:12,lineHeight:17,color:semantic.plan.ink},
 panel:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12,padding:9,gap:8},
 header:{backgroundColor:blue.paper,borderRadius:8,padding:10,gap:4,borderWidth:1,borderColor:blue.paperBorder},
 headerRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},close:{minHeight:44,minWidth:44,paddingHorizontal:6,justifyContent:'center',alignItems:'center'},kicker:{color:blue.secondary,fontSize:10,fontWeight:'800',letterSpacing:1},title:{color:blue.ink,fontSize:18,lineHeight:23,fontWeight:'800'},
 copySection:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:8,gap:7},copyChoices:{flexDirection:'row',flexWrap:'wrap',gap:6},copyPreview:{backgroundColor:semantic.plan.surface,padding:8,borderRadius:6,gap:5},copyTextBox:{backgroundColor:blue.paper,borderRadius:6,padding:8,gap:8},copyText:{fontSize:12,lineHeight:18,color:blue.ink},
 copy:{color:blue.secondary,fontSize:13,lineHeight:18},date:{color:blue.ink,fontWeight:'800',fontSize:14,lineHeight:20},
 dueBody:{gap:8},dueHero:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8,padding:10,gap:4},dueTitle:{fontSize:21,lineHeight:27,fontWeight:'800',color:semantic.pending.ink},dueCopy:{fontSize:13,lineHeight:18,color:semantic.pending.ink},dueSchedule:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:8,gap:6},
 workHero:{padding:12,gap:6,borderRadius:8,borderWidth:1,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},
 workTotal:{color:semantic.plan.ink,fontSize:29,lineHeight:35,fontWeight:'800'},workLabel:{fontSize:13,lineHeight:18,fontWeight:'600',color:semantic.plan.ink},
 workWarning:{fontSize:13,lineHeight:18,fontWeight:'700',color:semantic.pending.ink,backgroundColor:semantic.pending.surface,padding:5,borderRadius:4},
 legend:{flexDirection:'row',gap:14,flexWrap:'wrap'},taskLegend:{fontWeight:'800',fontSize:13,color:'#795125'},studyLegend:{fontWeight:'800',fontSize:13,color:semantic.care.ink},
 compactDay:{padding:5,gap:3},dayRight:{flexDirection:'row',gap:6,alignItems:'center',flexShrink:1},loadLabel:{fontSize:12,lineHeight:16,fontWeight:'800',color:blue.ink,textAlign:'right'},workRow:{gap:4,paddingHorizontal:5,paddingBottom:4},bar:{height:9,borderRadius:5,backgroundColor:'#e5daca',overflow:'hidden',flexDirection:'row'},taskBar:{backgroundColor:'#a97436',height:9},studyBar:{backgroundColor:'#477963',height:9},
 warning:{backgroundColor:semantic.pending.surface,borderRadius:8,padding:10},
 actionGroup:{gap:6,padding:8,borderRadius:8,backgroundColor:blue.night,borderWidth:1,borderColor:blue.tileBorder},
 actionHint:{color:blue.cream,fontSize:12,lineHeight:17,fontWeight:'700'},
 primary:{...buttons.primary,minHeight:44,paddingHorizontal:8,paddingVertical:6,justifyContent:'center',alignItems:'center'},
 button:{...buttons.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},buttonLabel:{color:blue.ink,fontSize:13,fontWeight:'700',textAlign:'center'},
 day:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:7,gap:5},
 daySelected:{borderColor:semantic.plan.ink,borderWidth:2,padding:6},
 dayHead:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,paddingHorizontal:6,borderRadius:5},
 dayHeadSelected:{backgroundColor:semantic.plan.surface},selectedInk:{color:semantic.plan.ink},
 summaries:{gap:4},taskSummary:{backgroundColor:'#fffaf0',borderRadius:4,padding:5},taskSummaryText:{color:blue.ink,fontSize:12,lineHeight:17,fontWeight:'700'},
 planSummary:{backgroundColor:semantic.plan.surface,borderRadius:4,padding:5},planSummaryText:{color:semantic.plan.ink,fontSize:12,lineHeight:17},
 empty:{color:blue.secondary,fontSize:13,lineHeight:18,paddingHorizontal:6,paddingBottom:5},
 detail:{borderWidth:1,borderLeftWidth:4,borderRadius:6,padding:8,gap:3},
 taskDetail:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderLeftColor:blue.violet},
 detailNote:{color:blue.secondary,fontSize:12,lineHeight:17,fontWeight:'700'},
});
const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
