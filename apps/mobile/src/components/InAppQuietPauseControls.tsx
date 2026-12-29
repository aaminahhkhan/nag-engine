import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {quietPauseMinutes,type QuietPauseMinutes} from '@foundation/core';
import type {useInAppQuietPause} from '../lib/useInAppQuietPause';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Controller=ReturnType<typeof useInAppQuietPause>;
export type QuietPauseEntry={minutes?:QuietPauseMinutes};
export default function InAppQuietPauseControls({quiet,entry,busy=false}:{quiet:Controller;entry?:QuietPauseEntry;busy?:boolean}){
 const art=usePaletteStyles(buttons),styles=usePaletteStyles(base);
 const [expanded,setExpanded]=useState(!!entry),[minutes,setMinutes]=useState<QuietPauseMinutes>(entry?.minutes??30);
 const active=quiet.phase==='active',clockIssue=quiet.phase==='clock-changed',disabled=busy||quiet.saving;
 const pausedNeedsReview=clockIssue||quiet.canReset||!quiet.ready&&!!quiet.error;
 return <View testID="in-app-quiet-controls" style={styles.panel}>
  <View style={styles.headingRow}>
   <View style={styles.grow}>
    <Text style={styles.title}>Quiet break with X</Text>
    <Text accessibilityLiveRegion="polite" style={styles.copy}>{active?'X is quiet for about '+quiet.remaining+' min.':quiet.saving?'Saving your quiet break…':pausedNeedsReview?'Quiet break needs checking.':!quiet.ready?'Checking this device…':'Pause automatic in-app nudges for a little while.'}</Text>
   </View>
   {!active&&!pausedNeedsReview&&quiet.ready&&<Pressable accessibilityRole="button" accessibilityLabel={expanded?'Close quiet break choices':'Take a quiet break'} accessibilityState={{expanded}} disabled={disabled}
    onPress={()=>setExpanded(value=>!value)} style={({pressed})=>[styles.disclosure,pressed&&art.pressed]}><Text style={styles.disclosureText}>{expanded?'Close ↑':'Take a break ↓'}</Text></Pressable>}
  </View>
  <Text style={styles.copy}>Only on this device. Your tasks, saved reminder settings and phone alerts stay as they are.</Text>
  {active&&<Pressable accessibilityRole="button" disabled={disabled} onPress={()=>void quiet.change(null)} style={({pressed})=>[styles.action,pressed&&art.pressed,disabled&&styles.disabled]}><Text style={styles.buttonText}>End quiet break</Text></Pressable>}
  {clockIssue&&<View style={styles.review}><Text style={styles.copy}>Your device clock changed. X will stay quiet until you end or check this break.</Text><Pressable accessibilityRole="button" disabled={disabled} onPress={()=>void quiet.change(null)} style={[styles.action,disabled&&styles.disabled]}><Text style={styles.buttonText}>End quiet break</Text></Pressable></View>}
  {quiet.canReset&&<View style={styles.review}><Text style={styles.copy}>The saved device preference could not be read. Reset only your quiet-break preference if you want to restore normal prompts.</Text><Pressable accessibilityRole="button" disabled={disabled} onPress={()=>void quiet.change(null)} style={[styles.action,disabled&&styles.disabled]}><Text style={styles.buttonText}>Reset quiet break</Text></Pressable></View>}
  {!!quiet.error&&<View style={styles.review}><Text accessibilityLiveRegion="polite" style={styles.copy}>{quiet.error}</Text><Pressable accessibilityRole="button" disabled={disabled} onPress={quiet.reload} style={[styles.action,disabled&&styles.disabled]}><Text style={styles.buttonText}>Check quiet break again</Text></Pressable></View>}
  {!active&&!pausedNeedsReview&&expanded&&quiet.ready&&<>
   <Text style={styles.copy}>Choose how long. X can still respond if you interact with him. Normal reminder settings apply when the break ends.</Text>
   <View accessibilityRole="radiogroup" accessibilityLabel="Quiet break length" style={styles.choices}>
    {quietPauseMinutes.map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={value+' minute quiet break'} accessibilityState={{checked:minutes===value,disabled}} aria-checked={minutes===value} disabled={disabled}
      onPress={()=>setMinutes(value)} style={({pressed})=>[styles.choice,minutes===value&&art.selected,pressed&&art.pressed,disabled&&styles.disabled]}><Text style={styles.choiceText}>{minutes===value?'✓ ':''}{value} min</Text></Pressable>)}
   </View>
   <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>void quiet.change(minutes)} style={({pressed})=>[styles.action,art.primary,pressed&&art.pressed,disabled&&styles.disabled]}><Text style={styles.buttonText}>Pause X for {minutes} min</Text></Pressable>
   <Text style={styles.copy}>This applies immediately. No profile Save needed.</Text>
  </>}
 </View>;
}

/** Bottom-edge status, only while active or an explicit local read issue
 * exists; this does not occupy the normal Home task/action hierarchy. */
export function InAppQuietPauseStrip({quiet,onReview,busy=false}:{quiet:Controller;onReview:()=>void;busy?:boolean}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const active=quiet.phase==='active',needsReview=quiet.phase==='clock-changed'||quiet.canReset||!quiet.ready&&!!quiet.error;
 if(!active&&!needsReview)return null;
 return <View testID="in-app-quiet-strip" style={styles.strip}>
  <View style={styles.grow}>
   <Text accessibilityLiveRegion="polite" style={styles.stripTitle}>{active?'X quiet · '+quiet.remaining+' min':'Quiet break needs checking'}</Text>
   <Text style={styles.copy}>In-app nudges only</Text>
  </View>
  <Pressable accessibilityRole="button" accessibilityLabel={active?'End quiet break':'Review quiet break'} disabled={busy||quiet.saving}
    onPress={active?()=>void quiet.change(null):onReview} style={({pressed})=>[styles.stripAction,pressed&&art.pressed,(busy||quiet.saving)&&styles.disabled]}>
   <Text style={styles.buttonText}>{active?'End break':'Review'}</Text>
  </Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border,borderWidth:1,borderRadius:8,padding:10,gap:8},
 headingRow:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
 grow:{flex:1,minWidth:120,gap:2},title:{color:meaning.care.ink,fontSize:16,lineHeight:21,fontWeight:'800'},
 copy:{fontSize:13,lineHeight:18,color:meaning.care.ink},disclosure:{minHeight:44,justifyContent:'center',paddingHorizontal:5},disclosureText:{color:meaning.care.ink,fontWeight:'800',fontSize:13},
 choices:{flexDirection:'row',gap:6},choice:{...buttons.tile,flex:1,minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:3},
 choiceText:{...buttons.label,fontSize:13},action:{...buttons.tile,alignItems:'center',justifyContent:'center',minHeight:44,paddingHorizontal:7},
 buttonText:{...buttons.label,fontSize:13,textAlign:'center'},disabled:{opacity:.55},
 review:{gap:7,padding:8,borderColor:meaning.pending.border,borderWidth:1,borderRadius:6,backgroundColor:meaning.pending.surface},
 strip:{backgroundColor:meaning.care.surface,borderTopColor:meaning.care.border,borderTopWidth:1,flexDirection:'row',alignItems:'center',paddingHorizontal:12,paddingVertical:5,gap:8},
 stripTitle:{fontSize:14,fontWeight:'800',color:meaning.care.ink},stripAction:{...buttons.tile,minHeight:44,minWidth:90,alignItems:'center',justifyContent:'center',paddingHorizontal:8},
});
