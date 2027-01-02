import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {activePromiseReviewCalendar,formatProjectDate,profileDayKey,PROMISE_CHECK_TYPE_LABELS,type ActivePromiseReviewRow} from '@foundation/core';
import {readActivePromiseReview} from '../lib/activePromiseReviewReads';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as baseButtons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import PromiseProgressPanel from './PromiseProgressPanel';

const PAGE=4;
type State={scope:string;rows:ActivePromiseReviewRow[]|null;error:boolean};
export default function PromiseRecapPanel({owner,day,zone,active,onOpen,onClose,onFocusReview}:{owner:string;day:string;zone:string;active:boolean;onOpen:()=>void;onClose:()=>void;onFocusReview?:()=>void}){
 const buttons=usePaletteStyles(baseButtons),style=usePaletteStyles(styles);
 const scope=JSON.stringify([owner,day,zone,active]);
 const [result,setResult]=useState<State>({scope,rows:null,error:false}),[retry,setRetry]=useState(0);
 const [search,setSearch]=useState(''),[page,setPage]=useState(0);
 const [selection,setSelection]=useState<{scope:string;row:ActivePromiseReviewRow}|null>(null);
 const live=useRef(scope),epoch=useRef(0);live.current=scope;
 const localCurrent=()=>active&&activePromiseReviewCalendar(owner,day,zone,new Date());
 useEffect(()=>{setSearch('');setPage(0);setSelection(null);},[scope]);
 useEffect(()=>{
  const token=++epoch.current;setResult({scope,rows:null,error:false});
  const current=()=>live.current===scope&&epoch.current===token&&localCurrent();
  if(!current())return;
  void readActivePromiseReview({owner,day,zone},current).then(rows=>{if(current()){setResult({scope,rows,error:false});onFocusReview?.();}}).catch(()=>{if(current())setResult({scope,rows:null,error:true});});
  return()=>{++epoch.current;};
 },[scope,retry]);
 const selected=selection?.scope===scope&&localCurrent()?selection.row:null;
 if(selected)return <PromiseProgressPanel key={selected.match.id+'|'+scope} owner={owner} day={day} zone={zone} title={selected.match.text} selectedActive={selected} active={active} onOpen={onOpen} onFocusReview={onFocusReview} onClose={()=>{setSelection(null);setRetry(n=>n+1);onFocusReview?.();}}/>;
 const current=result.scope===scope&&localCurrent()?result:null;
 const rows=current?.rows??null;
 const matching=rows?.filter(row=>row.match.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))??[];
 const start=Math.min(page*PAGE,Math.max(0,Math.floor((matching.length-1)/PAGE)*PAGE)),visible=matching.slice(start,start+PAGE);
 const action=(label:string,onPress:()=>void,primary=false,disabled=false,visibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[primary?style.primary:style.action,disabled&&style.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{visibleLabel}</Text></Pressable>;
 return <View testID="promise-chat-recap" style={style.panel}>
  <View style={style.header}><Text style={style.kicker}>YOUR COMMITMENTS</Text><Text accessibilityRole="header" style={style.title}>Your saved promises</Text><Text style={style.copy}>Read-only. No results are changed.</Text></View>
  {!localCurrent()||current?.error?<><Text accessibilityRole="alert" style={style.copy}>I couldn’t verify your saved promises right now. I won’t guess how many are active.</Text>{localCurrent()&&action('Retry promise recap',()=>setRetry(v=>v+1))}</>:
   !rows?<Text accessibilityLiveRegion="polite" style={style.copy}>Checking your saved promises…</Text>:<>
    <Text accessibilityLiveRegion="polite" style={style.count}>{rows.length===0?'No saved active promises.':rows.length+' saved active promise'+(rows.length===1?'':'s')+'.'}</Text>
    {action('Open Promises',onOpen,true)}
    {rows.length>PAGE&&<TextInput accessibilityLabel="Find a saved promise" placeholder="Find a saved promise" maxLength={140} value={search} onChangeText={value=>{setSearch(value);setPage(0);}} style={style.input}/>}
    {!!search.trim()&&action('Clear promise search',()=>{setSearch('');setPage(0);})}
    {rows.length>PAGE&&matching.length>0&&<View style={style.pager}>
      {action('Previous promises',()=>setPage(Math.max(0,start/PAGE-1)),false,start===0,'← Prev')}
      <Text accessibilityLiveRegion="polite" style={style.pageLabel}>{'Showing '+(start+1)+'–'+(start+visible.length)+' of '+matching.length}</Text>
      {action('Next promises',()=>setPage(start/PAGE+1),false,start+PAGE>=matching.length,'Next →')}
    </View>}
    {!!search.trim()&&!matching.length&&<Text style={style.copy}>No active promises match that search.</Text>}
    {visible.map(row=>{const date=profileDayKey(new Date(row.match.startsAt),zone),label=date?formatProjectDate(date):'Date unavailable',index=rows.indexOf(row)+1,duplicate=rows.filter(x=>x.match.text===row.match.text).length>1;
      return <View key={row.match.id} testID="active-promise-recap-row" style={style.card}>
       <Text style={style.name}>{row.match.text}</Text>
       <Text style={style.copy}>{row.match.rule??PROMISE_CHECK_TYPE_LABELS[row.match.type]} · Started {label}{duplicate?' · Entry '+index:''}</Text>
       <Pressable accessibilityRole="button" accessibilityLabel={'Review saved results for '+row.match.text+' · '+label+' · entry '+index} onPress={()=>{if(localCurrent()&&result.scope===scope){setSelection({scope,row});onFocusReview?.();}}} style={({pressed})=>[style.review,pressed&&buttons.pressed]}><Text style={buttons.label}>Review saved results</Text></Pressable>
      </View>;
    })}
   </>}
  {action('Close promise recap',onClose)}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:10,gap:8},header:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:9,gap:3},kicker:{fontSize:11,fontWeight:'800',color:semantic.plan.ink,letterSpacing:.5},title:{color:semantic.plan.ink,fontSize:19,fontWeight:'800',lineHeight:24},copy:{color:blue.ink,fontSize:13,lineHeight:19},count:{color:blue.ink,fontWeight:'800',fontSize:14},name:{color:blue.ink,fontWeight:'800',fontSize:15,lineHeight:20},card:{borderLeftWidth:3,borderLeftColor:semantic.care.border,backgroundColor:'#fff8e9',padding:8,borderRadius:6,gap:5},review:{...baseButtons.tile,minHeight:44,paddingHorizontal:9,justifyContent:'center',alignItems:'center'},action:{...baseButtons.tile,minHeight:44,paddingHorizontal:8,justifyContent:'center',alignItems:'center'},primary:{...baseButtons.primary,minHeight:44,paddingHorizontal:9,justifyContent:'center',alignItems:'center'},input:{minHeight:44,color:blue.ink,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,paddingHorizontal:8,backgroundColor:'#fff8e9'},pager:{flexDirection:'row',gap:5,alignItems:'center'},pageLabel:{flex:1,minWidth:0,textAlign:'center',color:blue.ink,fontSize:12,lineHeight:16,fontWeight:'700'},disabled:{opacity:.55},
});
