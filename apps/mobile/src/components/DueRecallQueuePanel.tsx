import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type DueRecallRow,type MissedRecallRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function DueRecallQueuePanel({rows,disabled,onOpen,mode="due",unverified=0}:{
 rows:readonly (DueRecallRow|MissedRecallRow)[];mode?:"due"|"missed";unverified?:number;disabled:boolean;onOpen:(id:string)=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [limit,setLimit]=useState(20);
 const missed=mode==="missed",count=(row:DueRecallRow|MissedRecallRow)=>"missed"in row?row.missed:row.due;
 const total=rows.reduce((n,row)=>n+count(row),0);
 return <View testID={missed?"missed-recall-queue":"due-recall-queue"} style={styles.panel}>
  <Text style={styles.eyebrow}>STUDY WITH X</Text>
  <Text accessibilityRole="header" style={styles.title}>{missed?'Questions to revisit':"Today's recall queue"}</Text>
  <View style={[styles.summary,total?styles.pending:styles.clear]}><Text style={[styles.summaryCount,{color:total?semantic.pending.ink:semantic.care.ink}]}>{total?total+(missed?' to revisit across ':' due across ')+rows.length+(rows.length===1?' saved card.':' saved cards.'):missed?'No matching missed results to revisit.':'Nothing is due on active cards today.'}</Text>
  <Text style={[styles.copy,{color:total?semantic.pending.ink:semantic.care.ink}]}>{missed?'Based on your last saved answer for each current question, not your overall ability. Early practice does not change future review dates.':total?'Choose a card when you have time. You decide when to start and log a round.':'Your saved schedules stay as they are. You can practise early from the card itself.'}</Text>{missed&&!!unverified&&<Text style={[styles.copy,{color:semantic.pending.ink}]}>{unverified} saved {unverified===1?'card could':'cards could'} not be checked.</Text>}</View>
  {rows.slice(0,limit).map((row,index)=><Pressable key={row.id} accessibilityRole="button" accessibilityLabel={(missed?'Review missed card ':'Review due card ')+(index+1)+': '+row.title}
    accessibilityState={{disabled}} disabled={disabled} onPress={()=>onOpen(row.id)} style={({pressed})=>[styles.row,pressed&&art.pressed,disabled&&styles.disabled]}>
     <View style={styles.rowCopy}><Text style={styles.rowTitle}>{row.title}</Text>
      <Text style={styles.rowMeta}>{row.kind==='exam'?'Exam':'Project'} · {row.deadline?formatProjectDate(row.deadline):'No deadline'}</Text>
      <Text style={styles.dueChip}>{count(row)} {missed?'to revisit':'due'} · {row.total} saved</Text>
     </View><Text style={styles.action}>Review ›</Text>
  </Pressable>)}
  {rows.length>limit&&<Pressable accessibilityRole="button" disabled={disabled} onPress={()=>setLimit(value=>value+20)} style={[styles.row,disabled&&styles.disabled]}><Text style={styles.action}>{missed?'Show more missed cards':'Show more due cards'} ({rows.length-limit})</Text></Pressable>}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderRadius:12,borderColor:blue.paperBorder,borderWidth:1,padding:12,gap:8},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:.9,color:blue.secondary},title:{fontSize:18,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},summary:{padding:9,gap:4,borderWidth:1,borderRadius:9},pending:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},clear:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},summaryCount:{fontSize:17,fontWeight:'800'},dueChip:{alignSelf:'flex-start',fontSize:12,fontWeight:'800',color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderRadius:5,paddingHorizontal:6,paddingVertical:3},
 row:{...buttons.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.border,flexDirection:'row',alignItems:'center',minHeight:56,padding:10,gap:8},
 rowCopy:{flex:1,minWidth:0,gap:3},rowTitle:{fontSize:15,fontWeight:'800',color:semantic.plan.ink},
 rowMeta:{fontSize:12,lineHeight:17,color:semantic.plan.ink},action:{color:semantic.plan.ink,fontWeight:'800',fontSize:13},
 disabled:{opacity:.5}
});
