import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {equippedPlayerTitle,playerTitles,ownedPlayerTitles,type PlayerTitleId} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';

export default function PlayerTitleShelf({owner,state,onChanged,onBusyChange}:{owner:string;state:UserStateData|null;onChanged:()=>void;onBusyChange?:(busy:boolean)=>void}) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

 const [saved,setSaved]=useState({level:state?.title_level_reached,title:state?.equipped_title??null});
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!lock.current)setSaved({level:state?.title_level_reached,title:state?.equipped_title??null})},[state?.title_level_reached,state?.equipped_title]);
 const choose=async(id:PlayerTitleId|null)=>{
  if(lock.current||!supabase||saved.level===undefined)return;
  lock.current=true;onBusyChange?.(true);setBusy(true);setNotice('');
  try{
   const before=await supabase.auth.getSession();
   if(!mounted.current||before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('equip_lifequest_title',{p_title:id,p_expected_title:saved.title,expected_owner:owner});
   if(error||!data||data.owner_id!==owner||!Number.isSafeInteger(data.title_level_reached)||data.title_level_reached<1||!['equipped','changed','locked'].includes(data.outcome)||(data.equipped_title!==null&&!equippedPlayerTitle(data.equipped_title,data.title_level_reached))||(data.outcome==='equipped'&&data.equipped_title!==id))throw Error();
   const after=await supabase.auth.getSession();
   if(!mounted.current||after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
   setSaved({level:data.title_level_reached,title:data.equipped_title??null});
   setNotice(data.outcome==='equipped'?(id?'Title equipped. It will appear on Home.':'Title removed.'):data.outcome==='changed'?'Your title changed elsewhere. Choose again.':'That title hasn’t been earned yet.');
  }catch{if(mounted.current)setNotice('Couldn’t confirm the title change. Refresh and try again.');}
  finally{lock.current=false;if(mounted.current){setBusy(false);onChanged();onBusyChange?.(false);}}
 };
 const active=equippedPlayerTitle(saved.title,saved.level);
 const owned=ownedPlayerTitles(saved.level);
 return <View style={styles.panel} testID="player-title-shelf">
  <Text accessibilityRole="header" style={styles.heading}>Your titles</Text>
  <Text style={styles.body}>Earn titles as you level up. Choose one to display beside your name. No Coins needed.</Text>
  {saved.level===undefined&&<Text style={styles.body}>Waiting for your saved level…</Text>}
  {playerTitles.map(t=>{
   const earned=owned.some(x=>x.id===t.id),equipped=active?.id===t.id;
   return <View key={t.id} style={[styles.card,equipped&&styles.selected]}>
    <View style={styles.row}><Text style={styles.title}>{t.name}</Text><Text style={styles.badge}>{equipped?'Equipped':earned?'Earned':'Lv. '+t.level}</Text></View>
    <Text style={styles.body}>{t.detail}</Text>
    {earned&&!equipped&&<Pressable accessibilityRole="button" accessibilityLabel={'Equip title '+t.name} disabled={busy} onPress={()=>void choose(t.id)}
      style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Equip title</Text></Pressable>}
   </View>
  })}
  {active&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void choose(null)} style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Remove title</Text></Pressable>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
 </View>
}
const styles=StyleSheet.create({
 panel:{backgroundColor:'#f5ecd7',borderWidth:1,borderColor:'#b7a5a5',borderRadius:14,padding:13,gap:10},
 heading:{color:'#2d2741',fontSize:19,fontWeight:'800'},
 body:{color:'#5f506b',fontSize:13,lineHeight:19},
 card:{backgroundColor:'#fff8e9',borderWidth:1,borderColor:'#d4c1b5',borderRadius:10,padding:10,gap:7},
 selected:{borderColor:'#8b5f8c',borderWidth:2},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'space-between',alignItems:'center'},
 title:{fontSize:16,fontWeight:'800',color:'#392b46'},
 badge:{fontSize:12,fontWeight:'700',color:'#634d71'},
 button:{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:9},
 buttonText:{fontSize:14,fontWeight:'700',color:'#fff2d6'},
 disabled:{opacity:0.55},
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
