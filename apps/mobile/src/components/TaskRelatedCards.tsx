import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {ProjectTaskCardChoice} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function TaskRelatedCards({title,choices,disabled,onOpen}:{title:string;choices:readonly ProjectTaskCardChoice[];disabled:boolean;onOpen:(id:string)=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);const [open,setOpen]=useState(false);
 if(!choices.length)return null;
 return <View style={s.root} testID="agenda-related-cards">
  <Pressable accessibilityRole="button" accessibilityLabel={'Related cards for '+title} accessibilityState={{expanded:open,disabled}} disabled={disabled} onPress={()=>setOpen(v=>!v)} style={({pressed})=>[s.trigger,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={s.label}>{choices.length} related {choices.length===1?'card':'cards'} {open?'−':'+'}</Text></Pressable>
  {open&&<View style={s.list}><Text style={s.copy}>Saved links on this device. Opening a card does not change the task.</Text>{choices.map(choice=><Pressable key={choice.id} accessibilityRole="button" accessibilityLabel={'Open related '+choice.label} disabled={disabled} accessibilityState={{disabled}} style={({pressed})=>[s.choice,disabled&&s.disabled,pressed&&buttons.pressed]} onPress={()=>onOpen(choice.id)}><Text style={s.name}>{choice.title}</Text><Text style={s.copy}>{choice.kind==='exam'?'Exam':'Project'} · Open card →</Text></Pressable>)}</View>}
 </View>;
}
const styles=StyleSheet.create({
 root:{width:'100%',minWidth:0,gap:5,paddingVertical:3},trigger:{minHeight:44,alignSelf:'flex-start',minWidth:44,paddingHorizontal:10,justifyContent:'center',borderRadius:7,borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface},
 label:{fontSize:13,fontWeight:'800',color:semantic.care.ink},list:{padding:8,gap:6,borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,borderRadius:7},choice:{padding:8,minHeight:44,borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,gap:3},
 name:{fontSize:14,fontWeight:'800',color:blue.ink},copy:{fontSize:12,lineHeight:17,color:semantic.care.ink},disabled:{opacity:.5},
});
