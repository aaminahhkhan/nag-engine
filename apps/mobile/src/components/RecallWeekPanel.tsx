import {useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,type RecallWeekDay} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function RecallWeekPanel({week,selectedDay,disabled,onSelectDay,onOpen}:{week:readonly RecallWeekDay[];selectedDay:string;disabled:boolean;onSelectDay:(day:string)=>void;onOpen:(id:string,day:string)=>void}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [limit,setLimit]=useState(20);
 const active=week.find(row=>row.day===selectedDay)??week[0],today=week[0]?.day;
 const dayRefs=useRef<Record<string,ComponentRef<typeof Pressable>|null>>({});
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 function select(day:string){onSelectDay(day);setLimit(20);}
 function keyDay(event:KeyEvent,index:number){
  if(disabled||!('key'in event))return;
  const key=event.key,n=week.length;
  const next=key==='ArrowRight'||key==='ArrowDown'?(index+1)%n:key==='ArrowLeft'||key==='ArrowUp'?(index+n-1)%n:key==='Home'?0:key==='End'?n-1:key==='Enter'||key===' '||key==='Spacebar'?index:-1;
  if(next<0)return;event.preventDefault();event.stopPropagation();const day=week[next].day;select(day);
  (dayRefs.current[day] as unknown as {focus?:(opts?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});
 }
 const total=week.reduce((n,row)=>n+row.count,0);
 return <View testID="recall-week" style={styles.panel}>
  <Text style={styles.eyebrow}>YOUR SAVED STUDY PLANS</Text>
  <Text accessibilityRole="header" style={styles.title}>Recall over the next 7 days</Text>
  <View style={styles.summary}><Text style={styles.summaryCount}>{total?total+' question'+(total===1?'':'s')+' on the saved recall schedule.':'No questions are due in the next seven days.'}</Text><Text style={styles.summaryCopy}>Overdue and unreviewed questions count once, today. Future dates may change after practice. Nothing is added to Agenda.</Text></View>
  <View style={styles.days} accessibilityRole="radiogroup" accessibilityLabel="Recall calendar dates">
   {week.map((row,index)=>{
    const selected=active?.day===row.day,tone=row.count?(index===0?semantic.pending:semantic.plan):semantic.muted;
    return <Pressable key={row.day} ref={node=>{dayRefs.current[row.day]=node;}} {...(Platform.OS==='web'?{tabIndex:selected?0:-1,onKeyDown:(event:KeyEvent)=>keyDay(event,index)}:{})} accessibilityRole="radio" accessibilityLabel={(index===0?'Today, ':'')+row.day+': '+row.count+(row.count===1?' question':' questions')}
     accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled}
     onPress={()=>select(row.day)} style={({pressed})=>[styles.day,{backgroundColor:tone.surface,borderColor:selected?tone.ink:tone.border,borderBottomColor:selected?tone.ink:tone.border},selected&&styles.selectedDay,pressed&&art.pressed,disabled&&styles.disabled]}>
     <Text style={[styles.dayLabel,{color:tone.ink}]}>{index===0?'Today':index===1?'Tomorrow':formatProjectDate(row.day).split(' ').slice(0,2).join(' ')}</Text>
     <Text style={[styles.count,{color:tone.ink}]}>{row.count}</Text>{selected&&<Text style={[styles.selectedLabel,{color:tone.ink}]}>✓ Selected</Text>}
    </Pressable>;
   })}
  </View>
  {active&&<View style={styles.detail}>
   <Text accessibilityRole="header" style={styles.subtitle}>{formatProjectDate(active.day)} · {active.count} {active.count===1?'question':'questions'}</Text>
   {!active.rows.length&&<Text style={styles.copy}>No saved recall is due on this date.</Text>}
   {active.rows.slice(0,limit).map((row,index)=><Pressable key={row.id} accessibilityRole="button"
      accessibilityLabel={(active.day===today?'Review':'Practise early')+' '+(index+1)+': '+row.title}
      disabled={disabled} accessibilityState={{disabled}} onPress={()=>onOpen(row.id,active.day)}
      style={({pressed})=>[styles.row,pressed&&art.pressed,disabled&&styles.disabled]}>
     <View style={styles.rowCopy}><Text style={styles.rowTitle}>{row.title}</Text><Text style={styles.rowMeta}>{row.due} {active.day===today?'due today':'scheduled'} · {row.kind==='exam'?'Exam':'Project'}</Text></View>
     <Text style={styles.action}>{active.day===today?'Review ›':'Early ›'}</Text>
    </Pressable>)}
   {active.rows.length>limit&&<Pressable accessibilityRole="button" disabled={disabled} onPress={()=>setLimit(value=>value+20)} style={styles.row}><Text style={styles.action}>Show more ({active.rows.length-limit})</Text></Pressable>}
   {active.day!==today&&active.rows.length>0&&<Text style={styles.copy}>Practising early is optional. Questions not due yet keep their saved review dates.</Text>}
  </View>}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderRadius:12,borderColor:blue.paperBorder,borderWidth:1,padding:12,gap:9},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:.9,color:blue.secondary},title:{fontSize:18,fontWeight:'800',color:blue.ink},subtitle:{fontSize:15,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},summary:{backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,borderRadius:9,padding:9,gap:4},summaryCount:{fontSize:15,fontWeight:'800',color:semantic.plan.ink},summaryCopy:{fontSize:12,lineHeight:17,color:semantic.plan.ink},days:{flexDirection:'row',flexWrap:'wrap',gap:6},
 day:{...buttons.tile,flexBasis:'22%',flexGrow:1,minWidth:0,minHeight:64,alignItems:'center',justifyContent:'center',paddingHorizontal:3,paddingVertical:5,gap:1},selectedDay:{borderWidth:2},selectedLabel:{fontSize:10,fontWeight:'800',textAlign:'center'},
 dayLabel:{fontSize:12,fontWeight:'700',textAlign:'center'},count:{fontSize:19,fontWeight:'800'},
 detail:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:10,gap:8},row:{...buttons.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.border,flexDirection:'row',alignItems:'center',minHeight:52,padding:9,gap:8},
 rowCopy:{flex:1,minWidth:0,gap:2},rowTitle:{color:semantic.plan.ink,fontWeight:'800',fontSize:15},rowMeta:{color:semantic.plan.ink,fontSize:12,lineHeight:17},action:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},disabled:{opacity:.5}
});
