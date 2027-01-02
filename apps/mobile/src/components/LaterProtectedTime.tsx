import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,laterProtectedDay,profileDayKey,protectedLabels,type ProtectedTime} from '@foundation/core';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';

export type LaterProtectedSource={owner:string;rows:ProtectedTime[];ready:boolean;verify:(rows:ProtectedTime[])=>Promise<boolean>;retry:()=>void};
export default function LaterProtectedTime({source,owner,day,today,zone,revision,ready,children}:{
 source?:LaterProtectedSource;owner:string;day:string;today:string;zone:string;revision:number;ready:boolean;children?:ReactNode;
}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [checked,setChecked]=useState<{rows:ProtectedTime[];key:string}|null>(null),[failed,setFailed]=useState(false),[limit,setLimit]=useState(4);
 const key=JSON.stringify([owner,day,today,zone,revision]);
 const available=!!source&&source.owner===owner&&source.ready&&ready;
 const current=useRef({key,source,available});current.current={key,source,available};
 useEffect(()=>{
  let live=true;setChecked(null);setFailed(false);setLimit(4);
  if(available&&source){
   const rows=source.rows;
   void source.verify(rows).then(ok=>{
    if(!live||current.current.source?.rows!==rows||current.current.key!==key)return;
    if(ok&&current.current.available&&profileDayKey(new Date(),zone)===today)setChecked({rows,key});else setFailed(true);
   }).catch(()=>{if(live)setFailed(true);});
  }
  return()=>{live=false;};
 },[available,source?.rows,source?.verify,key,zone,today]);
 const verified=available&&checked?.key===key&&checked.rows===source?.rows;
 const rows=verified?laterProtectedDay(checked.rows,day,zone):[];
 const clock=(at:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(at));
 return <View style={s.panel} testID="later-protected-time">
  <Text accessibilityRole="header" style={s.title}>Protected time</Text>
  <Text style={s.copy}>Your saved personal windows on this device. Repeating windows are planned, not attendance records.</Text>
  {!verified?<><Text accessibilityLiveRegion="polite" style={s.copy}>{!available||failed?'Protected time could not be verified. This is not an empty result.':'Checking protected time…'}</Text>
  {(!available||failed)&&source?.owner===owner&&<Pressable accessibilityRole="button" onPress={source.retry} style={[s.reload,buttons.tile]}><Text style={buttons.label}>Reload protected time</Text></Pressable>}</>:<>
   {!rows.length?<Text style={s.copy}>No saved personal windows for this date.</Text>:rows.slice(0,limit).map(row=><View key={row.id} style={[s.row,!row.startsAt&&s.warning]}>
    <Text style={[s.kicker,!row.startsAt&&s.warningInk]}>{protectedLabels[row.kind]}{row.recurring?' · Repeating plan':''}{row.originalZone&&row.originalZone!==zone?' · original '+row.originalZone:''}</Text>
    <Text style={[s.rowTitle,!row.startsAt&&s.warningInk]}>{row.title}</Text>
    <Text style={[s.kicker,!row.startsAt&&s.warningInk]}>{row.startsAt&&row.endsAt?(row.continues?'Continues from '+formatProjectDate(row.date)+' · ': '')+(row.continues?'00:00':clock(row.startsAt))+'–'+clock(row.endsAt)+(row.endsLater?' · next day':''):'Clock needs review on '+formatProjectDate(row.date)+' · no time assumed'}</Text>
   </View>)}
   {rows.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(n=>n+8)} style={[s.reload,buttons.tile]}><Text style={buttons.label}>Show more protected time</Text></Pressable>}
  </>}
  {children}
 </View>;
}
const styles=StyleSheet.create({
 panel:{padding:14,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:8},
 title:{fontSize:17,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},
 row:{padding:10,gap:4,borderRadius:8,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border},
 kicker:{fontSize:12,lineHeight:18,color:semantic.care.ink},rowTitle:{fontSize:16,fontWeight:'800',color:semantic.care.ink},
 warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},warningInk:{color:semantic.pending.ink},
 reload:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},
});
