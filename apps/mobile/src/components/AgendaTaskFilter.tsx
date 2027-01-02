import {visualSemantics as meaning} from '../theme/visualSemantics';
import {useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import type {AgendaTaskView,AgendaWorkFilter} from '@foundation/core';

export default function AgendaTaskFilter({view,work,query,searchOpen,total,pending,done,skipped,shown,onView,onWork,onQuery,onSearch,onReset}:{
 view:AgendaTaskView;work:AgendaWorkFilter;query:string;searchOpen:boolean;total:number;pending:number;done:number;skipped:number;shown:number;
 onView:(view:AgendaTaskView)=>void;onWork:(filter:AgendaWorkFilter)=>void;onQuery:(query:string)=>void;onSearch:()=>void;onReset:()=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const options:{id:AgendaTaskView;label:string;count:number}[]=[{id:'all',label:'All',count:total},{id:'pending',label:'Open',count:pending},{id:'done',label:'Done',count:done},...(skipped||view==='skipped'?[{id:'skipped' as const,label:'Skipped',count:skipped}]:[])];
 const [expanded,setExpanded]=useState(false);
 const [workOpen,setWorkOpen]=useState(false);
 const workOptions:{id:AgendaWorkFilter;label:string;detail:string}[]=[
  {id:'any',label:'Any task',detail:'No work filter'},
  {id:'important',label:'Important',detail:'Flagged by you'},
  {id:'light',label:'Light effort',detail:'Effort 1–2'},
  {id:'short',label:'25 min or less',detail:'Saved estimates'},
  {id:'needs-details',label:'Needs details',detail:'Open tasks · time or estimate'},
 ];
 const filtered=view!=='all'||work!=='any'||!!query.trim();
 const statusLabel=options.find(option=>option.id===view)?.label;
 const workLabel=workOptions.find(option=>option.id===work)?.label;
 const summaryLabel=work!=='any'?(view==='all'?workLabel:statusLabel+' · '+workLabel):view!=='all'?statusLabel+' tasks':filtered?'Filtered tasks':`All ${total} tasks`;
 return <View testID="agenda-task-filter" style={styles.panel}>
  <View style={styles.summary}>
   <Text style={styles.copy}>{summaryLabel}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Filter & find" accessibilityState={{expanded}}
    onPress={()=>setExpanded(value=>!value)} style={({pressed})=>[styles.disclosure,pressed&&art.pressed]}>
    <Text style={styles.disclosureLabel}>{expanded?'Hide filters ↑':'Filter & find ↓'}</Text>
   </Pressable>
  </View>
  {expanded&&<>
  <View accessibilityRole="radiogroup" accessibilityLabel="Today's task status filter" style={styles.row}>
   {options.map(option=>{
    const checked=view===option.id;
    const tone=option.id==='pending'?meaning.pending:option.id==='done'?meaning.done:option.id==='skipped'?meaning.muted:null;
    return <Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={'Show '+option.label.toLowerCase()+' tasks'} accessibilityState={{checked}} aria-checked={checked}
     onPress={()=>onView(option.id)} style={({pressed})=>[styles.status,checked&&art.selected,checked&&tone&&{backgroundColor:tone.surface,borderColor:tone.border},pressed&&art.pressed]}>
      <Text style={[styles.label,checked&&art.selectedLabel,checked&&tone&&{color:tone.ink}]}>{option.label} {option.count}</Text>
    </Pressable>;
   })}
   <Pressable accessibilityRole="button" accessibilityLabel={searchOpen?'Close task search':'Find tasks'} accessibilityState={{expanded:searchOpen}} onPress={onSearch}
    style={({pressed})=>[styles.find,searchOpen&&art.selected,pressed&&art.pressed]}><Text style={[styles.label,searchOpen&&art.selectedLabel]}>{searchOpen?'×':'Find'}</Text></Pressable>
  </View>
  {searchOpen&&<TextInput accessibilityLabel="Search today's tasks" value={query} onChangeText={onQuery} placeholder="Find a task by name" placeholderTextColor={blue.secondary} style={styles.input}
   maxLength={120} returnKeyType="search" autoCorrect={false}/>}
  <Pressable accessibilityRole="button" accessibilityLabel="Filter by effort and time" accessibilityState={{expanded:workOpen}}
   onPress={()=>setWorkOpen(v=>!v)} style={[styles.workDisclosure,workOpen&&art.selected]}>
   <Text style={styles.label}>{workOpen?'Hide effort & time ↑':'Effort & time ↓'}</Text>
  </Pressable>
  {workOpen&&<View accessibilityRole="radiogroup" accessibilityLabel="Task effort and time filter" style={styles.workGrid}>
    {workOptions.map(option=>{
     const checked=work===option.id,tone=option.id==='important'?meaning.pending:option.id==='light'?meaning.care:option.id==='short'?meaning.plan:option.id==='needs-details'?meaning.deadline:meaning.muted;
     return <Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={'Filter '+option.label.toLowerCase()} accessibilityState={{checked}} aria-checked={checked}
      onPress={()=>onWork(option.id)} style={[styles.workTile,{backgroundColor:tone.surface,borderColor:tone.border},checked&&styles.workChosen]}>
      <Text style={[styles.workTitle,{color:tone.ink}]}>{checked?'✓ ':''}{option.label}</Text><Text style={[styles.workDetail,{color:tone.ink}]}>{option.detail}</Text>
     </Pressable>;})}
   </View>}
  </>}
  {filtered&&<View style={styles.summary}>
    <Text accessibilityLiveRegion="polite" style={styles.copy}>Showing {shown} of {total} tasks</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Clear task filters" onPress={onReset} style={styles.reset}><Text style={styles.label}>Clear</Text></Pressable>
  </View>}
 </View>;
}
const base=StyleSheet.create({
 panel:{gap:6},workDisclosure:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:12},
 workGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},workTile:{flexBasis:'47%',flexGrow:1,minHeight:54,borderWidth:1,borderBottomWidth:3,borderRadius:5,padding:8,justifyContent:'center'},
 workChosen:{borderColor:blue.gold,borderWidth:2,borderBottomWidth:3},workTitle:{fontSize:13,fontWeight:'800'},workDetail:{fontSize:12,lineHeight:16,marginTop:2},
 disclosure:{minHeight:44,minWidth:44,justifyContent:'center',paddingHorizontal:7},disclosureLabel:{fontSize:13,fontWeight:'700',color:blue.cream},row:{flexDirection:'row',flexWrap:'wrap',gap:4},
 status:{...buttons.tile,flex:1,flexBasis:0,minWidth:48,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:2},
 find:{...buttons.tile,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},
 label:{...buttons.label,fontSize:12,textAlign:'center'},
 input:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,minHeight:44,paddingHorizontal:10,color:blue.ink,fontSize:14},
 summary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
 copy:{fontSize:13,color:blue.cream,flex:1},reset:{...buttons.tile,minHeight:44,minWidth:48,alignItems:'center',justifyContent:'center',paddingHorizontal:9}
});
