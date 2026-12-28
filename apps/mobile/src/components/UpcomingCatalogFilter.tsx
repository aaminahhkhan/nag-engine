import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,WEEKDAY_LABELS,type UpcomingCatalogDay,type UpcomingCatalogSelection} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import HomeQuestGlyph from './HomeQuestGlyph';

type Props={mode:'scheduled'|'routines';selection:UpcomingCatalogSelection;days:readonly UpcomingCatalogDay[];total:number;matched:number;shown:number;expanded:boolean;onExpand:()=>void;onQuery:(value:string)=>void;onDay:(day:string|null)=>void;onClear:()=>void};
export default function UpcomingCatalogFilter({mode,selection,days,total,matched,shown,expanded,onExpand,onQuery,onDay,onClear}:Props){
 const style=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const routine=mode==='routines',noun=routine?'routine':'scheduled task',plural=routine?'routines':'scheduled tasks';
 const active=selection.day!==null||!!selection.query.trim();
 const label=(id:string)=>routine?(WEEKDAY_LABELS[Number(id)-1]??'Unknown'):formatProjectDate(id);
 const summary=active?matched+' of '+total+' '+plural:total+' '+(total===1?noun:plural);
 const picker=(selectedDay:string|null)=>selectedDay===null?'All '+(routine?'weekdays':'dates'):label(selectedDay);
 return <View testID="upcoming-catalog-filter" style={style.panel}>
  <View style={style.summary}>
   <View style={style.icon}><HomeQuestGlyph id={routine?'plan':'agenda'} size={28}/></View>
   <View style={style.summaryCopy}><Text style={style.title}>{routine?'Weekly routines':'Saved upcoming dates'}</Text><Text accessibilityLiveRegion="polite" style={style.copy}>{summary}{shown<matched?' · '+shown+' shown':''}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel={routine?'Find routines by day or name':'Find scheduled tasks by date or name'} accessibilityState={{expanded}} onPress={onExpand} style={({pressed})=>[style.toggle,pressed&&art.pressed]}><Text style={style.toggleText}>{expanded?'Close ↑':'Find ↓'}</Text></Pressable>
  </View>
  {expanded&&<>
    <Text style={style.hint}>{routine?'Repeat patterns, including future-start routines. Not actual occurrences.':'Search this loaded week. Clear and close Find to see later dates.'}</Text>
    <View style={style.searchRow}><TextInput accessibilityLabel={routine?'Find saved routine':'Find scheduled task'} value={selection.query} onChangeText={onQuery} placeholder={routine?'Search routine name':'Search task name'} placeholderTextColor={blue.secondary} maxLength={120} returnKeyType="search" autoCorrect={false} style={style.input}/>
      {active&&<Pressable accessibilityRole="button" accessibilityLabel="Clear upcoming filters" onPress={onClear} style={style.clear}><Text style={style.clearText}>Clear</Text></Pressable>}</View>
    <View style={style.dayHeading}><Text style={style.weekLabel}>{routine?'Repeat pattern':'Saved dates'}</Text><Text style={style.copy}>{picker(selection.day)}</Text></View>
    <View style={style.grid} accessibilityLabel={routine?'Routine weekdays':'Upcoming saved dates'}>
     {[{id:null,count:total},...days].map(item=>{
       const selected=item.id===selection.day,full=item.id===null?(routine?'All weekdays':'All dates'):label(item.id),short=item.id===null?'All':routine?full.slice(0,3):full.replace(/ \d{4}$/,'');
       return <Pressable key={item.id??'all'} accessibilityRole="button" accessibilityLabel={full+', '+item.count+' '+(item.count===1?noun:plural)} accessibilityState={{selected}} aria-pressed={selected}
        onPress={()=>onDay(item.id)} style={({pressed})=>[style.dayTile,routine?style.weekdayTile:style.dateTile,selected&&style.selected,pressed&&art.pressed]}>
         <Text style={selected?style.selectedLabel:style.dayLabel}>{selected?'✓ ':''}{short}</Text><Text style={selected?style.selectedCount:style.dayCount}>{item.count}</Text>
       </Pressable>;
     })}
    </View>
  </>}
  {active&&!expanded&&<View style={style.activeRow}><Text style={style.copy} numberOfLines={2}>{picker(selection.day)}{selection.query.trim()?' · “'+selection.query.trim()+'”':''}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Clear upcoming filters" onPress={onClear} style={style.clear}><Text style={style.clearText}>Clear</Text></Pressable></View>}
  {matched===0&&active&&<Text accessibilityLiveRegion="polite" style={style.empty}>{routine?'No matching routines.':'No matching scheduled tasks.'}</Text>}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:8},
 summary:{flexDirection:'row',alignItems:'center',gap:7},icon:{width:36,height:36,borderRadius:8,backgroundColor:meaning.plan.surface,alignItems:'center',justifyContent:'center'},
 summaryCopy:{flex:1,minWidth:0,gap:2},title:{fontSize:15,lineHeight:19,fontWeight:'800',color:blue.ink},copy:{fontSize:12,lineHeight:17,color:blue.secondary},
 toggle:{...buttons.tile,minHeight:44,minWidth:64,paddingHorizontal:8,justifyContent:'center',alignItems:'center'},toggleText:{...buttons.label,fontSize:13},
 hint:{fontSize:12,lineHeight:16,color:blue.secondary},searchRow:{flexDirection:'row',alignItems:'center',gap:5},input:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderRadius:8,borderColor:blue.paperBorder,color:blue.ink,backgroundColor:'#fff8e9',paddingHorizontal:10,fontSize:14},
 dayHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,flexWrap:'wrap'},weekLabel:{fontSize:13,fontWeight:'800',color:blue.ink},grid:{flexDirection:'row',flexWrap:'wrap',gap:5},
 dayTile:{minHeight:48,borderWidth:1,borderRadius:7,paddingHorizontal:4,paddingVertical:5,alignItems:'center',justifyContent:'center',borderColor:meaning.plan.border,backgroundColor:meaning.plan.surface},
 weekdayTile:{flexBasis:'22%',flexGrow:1},dateTile:{flexBasis:'30%',flexGrow:1},selected:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.ink,borderWidth:2},
 dayLabel:{fontSize:12,fontWeight:'800',color:meaning.plan.ink},dayCount:{fontSize:12,color:meaning.plan.ink},selectedLabel:{fontSize:12,fontWeight:'800',color:meaning.pending.ink},selectedCount:{fontSize:12,color:meaning.pending.ink},
 activeRow:{flexDirection:'row',alignItems:'center',gap:6},clear:{marginLeft:'auto',minHeight:44,minWidth:50,alignItems:'center',justifyContent:'center',paddingHorizontal:6},clearText:{fontWeight:'800',fontSize:13,color:meaning.paperLink,textDecorationLine:'underline'},empty:{fontSize:13,fontWeight:'700',color:meaning.muted.ink},
});
