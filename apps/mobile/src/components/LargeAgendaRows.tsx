import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

const FIRST=40;
const NORMAL_MAX=100;
/** Keep ordinary lists unchanged. Long verified lists render in explicit
 * increments; all counts, filters and reminder planning still use all rows. */
export function useLargeAgendaRows<T>(scope:string,rows:readonly T[]){
 const [saved,setSaved]=useState({scope,limit:FIRST});
 const limit=saved.scope===scope?saved.limit:FIRST;
 const visible=rows.length<=NORMAL_MAX?rows:rows.slice(0,limit);
 return {visible,total:rows.length,long:rows.length>NORMAL_MAX,
  showMore:()=>setSaved({scope,limit:Math.min(rows.length,limit+FIRST)})};
}
export default function LargeAgendaRows({shown,total,long,showMore}:{shown:number;total:number;long:boolean;showMore:()=>void}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 if(!long)return null;
 return <View testID="large-agenda-rows" style={styles.panel}>
  <Text accessibilityLiveRegion="polite" style={styles.text}>Showing {shown} of {total} matching entries</Text>
  {shown<total&&<Pressable accessibilityRole="button" accessibilityLabel={'Show '+Math.min(FIRST,total-shown)+' more entries'} onPress={showMore} style={({pressed})=>[styles.action,art.tile,pressed&&art.pressed]}><Text style={art.label}>Show {Math.min(FIRST,total-shown)} more ↓</Text></Pressable>}
 </View>;
}
const base=StyleSheet.create({panel:{gap:6,padding:8,borderRadius:8,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},text:{fontSize:13,fontWeight:'700',color:semantic.plan.ink,textAlign:'center'},action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:8}});
