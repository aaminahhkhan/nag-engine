import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type ProjectBriefRequest,type ProjectBriefRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import ProjectBriefAgendaStatus,{type ReadBriefAgendaStatus,type OpenBriefAgendaRecord} from './ProjectBriefAgendaStatus';

function deadlineDistance(row:ProjectBriefRow):string{
 const state=row.deadlineState;
 if(!state)return 'Date needs review';
 if(state.kind==='upcoming')return state.days+' '+(state.days===1?'day':'days')+' away';
 if(state.kind==='today')return 'Due today';
 if(state.kind==='past')return Math.abs(state.days)+' '+(state.days===-1?'day':'days')+' ago';
 if(state.kind==='completed')return 'Marked complete';
 if(state.kind==='none')return 'No countdown';
 return 'Date needs review';
}

export default function ProjectBriefPanel({request,rows,stale,onOpen,onClose,onReadRelated,onOpenRelatedRecord}:{request:ProjectBriefRequest;rows:ProjectBriefRow[];stale:boolean;onOpen:(id:string)=>void;onClose:()=>void;onReadRelated?:ReadBriefAgendaStatus;onOpenRelatedRecord?:OpenBriefAgendaRecord}){
 const [limit,setLimit]=useState(6),[expanded,setExpanded]=useState<string|null>(null),[relatedSelected,setRelatedSelected]=useState<string|null>(null);
 const s=usePaletteStyles(paletteBase_styles),art=usePaletteStyles(paletteBase_buttons);
 const action=(label:string,run:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={({pressed})=>[s.button,pressed&&art.pressed]}><Text style={art.label}>{label}</Text></Pressable>;
 const date=request.date;
 const relatedKey=(row:ProjectBriefRow)=>JSON.stringify([row.title.trim().toLowerCase(),row.kind,row.complete,row.dueLabel,row.nextStep,row.taskLinkCount]);
 const relatedAmbiguous=(row:ProjectBriefRow)=>rows.filter(candidate=>relatedKey(candidate)===relatedKey(row)).length>1;
 const deadlineReview=request.deadlineReview;
 const reviewHeading=deadlineReview==='past'?'Past saved deadlines':deadlineReview==='today'?'Deadlines today':deadlineReview==='soon'?'Deadlines within 7 days':deadlineReview==='undated'?'Cards without a valid date':'Dates to review';
 const heading=request.deadlineOnly?'Saved deadline':request.relatedTasks?'Related Agenda tasks':request.important?(request.kind==='exam'?'Important exams':request.kind==='project'?'Important projects':'Important cards'):deadlineReview?reviewHeading:date?'Saved '+(date.scope==='both'?'study and deadlines':date.scope==='deadlines'?'deadlines':'study')+' · '+formatProjectDate(date.day):request.title?'Saved card matches':request.completed?'Completed cards':request.kind==='exam'?'Your exams':request.kind==='project'?'Your projects':'Your saved deadlines and cards';
 return <View testID="chat-project-brief" style={s.panel}>
  {request.deadlineOnly?<View style={s.dateHero}><Text style={s.dateKicker}>X · YOUR SAVED DATE</Text><Text accessibilityRole="header" style={s.dateHeading}>{heading}</Text><Text style={s.dateCopy}>Calendar days in your profile timezone. A saved date is not proof that work is unfinished.</Text></View>:request.important?<View style={s.reviewHero}><Text style={s.reviewKicker}>X · YOUR PRIORITIES</Text><Text accessibilityRole="header" style={s.reviewHeading}>{heading}</Text><Text style={s.reviewCopy}>Only active cards you marked important. Earlier deadlines stay first; nothing is moved.</Text></View>:deadlineReview?<View style={s.reviewHero}><Text style={s.reviewKicker}>X · DATE REVIEW</Text><Text accessibilityRole="header" style={s.reviewHeading}>{heading}</Text><Text style={s.reviewCopy}>{request.kind==='exam'?'Your active exams.':request.kind==='project'?'Your active projects.':'Your active saved cards.'} A past date doesn’t mean you didn’t finish. Cards can stay undated.</Text></View>:date?<View style={s.dateHero}><Text style={s.dateKicker}>X · CARD CALENDAR</Text><Text accessibilityRole="header" style={s.dateHeading}>{heading}</Text><Text style={s.dateCopy}>Only your saved card dates. This is not your full schedule. Nothing is added, moved or marked.</Text></View>:<><Text accessibilityRole="header" style={s.heading}>{heading}</Text><Text style={s.copy}>{request.relatedTasks?'Saved references and current Agenda status when verified. Nothing is changed.':'Only your saved cards. Nothing is added, moved or marked.'}</Text></>}
  {stale?<Text accessibilityLiveRegion="polite" style={s.copy}>Your saved cards or profile changed. Ask again when they are ready.</Text>:<>
   <Text style={s.copy}>{rows.length} {rows.length===1?'card':'cards'}{request.title&&rows.length>1?(request.deadlineOnly?' · Matching names; choose the right card.':' · Same name; choose the right card.'):''}</Text>
   {!rows.length&&<Text style={s.copy}>{date?(date.scope==='study'?'No saved study sessions on this date.':date.scope==='deadlines'?'No saved deadlines on this date.':'No matching saved study sessions or deadlines on this date.'):request.title?'No card matches that exact saved name.':request.important?'No active cards marked important.':'No cards match this view yet.'}</Text>}
   {rows.slice(0,limit).map((row,index)=><View key={row.id} style={s.card}>
    <Text style={s.name}>{row.title}</Text>
    <Text style={s.meta}>{row.kind==='exam'?'Exam':'Project'} · {row.complete?'Marked complete':'Open'}</Text>
    {request.deadlineOnly?<View style={[s.namedDeadline,row.deadlineState?.kind==='today'||row.deadlineState?.kind==='past'?s.namedDeadlinePast:row.complete?s.namedDeadlineComplete:row.deadlineState?.kind!=='upcoming'?s.namedDeadlineUnknown:null]}>
      <Text style={[s.namedDeadlineValue,row.deadlineState?.kind==='today'||row.deadlineState?.kind==='past'?s.namedDeadlinePastInk:row.complete?s.namedDeadlineCompleteInk:row.deadlineState?.kind!=='upcoming'?s.namedDeadlineUnknownInk:null]}>{deadlineDistance(row)}</Text>
      <Text style={s.copy}>{row.dueLabel}</Text>
      {rows.length>1&&!!row.nextStep&&<Text style={s.copy}>Next step: {row.nextStep}</Text>}
    </View>:request.relatedTasks?<View style={s.related}><Text style={s.relatedTitle}>{row.taskLinkCount??0} related Agenda {(row.taskLinkCount??0)===1?'task':'tasks'}</Text>
      {rows.length>1&&<><Text style={s.relatedCopy}>{row.dueLabel}</Text>{!!row.nextStep&&<Text style={s.relatedCopy}>Next: {row.nextStep}</Text>}</>}
      {rows.length>8||relatedAmbiguous(row)?<Text style={s.relatedCopy}>Choose the exact distinguishable card in Cards before checking status.</Text>:onReadRelated&&(rows.length===1||relatedSelected===row.id)?<ProjectBriefAgendaStatus key={row.id} cardId={row.id} read={onReadRelated} onOpenRecord={onOpenRelatedRecord}/>:onReadRelated?action('Check linked tasks for '+row.title+' · card '+(index+1),()=>setRelatedSelected(row.id)):<Text style={s.relatedCopy}>Current status is unavailable here.</Text>}
    </View>:date&&row.dateItems?<View style={s.dateItems}>
      {row.dateItems.deadline&&<View style={s.deadlineRow}><Text style={s.deadlineLabel}>{row.kind==='exam'?'Exam deadline':'Project deadline'}</Text><Text style={s.deadlineCopy}>{formatProjectDate(date.day)}</Text></View>}
      {row.dateItems.study.slice(0,expanded===row.id?row.dateItems.study.length:8).map(session=>{
        const tone=session.complete?semantic.care:session.linkedToAgenda?semantic.plan:semantic.muted;
        return <View key={session.id} style={[s.studyRow,{backgroundColor:tone.surface,borderColor:tone.border}]}>
          <Text style={[s.studyLabel,{color:tone.ink}]}>{session.topic}</Text>
          <Text style={[s.studyCopy,{color:tone.ink}]}>{session.minutes} min · {session.clockNeedsReview?'Clock needs review · no alarm':session.clock?'at '+session.clock:'No clock saved'} · {session.complete?'Marked complete':session.linkedToAgenda?'Scheduled':'Unchecked'}</Text>
          <Text style={[s.studySource,{color:tone.ink}]}>{session.linkedToAgenda?'Linked to Agenda':'In Cards only · not linked to Agenda'}</Text>
        </View>;
      })}
      {row.dateItems.study.length>8&&action(expanded===row.id?'Show fewer sessions for '+row.title:'Show more sessions for '+row.title,()=>setExpanded(v=>v===row.id?null:row.id))}
    </View>:<>
    <Text style={deadlineReview?s.reviewDate:s.copy}>{row.dueLabel}</Text>
    {!row.complete&&<Text style={s.copy}>{row.nextStep?'Next step: '+row.nextStep:'No next step saved'}</Text>}
    {!!row.study&&<Text style={s.copy}>{row.study}</Text>}
    {!!row.learning&&<Text style={s.copy}>{row.learning}</Text>}
    {!!row.taskLinkCount&&<Text style={s.copy}>{row.taskLinkCount} related Agenda {row.taskLinkCount===1?'task':'tasks'} · Check status in Cards.</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={'Saved history for '+row.title+', card '+(index+1)} accessibilityState={{expanded:expanded===row.id}} style={s.history} onPress={()=>setExpanded(v=>v===row.id?null:row.id)}>
     <Text style={s.meta}>{row.progressCount} saved progress {row.progressCount===1?'entry':'entries'} {expanded===row.id?'−':'+'}</Text>
    </Pressable>
    {expanded===row.id&&<Text style={s.copy}>{row.recentProgress?'Most recent: '+row.recentProgress.date+(row.recentProgress.recordedOn?' (entered '+row.recentProgress.recordedOn+')':'')+' · '+row.recentProgress.note:'No dated progress recorded yet.'}</Text>}
    </>}
    {request.deadlineOnly?<Pressable accessibilityRole="button" accessibilityLabel={'Open '+row.title+' · card '+(index+1)} onPress={()=>onOpen(row.id)} style={({pressed})=>[s.deadlineOpen,pressed&&art.pressed]}><Text style={art.label}>Open card</Text></Pressable>:action('Open '+row.title+' · card '+(index+1),()=>onOpen(row.id))}
   </View>)}
   {rows.length>limit&&action('Show more cards',()=>setLimit(v=>v+6))}
  </>}
  {action('Close card overview',onClose)}
 </View>;
}
const styles=StyleSheet.create({
 namedDeadline:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,gap:4},
 namedDeadlinePast:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},namedDeadlineComplete:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},namedDeadlineUnknown:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},
 namedDeadlineValue:{color:semantic.plan.ink,fontSize:23,lineHeight:29,fontWeight:'800'},namedDeadlinePastInk:{color:semantic.pending.ink},namedDeadlineCompleteInk:{color:semantic.care.ink},namedDeadlineUnknownInk:{color:semantic.muted.ink},
 deadlineOpen:{...buttons.primary,minHeight:46,padding:8,justifyContent:'center',alignItems:'center'},
 related:{padding:9,gap:4,borderRadius:7,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border},relatedTitle:{color:semantic.care.ink,fontWeight:'800',fontSize:14},relatedCopy:{color:semantic.care.ink,fontSize:12,lineHeight:18},
 reviewHero:{padding:10,gap:4,borderRadius:8,borderWidth:1,borderColor:semantic.pending.border,backgroundColor:semantic.pending.surface},reviewKicker:{color:semantic.pending.ink,fontSize:11,fontWeight:'800',letterSpacing:1},reviewHeading:{color:semantic.pending.ink,fontSize:17,fontWeight:'800'},reviewCopy:{color:semantic.pending.ink,fontSize:13,lineHeight:19},reviewDate:{color:semantic.pending.ink,fontSize:13,lineHeight:19,fontWeight:'700'},
 dateHero:{padding:10,gap:4,borderRadius:8,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
 dateKicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:1},dateHeading:{color:semantic.plan.ink,fontSize:17,fontWeight:'800'},dateCopy:{color:semantic.plan.ink,fontSize:13,lineHeight:19},
 dateItems:{gap:6},deadlineRow:{padding:8,gap:3,borderRadius:6,borderWidth:1,borderColor:semantic.pending.border,backgroundColor:semantic.pending.surface},
 deadlineLabel:{color:semantic.pending.ink,fontSize:14,fontWeight:'800'},deadlineCopy:{color:semantic.pending.ink,fontSize:13,lineHeight:18},
 studySource:{fontSize:12,lineHeight:18,fontWeight:'800'},studyRow:{padding:8,gap:3,borderRadius:6,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
 studyDone:{borderColor:semantic.care.border,backgroundColor:semantic.care.surface},studyLabel:{color:semantic.plan.ink,fontSize:14,fontWeight:'800'},studyCopy:{color:semantic.plan.ink,fontSize:13,lineHeight:18},doneLabel:{color:semantic.care.ink,fontSize:13,lineHeight:18,fontWeight:'700'},
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink},name:{fontSize:15,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},meta:{fontSize:12,fontWeight:'700',color:blue.violet,lineHeight:18},
 card:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:5},
 history:{minHeight:44,justifyContent:'center',paddingVertical:4},
 button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignSelf:'flex-start'}
});
const paletteBase_styles=styles,paletteBase_buttons=buttons;
