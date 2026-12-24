import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type RecallWeekDay} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function RecallWeekPanel({week,selectedDay,disabled,onSelectDay,onOpen}:{week:readonly RecallWeekDay[];selectedDay:string;disabled:boolean;onSelectDay:(day:string)=>void;onOpen:(id:string)=>void}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [limit,setLimit]=useState(20);
 const active=week.find(row=>row.day===selectedDay)??week[0],today=week[0]?.day;
 const total=week.reduce((n,row)=>n+row.count,0);
 return <View testID="recall-week" style={styles.panel}>
  <Text style={styles.eyebrow}>YOUR SAVED STUDY PLANS</Text>
  <Text accessibilityRole="header" style={styles.title}>Recall over the next 7 days</Text>
  <Text style={styles.copy}>{total?total+' question'+(total===1?'':'s')+' on the saved recall schedule.':'No questions are due in the next seven days.'}</Text>
  <Text style={styles.copy}>Overdue and unreviewed questions count once, today. Future dates may change after practice. Nothing is added to Agenda.</Text>
  <View style={styles.days}>
   {week.map((row,index)=>{
    const selected=active?.day===row.day;
    return <Pressable key={row.day} accessibilityRole="radio" accessibilityLabel={(index===0?'Today, ':'')+row.day+': '+row.count+(row.count===1?' question':' questions')}
     accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled}
     onPress={()=>{onSelectDay(row.day);setLimit(20);}} style={({pressed})=>[styles.day,selected&&art.selected,pressed&&art.pressed,disabled&&styles.disabled]}>
     <Text style={styles.dayLabel}>{index===0?'Today':index===1?'Tomorrow':formatProjectDate(row.day)}</Text>
     <Text style={styles.count}>{row.count}</Text>
    </Pressable>;
   })}
  </View>
  {active&&<View style={styles.detail}>
   <Text accessibilityRole="header" style={styles.subtitle}>{formatProjectDate(active.day)} · {active.count} {active.count===1?'question':'questions'}</Text>
   {!active.rows.length&&<Text style={styles.copy}>No saved recall is due on this date.</Text>}
   {active.rows.slice(0,limit).map((row,index)=><Pressable key={row.id} accessibilityRole="button"
      accessibilityLabel={(active.day===today?'Review':'Practise early')+' '+(index+1)+': '+row.title}
      disabled={disabled} accessibilityState={{disabled}} onPress={()=>onOpen(row.id)}
      style={({pressed})=>[styles.row,pressed&&art.pressed,disabled&&styles.disabled]}>
     <View style={styles.rowCopy}><Text style={styles.rowTitle}>{row.title}</Text><Text style={styles.rowMeta}>{row.due} {active.day===today?'due today':'scheduled'} · {row.kind==='exam'?'Exam':'Project'}</Text></View>
     <Text style={art.label}>{active.day===today?'Review ›':'Early ›'}</Text>
    </Pressable>)}
   {active.rows.length>limit&&<Pressable accessibilityRole="button" disabled={disabled} onPress={()=>setLimit(value=>value+20)} style={styles.row}><Text style={art.label}>Show more ({active.rows.length-limit})</Text></Pressable>}
   {active.day!==today&&active.rows.length>0&&<Text style={styles.copy}>Practising early is optional. Questions not due yet keep their saved review dates.</Text>}
  </View>}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderRadius:12,borderColor:blue.paperBorder,borderWidth:1,padding:12,gap:9},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:.9,color:blue.secondary},title:{fontSize:18,fontWeight:'800',color:blue.ink},subtitle:{fontSize:15,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},days:{flexDirection:'row',flexWrap:'wrap',gap:6},
 day:{...buttons.tile,width:'48%',flexGrow:1,minHeight:46,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:8,gap:5},
 dayLabel:{color:blue.cream,fontSize:12,fontWeight:'700',flex:1,minWidth:0},count:{color:blue.cream,fontSize:17,fontWeight:'800'},
 detail:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:10,gap:8},row:{...buttons.tile,flexDirection:'row',alignItems:'center',minHeight:52,padding:9,gap:8},
 rowCopy:{flex:1,minWidth:0,gap:2},rowTitle:{color:blue.cream,fontWeight:'800',fontSize:15},rowMeta:{color:blue.cream,fontSize:12,lineHeight:17},disabled:{opacity:.5}
});
