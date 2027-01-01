import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,profileDayKey,parsePromiseProgressMatches,promiseWeek,type PromiseProgressMatch,type ActivePromiseReviewRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {readActivePromiseReview} from '../lib/activePromiseReviewReads';
import {readPromiseResultPage,type PromiseResultPage} from '../lib/readPromiseResultPage';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonsBase} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import PromiseWeekProgress from './PromiseWeekProgress';

type Selected={match:PromiseProgressMatch;page:PromiseResultPage};
type ReadState={scope:string;matches:PromiseProgressMatch[];more:boolean;chosen:string|null;selected:Selected|null;busy:boolean;error:string};
export default function PromiseProgressPanel({owner,day,zone,title,active,onOpen,onClose,selectedActive,onFocusReview}:{owner:string;day:string;zone:string;title:string;active:boolean;onOpen:()=>void;onClose:()=>void;selectedActive?:ActivePromiseReviewRow;onFocusReview?:()=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(buttonsBase);
 const scope=JSON.stringify([owner,day,zone,title,active,selectedActive?.signature??null]);
 const empty=():ReadState=>({scope,matches:[],more:false,chosen:null,selected:null,busy:true,error:''});
 const [state,setState]=useState<ReadState>(empty),[retry,setRetry]=useState(0);
 const epoch=useRef(0),live=useRef(scope);live.current=scope;
 const current=state.scope===scope?state:empty();
 const valid=(token:number)=>token===epoch.current&&live.current===scope&&active&&profileDayKey(new Date(),zone)===day;
 async function exactMatches(token:number){
  if(selectedActive){const rows=await readActivePromiseReview({owner,day,zone},()=>valid(token),selectedActive);return {rows:rows.map(row=>row.match),more:false};}
  const client=supabase;if(!client)throw Error('Unavailable');
  const before=await client.auth.getSession();
  if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
  const response=await client.from('promises').select('id,user_id,text,check_type,status,params,starts_at,ends_at')
   .eq('user_id',owner).eq('text',title).order('created_at',{ascending:false}).order('id',{ascending:true}).limit(9);
  const after=await client.auth.getSession();
  const matches=!response.error&&!after.error&&after.data.session?.user.id===owner?parsePromiseProgressMatches(response.data,owner,title):null;
  if(!matches)throw Error('Unverified');
  return matches;
 }
 async function loadOne(match:PromiseProgressMatch,matches:PromiseProgressMatch[],token:number){
  if(!valid(token))return;
  setState({scope,matches,chosen:match.id,more:false,selected:null,busy:true,error:''});
  try{
   const page=await readPromiseResultPage(owner,match.id,match.type==='prayer_linked',null);
   if(!valid(token))return;
   // If the record was renamed/ended/deleted or a second same-name
   // promise appeared while we read history, don't silently show it.
   const fresh=await exactMatches(token);
   if(!valid(token))return;
   if(fresh.more||JSON.stringify(fresh.rows)!==JSON.stringify(matches)||page.history.rows.some(row=>row.day>day))throw Error('Changed');
   setState({scope,matches,chosen:match.id,more:false,selected:{match,page},busy:false,error:''});if(selectedActive)onFocusReview?.();
  }catch{if(valid(token))setState({scope,matches,chosen:match.id,more:false,selected:null,busy:false,error:'I couldn’t verify this saved history. Ask again or retry. No result was changed.'});}
 }
 useEffect(()=>{
  const token=++epoch.current;setState(empty());
  if(!active)return;
  void (async()=>{
   try{
    const result=await exactMatches(token);if(!valid(token))return;
    if(!result.more&&result.rows.length===1){await loadOne(result.rows[0],result.rows,token);return;}
    setState({scope,matches:result.rows,more:result.more,chosen:null,selected:null,busy:false,error:''});
   }catch{if(valid(token))setState({...empty(),busy:false,error:selectedActive?'I couldn’t verify this saved history. Ask again or retry. No result was changed.':'I couldn’t verify your saved promises. No history was opened.'});}
  })();
  return()=>{++epoch.current;};
 },[scope,retry]);
 const action=(label:string,run:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[primary?s.primary:s.action,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const selected=current.selected;
 const progress=selected&&selected.match.daily&&selected.match.status==='active'?promiseWeek(selected.page.history.rows,selected.page.corrections,selected.page.prayerCorrections,day,zone,selected.match.startsAt):null;
 return <View testID="promise-chat-progress" style={s.panel}>
  {selectedActive?<View style={s.backHeader}><Text accessibilityRole="header" style={[s.heading,s.backTitle]}>Saved promise progress</Text><Pressable accessibilityRole="button" accessibilityLabel="Back to saved promises" onPress={onClose} style={({pressed})=>[s.action,s.backAction,pressed&&buttons.pressed]}><Text style={buttons.label}>← Promises</Text></Pressable></View>:<Text accessibilityRole="header" style={s.heading}>Saved promise progress</Text>}
  <Text style={s.title}>{title}</Text>
  <Text style={s.copy}>Only saved results are shown. No promise or Trust change is made.</Text>
  {!active?<Text style={s.copy}>I can’t verify this while the saved calendar is unavailable.</Text>:<>
   {!!current.error&&<><Text accessibilityRole="alert" style={s.copy}>{current.error}</Text>{action('Retry promise progress',()=>setRetry(n=>n+1))}</>}
   {current.busy&&<Text accessibilityLiveRegion="polite" style={s.copy}>Checking saved records…</Text>}
   {!current.busy&&!current.error&&!selected&&(current.more?<Text style={s.copy}>More than eight promises share that exact wording. Open Promises to choose yours there.</Text>:!current.matches.length?<Text style={s.copy}>No saved promise matches that exact wording. Check the name in Promises.</Text>:<>
    <Text style={s.kicker}>SAME WORDING · CHOOSE ONE</Text>
    {current.matches.map((match,i)=><Pressable key={match.id} accessibilityRole="radio" accessibilityLabel={'Promise '+(i+1)+': '+match.status+' '+match.text} accessibilityState={{checked:current.chosen===match.id}} aria-checked={current.chosen===match.id} onPress={()=>setState(previous=>({...previous,chosen:match.id}))} style={[s.choice,current.chosen===match.id&&s.chosen]}>
     <Text style={s.name}>{current.chosen===match.id?'✓ ':''}{match.status==='active'?'Active':match.status==='ended'?'Ended':match.status==='kept'?'Closed · kept':'Closed · broken'}</Text>
     <Text style={s.copy}>{match.rule??match.type} · started {formatProjectDate(profileDayKey(new Date(match.startsAt),zone)??'')}</Text>
    </Pressable>)}
    {action('Show selected promise results',()=>{const match=current.matches.find(m=>m.id===current.chosen);if(match)void loadOne(match,current.matches,++epoch.current);},true,!current.chosen)}
   </>)}
   {selected&&<>
    <View style={s.meta}><Text style={s.name}>{selected.match.status==='active'?'Active promise':'Past promise'}</Text><Text style={s.copy}>{selected.match.rule??selected.match.type}</Text></View>
    {progress&&<PromiseWeekProgress week={progress}/>}
    {!selected.page.history.rows.length?<Text style={s.copy}>No saved results for this promise yet.</Text>:<>
     <Text style={s.kicker}>LATEST SAVED RESULTS</Text>
     {selected.page.history.rows.slice(0,3).map(row=>{
      const correction=selected.page.corrections.find(c=>c.resultId===row.id)??selected.page.prayerCorrections.find(c=>c.resultId===row.id);
      return <View key={row.id} style={s.record}>
       <Text style={s.name}>{selected.match.weekly?'Week ending ':''}{formatProjectDate(row.day)} · {row.result==='kept'?'Kept':'Broken'}</Text>
       <Text style={s.copy}>Recorded Trust change: {row.trustDelta>0?'+':''}{row.trustDelta}</Text>
       {correction&&<Text style={s.copy}>Corrected to {correction.result==='kept'?'Kept':'Broken'}; original retained.</Text>}
       {row.recovery&&<Text style={s.copy}>Recorded later from reviewed evidence.</Text>}
      </View>;
     })}
     {selected.page.history.rows.length>3&&<Text style={s.copy}>Open Promises for older results and correction details.</Text>}
    </>}
    {current.matches.length>1&&action('Choose another matching promise',()=>setState(previous=>({...previous,selected:null,chosen:null})))}
   </>}
  </>}
  {action('Open Promises',onOpen,true)}
  {!selectedActive&&action('Close promise progress',onClose)}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:11,gap:8},heading:{fontSize:18,lineHeight:23,color:blue.ink,fontWeight:'800'},title:{fontSize:16,color:blue.ink,fontWeight:'800'},copy:{fontSize:13,lineHeight:19,color:blue.secondary},kicker:{fontSize:11,fontWeight:'800',color:blue.secondary,letterSpacing:.6},name:{fontWeight:'800',fontSize:14,color:blue.ink,lineHeight:19},
 meta:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:9,gap:3},choice:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,padding:10,gap:4,backgroundColor:'#fff8e9'},chosen:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink},record:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:7,gap:4},
 backHeader:{flexDirection:'row',alignItems:'center',gap:6},backTitle:{flex:1,minWidth:0},backAction:{flexShrink:0},
 action:{...buttonsBase.tile,minHeight:44,padding:9,alignItems:'center',justifyContent:'center'},primary:{...buttonsBase.primary,minHeight:44,padding:9,alignItems:'center',justifyContent:'center'},disabled:{opacity:.5},
});
