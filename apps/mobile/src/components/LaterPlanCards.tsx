import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {projectBrief,formatProjectDate,profileDayKey,savedProjectCheckIns,savedRoadmapDates,type ProjectCard} from '@foundation/core';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';

export type LaterPlanCardSource={
 owner:string; cards:ProjectCard[]; ready:boolean;
 verify:(cards:ProjectCard[])=>Promise<boolean>; retry:()=>void;
};
/** Exact device-local card dates only. Separate verification from the server
 * one-off tasks so an unavailable source is never presented as an empty day. */
export default function LaterPlanCards({source,owner,day,today,zone,revision,ready,onOpen}:{
 source?:LaterPlanCardSource;owner:string;day:string;today:string;zone:string;revision:number;ready:boolean;onOpen?:(id:string,overview?:boolean,stepId?:string)=>void;
}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [checked,setChecked]=useState<{cards:ProjectCard[];key:string}|null>(null);
 const [failed,setFailed]=useState(false),[limit,setLimit]=useState(6),[opening,setOpening]=useState(false);
 const key=JSON.stringify([owner,day,today,zone,revision]);
 const available=!!source&&source.owner===owner&&source.ready&&ready;
 const current=useRef({key,source,available});current.current={key,source,available};
 const generation=useRef(0);
 useEffect(()=>{
  const g=++generation.current;
  setChecked(null);setFailed(false);setLimit(6);setOpening(false);
  if(available&&source){
   const cards=source.cards;
   void source.verify(cards).then(ok=>{
    if(g!==generation.current||current.current.key!==key||current.current.source?.cards!==cards)return;
    if(ok&&current.current.available&&profileDayKey(new Date(Date.now()),zone)===today)setChecked({cards,key});
    else setFailed(true);
   }).catch(()=>{if(g===generation.current)setFailed(true);});
  }
  return()=>{++generation.current;};
 },[available,source?.cards,source?.verify,key,zone,today]);
 const verified=available&&checked?.key===key&&checked.cards===source?.cards;
 const rows=verified?projectBrief(checked.cards,{kind:'all',date:{day,scope:'both'}},today,zone):[];
 const study=rows.flatMap(row=>(row.dateItems?.study??[]).map(session=>({row,session})))
  .sort((a,b)=>(a.session.clock??'99:99').localeCompare(b.session.clock??'99:99')||a.row.id.localeCompare(b.row.id)||a.session.id.localeCompare(b.session.id));
 const deadlines=rows.filter(row=>row.dateItems?.deadline);
 const checkIns=verified?savedProjectCheckIns(checked.cards,day):[];
 const targetRows=verified?savedRoadmapDates(checked.cards,today,day):null,targets=targetRows??[];
 const open=async(id:string,overview=false,stepId?:string)=>{
  if(!source||!verified||opening||!(stepId?targets.some(row=>row.cardId===id&&row.stepId===stepId&&row.canOpen):overview?checkIns.some(row=>row.id===id):rows.some(row=>row.id===id)))return;
  const g=generation.current,cards=source.cards;setOpening(true);
  try{
   const ok=await source.verify(cards);
   if(g!==generation.current||current.current.key!==key||current.current.source?.cards!==cards)return;
   if(ok&&current.current.available&&profileDayKey(new Date(Date.now()),zone)===today)onOpen?.(id,overview,stepId);
   else{setChecked(null);setFailed(true);}
  }catch{if(g===generation.current){setChecked(null);setFailed(true);}}
  finally{if(g===generation.current)setOpening(false);}
 };
 const link=(id:string,title:string,overview=false)=><Pressable accessibilityRole="button" accessibilityLabel={(overview?'Open check-in ':'Open card ')+title} accessibilityState={{disabled:opening}} disabled={opening} onPress={()=>void open(id,overview)} style={[s.link,opening&&s.disabled]}><Text style={s.linkText}>{overview?"Open check-in →":"Open card →"}</Text></Pressable>;
 return <View testID="later-plan-cards" style={s.panel}>
  <Text accessibilityRole="header" style={s.heading}>{checkIns.length||targets.length?'Saved card dates':'Study & deadlines'}</Text>
  <Text style={s.copy}>Saved active cards on this device only. Card-only study is read-only here; it is not linked to Agenda.</Text>
  {!verified?<><Text accessibilityLiveRegion="polite" style={s.copy}>{!available||failed?'Saved cards could not be verified. This section is not an empty result.':'Checking saved card dates…'}</Text>
   {(!available||failed)&&source&&source.owner===owner&&<Pressable accessibilityRole="button" onPress={source.retry} style={[s.reload,buttons.primary]}><Text style={buttons.label}>Reload saved cards</Text></Pressable>}</>:<>
   <View style={[s.summary,targets.length&&checkIns.length?s.summaryGrid:null]}><View style={[s.studyCount,targets.length&&checkIns.length?s.gridCell:null]}><Text style={s.studyNumber}>{study.length}</Text><Text style={s.studyText}>Study sessions</Text></View>
    <View style={[s.deadlineCount,targets.length&&checkIns.length?s.gridCell:null]}><Text style={s.deadlineNumber}>{deadlines.length}</Text><Text style={s.deadlineText}>Deadlines</Text></View>
    {!!checkIns.length&&<View style={[s.checkIn,s.checkInCount,targets.length?s.gridCell:null]}><Text style={s.checkInNumber}>{checkIns.length}</Text><Text style={s.checkInText}>Check-ins</Text></View>}{!!targets.length&&<View style={[s.targetCount,checkIns.length?s.gridCell:null]}><Text style={s.studyNumber}>{targets.length}</Text><Text style={s.studyText}>Roadmap targets</Text></View>}</View>
   {!study.length&&!deadlines.length&&!checkIns.length&&!targets.length&&targetRows!==null&&<Text style={s.copy}>No saved active-card study or deadlines on this date.</Text>}
   {!!checkIns.length&&<Text style={s.copy}>Chosen follow-ups, not deadlines or reserved work.</Text>}
   {checkIns.slice(0,limit).map(card=>{
    const same=checkIns.filter(c=>c.title.trim().toLocaleLowerCase()===card.title.trim().toLocaleLowerCase()&&c.kind===card.kind);
    const title=card.title+(same.length>1?' · card '+(same.findIndex(c=>c.id===card.id)+1):'');
    return <View style={s.checkIn} key={'check-in-'+card.id}><Text style={s.checkInText}>X CHECK-IN · {card.kind==='exam'?'EXAM':'PROJECT'}</Text><Text style={s.checkInNumber}>{title}</Text>{!!card.nextStep&&<Text style={s.checkInText}>Next: {card.nextStep}</Text>}{onOpen&&link(card.id,title+' ('+card.kind+')',true)}</View>;
   })}
   {deadlines.slice(0,limit).map(row=><View style={s.deadline} key={row.id}><Text style={s.deadlineText}>{row.kind==='exam'?'EXAM DEADLINE':'PROJECT DEADLINE'}</Text><Text style={s.deadlineNumber}>{row.title}</Text>{onOpen&&link(row.id,row.title)}</View>)}
   {verified&&!targetRows&&<Text style={s.copy}>Roadmap targets could not be verified; this is not an empty result.</Text>}
   {targets.slice(0,limit).map(target=>{
    const duplicates=targets.filter(row=>row.cardTitle===target.cardTitle&&row.stepTitle===target.stepTitle);
    const label=target.stepTitle+' · '+target.cardTitle+(duplicates.length>1?' · '+(target.cardDueDate?'Project deadline '+formatProjectDate(target.cardDueDate):'No project deadline')+' · '+target.stepKind+' · '+(target.minutes===null?'No estimate':target.minutes+' min')+' · '+(target.waiting?'Waiting':'Ready')+(target.label.includes('After project deadline')?' · After project deadline':'')+(target.label.includes('Prerequisite has a later target')?' · Prerequisite has a later target':''):'');
    const tone=target.waiting?semantic.pending:semantic.care;
    return <View testID={'later-roadmap-target-'+target.stepId} key={JSON.stringify([target.cardId,target.stepId])} style={[s.study,{backgroundColor:tone.surface,borderColor:tone.border}]}>
      <Text style={[s.studyText,{color:tone.ink}]}>ROADMAP TARGET · {target.stepKind}</Text><Text style={[s.studyNumber,{color:tone.ink}]}>{target.stepTitle}</Text>
      <Text style={[s.studyText,{color:tone.ink}]}>{target.cardTitle}{target.cardDueDate?' · Project deadline '+formatProjectDate(target.cardDueDate):''}</Text>
      <Text style={[s.studySource,{color:tone.ink}]}>{target.waiting?'Waiting for prerequisites':'Ready'}</Text><Text style={[s.studyText,{color:tone.ink}]}>{target.label}{target.minutes===null?' · No estimate':' · Estimate '+target.minutes+' min'} · No time reserved</Text>
      {target.canOpen&&onOpen?<Pressable accessibilityRole="button" accessibilityLabel={'Open roadmap target: '+label} accessibilityState={{disabled:opening}} disabled={opening} onPress={()=>void open(target.cardId,false,target.stepId)} style={[s.link,opening&&s.disabled]}><Text style={s.linkText}>Open exact step →</Text></Pressable>:<Text style={[s.studyText,{color:tone.ink}]}>Choose the project in Cards to review this target.</Text>}
    </View>;
   })}
   {study.slice(0,limit).map(({row,session})=>{
    const tone=session.complete?semantic.done:session.linkedToAgenda?semantic.plan:semantic.muted;
    return <View style={[s.study,{backgroundColor:tone.surface,borderColor:tone.border}]} key={row.id+'/'+session.id}>
     <Text style={[s.studyText,{color:tone.ink}]}>{row.title} · {session.complete?'Checked':'Study'}</Text>
     <Text style={[s.studyNumber,{color:tone.ink}]}>{session.topic}</Text>
     <Text style={[s.studyText,{color:tone.ink}]}>{session.minutes} min · {session.clockNeedsReview?'Clock needs review · no alarm':session.clock?'at '+session.clock:'No clock saved'}</Text>
     <Text style={[s.studySource,{color:tone.ink}]}>{session.linkedToAgenda?'Linked to Agenda':'In Cards only · not linked to Agenda'}</Text>
     {onOpen&&link(row.id,row.title)}
    </View>;
   })}
   {(study.length>limit||deadlines.length>limit||checkIns.length>limit||targets.length>limit)&&<Pressable accessibilityRole="button" style={[s.reload,buttons.tile]} onPress={()=>setLimit(v=>v+6)}><Text style={buttons.label}>Show more saved card dates</Text></Pressable>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{padding:14,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:8},
 heading:{fontSize:17,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},
 summary:{flexDirection:'row',gap:8},summaryGrid:{flexWrap:'wrap'},gridCell:{flexBasis:'46%',flexGrow:1},targetCount:{flex:1,minWidth:0,padding:10,borderRadius:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},studyCount:{flex:1,padding:10,borderRadius:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 deadlineCount:{flex:1,padding:10,borderRadius:8,backgroundColor:semantic.pending.surface,borderWidth:1,borderColor:semantic.pending.border},
 checkInCount:{flex:1,minWidth:0},checkIn:{minWidth:0,padding:10,gap:4,borderRadius:8,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border},checkInNumber:{fontSize:16,fontWeight:'800',color:semantic.care.ink},checkInText:{fontSize:12,lineHeight:18,color:semantic.care.ink},
 studyNumber:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},studyText:{fontSize:12,lineHeight:18,color:semantic.plan.ink},
 deadlineNumber:{fontSize:16,fontWeight:'800',color:semantic.pending.ink},deadlineText:{fontSize:12,lineHeight:18,color:semantic.pending.ink},
 studySource:{fontSize:12,lineHeight:18,fontWeight:'800'},study:{padding:10,gap:4,borderRadius:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 deadline:{padding:10,gap:4,borderRadius:8,backgroundColor:semantic.pending.surface,borderWidth:1,borderColor:semantic.pending.border},
 done:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},doneText:{fontSize:12,lineHeight:18,color:semantic.done.ink},doneTitle:{fontSize:16,fontWeight:'800',color:semantic.done.ink},
 link:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},linkText:{fontSize:13,fontWeight:'800',color:semantic.paperLink},
 reload:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},
});
