import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Pressable,Text,View,StyleSheet} from 'react-native';
import {projectHorizon,projectHorizonRange,profileDayKey,type ProjectHorizonPeriod,type ProjectBriefRange,type ProjectHorizonRequest,type ProjectHorizonEntry,type ProjectCard} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import ProjectHorizonPanel from './ProjectHorizonPanel';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';

export type CalendarChoice={period:ProjectHorizonPeriod;scope:ProjectBriefRange['scope'];kind:ProjectHorizonRequest['kind']};
type Snapshot={owner:string;day:string;zone:string;cards:ProjectCard[]};
const periods=[['next30','Next 30 days'],['thisMonth','This month'],['nextMonth','Next month']] as const;
const scopes=[['all-dates','All dates'],['study','Study'],['deadlines','Deadlines'],['check-ins','Check-ins'],['both','Study & deadlines'],['targets','Roadmap targets']] as const;
const kinds=[['all','All cards'],['exam','Exams'],['project','Projects']] as const;

/** A private device-card calendar. Re-verify actual bytes after returning from
 * detail, and again before exact-card navigation. Never use a stale projection. */
export default function CardCalendarScreen({projects,today,profileReady,choice,onChoice,onOpen,onClose}:{projects:ReturnType<typeof useProjectCards>;today:string;profileReady:boolean;choice:CalendarChoice;onChoice:(v:CalendarChoice)=>void;onOpen:(id:string,type:ProjectHorizonEntry['type'],stepId?:string)=>void;onClose:()=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons);
 const [verified,setVerified]=useState<Snapshot|null>(null),[checking,setChecking]=useState(false),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0),[filtersOpen,setFiltersOpen]=useState(false);
 const {ownerId, timeZone, cards,ready,saving,verifyCurrent}=projects;
 const state=useRef({ownerId,timeZone,cards,today,profileReady,ready,saving,choice});state.current={ownerId,timeZone,cards,today,profileReady,ready,saving,choice};
 const mounted=useRef(false), serial=useRef(0), navigation=useRef(false);
 useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++serial.current;};},[]);
 const matches=(v:Snapshot)=>{const n=state.current;return mounted.current&&n.ready&&!n.saving&&n.profileReady&&n.ownerId===v.owner&&n.today===v.day&&n.timeZone===v.zone&&n.cards===v.cards&&profileDayKey(new Date(),v.zone)===v.day;};
 useEffect(()=>{
  const id=++serial.current;navigation.current=false;setVerified(null);setFailed(false);
  if(!ready||saving||!profileReady){setChecking(false);return;}
  const snapshot={owner:ownerId,day:today,zone:timeZone,cards};setChecking(true);
  void verifyCurrent(cards).then(ok=>{if(id!==serial.current||!mounted.current)return;setChecking(false);if(ok&&matches(snapshot))setVerified(snapshot);else setFailed(true);});
  return()=>{++serial.current;};
 },[ownerId,timeZone,cards,today,profileReady,ready,saving,verifyCurrent,choice,attempt]);
 const range=projectHorizonRange(today,choice.period),request=range?{kind:choice.kind,range:{...range,period:choice.period,scope:choice.scope}}:null;
 const summary=verified&&matches(verified)&&!failed&&request?projectHorizon(verified.cards,request,today,timeZone):null;
 async function open(id:string,type:ProjectHorizonEntry['type'],stepId?:string){
  if(navigation.current||!verified||!summary||!matches(verified)||!summary.days.some(d=>d.entries.some(e=>e.cardId===id&&e.type===type&&(type!=='target'||e.type==='target'&&e.target.canOpen&&e.target.stepId===stepId))))return;
  const snapshot=verified,chosen=choice,token=++serial.current;navigation.current=true;
  const ok=await verifyCurrent(snapshot.cards);
  if(!mounted.current||serial.current!==token)return;
  navigation.current=false;
  if(!ok||!matches(snapshot)||state.current.choice!==chosen||snapshot.cards.filter(c=>c.id===id&&!c.completed).length!==1){setVerified(null);setFailed(true);return;}
  onOpen(id,type,stepId);
 }
 const field=<T extends string>(label:string,options:readonly (readonly [T,string])[],current:T,change:(value:T)=>void)=><View style={s.field}><Text style={s.label}>{label}</Text><View style={[s.choices,options.length>3&&s.wrappedChoices]}>{options.map(([id,name])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={label+': '+name} accessibilityState={{selected:current===id}} aria-pressed={current===id} onPress={()=>{if(current!==id){++serial.current;setVerified(null);change(id);}}} style={({pressed})=>[s.choice,options.length>3&&s.wrappedChoice,current===id&&s.selected,pressed&&art.pressed]}><Text style={[s.choiceText,current===id&&s.selectedText]}>{name}</Text></Pressable>)}</View></View>;
 return <View testID="card-calendar-screen" style={s.root}>
  <View style={s.controls}>
   {field('Period',periods,choice.period,period=>onChoice({...choice,period}))}
   <Pressable accessibilityRole="button" accessibilityLabel="Calendar filters" accessibilityState={{expanded:filtersOpen}} aria-expanded={filtersOpen} onPress={()=>setFiltersOpen(v=>!v)} style={({pressed})=>[s.filterSummary,pressed&&art.pressed]}><Text style={s.filterLabel}>{scopes.find(([id])=>id===choice.scope)?.[1]} · {kinds.find(([id])=>id===choice.kind)?.[1]}</Text><Text style={s.filterLabel}>{filtersOpen?'Hide filters ↑':'Filters ↓'}</Text></Pressable>
   {filtersOpen&&<>{field('Show',scopes,choice.scope,scope=>onChoice({...choice,scope}))}
   {field('Card type',kinds,choice.kind,kind=>onChoice({...choice,kind}))}</>}
  </View>
  {checking?<Text accessibilityLiveRegion="polite" style={s.notice}>Checking your saved cards…</Text>:!summary||!request?<View style={s.controls}><Text accessibilityLiveRegion="polite" style={s.notice}>{!profileReady?'Your profile calendar is not ready.':!ready?'Saved cards are not ready.':'Your saved cards or profile changed. Reload before reviewing.'}</Text><Pressable accessibilityRole="button" onPress={()=>{if(!ready)projects.retryLoad();setAttempt(n=>n+1);}} style={s.choice}><Text style={s.choiceText}>Check calendar again</Text></Pressable><Pressable accessibilityRole="button" onPress={onClose} style={s.choice}><Text style={s.choiceText}>Close card calendar</Text></Pressable></View>:
   <ProjectHorizonPanel key={JSON.stringify([request,today,timeZone,ownerId])} source="cards" range={request.range} summary={summary} stale={false} onOpen={(id,type,stepId)=>void open(id,type,stepId)} onClose={onClose}/>}
 </View>;
}
const styles=StyleSheet.create({
 root:{gap:12},controls:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:12},
 filterSummary:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6,minHeight:44,borderTopWidth:1,borderTopColor:blue.paperBorder,paddingHorizontal:2},filterLabel:{color:semantic.paperLink,fontSize:12,fontWeight:'800'},field:{gap:5},label:{fontSize:12,fontWeight:'800',color:blue.ink},choices:{flexDirection:'row',gap:5},wrappedChoices:{flexWrap:'wrap'},wrappedChoice:{flexBasis:'29%'},
 choice:{...buttons.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,flex:1,minWidth:0,minHeight:44,paddingHorizontal:5,paddingVertical:7,justifyContent:'center',alignItems:'center'},
 selected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink,borderBottomWidth:3},
 choiceText:{...buttons.label,color:blue.ink,textAlign:'center',fontSize:12},selectedText:{color:semantic.plan.ink,fontWeight:'800'},notice:{fontSize:13,lineHeight:19,color:blue.ink}
});
