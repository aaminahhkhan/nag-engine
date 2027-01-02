import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {characterUnlocked,equippedPlayerCharacter,parseCharacterReceipt,parseOwnedPlayerLooks,playerCharacterLevel,playerCharacters,type PlayerCharacterId} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import PlayerCharacterArt from './PlayerCharacterArt';
export default function PlayerCharacterShelf({owner,state,onChanged,onBusyChange}:{owner:string;state:UserStateData|null;onChanged:()=>void;onBusyChange?:(busy:boolean)=>void}){
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

 const level=state?.title_level_reached,owned=parseOwnedPlayerLooks(state?.player_look_owned??[])??[],selected=equippedPlayerCharacter(state?.equipped_character,level,owned)?.id??null;
 const ownershipKey=owned.join(',');
 const [saved,setSaved]=useState({level,character:selected,owned}),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!lock.current)setSaved({level,character:selected,owned})},[level,selected,ownershipKey]);
 const choose=async(character:PlayerCharacterId|null)=>{
  if(lock.current||!supabase||!characterUnlocked(saved.level)||(character!==null&&!equippedPlayerCharacter(character,saved.level,saved.owned)))return;
  lock.current=true;onBusyChange?.(true);setBusy(true);setNotice('');
  try{
   const before=await supabase.auth.getSession();
   if(!mounted.current||before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('equip_lifequest_character',{p_character:character,p_expected_character:saved.character,expected_owner:owner});
   const next=parseCharacterReceipt(data,owner);
   if(error||!next||(next.outcome==='equipped'&&next.character!==character))throw Error('Unconfirmed character');
   const after=await supabase.auth.getSession();
   if(!mounted.current||after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
   setSaved(next);setNotice(next.outcome==='equipped'?(character?'Your character is on Home.':'Character hidden.'):next.outcome==='changed'?'Your look changed elsewhere. Choose again.':'This character is still locked.');
  }catch{if(mounted.current)setNotice('Couldn’t confirm your character. Refresh and try again.');}
  finally{lock.current=false;if(mounted.current){setBusy(false);onChanged();onBusyChange?.(false);}}
 };
 const unlocked=characterUnlocked(saved.level);
 return <View style={styles.panel} testID="player-character-shelf">
  <View style={styles.headingRow}><Text style={styles.heading} accessibilityRole="header">Your character</Text><Text style={styles.badge}>{unlocked?'Unlocked':saved.level===undefined?'Loading…':`Lv. ${playerCharacterLevel}`}</Text></View>
  <Text style={styles.body}>{unlocked?'Choose a traveler look for Home. It belongs to you, not X.':'A little character of your own awaits as you level up.'}</Text>
  <View style={styles.grid}>{playerCharacters.filter(c=>c.cost===0||saved.owned.includes(c.id)).map(c=>{
   const equipped=saved.character===c.id;
   return <View style={[styles.card,equipped&&styles.equipped]} key={c.id}>
    <View style={styles.stage}><View style={styles.floor}/><PlayerCharacterArt character={c} scale={3}/></View>
    <Text style={styles.name}>{c.name}</Text><Text style={styles.body}>{equipped?'On Home':unlocked?(c.cost?'Owned look':'Free starter look'):'Earn with XP'}</Text>
    {unlocked&&!equipped&&<Pressable accessibilityRole="button" accessibilityLabel={'Choose '+c.name} disabled={busy} onPress={()=>void choose(c.id)} style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Choose</Text></Pressable>}
   </View>;
  })}</View>
  {unlocked&&saved.character&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void choose(null)} style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Hide character</Text></Pressable>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
  <Text style={styles.hint}>Starter looks are free. More looks are in the Shop. Study companions and X’s name are separate unlocks.</Text>
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:'#f5ecd7',borderWidth:1,borderColor:'#b7a5a5',borderRadius:14,padding:13,gap:10},headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},heading:{fontSize:19,fontWeight:'800',color:'#2d2741',flex:1},badge:{color:'#634d71',fontWeight:'700',fontSize:12},body:{fontSize:13,lineHeight:19,color:'#5f506b'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},card:{width:'48%',minWidth:0,backgroundColor:'#fff8e9',borderColor:'#d4c1b5',borderWidth:1,borderRadius:10,padding:8,gap:5},equipped:{borderColor:'#8b5f8c',borderWidth:2},stage:{backgroundColor:'#d8cde5',borderRadius:8,alignItems:'center',justifyContent:'center',padding:8,overflow:'hidden',minHeight:80},floor:{position:'absolute',bottom:3,width:'80%',height:13,backgroundColor:'#b7a7cb',borderRadius:10},name:{fontSize:14,fontWeight:'800',color:'#392b46'},hint:{fontSize:12,lineHeight:18,color:'#5f506b'},button:{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:6},buttonText:{fontSize:13,fontWeight:'700',color:'#fff2d6'},disabled:{opacity:.55}
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
