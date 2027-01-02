import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {companionUnlocked,equippedPlayerCompanion,parseCompanionReceipt,playerCompanionLevel,playerCompanions,type PlayerCompanionId} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import PlayerCompanionArt from './PlayerCompanionArt';
export default function PlayerCompanionShelf({owner,state,onChanged,onBusyChange}:{owner:string;state:UserStateData|null;onChanged:()=>void;onBusyChange?:(busy:boolean)=>void}){
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

 const level=state?.title_level_reached,selected=equippedPlayerCompanion(state?.equipped_companion,level)?.id??null;
 const [saved,setSaved]=useState({level,companion:selected}),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!lock.current)setSaved({level,companion:selected})},[level,selected]);
 const choose=async(companion:PlayerCompanionId|null)=>{
  if(lock.current||!supabase||!companionUnlocked(saved.level))return;
  lock.current=true;onBusyChange?.(true);setBusy(true);setNotice('');
  try{
   const before=await supabase.auth.getSession();if(!mounted.current||before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('equip_lifequest_companion',{p_companion:companion,p_expected_companion:saved.companion,expected_owner:owner});
   const next=parseCompanionReceipt(data,owner);if(error||!next||(next.outcome==='equipped'&&next.companion!==companion))throw Error('Unconfirmed companion');
   const after=await supabase.auth.getSession();if(!mounted.current||after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
   setSaved(next);setNotice(next.outcome==='equipped'?(companion?'Study companion selected. X is still here.':'Study companion turned off.'):next.outcome==='changed'?'Your companion changed elsewhere. Choose again.':'This companion is still locked.');
  }catch{if(mounted.current)setNotice('Couldn’t confirm your companion. Refresh and try again.');}
  finally{lock.current=false;if(mounted.current){setBusy(false);onChanged();onBusyChange?.(false);}}
 };
 const unlocked=companionUnlocked(saved.level);
 return <View style={styles.panel} testID="player-companion-shelf">
  <View style={styles.headingRow}><Text accessibilityRole="header" style={styles.heading}>Study companions</Text><Text style={styles.badge}>{unlocked?'Unlocked':saved.level===undefined?'Loading…':`Lv. ${playerCompanionLevel}`}</Text></View>
  <Text style={styles.body}>Choose a gentle voice for study alerts you already enabled. X still handles your tasks and his room.</Text>
  <View style={styles.grid}>{playerCompanions.map(c=>{const active=saved.companion===c.id;return <View key={c.id} style={[styles.card,active&&styles.selected]}>
   <View style={styles.stage}><View style={styles.floor}/><PlayerCompanionArt id={c.id} scale={4}/></View><Text style={styles.name}>{c.name}</Text><Text style={[styles.body,styles.detail]}>{c.detail}</Text>
   {active?<Text style={styles.badge}>Study voice selected</Text>:unlocked?<Pressable accessibilityRole="button" accessibilityLabel={'Choose companion '+c.name} disabled={busy} onPress={()=>void choose(c.id)} style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Choose</Text></Pressable>:<Text style={styles.badge}>Earn with XP</Text>}
  </View>})}</View>
  {unlocked&&saved.companion&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void choose(null)} style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Turn off companion</Text></Pressable>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
  {saved.companion&&<Text style={styles.xLine}>X: “fine. a little company won’t hurt.”</Text>}
  <Text style={styles.hint}>No extra notifications, costs, or trust changes. Quiet hours and your notification permissions still apply.</Text>
 </View>;
}
const styles=StyleSheet.create({panel:{backgroundColor:'#f5ecd7',borderWidth:1,borderColor:'#b7a5a5',borderRadius:14,padding:13,gap:10},headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},heading:{fontSize:19,fontWeight:'800',color:'#2d2741',flex:1},badge:{color:'#634d71',fontWeight:'700',fontSize:12},body:{fontSize:13,lineHeight:19,color:'#5f506b'},detail:{flex:1},grid:{flexDirection:'row',gap:8},card:{flex:1,minWidth:0,backgroundColor:'#fff8e9',borderColor:'#d4c1b5',borderWidth:1,borderRadius:10,padding:8,gap:5},selected:{borderColor:'#8b5f8c',borderWidth:2},stage:{backgroundColor:'#d8cde5',borderRadius:8,alignItems:'center',justifyContent:'center',padding:5,overflow:'hidden',minHeight:80},floor:{position:'absolute',bottom:7,width:'80%',height:12,backgroundColor:'#b5a6c7',borderRadius:10},name:{fontSize:15,fontWeight:'800',color:'#392b46'},hint:{fontSize:12,lineHeight:18,color:'#5f506b'},xLine:{color:'#f8ecd8',backgroundColor:'#493e62',borderRadius:9,padding:9,fontSize:13,lineHeight:19},button:{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:6},buttonText:{fontSize:13,fontWeight:'700',color:'#fff2d6'},disabled:{opacity:.55}});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
