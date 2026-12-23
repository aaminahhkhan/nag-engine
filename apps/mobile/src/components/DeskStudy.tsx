import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DESK_SESSION_MINUTES } from '@foundation/core';
import { theme } from '../theme/theme';
import type { useDeskFocus } from '../lib/useDeskFocus';

export function deskClockText(seconds: number) {
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
}

export default function DeskStudy({focus,onReturnToRoom}: {
  focus:ReturnType<typeof useDeskFocus>; onReturnToRoom:()=>void;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  const [confirmStop,setConfirmStop]=useState(false);
  const {state,seconds,ready,saving,error,act}=focus;
  const playing=state.kind==='running'&&seconds>0;
  const paused=state.kind==='paused';
  const done=state.kind==='running'&&seconds===0;

  function action(label:string,callback:()=>void,main=false,key?:string) {
    return <Pressable key={key} accessibilityRole="button" disabled={!ready||saving} onPress={callback}
      style={[styles.action,main&&styles.primary,(!ready||saving)&&styles.disabled]}>
      <Text style={[styles.actionText,main&&styles.primaryText]}>{label}</Text>
    </Pressable>;
  }
  return <View style={styles.panel}>
    {!ready&&!error && <Text style={styles.copy}>Opening the desk…</Text>}
    {ready&&(state.kind==='idle'||state.kind==='bookmark') && <>
      {state.kind==='bookmark' && <Text accessibilityLiveRegion="polite" style={styles.copy}>
        {state.completed?'X marked the page. That’s enough for now.':'X saved your place. You can pick it up later.'}
      </Text>}
      <Text accessibilityRole="header" style={styles.title}>Study with X</Text>
      <Text style={styles.copy}>“I’m reading anyway. Want to sit with me a while?”</Text>
      <View style={styles.row}>{DESK_SESSION_MINUTES.map(minutes=>action(
        `Start ${minutes} min`,()=>{void act({kind:'start',minutes}).then(ok=>{if(ok)onReturnToRoom();});},true,String(minutes),
      ))}</View>
      {state.kind==='bookmark' && action('Put bookmark away',()=>void act({kind:'clear'}))}
    </>}
    {(playing||paused||done) && <>
      <Text accessibilityRole="header" style={styles.title}>{done?'Time’s up.':paused?'Taking a break':'Studying with X'}</Text>
      <Text style={styles.clock} accessibilityLabel={'Time remaining '+deskClockText(seconds)}>{deskClockText(seconds)}</Text>
      <Text style={styles.copy}>{done?'Leave a bookmark or close the desk. Nothing was logged.':
        paused?'X will keep your place.':'You can leave the room and the timer keeps running.'}</Text>
      {!confirmStop && <View style={styles.row}>
        {playing && action('Pause study',()=>void act({kind:'pause'}))}
        {paused && action('Resume study',()=>void act({kind:'resume'}),true)}
        {done ? action('Leave bookmark',()=>void act({kind:'acknowledge'}),true)
          : action('End study early',()=>setConfirmStop(true))}
        {action('Back to room',onReturnToRoom)}
      </View>}
      {confirmStop && <View style={styles.row}>
        <Text style={styles.copy}>End this timer and leave a bookmark?</Text>
        {action('End and bookmark',()=>{void act({kind:'stop'}).then(ok=>{if(ok)setConfirmStop(false);});},true)}
        {action('Keep session',()=>setConfirmStop(false))}
      </View>}
    </>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  </View>;
}
const styles=StyleSheet.create({
  panel:{gap:8,backgroundColor:'#f1e1bd',borderColor:'#ad8f60',borderWidth:1,borderRadius:8,padding:9},
  row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},
  title:{color:theme.colors.textPrimary,fontSize:17,fontWeight:'800'},
  copy:{color:theme.colors.textSecondary,fontSize:14,lineHeight:19},
  clock:{color:theme.colors.textPrimary,fontSize:27,fontWeight:'700',fontVariant:['tabular-nums']},
  action:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',paddingHorizontal:9 },
  actionText:{ ...buttonArt.label, fontSize:13 },
  primary:{ ...buttonArt.primary },
  primaryText:{ ...buttonArt.label },
  disabled:{opacity:.5},
  error:{color:theme.colors.errorText,fontWeight:'700'},
});

const paletteBase_styles=styles;
