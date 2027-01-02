import {useEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {applyReviewedProtectedTime,endProtectedRepeatsAfter,formatProjectDate,profileDayKey,routineDaysLabel,type ProtectedTime} from '@foundation/core';
import type {useProtectedTime} from '../lib/useProtectedTime';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

export type ProtectedSeriesEndSeed={owner:string;day:string;zone:string;rows:ProtectedTime[];row:ProtectedTime};
export default function ProtectedSeriesEndReview({seed,plan,owner,today,zone,ready,onBack,onSaved}:{seed:ProtectedSeriesEndSeed;plan:ReturnType<typeof useProtectedTime>;owner:string;today:string;zone:string;ready:boolean;onBack:()=>void;onSaved:()=>void}){
 const s=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [working,setWorking]=useState(false),[finished,setFinished]=useState(false),[error,setError]=useState('');
 const mounted=useRef(true),lock=useRef(false),scope=useRef({owner,today,zone,ready,rows:plan.rows});scope.current={owner,today,zone,ready,rows:plan.rows};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const current=()=>{const live=scope.current;return mounted.current&&live.ready&&live.owner===seed.owner&&live.today===seed.day&&live.zone===seed.zone&&live.rows===seed.rows&&profileDayKey(new Date(),seed.zone)===seed.day;};
 const replacement=endProtectedRepeatsAfter(seed.row,seed.day),stale=!current();
 const close=()=>{if(!working&&!lock.current)(finished?onSaved:onBack)();};
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>sub.remove();});
 const confirm=async()=>{
  if(!replacement||!current()||working||plan.saving||lock.current)return;
  lock.current=true;setWorking(true);setError('');
  try{
   if(!await plan.verifyCurrent(seed.rows)||!current()){if(mounted.current)setError('The saved schedule or calendar changed. Nothing was ended. Open a fresh review.');return;}
   let changed=false;const ok=await plan.write(rows=>{const next=applyReviewedProtectedTime(rows,seed.row,replacement);if(!next)return rows;changed=true;return next;},current);
   if(!mounted.current)return;if(ok&&changed){setFinished(true);return;}
   setError('The saved schedule or calendar changed, or could not be checked. Nothing was ended. Open a fresh review.');
  }finally{lock.current=false;if(mounted.current)setWorking(false);}
 };
 const action=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{disabled}} onPress={fn} style={[primary?art.primary:art.tile,s.action,disabled&&s.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 if(owner!==seed.owner)return <View style={s.root} testID="protected-series-end-review"><BlueHourHeader title="End repeats" back={{label:'Protected time',onPress:onBack}}/><View style={s.content}><Text accessibilityRole="alert" style={s.warning}>The account changed. Return to the saved windows for this account.</Text></View></View>;
 return <View style={s.root} testID="protected-series-end-review">
  <BlueHourHeader title="End repeats" back={{label:'Protected time',onPress:close,disabled:working}}/>
  <ScrollView contentContainerStyle={s.content}>
   <View style={s.hero}><View style={s.headingRow}><QuestArtBadge id="rest" tone={semantic.care} compact inset/><View style={s.headingText}><Text style={s.kicker}>REPEATING WINDOW · THIS DEVICE</Text><Text accessibilityRole="header" style={s.heading}>{finished?'Future repeats ended':'Keep today, end future repeats?'}</Text></View></View><Text style={s.copy}>{seed.zone}</Text></View>
   <View style={s.paper}><Text style={s.title}>{seed.row.title}</Text><Text style={s.copy}>{seed.row.time} · {seed.row.minutes} min · {routineDaysLabel(seed.row.days??[])}</Text><Text style={s.copy}>From {formatProjectDate(seed.row.day)} · {seed.row.repeatUntil?'Until '+formatProjectDate(seed.row.repeatUntil):'No end date'}</Text></View>
   <View style={s.result}><Text style={s.kicker}>LAST ALLOWED START DATE</Text><Text style={s.title}>{formatProjectDate(seed.day)}</Text><Text style={s.copy}>Today's saved timing is unchanged. An overnight window can still finish tomorrow.</Text><Text style={s.copy}>Later starts no longer reserve time. Earlier dates stay. Later one-date changes stay saved but inactive unless extended. No other plan moves.</Text>{seed.row.reminderEnabled&&<Text style={s.copy}>Future alerts for this window are no longer requested; today's saved alert and device settings stay as they were.</Text>}</View>
   {!finished&&(!replacement||stale||error)&&<Text accessibilityRole="alert" style={s.warning}>{error||'Your saved schedule or profile calendar changed. Return and open a fresh review.'}</Text>}
  </ScrollView>
  <View style={s.dock}>{finished?action('Return to windows',onSaved,true):<>{action('Confirm end future repeats',()=>void confirm(),true,!replacement||stale||working||plan.saving)}{action('Keep schedule unchanged',onBack,false,working)}</>}</View>
 </View>;
}
const base=StyleSheet.create({root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:9,paddingBottom:18},hero:{padding:10,borderRadius:12,borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,gap:5},headingRow:{flexDirection:'row',alignItems:'center',gap:8},headingText:{flex:1,minWidth:0},heading:{fontSize:20,lineHeight:25,fontWeight:'800',color:blue.ink},kicker:{fontSize:10,fontWeight:'800',color:semantic.care.ink,letterSpacing:.5},title:{fontSize:16,lineHeight:21,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},paper:{padding:10,gap:5,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10},result:{padding:10,gap:6,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10},warning:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink,fontSize:13,lineHeight:19,padding:9,borderRadius:7},dock:{padding:10,gap:6,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},action:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:8},disabled:{opacity:.5}});
