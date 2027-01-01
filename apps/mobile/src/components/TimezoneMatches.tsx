import {Pressable,StyleSheet,Text,View} from 'react-native';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import type {TimezoneSearch} from '@foundation/core';

/** Read-only local city/zone suggestions. Choosing a row changes only
 * the caller's proposed draft, never the saved profile/calendar. */
export default function TimezoneMatches({results,onChoose,disabled=false}:{results:TimezoneSearch;onChoose:(zone:string)=>void;disabled?:boolean}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(blueHourButtons);
 return <View testID="timezone-matches" style={s.panel}>
  <Text accessibilityRole="header" style={s.title}>Choose a matching time zone</Text>
  <Text accessibilityLiveRegion="polite" style={s.copy}>{results.total===0?'No matches. Try a nearby city, country or exact time zone.':results.total>results.choices.length?`${results.total} matches · showing ${results.choices.length}. Type a city or region to narrow.`:`${results.total} ${results.total===1?'match':'matches'} · select one to use its exact name.`}</Text>
  {results.choices.map(({zone,city,country})=><Pressable key={zone} accessibilityRole="button" accessibilityLabel={'Choose time zone '+zone} accessibilityState={{disabled}} disabled={disabled} onPress={()=>onChoose(zone)} style={({pressed})=>[s.row,disabled&&s.disabled,pressed&&buttons.pressed]}>
   <View style={s.text}><Text style={s.city}>{city}{country&&country!==city?', '+country:''}</Text><Text style={s.copy}>{zone}</Text></View><Text accessible={false} style={s.chevron}>›</Text>
  </Pressable>)}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:12,padding:9,gap:7},
 title:{color:semantic.plan.ink,fontWeight:'800',fontSize:14,lineHeight:19},copy:{color:blue.secondary,fontSize:13,lineHeight:18},
 row:{minHeight:44,flexDirection:'row',gap:8,alignItems:'center',padding:7,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8},
 text:{flex:1,minWidth:0,gap:2},city:{fontSize:14,lineHeight:19,fontWeight:'700',color:blue.ink},chevron:{color:semantic.plan.ink,fontSize:20,fontWeight:'800'},disabled:{opacity:.6}
});
