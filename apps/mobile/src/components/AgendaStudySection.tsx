import {makeStudyRecallSeed,type StudyRecallSeed} from '@foundation/core';
import {chapterStudyMethodLabels} from '@foundation/core';
import StudyReminderNotice from './StudyReminderNotice';
import type {StudyAlertStatus} from '../lib/studyReminderReconciliation';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { useState,type Ref } from 'react';
import type {ComponentRef} from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatProjectDate, studySessionClock, studyClockNeedsReview, studyAgendaItems, studyAgendaPresentation, matchesStudyAgendaQuery, makeStudyFocusSeed, type StudyFocusSeed, type StudySessionRef } from '@foundation/core';
import type { useProjectCards } from '../lib/useProjectCards';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import StudySessionForm, { StudyAction } from './StudySessionForm';

export default function AgendaStudySection({ blueHourReview = false, projects, today, onOpenCards, onFocusStudy,onOpenRecall, selectedStudy, onShowAll, onPlanStudy, planEntryRef }: {
  blueHourReview?: boolean;
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?:StudyAlertStatus }; today: string; onOpenCards: () => void; onFocusStudy?:(seed:StudyFocusSeed)=>void;onOpenRecall?:(seed:StudyRecallSeed)=>void; selectedStudy?:StudySessionRef|null; onShowAll?:()=>void; onPlanStudy?:()=>void; planEntryRef?:Ref<ComponentRef<typeof Pressable>>;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const styles=usePaletteStyles(paletteBase_styles);
  const buttons=usePaletteStyles(art);

  const [editing, setEditing] = useState<StudySessionRef | null>(null);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [view,setView]=useState<'all'|'pending'|'completed'|'missed'|'upcoming'>('all');
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  const filtering=view!=='all'||!!query.trim();
  const {error, ready, saving, cards, changeStudy, retryLoad} = projects;
  const allRows = studyAgendaItems(cards, today);
  const rows = selectedStudy ? allRows.filter(row=>row.cardId===selectedStudy.cardId&&row.sessionId===selectedStudy.sessionId) : allRows;
  const presentation=studyAgendaPresentation(cards,today,projects.timeZone);
  const groups=[{id:'pending' as const,name:presentation.priority?'Other study today':'Study today',items:presentation.pending.filter(row=>row!==presentation.priority)},
    {id:'completed' as const,name:'Studied today',items:presentation.completed},{id:'missed' as const,name:'Missed study',items:presentation.missed},{id:'upcoming' as const,name:'Upcoming study',items:presentation.upcoming}];
  const isMatch=(row:typeof allRows[number],id:typeof view)=> (view==='all'||view===id)&&matchesStudyAgendaQuery(row,query);
  const isEditing=(row:typeof allRows[number])=>editing?.cardId===row.cardId&&editing.sessionId===row.sessionId;
  const shownCount=(presentation.priority&&isMatch(presentation.priority,'pending')?1:0)+groups.reduce((sum,g)=>sum+g.items.filter(row=>isMatch(row,g.id)).length,0);
  const renderRow=(row:typeof allRows[number],primary=false)=>{
      const { session, title, deadline, group } = row;
      const label = session.topic || title;
      const ref = {cardId:row.cardId,sessionId:row.sessionId};
      const editOpen = editing?.cardId === row.cardId && editing.sessionId === row.sessionId;
      const disabled = saving || (!session.complete && group === 'upcoming');
      const card=cards.find(c=>c.id===row.cardId);
      const focusSeed=card&&makeStudyFocusSeed(projects.ownerId,today,projects.timeZone,card,session);
      const recallSeed=onOpenRecall?makeStudyRecallSeed(cards,ref,projects.ownerId,today,projects.timeZone):null;
      const clockIssue=studyClockNeedsReview(session,projects.timeZone);
      const tone=blueHourReview?(session.complete?semantic.done:group==='overdue'||clockIssue?semantic.pending:group==='upcoming'?semantic.muted:primary?semantic.plan:null):null;
      const ink=tone?{color:tone.ink}:undefined;
      const focusLabel=card?.focusSession?.studyTarget?.id===session.id?'Continue focus':'Focus '+session.minutes+' min';
      return <View style={[styles.row, blueHourReview && review.divider,primary&&styles.priority,blueHourReview&&tone&&styles.tintedRow,tone&&{backgroundColor:tone.surface,borderColor:tone.border,borderTopColor:tone.border,borderLeftColor:tone.ink}]} key={JSON.stringify([row.cardId,row.sessionId])} testID={primary?'study-priority-block':undefined}>
        {primary&&<Text style={[review.eyebrow,ink]}>{card?.focusSession?.studyTarget?.id===session.id?'RESUME YOUR FOCUS':'TODAY’S NEXT BLOCK'}</Text>}
        <Text style={[styles.title, blueHourReview && review.ink,primary&&styles.priorityTitle,ink]}>{label}</Text>
        <Text style={[styles.muted, blueHourReview && review.body,ink]}>{session.topic ? title+' · ' : ''}{session.day === today ? 'Today' : formatProjectDate(session.day)} · {session.minutes} min{group === 'overdue' ? ' · Missed' : session.complete?' · Studied':group==='upcoming'?' · Upcoming':''}</Text>
        {session.studyMethod&&<Text style={[styles.muted,blueHourReview&&review.body,ink]}>{chapterStudyMethodLabels[session.studyMethod]}</Text>}
        {clockIssue&&<Text accessibilityLiveRegion="polite" style={[styles.error,ink]}>This study time needs review. Edit the time or leave it untimed; no alarm is scheduled.</Text>}
        {!session.complete && !clockIssue && !!studySessionClock(session) && <Text style={[styles.muted, blueHourReview && review.body,ink]}>{session.reminderTime?'Reminder time: '+session.reminderTime:'Study time: '+studySessionClock(session)+' · No alert'}</Text>}
        {editOpen ? <StudySessionForm session={session} today={today} deadline={deadline} timeZone={projects.timeZone} saving={saving}
          onCancel={() => setEditing(null)}
          onSave={async fields => {
            const ok = await changeStudy(ref,{kind:'edit',fields},today);
            if (ok) setEditing(null);
            return ok;
          }} /> : <>
          {recallSeed&&onOpenRecall&&<Pressable accessibilityRole="button" accessibilityLabel={'Open chapter recall: '+label} disabled={saving} onPress={()=>onOpenRecall(recallSeed)} style={[buttons.primary,styles.primaryAction,saving&&styles.disabled]}><Text style={buttons.label}>Open chapter recall</Text></Pressable>}
          {primary&&!recallSeed&&focusSeed&&onFocusStudy&&<Pressable accessibilityRole="button" accessibilityLabel={'Focus study: '+label} disabled={saving} onPress={()=>onFocusStudy(focusSeed)} style={[buttons.primary,styles.primaryAction,saving&&styles.disabled]}><Text style={buttons.label}>{focusLabel}</Text></Pressable>}
          <View style={styles.actions}>
            <Pressable accessibilityRole="checkbox" aria-checked={session.complete} accessibilityLabel={'Studied: '+label} accessibilityState={{checked:session.complete,disabled}}
              disabled={disabled} onPress={() => { void changeStudy(ref,{kind:'complete',complete:!session.complete},today); }}
              style={[styles.check,blueHourReview&&session.complete&&styles.doneAction,disabled && styles.disabled]}>
              <Text style={[styles.muted, blueHourReview && review.body,ink]}>{session.complete ? '✓ Studied · Undo' : group === 'upcoming' ? 'Upcoming' : '□ Mark studied'}</Text>
            </Pressable>
            {!session.complete && <StudyAction blueHourReview={blueHourReview} label='Edit' accessibilityLabel={'Edit study: '+label} onPress={() => setEditing(ref)} disabled={saving} />}
            {(!primary||!!recallSeed)&&focusSeed&&onFocusStudy&&<StudyAction blueHourReview={blueHourReview} label={focusLabel} accessibilityLabel={'Focus study: '+label} onPress={()=>onFocusStudy(focusSeed)} disabled={saving}/>}
          </View>
        </>}
      </View>;
  };
  // One keyed sibling list is intentional. Moving a row between the
  // primary slot and a group must not remount its in-progress edit form.
  const displayRows=blueHourReview&&!selectedStudy?[
    ...(presentation.priority&&(isMatch(presentation.priority,'pending')||isEditing(presentation.priority))?[renderRow(presentation.priority,true)]:[]),
    ...groups.flatMap(group=>{
      const matches=group.items.filter(row=>isMatch(row,group.id)||isEditing(row));
      if(!matches.length)return [];
      // Keep today's open work immediately available. Long history and
      // future plans have a compact preview; explicit search shows every match.
      const compact=group.id!=='pending'&&!filtering&&matches.length>3;
      const open=expanded[group.id]===true;
      const visible=compact&&!open?matches.filter((row,index)=>index<3||isEditing(row)):matches;
      return [<View key={'header-'+group.id} style={styles.groupHeader}><Text accessibilityRole="header" style={[review.heading,styles.groupTitle]}>{group.name}</Text><Text style={styles.groupCount}>{matches.length}</Text></View>,
        ...visible.map(row=>renderRow(row)),
        ...(compact?[<Pressable key={'more-'+group.id} accessibilityRole="button" accessibilityLabel={(open?'Show fewer ':'Show all ')+group.name.toLowerCase()} accessibilityState={{expanded:open,disabled:!!editing}} disabled={!!editing} onPress={()=>setExpanded(old=>({...old,[group.id]:!open}))} style={[styles.groupToggle,editing&&styles.disabled]}><Text style={styles.filterLink}>{open?'Show fewer ↑':'Show all '+matches.length+' ↓'}</Text></Pressable>]:[])];
    }),
  ]:rows.map(row=>renderRow(row));
  const total=presentation.doneMinutes+presentation.pendingMinutes;
  return <View style={[styles.section, blueHourReview && review.panel]} testID="agenda-study-section">
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.title, blueHourReview && review.heading]}>Study sessions</Text>
      {!!onPlanStudy&&<Pressable ref={planEntryRef} testID="study-quiet-plan-entry" accessibilityRole="button"
        accessibilityLabel="Plan quiet study time" accessibilityHint="Choose free hours for your untimed study blocks"
        accessibilityState={{disabled:saving||!!editing}} disabled={saving||!!editing} onPress={onPlanStudy}
        style={({pressed})=>[buttons.tile,styles.planEntry,(saving||!!editing)&&styles.disabled,pressed&&buttons.pressed]}>
        <Text style={buttons.label}>Plan times</Text>
      </Pressable>}
      {!blueHourReview&&<StudyAction blueHourReview={blueHourReview} label="Open project cards" onPress={onOpenCards} disabled={saving} />}
    </View>
    {selectedStudy && <StudyAction blueHourReview={blueHourReview} label="All study sessions" disabled={saving} onPress={()=>{setEditing(null);onShowAll?.();}} />}
    {!!projects.reminderStatus && <StudyReminderNotice status={projects.reminderStatus}/>}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {!ready && (error
      ? <StudyAction blueHourReview={blueHourReview} label="Retry study plans" onPress={retryLoad} />
      : <Text style={[styles.muted, blueHourReview && review.body]}>Opening study plans…</Text>)}
    {ready && rows.length === 0 && <Text style={[styles.muted, blueHourReview && review.body]}>{selectedStudy?'This study session is no longer linked to Agenda.':'No linked study sessions. You can add one from an exam card.'}</Text>}
    {blueHourReview&&ready&&!error&&!selectedStudy&&<View style={[styles.summary,(filtersOpen||filtering)&&styles.summaryCompact]} testID="study-today-summary">
      {(filtersOpen||filtering)?<Text style={styles.compactNumber}>Today · {total?presentation.doneMinutes+' / '+total+' min':'No blocks today'}</Text>:<><Text style={review.eyebrow}>TODAY’S LINKED STUDY</Text>
      <Text style={styles.summaryNumber}>{total?presentation.doneMinutes+' / '+total+' min':'No blocks today'}</Text></>}
      {total>0&&<View accessible accessibilityRole="progressbar" accessibilityLabel="Linked study minutes today" accessibilityValue={{min:0,max:Math.max(1,total),now:presentation.doneMinutes,text:total?presentation.doneMinutes+' of '+total+' minutes studied':'No linked study today'}} style={styles.progressTrack}>
        <View style={[styles.progressFill,{width:total?`${100*presentation.doneMinutes/total}%`:'0%'}]}/>
      </View>}
      <Text style={review.body}>{presentation.pendingMinutes} min left · {presentation.completed.length} studied · {presentation.pending.length} remaining</Text>
      {!filtersOpen&&!filtering&&!presentation.pending.length&&total>0&&<Text style={review.body}>Today’s linked blocks are done. You can rest or look ahead.</Text>}
    </View>}
    {blueHourReview&&ready&&!selectedStudy&&(allRows.length>=2||filtering||filtersOpen)&&<View style={styles.findPanel} testID="study-session-filter">
      <View style={styles.filterTop}><Text style={review.body}>{filtering?'Matching sessions':allRows.length+' linked sessions'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Find & filter study" accessibilityState={{expanded:filtersOpen,disabled:!!editing}} disabled={!!editing} onPress={()=>setFiltersOpen(v=>!v)} style={[styles.groupToggle,editing&&styles.disabled]}><Text style={styles.filterLink}>{filtersOpen?'Hide filters ↑':'Find & filter ↓'}</Text></Pressable></View>
      {filtersOpen&&<><TextInput accessibilityLabel="Search study sessions" placeholder="Exam, topic or date" placeholderTextColor={blue.secondary} value={query} onChangeText={setQuery} editable={!editing} maxLength={120} autoCorrect={false} returnKeyType="search" style={styles.searchInput}/>
      <View accessibilityRole="radiogroup" accessibilityLabel="Study session status" style={styles.filterOptions}>
        {([{id:'all',label:'All',count:allRows.length},{id:'pending',label:'Today',count:presentation.pending.length},{id:'completed',label:'Studied',count:presentation.completed.length},{id:'missed',label:'Missed',count:presentation.missed.length},{id:'upcoming',label:'Upcoming',count:presentation.upcoming.length}] as const).map(option=><Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={'Show '+option.label.toLowerCase()+' study sessions'} accessibilityState={{checked:view===option.id,disabled:!!editing}} disabled={!!editing} onPress={()=>setView(option.id)} style={[styles.filterChip,view===option.id&&styles.filterSelected,editing&&styles.disabled]}><Text style={[styles.filterChipText,view===option.id&&styles.filterSelectedText]}>{option.label} {option.count}</Text></Pressable>)}
      </View></>}
      {filtering&&<View style={styles.filterTop}><Text accessibilityLiveRegion="polite" style={review.body}>Showing {shownCount} of {allRows.length} linked sessions</Text><Pressable accessibilityRole="button" accessibilityLabel="Clear study filters" disabled={!!editing} onPress={()=>{setQuery('');setView('all');}} style={[styles.groupToggle,editing&&styles.disabled]}><Text style={styles.filterLink}>Clear</Text></Pressable></View>}
      {filtering&&shownCount===0&&<Text style={review.body}>No matching sessions. Try another topic or clear the filters.</Text>}
      {!!editing&&<Text style={review.body}>Finish or cancel your edit to change filters.</Text>}
    </View>}
    {ready&&displayRows}

  </View>;
}

const styles = StyleSheet.create({
  section:{gap:5,borderRadius:12,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface,padding:10},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:6},
  planEntry:{minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:10},
  title:{color:theme.colors.textPrimary,fontSize:15,fontWeight:'700'},
  muted:{color:theme.colors.textSecondary,fontSize:13,lineHeight:19},
  row:{padding:8,borderTopWidth:1,borderTopColor:theme.colors.border,gap:4},
  actions:{flexDirection:'row',gap:6,flexWrap:'wrap',alignItems:'center'},
  summary:{gap:5,padding:10,borderRadius:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},summaryNumber:{fontSize:26,lineHeight:32,fontWeight:'800',color:blue.ink,fontVariant:['tabular-nums']},
  summaryCompact:{gap:3,padding:7},compactNumber:{color:semantic.plan.ink,fontSize:14,lineHeight:20,fontWeight:'800',fontVariant:['tabular-nums']},
  progressTrack:{height:7,backgroundColor:semantic.plan.border,borderRadius:4,overflow:'hidden'},progressFill:{height:'100%',backgroundColor:semantic.done.ink,borderRadius:4},
  priority:{borderWidth:1,borderColor:blue.tileBorder,borderTopColor:blue.tileBorder,borderRadius:10,backgroundColor:'#fff8e9',padding:12,gap:5},
  tintedRow:{borderWidth:1,borderLeftWidth:4,borderRadius:8,marginTop:4},doneAction:{borderWidth:1,borderColor:semantic.done.border,borderRadius:6},
  priorityTitle:{fontSize:20,lineHeight:25},primaryAction:{minHeight:48,justifyContent:'center',alignItems:'center',marginTop:6,paddingHorizontal:8},
  groupHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:9,paddingHorizontal:3},
  groupTitle:{fontSize:14,lineHeight:19,flexShrink:1},groupCount:{fontSize:12,color:blue.secondary,fontWeight:'700',fontVariant:['tabular-nums']},
  findPanel:{gap:7,borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:4},
  filterTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6,flexWrap:'wrap'},
  groupToggle:{minHeight:44,minWidth:44,justifyContent:'center',paddingHorizontal:6,alignSelf:'flex-start'},
  filterLink:{fontSize:13,fontWeight:'800',color:semantic.paperLink},
  searchInput:{minHeight:44,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#fffaf0',paddingHorizontal:10,color:blue.ink,fontSize:14},
  filterOptions:{flexDirection:'row',flexWrap:'wrap',gap:5},
  filterChip:{minHeight:44,minWidth:72,flexBasis:'29%',flexGrow:1,paddingHorizontal:6,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:semantic.muted.border,backgroundColor:semantic.muted.surface,borderRadius:8},
  filterChipText:{fontSize:12,fontWeight:'700',color:semantic.muted.ink,textAlign:'center'},
  filterSelected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink},filterSelectedText:{color:semantic.plan.ink},

  check:{minHeight:44,justifyContent:'center',paddingHorizontal:6},
  disabled:{opacity:0.55},
  error:{color:theme.colors.errorText},
});

const paletteBase_review=review;
const paletteBase_styles=styles;
