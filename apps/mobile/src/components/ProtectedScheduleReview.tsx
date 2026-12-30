import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,protectedLabels,type ProtectedScheduleRead,type ProtectedScheduleReadRow} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import QuestArtBadge from './QuestArtBadge';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

const sections=[{id:'all',label:'All dates'},{id:'ahead',label:'Now & next'},{id:'exceptions',label:'Changes'}] as const;
type Filter=typeof sections[number]['id'];
const PAGE=5;
const exception=(r:ProtectedScheduleReadRow)=>r.moved||r.state==='cancelled'||r.state==='unresolved'||r.earlyEnd;
const ahead=(r:ProtectedScheduleReadRow)=>r.state==='active'||r.state==='upcoming';
const labels={active:'Scheduled now',upcoming:'Planned',ended:'Window ended',cancelled:'Cancelled',unresolved:'Clock needs review'};
const clock=(at:string,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(at));
export default function ProtectedScheduleReview({result,asOf,stale,onVerify,onOpenDate,onClose}:{result:ProtectedScheduleRead;asOf:number;stale:boolean;onVerify:()=>Promise<boolean>;onOpenDate:(date:string)=>boolean;onClose:()=>void}){
 const s=usePaletteStyles(styles),b=usePaletteStyles(art);
 const [filter,setFilter]=useState<Filter>('all'),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState(false);
 const live=useRef({stale,onVerify,onOpenDate,onClose});live.current={stale,onVerify,onOpenDate,onClose};
 const mounted=useRef(true),locked=useRef(false),closed=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const close=()=>{if(!closed.current){closed.current=true;live.current.onClose();}};
 useEffect(()=>{
  mounted.current=true;closed.current=false;
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hide=()=>{if(document.visibilityState==='hidden')close();};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close();}};
  if(Platform.OS==='web'&&typeof document!=='undefined'){document.addEventListener('visibilitychange',hide);document.addEventListener('keydown',key,true);}
  return()=>{mounted.current=false;back?.remove();sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined'){document.removeEventListener('visibilitychange',hide);document.removeEventListener('keydown',key,true);}};
 },[]);
 const verify=async(action:()=>void)=>{
  if(locked.current||closed.current||live.current.stale||invalid)return;
  locked.current=true;setBusy(true);
  try{if(!await live.current.onVerify()||live.current.stale){if(mounted.current&&!closed.current)setInvalid(true);return;}
   if(mounted.current&&!closed.current){action();scroll.current?.scrollTo({y:0,animated:false});}
  }catch{if(mounted.current&&!closed.current)setInvalid(true);}
  finally{locked.current=false;if(mounted.current&&!closed.current)setBusy(false);}
 };
 const button=(label:string,run:()=>void,disabled=false,primary=false,accessible=label)=><Pressable accessibilityRole="button" accessibilityLabel={accessible} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[primary?s.primary:s.button,disabled&&s.disabled,pressed&&b.pressed]}><Text style={primary?b.label:s.buttonText}>{label}</Text></Pressable>;
 const rows=result.rows.filter(r=>filter==='all'||(filter==='ahead'?ahead(r):exception(r))),next=result.rows.filter(ahead).sort((a,c)=>a.startsAt!.localeCompare(c.startsAt!))[0];
 const pageCount=Math.max(1,Math.ceil(rows.length/PAGE));
 const open=(date:string)=>void verify(()=>{if(live.current.onOpenDate(date))closed.current=true;else setInvalid(true);});
 const times=(r:ProtectedScheduleReadRow)=>r.startsAt&&r.endsAt?clock(r.startsAt,result.zone)+'–'+clock(r.endsAt,result.zone)+(r.endsLater?' · next day':''):r.clock+' · saved clock only';
 const metric=(n:number,label:string,color:typeof semantic.care|typeof semantic.pending)=><View style={[s.metric,{backgroundColor:color.surface,borderColor:color.border}]}><Text style={[s.num,{color:color.ink}]}>{n}</Text><Text style={[s.meta,{color:color.ink}]}>{label}</Text></View>;
 return <View style={s.root} testID="protected-schedule-review">
  <BlueHourHeader title="Commitments" back={{label:'Close saved commitments',visibleLabel:'← Chat',onPress:close}}/>
  <ScrollView ref={scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
   {stale||invalid?<View style={s.warning}><Text accessibilityRole="alert" style={s.warningTitle}>Saved schedule changed</Text><Text style={s.copy}>Close and reload Protected time before asking again. Nothing was changed.</Text></View>:<>
    <View style={s.hero}><QuestArtBadge id="plan" tone={semantic.care}/><View style={s.grow}><Text style={s.kicker}>X · DEVICE CALENDAR</Text><Text accessibilityRole="header" style={s.title}>{result.rows[0]?.title??result.title}</Text><Text style={s.meta}>{formatProjectDate(result.today)}–{formatProjectDate(result.through)}</Text>{result.matched>1&&<Text style={s.meta}>{result.matched} matching saved series</Text>}</View></View>
    <View style={s.paper}>
     <Text style={s.kicker}>{next?'NEXT VERIFIED WINDOW':'NEXT 14 PROFILE DATES'}</Text>
     {next?<><Text accessibilityRole="header" style={s.heading}>{formatProjectDate(next.date)} · {times(next)}</Text><Text style={s.copy}>{labels[next.state]}{next.moved?' · one-date time change':''}{result.matched>1?' · Series '+next.series:''}. As of {clock(new Date(asOf).toISOString(),result.zone)} ({result.zone}).</Text>{button('Open date in Agenda',()=>open(next.date),busy,true,'Open next saved commitment date')}</>:<Text style={s.copy}>{result.matched?'No verified current or upcoming starts in these dates. Check any clock warnings below.':'No saved protected window with that exact name. Try its saved title from Agenda.'}</Text>}
     <View style={s.metrics}>{metric(result.rows.filter(ahead).length,'Now & next',semantic.care)}{metric(result.rows.filter(exception).length,'Changes',semantic.pending)}</View>
     <FocusedSectionTabs sections={sections} selected={filter} label="Filter commitment dates" paper disabled={busy} onSelect={next=>{if(next!==filter)void verify(()=>{setFilter(next);setPage(0);});}}/>
     <Text accessibilityLiveRegion="polite" style={s.meta}>{rows.length?'Showing '+(page*PAGE+1)+'–'+Math.min(rows.length,(page+1)*PAGE)+' of '+rows.length+' dates':'No dates in this view'}</Text>
     {pageCount>1&&<View style={s.pager}>{button('Previous',()=>void verify(()=>setPage(n=>n-1)),busy||page===0,false,'Previous commitment dates')}<Text style={s.meta}>Page {page+1} of {pageCount}</Text>{button('Next',()=>void verify(()=>setPage(n=>n+1)),busy||page+1>=pageCount,false,'Next commitment dates')}</View>}
    </View>
    {rows.slice(page*PAGE,(page+1)*PAGE).map(r=>{
     const warn=exception(r),color=warn?semantic.pending:r.state==='ended'?semantic.muted:semantic.care;
     return <View key={r.sourceId+':'+r.sourceDate} testID={'protected-date-row-'+r.sourceId+'-'+r.sourceDate} style={s.paper}>
      <View style={s.rowHead}><Text accessibilityRole="header" style={s.heading}>{formatProjectDate(r.date)}</Text><View style={[s.tag,{backgroundColor:color.surface}]}><Text style={[s.tagText,{color:color.ink}]}>{labels[r.state]}</Text></View></View>
      <Text style={s.source}>{r.title} · {protectedLabels[r.kind]}{result.matched>1?' · Series '+r.series:''}</Text>
      <Text style={s.copy}>{times(r)}{r.moved?' · moved for this date':''}{r.earlyEnd?' · saved early end':''}{r.continues?' · continues from '+formatProjectDate(r.sourceDate):''}</Text>
      {r.sourceZone!==result.zone&&<Text style={s.meta}>Original {formatProjectDate(r.sourceDate)} · {r.clock} · {r.sourceZone}</Text>}
      {r.state==='unresolved'?<Text style={s.meta}>The clock is not verified; no live occurrence or Agenda date assumed.</Text>:button('Review this date',()=>open(r.date),busy,false,'Review commitment date '+formatProjectDate(r.date)+' · series '+r.series)}
     </View>;
    })}
    <Text style={s.footer}>This is your saved plan, not attendance or a claim that any other time is free. Cancelled dates and unverified clocks near the date range stay visible. Nothing is scheduled, marked or rewarded here.</Text>
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},body:{padding:12,gap:9,paddingBottom:18},hero:{padding:11,flexDirection:'row',gap:9,alignItems:'center',backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10},grow:{flex:1,minWidth:0,gap:3},kicker:{color:semantic.care.ink,fontSize:10,fontWeight:'800',letterSpacing:.5},title:{color:semantic.care.ink,fontSize:22,lineHeight:26,fontWeight:'800'},meta:{color:blue.secondary,fontSize:12,lineHeight:17},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:7},heading:{color:blue.ink,fontSize:17,lineHeight:21,fontWeight:'800'},source:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},copy:{color:blue.ink,fontSize:13,lineHeight:19},metrics:{flexDirection:'row',gap:6},metric:{flex:1,alignItems:'center',borderWidth:1,borderRadius:7,padding:5},num:{fontSize:22,fontWeight:'800'},rowHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5,flexWrap:'wrap'},tag:{padding:5,borderRadius:6},tagText:{fontSize:12,fontWeight:'800'},warning:{padding:12,gap:6,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9},warningTitle:{fontSize:17,fontWeight:'800',color:semantic.pending.ink},button:{...art.tile,minHeight:48,minWidth:48,justifyContent:'center',paddingHorizontal:7},buttonText:{...art.label,fontSize:12,textAlign:'center'},primary:{...art.primary,minHeight:48,justifyContent:'center',alignItems:'center',padding:7},disabled:{opacity:.55},pager:{flexDirection:'row',gap:6,alignItems:'center',justifyContent:'space-between'},footer:{color:blue.cream,fontSize:12,lineHeight:18}
});
