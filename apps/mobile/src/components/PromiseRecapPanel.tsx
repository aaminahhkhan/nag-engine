import {useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {parsePromiseRecap,PROMISE_CHECK_TYPE_LABELS,type PromiseRecapRow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as baseButtons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';

export default function PromiseRecapPanel({owner,day,zone,active,onOpen,onClose}:{owner:string;day:string;zone:string;active:boolean;onOpen:()=>void;onClose:()=>void}){
 const buttons=usePaletteStyles(baseButtons),style=usePaletteStyles(styles);
 const [result,setResult]=useState<{rows:PromiseRecapRow[];more:boolean}|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let current=true;setResult(null);setError(false);
  if(!active||!supabase){setError(true);return;}
  const client=supabase;
  void (async()=>{
   const before=await client.auth.getSession();
   if(!current)return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const response=await client.from('promises').select('id,user_id,text,check_type,status,params,starts_at,ends_at').eq('user_id',owner).eq('status','active').order('created_at',{ascending:false}).limit(51);
   const after=await client.auth.getSession();
   if(!current)return;
   const rows=!response.error&&after.data.session?.user.id===owner&&!after.error?parsePromiseRecap(response.data,owner):null;
   if(!rows)throw Error('Promises could not be verified');
   setResult(rows);
  })().catch(()=>{if(current)setError(true);});
  return()=>{current=false;};
 },[owner,day,zone,active,retry]);
 const action=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} style={[buttons.tile,style.action]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View testID="promise-chat-recap" style={style.panel}>
  <Text accessibilityRole="header" style={style.title}>Your saved promises</Text>
  {!active||error?<><Text style={style.copy}>I couldn’t verify your saved promises right now. I won’t guess how many are active.</Text>{active&&action('Retry promise recap',()=>setRetry(v=>v+1))}</>:
   !result?<Text style={style.copy}>Checking your saved promises…</Text>:<>
    <Text style={style.copy}>{result.rows.length===0?'No saved active promises.':result.more?'Showing the latest 50 saved active promises.':result.rows.length+' saved active promise'+(result.rows.length===1?'':'s')+'.'} This is your recorded list, not a judgment or a result.</Text>
    {result.rows.map(row=><View key={row.id} style={style.card}><Text style={style.name}>{row.text}</Text><Text style={style.copy}>{row.rule??PROMISE_CHECK_TYPE_LABELS[row.type]} · Saved active</Text></View>)}
    {action('Open Promises',onOpen)}
   </>}
  {action('Close promise recap',onClose)}
 </View>;
}
const styles=StyleSheet.create({panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},title:{color:blue.ink,fontSize:18,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},name:{color:blue.ink,fontWeight:'800',fontSize:14},card:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8,gap:3},action:{minHeight:44,alignSelf:'flex-start',paddingHorizontal:10,justifyContent:'center'}});
