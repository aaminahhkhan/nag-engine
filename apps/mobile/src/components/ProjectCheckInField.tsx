import {useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,validProjectDate} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {theme} from '../theme/theme';

/** Explicit optional follow-up, in the existing reviewed card editor.
 * No alarm or deadline creation; closing the disclosure keeps the draft. */
export default function ProjectCheckInField({value='',today,disabled,onChange,initialOpen=false}:{
 value?:string;today:string;disabled:boolean;onChange:(value:string)=>void;initialOpen?:boolean;
}){
 const s=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [open,setOpen]=useState(initialOpen||!!value);
 const tomorrow=validProjectDate(today)?new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10):null;
 return <View style={s.root} testID="project-check-in-field">
  <Pressable accessibilityRole="button" accessibilityLabel="X check-in date" accessibilityState={{expanded:open,disabled}} aria-expanded={open} disabled={disabled} onPress={()=>setOpen(v=>!v)}
   style={({pressed})=>[s.disclosure,disabled&&s.disabled,pressed&&art.pressed]}>
   <View style={s.summary}><Text style={s.title}>X check-in (optional)</Text><Text style={s.caption}>{value&&validProjectDate(value)?formatProjectDate(value):value?'Review your date':'A follow-up, not a deadline'}</Text></View>
   <Text style={s.symbol}>{open?'−':'+'}</Text>
  </Pressable>
  {open&&<View style={s.fields}>
   <Text style={s.caption}>With X reminders on, he can ask how it is going in your daily check-in on this date. No task, reward or phone alert.</Text>
   <TextInput accessibilityLabel="Follow-up date" value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} maxLength={10} editable={!disabled} style={s.input}/>
   <View style={s.choices}>
    {([{label:'Today',date:today},{label:'Tomorrow',date:tomorrow},{label:'Clear',date:''}]).map(choice=>{
     const selected=!!value&&value===choice.date,blocked=disabled||choice.date===null||choice.date!==''&&!validProjectDate(choice.date);
     return <Pressable key={choice.label} accessibilityRole="button" accessibilityLabel={choice.label+' check-in'} accessibilityState={{disabled:blocked,selected}} aria-pressed={selected} disabled={blocked} onPress={()=>onChange(choice.date??'')}
      style={({pressed})=>[s.choice,selected&&s.selected,blocked&&s.disabled,pressed&&art.pressed]}><Text numberOfLines={1} style={[s.choiceLabel,selected&&s.selectedLabel]}>{choice.label}</Text></Pressable>;
    })}
   </View>
   {!!value&&validProjectDate(value)&&validProjectDate(today)&&value<today&&<Text style={s.caption}>This date has passed. Keep it as a saved date, choose a new day, or clear it.</Text>}
  </View>}
 </View>;
}
const base=StyleSheet.create({
 root:{borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,borderRadius:9},
 disclosure:{minHeight:48,paddingHorizontal:10,paddingVertical:7,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},summary:{flex:1,minWidth:0,gap:2},
 title:{color:semantic.care.ink,fontSize:14,lineHeight:19,fontWeight:'800'},caption:{color:semantic.care.ink,fontSize:12,lineHeight:18},symbol:{color:semantic.care.ink,fontSize:22,fontWeight:'700'},
 fields:{paddingHorizontal:10,paddingBottom:10,gap:8},input:{borderWidth:1,borderColor:semantic.care.border,borderRadius:7,backgroundColor:theme.colors.surface,color:theme.colors.textPrimary,fontSize:15,minHeight:44,paddingHorizontal:10,paddingVertical:8},
 choices:{flexDirection:'row',gap:6},choice:{flex:1,minWidth:44,minHeight:44,borderWidth:1,borderColor:semantic.care.border,borderRadius:7,backgroundColor:theme.colors.surface,alignItems:'center',justifyContent:'center',paddingHorizontal:3},choiceLabel:{color:semantic.care.ink,fontSize:12,fontWeight:'700'},selected:{backgroundColor:semantic.care.ink,borderColor:semantic.care.ink,borderWidth:2},selectedLabel:{color:semantic.care.surface},disabled:{opacity:0.55},
});
