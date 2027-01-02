import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {xToneName,xTonePreviewTrust,xToneSamples,type XTone,type XToneScenario,type UserState} from '@foundation/core';
import XPortrait from './XPortrait';
import FocusedSectionTabs from './FocusedSectionTabs';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const tones=[1,2,3] as const;
const scenarios=[
 {id:'task',label:'Task',accessibleLabel:'Task reminder example'},
 {id:'poke',label:'Poke',accessibleLabel:'Single poke example'},
 {id:'encourage',label:'Chat',accessibleLabel:'Encouragement example'},
] as const;
const situation:Record<XToneScenario,string>={task:'A fictional task, “Read a chapter”, is due.',poke:'You give X one friendly tap.',encourage:'You ask X for encouragement.'};

export default function XTonePreview({initialTone,trust,gender,busy,onUse}:{initialTone:XTone;trust:number|null|undefined;gender:UserState['gender'];busy:boolean;onUse:(tone:XTone)=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [tone,setTone]=useState<XTone>(initialTone),[scenario,setScenario]=useState<XToneScenario>('task'),[index,setIndex]=useState(0);
 const samples=useMemo(()=>xToneSamples(scenario,tone,trust,gender),[scenario,tone,trust,gender]);
 const display=samples[index%samples.length]??null,exampleTrust=xTonePreviewTrust(trust);
 return <View style={s.root} testID="x-tone-preview">
  <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={s.intro}>
    <Text accessibilityRole="header" style={s.title}>How should X talk?</Text>
    <Text style={s.copy}>Try his actual reply styles before choosing. Timing and reminder permissions stay the same.</Text>
   </View>
   <View accessibilityRole="radiogroup" accessibilityLabel="Preview intensity" style={s.row}>{tones.map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={xToneName(value)+' tone preview'} accessibilityState={{checked:tone===value}} aria-checked={tone===value} onPress={()=>{setTone(value);setIndex(0);}} style={({pressed})=>[s.choice,tone===value&&buttons.selected,pressed&&buttons.pressed]}><Text style={[s.choiceText,tone===value&&buttons.selectedLabel]}>{tone===value?'✓ ':''}{xToneName(value)}</Text></Pressable>)}</View>
   <View style={s.panel}>
    <Text style={s.kicker}>FICTIONAL EXAMPLE · {xToneName(tone).toUpperCase()}</Text>
    <FocusedSectionTabs label="Example situation" sections={scenarios} selected={scenario} onSelect={value=>{setScenario(value);setIndex(0);}} paper/>
    <Text style={s.copy}>{situation[scenario]}</Text>
    <View style={s.characterRow}>
     <View style={s.avatar}><XPortrait size={44} testID="tone-preview-portrait"/><Text style={s.avatarLabel}>X</Text></View>
     <View style={s.bubble}><Text accessibilityLiveRegion="polite" testID="x-tone-sample" style={s.line}>{display?.text??'No matching example is available.'}</Text></View>
    </View>
    <View style={s.sampleFooter}>
     <Text style={s.count} testID="x-tone-sample-count">{samples.length>0?'Example '+(index%samples.length+1)+' of '+samples.length:'No examples'}</Text>
     <Pressable accessibilityRole="button" accessibilityLabel="Another example" disabled={samples.length<2} accessibilityState={{disabled:samples.length<2}} onPress={()=>setIndex(n=>(n+1)%samples.length)} style={({pressed})=>[s.next,samples.length<2&&s.disabled,pressed&&buttons.pressed]}><Text style={s.nextText}>Another ↻</Text></Pressable>
    </View>
   </View>
   <Text style={s.caption} testID="x-tone-trust">{exampleTrust.fromSaved?'Examples use saved Trust '+exampleTrust.trust+' at opening.':'Saved Trust is unavailable; examples use a new-acquaintance setting.'} Real replies also depend on context and recent interactions.</Text>
   <Text style={s.caption}>Preview only. No real chat, poke, notification, task or reward is created.</Text>
  </ScrollView>
  <View style={s.footer}>
   <Pressable accessibilityRole="button" accessibilityLabel={'Use '+xToneName(tone)+' tone'} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>onUse(tone)} style={({pressed})=>[s.primary,busy&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>Use {xToneName(tone)} tone</Text></Pressable>
   <Text style={s.footerNote}>Returns to Settings. Save changes to apply.</Text>
  </View>
 </View>;
}

const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,gap:8},scroll:{flex:1},content:{gap:9,paddingBottom:8},
 intro:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:10,gap:4},
 title:{fontSize:19,lineHeight:23,fontWeight:'800',color:semantic.care.ink},
 copy:{fontSize:13,lineHeight:18,color:blue.secondary},row:{flexDirection:'row',gap:5},choice:{...art.tile,flex:1,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',padding:3},choiceText:{...art.label,fontSize:12,textAlign:'center'},
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:9,gap:9},
 kicker:{fontSize:10,letterSpacing:.6,fontWeight:'800',color:semantic.plan.ink},
 characterRow:{flexDirection:'row',gap:7,alignItems:'center'},avatar:{alignItems:'center',gap:2},avatarLabel:{fontSize:11,fontWeight:'800',color:blue.ink},
 bubble:{flex:1,minWidth:0,borderRadius:8,borderWidth:1,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,padding:10,minHeight:60,justifyContent:'center'},
 line:{color:semantic.plan.ink,fontWeight:'700',fontSize:16,lineHeight:23},
 sampleFooter:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},count:{color:blue.secondary,fontSize:12},next:{...art.tile,minHeight:44,minWidth:100,alignItems:'center',justifyContent:'center',paddingHorizontal:7},nextText:{...art.label,fontSize:12},
 caption:{fontSize:12,lineHeight:17,color:blue.secondary,paddingHorizontal:3},
 footer:{gap:3},primary:{...art.primary,minHeight:46,alignItems:'center',justifyContent:'center',paddingHorizontal:8},footerNote:{fontSize:11,lineHeight:16,textAlign:'center',color:blue.secondary},disabled:{opacity:.55},
});
