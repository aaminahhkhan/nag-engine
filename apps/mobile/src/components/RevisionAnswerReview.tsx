import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {revisionAnswerPage,type RevisionAnswer,type RevisionAnswerFilter} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import FocusedSectionTabs from './FocusedSectionTabs';

export default function RevisionAnswerReview({answers,saved,initialMissed=false,disabled=false,onClose}:{answers:readonly RevisionAnswer[];saved:boolean;initialMissed?:boolean;disabled?:boolean;onClose?:()=>void}){
 const s=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [filter,setFilter]=useState<RevisionAnswerFilter>(initialMissed&&answers.some(a=>!a.recalled)?'missed':'all'),[page,setPage]=useState(0);
 const data=revisionAnswerPage(answers,filter,page);
 if(!data)return <Text accessibilityRole="alert" style={s.copy}>These answer details could not be verified.</Text>;
 const action=(label:string,display:string,onPress:()=>void,inactive=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:disabled||inactive}} disabled={disabled||inactive} onPress={onPress} style={({pressed})=>[s.action,(disabled||inactive)&&s.disabled,pressed&&buttons.pressed]}><Text style={s.actionText}>{display}</Text></Pressable>;
 return <View style={s.panel} testID="revision-answer-review">
   <Text accessibilityRole="header" style={s.title}>Your answers</Text>
   <Text style={s.copy}>{saved?'Original answers from this saved round. Question edits do not rewrite history.':'This round is not saved yet. Looking at answers does not change your review dates.'}</Text>
   <FocusedSectionTabs paper label="Filter round answers" sections={[{id:'all',label:'All '+data.total,accessibleLabel:'All answers'},{id:'missed',label:'Missed '+data.missed,accessibleLabel:'Missed answers'},{id:'successful',label:(answers.every(a=>!!a.question.choices)?'Correct ':answers.every(a=>!a.question.choices)?'Recalled ':'Success ')+data.successful,accessibleLabel:'Successful answers'}] as const} selected={filter} disabled={disabled} onSelect={v=>{setFilter(v);setPage(0);}}/>
   <Text accessibilityLiveRegion="polite" style={s.copy}>{data.matched?'Showing '+data.first+'–'+data.last+' of '+data.matched+' '+(data.matched===1?'answer':'answers'):'No answers in this filter.'}</Text>
   {data.pages>1&&<View style={s.row}>{action('Previous answer page','‹ Prev',()=>setPage(data.page-1),data.page===0)}<Text style={s.copy}>Page {data.page+1} of {data.pages}</Text>{action('Next answer page','Next ›',()=>setPage(data.page+1),data.page===data.pages-1)}</View>}
   {data.rows.map(({answer:a,number})=>{
    const tone=a.recalled?semantic.done:semantic.pending;
    return <View key={a.question.id} testID="revision-answer-row" style={[s.answer,{borderColor:tone.border,borderLeftColor:tone.ink}]}>
     <View style={s.row}><Text style={s.copy}>Question {number}</Text><Text style={[s.badge,{backgroundColor:tone.surface,color:tone.ink}]}>{a.question.choices?(a.recalled?'Correct choice':'Incorrect choice'):(a.recalled?'Remembered':'Needs another look')}</Text></View>
     <Text accessibilityRole="header" style={s.prompt}>{a.question.prompt}</Text>
     {a.question.choices&&a.selectedChoice!==undefined?<Text style={s.body}>Chose: {a.question.choices[a.selectedChoice]} · Correct: {a.question.answer}</Text>:<><Text style={s.body}>Answer: {a.question.answer}</Text><Text style={s.copy}>Self-checked recall · no typed answer recorded</Text></>}
     {!!a.question.explanation&&<View style={s.explanation}><Text style={s.body}>Explanation: {a.question.explanation}</Text></View>}
    </View>;
   })}
   {onClose&&action('Close answer review','Close review',onClose)}
 </View>;
}
const base=StyleSheet.create({
 panel:{gap:8,padding:9,borderRadius:9,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 title:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:12,lineHeight:18,color:blue.secondary},body:{fontSize:13,lineHeight:19,color:blue.ink},prompt:{fontSize:15,lineHeight:21,fontWeight:'800',color:blue.ink},
 row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},
 badge:{fontSize:12,fontWeight:'800',borderRadius:5,paddingVertical:3,paddingHorizontal:6},
 answer:{borderWidth:1,borderLeftWidth:4,borderRadius:8,backgroundColor:blue.paper,padding:8,gap:5},
 explanation:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:6,padding:7},
 action:{...art.tile,minWidth:48,minHeight:44,paddingHorizontal:8,justifyContent:'center',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},
 actionText:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},disabled:{opacity:.5}
});
