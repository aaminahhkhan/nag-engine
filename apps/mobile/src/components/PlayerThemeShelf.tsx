import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {equippedPlayerTheme,parseOwnedPlayerStyles,parsePlayerThemeReceipt,playerThemes,type PlayerThemeId} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {playerPalette,usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';

export default function PlayerThemeShelf({owner,state,onChanged,onShop,onBusyChange}:{owner:string;state:UserStateData|null;onChanged:()=>void;onBusyChange?:(busy:boolean)=>void;onShop?:()=>void}){
 const styles=usePaletteStyles(baseStyles);
 const themedButtons=usePaletteStyles(buttonArt);
 const [saved,setSaved]=useState({level:state?.title_level_reached,theme:state?.equipped_theme??null,owned:parseOwnedPlayerStyles(state?.player_style_owned??[])??[]});
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!lock.current)setSaved({level:state?.title_level_reached,theme:state?.equipped_theme??null,owned:parseOwnedPlayerStyles(state?.player_style_owned??[])??[]})},[state?.title_level_reached,state?.equipped_theme,state?.player_style_owned]);
 async function choose(id:PlayerThemeId|null){
  if(lock.current||!supabase||saved.level===undefined)return;
  lock.current=true;onBusyChange?.(true);setBusy(true);setNotice('');
  try{
   const before=await supabase.auth.getSession();
   if(!mounted.current||before.error||before.data.session?.user.id!==owner)throw Error();
   const {data,error}=await supabase.rpc('equip_lifequest_theme',{p_theme:id,p_expected_theme:saved.theme,expected_owner:owner});
   const receipt=parsePlayerThemeReceipt(data,owner,id);
   if(error||!receipt)throw Error();
   const after=await supabase.auth.getSession();
   if(!mounted.current||after.error||after.data.session?.user.id!==owner)throw Error();
   setSaved({level:receipt.level,theme:receipt.theme,owned:receipt.owned});
   setNotice(receipt.outcome==='equipped'?'Theme saved.':receipt.outcome==='changed'?'Theme changed elsewhere. Choose again.':'That theme has not been earned yet.');
  }catch{if(mounted.current)setNotice('Could not confirm the theme change. Refresh and try again.');}
  finally{lock.current=false;if(mounted.current){setBusy(false);onChanged();onBusyChange?.(false);}}
 }
 const active=equippedPlayerTheme(saved.theme,saved.level,saved.owned)?.id??null;
 const options=[{id:null,name:'Blue Hour',level:1,detail:'The original warm violet evening.',cost:0},...playerThemes];
 return <View style={styles.panel} testID="player-theme-shelf">
  <Text accessibilityRole="header" style={styles.heading}>Themes</Text>
  <Text style={styles.body}>Choose the colors of your LifeQuest screens. Themes do not change the room art or rewards.</Text>
  {options.map(t=>{
   const palette=playerPalette(t.id),earned=t.id===null?saved.level!==undefined:!!equippedPlayerTheme(t.id,saved.level,saved.owned),selected=t.id===active;
   return <View key={t.id??'blue_hour'} style={[styles.card,selected&&styles.selected]}>
    <View style={styles.row}>
     <View style={[styles.swatch,{backgroundColor:palette.night,borderColor:palette.tileBorder}]}>
      <View style={[styles.previewPaper,{backgroundColor:palette.paper}]}/><View style={[styles.previewTile,{backgroundColor:palette.tile,borderColor:palette.tileBorder}]}/><View style={[styles.previewTile,{backgroundColor:palette.violet,borderColor:palette.tileBorder}]}/>
     </View>
     <View style={styles.info}><Text style={styles.title}>{t.name}</Text><Text style={styles.body}>{t.detail}</Text><Text style={styles.badge}>{selected?'Active':earned?(t.cost?'Owned':'Earned'):t.cost?t.cost+' Coins · Shop':'Lv. '+t.level}</Text></View>
    </View>
    {!earned&&t.cost>0&&onShop&&<Pressable accessibilityRole="button" onPress={onShop} style={({pressed})=>[styles.button,pressed&&themedButtons.pressed]}><Text style={styles.buttonText}>Browse theme styles</Text></Pressable>}
    {earned&&!selected&&<Pressable accessibilityRole="button" accessibilityLabel={'Use '+t.name+' theme'} disabled={busy} onPress={()=>void choose(t.id)} style={({pressed})=>[styles.button,busy&&styles.disabled,pressed&&themedButtons.pressed]}><Text style={styles.buttonText}>Use theme</Text></Pressable>}
   </View>
  })}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
 </View>
}
const baseStyles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:14,padding:13,gap:10},
 heading:{color:blue.ink,fontSize:19,fontWeight:'800'},body:{color:blue.secondary,fontSize:13,lineHeight:19},
 card:{backgroundColor:'#fff8e9',borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:10,gap:7},
 selected:{borderColor:blue.violet,borderWidth:2},row:{flexDirection:'row',gap:10,alignItems:'center'},info:{flex:1,gap:4},
 title:{fontSize:16,fontWeight:'800',color:blue.ink},badge:{fontSize:12,fontWeight:'700',color:blue.secondary},
 swatch:{width:62,height:64,borderWidth:1,borderRadius:7,padding:5,flexDirection:'row',flexWrap:'wrap',gap:4},
 previewPaper:{width:'100%',height:26,borderRadius:3},previewTile:{flex:1,height:17,borderWidth:1,borderRadius:2},
 button:{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:9},
 buttonText:{...buttonArt.label,fontSize:14},disabled:{opacity:.55},
});
