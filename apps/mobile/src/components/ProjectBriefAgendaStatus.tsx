import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type ProjectTaskRead} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type ReadBriefAgendaStatus=(cardId:string,signal:AbortSignal,current:()=>boolean)=>Promise<ProjectTaskRead[]>;
type State={kind:'loading'}|{kind:'error'}|{kind:'ready';rows:ProjectTaskRead[]};
const status=(row:ProjectTaskRead)=>row.current?.status==='done'?'Checked off':row.current?.status==='skipped'?'Skipped':'Pending';

export default function ProjectBriefAgendaStatus({cardId,read}:{cardId:string;read:ReadBriefAgendaStatus}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons),[state,setState]=useState<State>({kind:'loading'}),[limit,setLimit]=useState(6);
 const latest=useRef(read);latest.current=read;
 const alive=useRef(false),operation=useRef<AbortController|null>(null);
 const run=async()=>{
  operation.current?.abort();const controller=new AbortController();operation.current=controller;
  const current=()=>alive.current&&operation.current===controller&&!controller.signal.aborted;
  setState({kind:'loading'});setLimit(6);
  const timeout=setTimeout(()=>{if(current()){setState({kind:'error'});controller.abort();}},12000);
  try{const rows=await latest.current(cardId,controller.signal,current);if(current())setState({kind:'ready',rows});}
  catch{if(current())setState({kind:'error'});}
  finally{clearTimeout(timeout);}
 };
 useEffect(()=>{alive.current=true;void run();return()=>{alive.current=false;operation.current?.abort();};},[cardId]);
 const action=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} style={[art.tile,s.action]}><Text style={art.label}>{label}</Text></Pressable>;
 return <View style={s.body} testID="chat-linked-agenda-status">
  {state.kind==='loading'?<Text accessibilityLiveRegion="polite" style={s.copy}>Checking the exact saved Agenda references…</Text>:state.kind==='error'?<>
   <Text accessibilityRole="alert" style={s.copy}>Couldn’t check current status. Your saved references are unchanged.</Text>{action('Retry linked task status',()=>void run())}
  </>:<>
   <Text style={s.copy}>{state.rows.length?'Checked when requested. Refresh after making changes in Agenda.':'No linked Agenda tasks are saved on this card.'}</Text>
   {state.rows.slice(0,limit).map(row=>{
    const current=row.current,tone=!current?semantic.muted:current.status==='done'?semantic.done:current.status==='skipped'?semantic.pending:semantic.plan;
    return <View key={row.link.occurrenceId} style={[s.row,{backgroundColor:tone.surface,borderColor:tone.border}]}>
      <Text style={[s.title,{color:tone.ink}]}>{current?.title??row.link.titleAtLink}</Text>
      <Text style={[s.copy,{color:tone.ink}]}>{current?formatProjectDate(current.day)+' · '+status(row)+(current.archived?' · Archived':''):formatProjectDate(row.link.dayAtLink)+' · Current status unavailable'}</Text>
      {current&&(current.title!==row.link.titleAtLink||current.day!==row.link.dayAtLink)&&<Text style={[s.copy,{color:tone.ink}]}>Originally linked: {row.link.titleAtLink} · {formatProjectDate(row.link.dayAtLink)}</Text>}
    </View>;
   })}
   {state.rows.length>limit&&action('Show more linked tasks',()=>setLimit(v=>v+6))}
   {!!state.rows.length&&action('Refresh linked task status',()=>void run())}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 body:{gap:7},row:{padding:9,gap:3,borderRadius:7,borderWidth:1},
 title:{fontSize:14,lineHeight:20,fontWeight:'800'},copy:{fontSize:12,lineHeight:18,color:semantic.care.ink},
 action:{minHeight:44,justifyContent:'center',alignItems:'center',padding:8}
});
