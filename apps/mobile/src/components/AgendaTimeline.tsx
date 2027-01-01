import {useEffect,useState} from 'react';
import LargeAgendaRows,{useLargeAgendaRows} from './LargeAgendaRows';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatProjectDate } from '@foundation/core';
import { agendaTimeline, filterAgendaTimeline, timelineSources, weeklyOverviewContainsDate, type TimelineSourceFilter, type TimelineEntry } from '@foundation/core';
import type { HomeTaskItem, PrayerOccurrenceItem, ProjectCard,ProtectedTime,NamedStudyBlock } from '@foundation/core';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as buttons } from '../theme/blueHourButtons';
import { visualSemantics as semantic } from '../theme/visualSemantics';

import {timelineEntryTone} from '../theme/timelineSemantics';

const sourceLabels:Record<TimelineSourceFilter,string>={all:'All entries',task:'Tasks & routines',study:'Study',deadline:'Deadlines','check-in':'X check-ins',roadmap:'Roadmap targets',personal:'Protected time',prayer:'Prayer','private-reminder':'Private reminders'};
const filterOptions:TimelineSourceFilter[]=['all',...timelineSources];
const sourceTones={all:null,task:null,study:semantic.plan,deadline:semantic.deadline,'check-in':semantic.care,roadmap:semantic.care,personal:semantic.care,prayer:semantic.prayer,'private-reminder':semantic.muted} as const;

export type TimelineToggle={disabled:boolean;onPress:()=>void};
export default function AgendaTimeline({tasks,cards,prayers,today,timeZone,ready,onOpen,getToggle,projectError,onRetryProjects,protectedTimes=[],privateReminders=[],onProtectedTime,onPrivateReminders,onPlanPrayer,canPlanPrayer,focus,homeWindowFocus,onClearHomeWindowFocus,onClearFocus,onReopenFocus,onOpenWeek,onCancelCardOnlyOpen}:{
  tasks:HomeTaskItem[]; cards:ProjectCard[]; prayers:PrayerOccurrenceItem[];
  today:string; timeZone:string; ready:boolean; onOpen:(entry:TimelineEntry)=>void;
  homeWindowFocus?:{entry:TimelineEntry|null;checking:boolean;origin?:'home'|'check-in'};onClearHomeWindowFocus?:()=>void;
  focus?:{date:string;valid:boolean;calendarReady?:boolean};onClearFocus?:()=>void;onReopenFocus?:()=>void;onOpenWeek?:()=>void;onCancelCardOnlyOpen?:()=>void;
  getToggle?:(entry:TimelineEntry)=>TimelineToggle|null;
  projectError?:string; onRetryProjects?:()=>void;protectedTimes?:ProtectedTime[];privateReminders?:NamedStudyBlock[];onProtectedTime?:()=>void;onPrivateReminders?:()=>void;onPlanPrayer?:(id:string)=>void;canPlanPrayer?:(id:string)=>boolean;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  const [source,setSource]=useState<TimelineSourceFilter>('all');
  const [filterOpen,setFilterOpen]=useState(false);
  const canFilter=!homeWindowFocus&&(!focus||focus.valid);
  const [cardOnlyScope,setCardOnlyScope]=useState<string|null>(null);
  const scope=JSON.stringify([today,timeZone,focus?.date,focus?.valid]);
  const allEntries=homeWindowFocus?[]:agendaTimeline(tasks,cards,prayers,today,timeZone,protectedTimes,privateReminders,ready&&canFilter);
  const datedEntries=focus?(focus.valid?allEntries.filter(row=>row.day===focus.date):[]):allEntries;
  const cardOnlyCount=datedEntries.filter(row=>row.cardOnlyStudy).length;
  const cardOnlyVisible=ready&&canFilter&&cardOnlyScope===scope&&cardOnlyCount>0;
  useEffect(()=>{if(!ready||!canFilter||!cardOnlyCount||(cardOnlyScope!==null&&cardOnlyScope!==scope))setCardOnlyScope(null);},[ready,canFilter,cardOnlyCount,cardOnlyScope,scope]);
  const {visible:filtered,counts}=filterAgendaTimeline(cardOnlyVisible?datedEntries:datedEntries.filter(row=>!row.cardOnlyStudy),source);
  // The selected window uses the very same row and optional normal toggle as
  // the full Timeline. Nothing is duplicated or re-ordered in the full day.
  const entries=homeWindowFocus?(ready&&homeWindowFocus.entry?[homeWindowFocus.entry]:[]):filtered;
  const rendered=useLargeAgendaRows(JSON.stringify([today,timeZone,source,focus?.date,focus?.valid,cardOnlyVisible]),entries);
  const selectSource=(next:TimelineSourceFilter)=>{onCancelCardOnlyOpen?.();setSource(next);setFilterOpen(false);};
  return <View testID="agenda-timeline" style={styles.root}>
    {homeWindowFocus?<View testID="timeline-home-window-focus" style={styles.windowFocus}>
      <Text accessibilityRole="header" style={styles.windowFocusTitle}>{homeWindowFocus.origin==='check-in'?'Suggested saved entry':'Selected saved window'}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.windowFocusCopy}>{homeWindowFocus.checking?'Checking the saved window…':ready&&homeWindowFocus.entry?(homeWindowFocus.origin==='check-in'?'An estimated gap, not an appointment. Open details or return to your full plan; nothing starts here.':'Open the saved entry for details. Opening it does not change your plan.'):(homeWindowFocus.origin==='check-in'?'The estimate, saved entry or calendar changed. No other entry was selected.':'The selected window or calendar no longer matches. No other entry was selected.')}</Text>
      <Pressable accessibilityRole="button" onPress={onClearHomeWindowFocus} style={[review.lightButton,styles.focusClear]}><Text style={review.actionText}>Show full timeline</Text></Pressable>
    </View>:<View style={styles.intro}>
      <Text accessibilityRole="header" style={styles.introHeading}>{focus?'Agenda for '+formatProjectDate(focus.date):'Today and ahead'}</Text>
      <Text style={styles.introCopy}>{focus?(focus.valid?(cardOnlyCount?'Showing this saved date. Card-only study is optional.':'Showing this saved calendar date.'):'The selected date has not changed. The earlier calendar is no longer current.'):'Open a row for details. Only today’s tasks and Agenda-linked study can be checked here.'}</Text>
      {focus&&!focus.valid?<View testID="timeline-stale-date" style={styles.stalePanel}>
        <Text accessibilityRole="alert" style={styles.staleTitle}>Your profile calendar changed.</Text>
        <Text style={styles.staleCopy}>{onReopenFocus?'Reopen this exact date in '+timeZone+'. No plan or task will change.':focus.calendarReady&&!weeklyOverviewContainsDate(today,focus.date)?'This date is outside your current seven-day Timeline. Show all dates to return to your plan.':'Refresh to verify your calendar, or select a new date through Show all dates.'}</Text>
        {!!onReopenFocus&&<Pressable accessibilityRole="button" accessibilityLabel={'Reopen '+formatProjectDate(focus.date)} onPress={onReopenFocus} style={[buttons.primary,styles.reopenButton]}><Text style={buttons.label}>{'Reopen '+formatProjectDate(focus.date)}</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={onClearFocus} style={[review.lightButton,styles.focusClear]}><Text style={review.actionText}>Show all dates</Text></Pressable>
      </View>:focus&&<Pressable accessibilityRole="button" onPress={onClearFocus} style={[review.lightButton,styles.focusClear]}><Text style={review.actionText}>Show all dates</Text></Pressable>}
    </View>}
    {!homeWindowFocus&&!focus&&!!onOpenWeek&&<Pressable accessibilityRole="button" accessibilityLabel="Week at a glance" onPress={onOpenWeek} style={({pressed})=>[styles.weekEntry,pressed&&buttons.pressed]}>
      <View style={styles.weekLabel}><Text style={styles.weekTitle}>Week at a glance</Text><Text style={styles.weekCopy}>Compare task & study estimates for seven days.</Text></View>
      <Text accessible={false} style={styles.weekArrow}>›</Text>
    </Pressable>}
    {!homeWindowFocus&&(!focus||focus.valid)&&<View style={styles.actions}>
    {!!onProtectedTime&&<Pressable accessibilityRole="button" onPress={onProtectedTime} style={[review.lightButton,styles.managementAction,styles.careAction]}><Text style={[review.actionText,styles.managementText,styles.careActionText]}>Manage protected time</Text></Pressable>}
    {!!onPrivateReminders&&<Pressable accessibilityRole="button" onPress={onPrivateReminders} style={[review.lightButton,styles.managementAction,styles.privateAction]}><Text style={[review.actionText,styles.managementText,styles.privateActionText]}>Private reminders</Text></Pressable>}
    </View>}
    {canFilter&&<View style={styles.filterPanel} testID="timeline-source-filter">
      <View style={styles.filterSummary}>
        <View style={styles.filterSummaryText}>
          <Text style={styles.filterHeading}>{sourceLabels[source]}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.filterMeta}>{entries.length} of {counts.all} {ready?(counts['check-in']||counts.roadmap||cardOnlyVisible?'saved':'scheduled'):'loaded'} entries</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Filter timeline sources" aria-expanded={filterOpen} accessibilityState={{expanded:filterOpen}}
          onPress={()=>setFilterOpen(v=>!v)} style={[review.lightButton,styles.filterToggle]}>
          <Text style={review.actionText}>{filterOpen?'Close filters':'Filter ›'}</Text>
        </Pressable>
      </View>
      {filterOpen&&<View style={styles.filterChoices}>
        {filterOptions.filter(option=>option!=='roadmap'||counts.roadmap>0||source==='roadmap').map(option=>{const tone=source!==option?sourceTones[option]:null;const ink=tone?{color:tone.ink}:undefined;return <Pressable key={option} accessibilityRole="radio" aria-checked={source===option} accessibilityState={{checked:source===option}}
          accessibilityLabel={sourceLabels[option]} onPress={()=>selectSource(option)}
          style={[review.lightButton,styles.filterOption,tone&&{backgroundColor:tone.surface,borderColor:tone.border,borderBottomColor:tone.ink},source===option&&buttons.selected]}>
          <Text style={[review.actionText,styles.filterOptionText,ink]}>{(source===option?'✓ ':'')+sourceLabels[option]}</Text>
          <Text style={[styles.filterOptionCount,ink]}>{counts[option]}</Text>
        </Pressable>})}
      </View>}
      {source!=='all'&&!filterOpen&&<Pressable accessibilityRole="button" onPress={()=>selectSource('all')} style={styles.clearFilter}>
        <Text style={styles.clearFilterText}>Clear source filter</Text>
      </Pressable>}
      {ready&&cardOnlyCount>0&&(source==='all'||source==='study')&&<Pressable testID="timeline-card-only-toggle" accessibilityRole="button"
        accessibilityLabel={cardOnlyVisible?'Hide card-only study':'Show card-only study'} accessibilityState={{expanded:cardOnlyVisible}}
        aria-expanded={cardOnlyVisible} onPress={()=>{onCancelCardOnlyOpen?.();setCardOnlyScope(cardOnlyVisible?null:scope);}}
        style={({pressed})=>[styles.cardOnlyToggle,cardOnlyVisible&&styles.cardOnlySelected,pressed&&buttons.pressed]}>
        <View style={styles.cardOnlyLabel}><Text style={styles.cardOnlyTitle}>{cardOnlyVisible?'Hide':'Show'} {cardOnlyCount} card-only study {cardOnlyCount===1?'block':'blocks'}</Text>
        <Text style={styles.cardOnlyCopy}>{cardOnlyVisible?'Viewing only · still not linked':'From Cards · not linked to Agenda'}</Text></View>
        <Text accessible={false} style={styles.cardOnlyArrow}>{cardOnlyVisible?'−':'+'}</Text>
      </Pressable>}
    </View>}
    {!!projectError&&<View style={review.panel}>
      <Text accessibilityLiveRegion="polite" style={review.body}>{projectError}</Text>
      {!!onRetryProjects&&<Pressable accessibilityRole="button" onPress={onRetryProjects} style={({pressed})=>[review.lightButton,styles.retry,pressed&&buttons.pressed]}>
        <Text style={review.actionText}>Reload study plans</Text></Pressable>}
    </View>}
    {!ready && <Text accessibilityLiveRegion="polite" style={review.streamMeta}>Some plans are still loading or unavailable. This is not the complete timeline yet.</Text>}
    {!homeWindowFocus&&ready && (!focus||focus.valid) && !entries.length && <View style={review.panel}>
      <Text accessibilityRole="header" style={review.heading}>{source!=='all'?'No matching entries':focus?'No saved Agenda entries on this date':'No scheduled items'}</Text>
      <Text style={review.body}>{source!=='all'?'Choose another source or clear the filter. Nothing was changed.':'Add a task or link a study session from Cards.'}</Text>
    </View>}
    {rendered.visible.map((entry,index)=>{const toggle=entry.cardOnlyStudy?null:getToggle?.(entry);const done=entry.status==='done';const tone=timelineEntryTone(entry);const ink=tone?{color:tone.ink}:undefined;const status=entry.status==='pending'||entry.status==='info'?'':done?'Done':'Skipped';const prayerId=entry.prayerId;const planPrayer=entry.source==='prayer'&&prayerId&&canPlanPrayer?.(prayerId)&&onPlanPrayer;return <View key={entry.key}>
      {(index===0 || entries[index-1].day!==entry.day) &&
        <Text accessibilityRole="header" style={styles.date}>{entry.day===today?'Today':formatProjectDate(entry.day)}</Text>}
      <View style={[review.panel,styles.entry,tone&&{backgroundColor:tone.surface,borderColor:tone.border,borderLeftColor:tone.ink},!tone&&styles.taskEntry]}>
      <Pressable accessibilityRole="button" accessibilityLabel={(entry.source==='roadmap'&&!entry.roadmap?.canOpen?'Open Cards for ':'Open ')+entry.title+' · '+entry.detail+(entry.cardOnlyStudy?' · Card only':'')+(status?' · '+status:'')}
        accessibilityHint={formatProjectDate(entry.day)+' · '+(entry.clockNeedsReview?'Time needs review':entry.time??(entry.source==='deadline'?'Due on this date':entry.source==='check-in'?'Chosen follow-up day, no time reserved':entry.source==='roadmap'?'Personal target date, no time reserved':'Any time'))+(entry.endTime?' to '+entry.endTime:'')}
        onPress={()=>onOpen(entry)} style={({pressed})=>[styles.open,pressed&&buttons.pressed]}>
        <View style={styles.clock}>
          <Text style={[styles.time,(entry.source==='check-in'||entry.source==='roadmap')&&styles.checkInClock,ink]}>{entry.clockNeedsReview?'Review':entry.time??(entry.source==='deadline'?'Due':entry.source==='check-in'?'Check-in':entry.source==='roadmap'?'Target':'Any time')}</Text>
          {!!entry.endTime && <Text style={[review.body,ink]}>– {entry.endTime}</Text>}
        </View>
        <View style={styles.detail}>
          <Text style={[review.heading,styles.entryTitle,ink]}>{entry.title}</Text>
          <Text style={[review.body,ink]}>{entry.detail}{entry.duration ? ' · '+entry.duration+' min':''}</Text>{entry.cardOnlyStudy&&<Text style={[styles.cardOnlyBadge,ink]}>Card only · open its card</Text>}{entry.source==='roadmap'&&!entry.roadmap?.canOpen&&<Text style={[styles.cardOnlyBadge,ink]}>Identical target · choose from Cards</Text>}{!!status&&<Text style={[styles.status,ink]}>{status==='Done'?'✓ Done':'– Skipped'}</Text>}
        </View>
        <Text style={[styles.arrow,ink]}>›</Text>
      </Pressable>
      {toggle&&<Pressable accessibilityRole="checkbox" aria-checked={done} accessibilityLabel={(done?'Undo ':'Complete ')+(entry.source==='study'?'study: ':'task: ')+entry.title}
        accessibilityState={{checked:done,disabled:toggle.disabled}} disabled={toggle.disabled} onPress={toggle.onPress}
        style={({pressed})=>[styles.toggleTarget,toggle.disabled&&styles.disabled,pressed&&buttons.pressed]}>
        <View style={[styles.check,review.check,done&&styles.checkedDone]}>{done&&<Text style={review.checkMark}>✓</Text>}</View>
      </Pressable>}
      </View>
      {planPrayer&&<Pressable accessibilityRole="button" accessibilityLabel={'Plan time for '+entry.title} onPress={()=>onPlanPrayer!(prayerId!)} style={[review.lightButton,styles.prayerAction]}><Text style={review.actionText}>Plan a prayer break</Text></Pressable>}
    </View>;})}
    <LargeAgendaRows shown={rendered.visible.length} total={rendered.total} long={rendered.long} showMore={rendered.showMore}/>
  </View>;
}
const styles=StyleSheet.create({
  windowFocus:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,padding:10,gap:5},windowFocusTitle:{fontSize:17,fontWeight:'800',color:semantic.plan.ink},windowFocusCopy:{fontSize:13,lineHeight:18,color:semantic.plan.ink},
 weekEntry:{minHeight:64,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,padding:10,flexDirection:'row',alignItems:'center',gap:8},
 weekLabel:{flex:1,minWidth:0,gap:3},weekTitle:{fontSize:15,fontWeight:'800',color:semantic.plan.ink},weekCopy:{fontSize:12,lineHeight:17,color:semantic.plan.ink},weekArrow:{fontSize:25,color:semantic.plan.ink,fontWeight:'700'},

  root:{gap:8},
  intro:{paddingHorizontal:4,gap:3},introHeading:{color:blue.cream,fontSize:18,fontWeight:'800'},introCopy:{color:blue.cream,fontSize:13,lineHeight:18},
  actions:{flexDirection:'row',gap:8},focusClear:{alignSelf:'flex-start',minHeight:48,minWidth:48,justifyContent:'center'},stalePanel:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8,padding:10,gap:7},staleTitle:{color:semantic.pending.ink,fontWeight:'800',fontSize:15,lineHeight:20},staleCopy:{color:semantic.pending.ink,fontSize:13,lineHeight:19},reopenButton:{minHeight:44,justifyContent:'center',alignItems:'center',padding:8},
  managementAction:{flex:1,minWidth:0,minHeight:44,justifyContent:'center',paddingHorizontal:6,paddingVertical:4},managementText:{fontSize:13,textAlign:'center'},
  filterPanel:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:10,padding:8,gap:6},
  filterSummary:{flexDirection:'row',alignItems:'center',gap:8},
  filterSummaryText:{flex:1,minWidth:0,gap:2},filterHeading:{color:blue.cream,fontSize:15,fontWeight:'800'},filterMeta:{color:blue.cream,fontSize:12,lineHeight:17},
  filterToggle:{minHeight:44,paddingHorizontal:8},
  filterChoices:{flexDirection:'row',flexWrap:'wrap',gap:6},
  filterOption:{width:'48%',minWidth:0,minHeight:49,paddingHorizontal:6,paddingVertical:5,gap:2},
  filterOptionText:{fontSize:12,textAlign:'center'},filterOptionCount:{color:blue.cream,fontSize:12,fontWeight:'800'},
  cardOnlyToggle:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,padding:8,borderRadius:7,borderWidth:1,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},cardOnlySelected:{borderColor:semantic.plan.ink,borderWidth:2},cardOnlyLabel:{flex:1,minWidth:0,gap:2},cardOnlyTitle:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},cardOnlyCopy:{fontSize:12,lineHeight:16,color:semantic.plan.ink},cardOnlyArrow:{fontWeight:'800',fontSize:20,color:semantic.plan.ink},cardOnlyBadge:{alignSelf:'flex-start',fontSize:12,lineHeight:17,fontWeight:'800',color:semantic.plan.ink},
  clearFilter:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:4},
  clearFilterText:{color:semantic.secondaryLink,fontWeight:'700',fontSize:13},
  date:{color:blue.gold,fontSize:14,fontWeight:'800',paddingVertical:6},
  entry:{flexDirection:'row',alignItems:'center',minHeight:58,gap:5,padding:8,borderLeftWidth:4},
  taskEntry:{borderLeftColor:blue.violet},entryTitle:{fontSize:16,lineHeight:21},status:{fontSize:12,fontWeight:'800'},
  open:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:7,minHeight:44},
  clock:{width:55,alignSelf:'center'},
  time:{fontSize:14,fontWeight:'800',color:blue.ink,fontVariant:['tabular-nums']},checkInClock:{fontSize:11},
  detail:{flex:1,minWidth:0,gap:2},
  arrow:{color:blue.secondary,fontSize:23},
  toggleTarget:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  check:{width:25,height:25,borderRadius:13,borderWidth:2,alignItems:'center',justifyContent:'center'},
  checkedDone:{backgroundColor:semantic.done.ink,borderColor:semantic.done.ink},
  disabled:{opacity:.5},
  retry:{minHeight:44,alignSelf:'flex-start',justifyContent:'center'},
  careAction:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},careActionText:{color:semantic.care.ink},
  privateAction:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.ink},privateActionText:{color:semantic.muted.ink},
  prayerAction:{minHeight:44,alignSelf:'flex-end',marginTop:5,justifyContent:'center'},
});

const paletteBase_review=review;
const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
