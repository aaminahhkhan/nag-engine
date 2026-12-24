import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {type ProjectBriefRequest,type ProjectBriefRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function ProjectBriefPanel({request,rows,stale,onOpen,onClose}:{request:ProjectBriefRequest;rows:ProjectBriefRow[];stale:boolean;onOpen:(id:string)=>void;onClose:()=>void}){
 const [limit,setLimit]=useState(6),[expanded,setExpanded]=useState<string|null>(null);
 const s=usePaletteStyles(paletteBase_styles),art=usePaletteStyles(paletteBase_buttons);
 const action=(label:string,run:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={({pressed})=>[s.button,pressed&&art.pressed]}><Text style={art.label}>{label}</Text></Pressable>;
 const heading=request.title?'Saved card matches':request.completed?'Completed cards':request.kind==='exam'?'Your exams':request.kind==='project'?'Your projects':'Your saved deadlines and cards';
 return <View testID="chat-project-brief" style={s.panel}>
  <Text accessibilityRole="header" style={s.heading}>{heading}</Text>
  <Text style={s.copy}>Only your saved cards. Nothing is added, moved or marked.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={s.copy}>Your saved cards or profile changed. Ask again when they are ready.</Text>:<>
   <Text style={s.copy}>{rows.length} {rows.length===1?'card':'cards'}{request.title&&rows.length>1?' · Same name; choose the right card.':''}</Text>
   {!rows.length&&<Text style={s.copy}>{request.title?'No card matches that exact saved name.':'No cards match this view yet.'}</Text>}
   {rows.slice(0,limit).map((row,index)=><View key={row.id} style={s.card}>
    <Text style={s.name}>{row.title}</Text>
    <Text style={s.meta}>{row.kind==='exam'?'Exam':'Project'} · {row.complete?'Marked complete':'Open'}</Text>
    <Text style={s.copy}>{row.dueLabel}</Text>
    {!row.complete&&<Text style={s.copy}>{row.nextStep?'Next step: '+row.nextStep:'No next step saved'}</Text>}
    {!!row.study&&<Text style={s.copy}>{row.study}</Text>}
    {!!row.learning&&<Text style={s.copy}>{row.learning}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={'Saved history for '+row.title+', card '+(index+1)} accessibilityState={{expanded:expanded===row.id}} style={s.history} onPress={()=>setExpanded(v=>v===row.id?null:row.id)}>
     <Text style={s.meta}>{row.progressCount} saved progress {row.progressCount===1?'entry':'entries'} {expanded===row.id?'−':'+'}</Text>
    </Pressable>
    {expanded===row.id&&<Text style={s.copy}>{row.recentProgress?'Most recent: '+row.recentProgress.date+' · '+row.recentProgress.note:'No dated progress recorded yet.'}</Text>}
    {action('Open '+row.title+' · card '+(index+1),()=>onOpen(row.id))}
   </View>)}
   {rows.length>limit&&action('Show more cards',()=>setLimit(v=>v+6))}
  </>}
  {action('Close card overview',onClose)}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink},name:{fontSize:15,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},meta:{fontSize:12,fontWeight:'700',color:blue.violet,lineHeight:18},
 card:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:5},
 history:{minHeight:44,justifyContent:'center',paddingVertical:4},
 button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignSelf:'flex-start'}
});
const paletteBase_styles=styles,paletteBase_buttons=buttons;
