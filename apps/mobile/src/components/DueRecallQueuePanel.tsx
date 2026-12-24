import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type DueRecallRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function DueRecallQueuePanel({rows,disabled,onOpen}:{
 rows:readonly DueRecallRow[];disabled:boolean;onOpen:(id:string)=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [limit,setLimit]=useState(20);
 const total=rows.reduce((n,row)=>n+row.due,0);
 return <View testID="due-recall-queue" style={styles.panel}>
  <Text style={styles.eyebrow}>STUDY WITH X</Text>
  <Text accessibilityRole="header" style={styles.title}>Today's recall queue</Text>
  <Text style={styles.copy}>{total?total+' due across '+rows.length+(rows.length===1?' saved card.':' saved cards.'):'Nothing is due on active cards today.'}</Text>
  <Text style={styles.copy}>{total?'Choose a card when you have time. You decide when to start and log a round.':'Your saved schedules stay as they are. You can practise early from the card itself.'}</Text>
  {rows.slice(0,limit).map((row,index)=><Pressable key={row.id} accessibilityRole="button" accessibilityLabel={'Review due card '+(index+1)+': '+row.title}
    accessibilityState={{disabled}} disabled={disabled} onPress={()=>onOpen(row.id)} style={({pressed})=>[styles.row,pressed&&art.pressed,disabled&&styles.disabled]}>
     <View style={styles.rowCopy}><Text style={styles.rowTitle}>{row.title}</Text>
      <Text style={styles.rowMeta}>{row.kind==='exam'?'Exam':'Project'} · {row.deadline?formatProjectDate(row.deadline):'No deadline'}</Text>
      <Text style={styles.rowMeta}>{row.due} due · {row.total} saved</Text>
     </View><Text style={styles.action}>Review ›</Text>
  </Pressable>)}
  {rows.length>limit&&<Pressable accessibilityRole="button" disabled={disabled} onPress={()=>setLimit(value=>value+20)} style={[styles.row,disabled&&styles.disabled]}><Text style={styles.action}>Show more due cards ({rows.length-limit})</Text></Pressable>}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderRadius:12,borderColor:blue.paperBorder,borderWidth:1,padding:12,gap:8},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:.9,color:blue.secondary},title:{fontSize:18,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},
 row:{...buttons.tile,flexDirection:'row',alignItems:'center',minHeight:56,padding:10,gap:8},
 rowCopy:{flex:1,minWidth:0,gap:3},rowTitle:{fontSize:15,fontWeight:'800',color:blue.cream},
 rowMeta:{fontSize:12,lineHeight:17,color:blue.cream},action:{...buttons.label,fontSize:13},
 disabled:{opacity:.5}
});
