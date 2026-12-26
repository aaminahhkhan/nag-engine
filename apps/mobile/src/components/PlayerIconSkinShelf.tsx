import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {equippedPlayerIconSkin,parseOwnedPlayerStyles,parsePlayerIconReceipt,starlightIcons} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import PlayerStylePreview from './PlayerStylePreview';

export default function PlayerIconSkinShelf({owner,state,onChanged,onShop,onBusyChange}:{owner:string;state:UserStateData|null;onChanged:()=>void;onBusyChange?:(busy:boolean)=>void;onShop:()=>void}){
 const styles=usePaletteStyles(baseStyles),art=usePaletteStyles(buttons);
 const [saved,setSaved]=useState({level:state?.title_level_reached,skin:state?.equipped_icon_skin??null,owned:parseOwnedPlayerStyles(state?.player_style_owned??[])??[]});
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!lock.current)setSaved({level:state?.title_level_reached,skin:state?.equipped_icon_skin??null,owned:parseOwnedPlayerStyles(state?.player_style_owned??[])??[]});},[state?.title_level_reached,state?.equipped_icon_skin,state?.player_style_owned]);
 const active=!!equippedPlayerIconSkin(saved.skin,saved.level,saved.owned);
 const owned=!!equippedPlayerIconSkin(starlightIcons.id,saved.level,saved.owned);
 const choose=async(skin:typeof starlightIcons.id|null)=>{
  if(lock.current||!supabase||saved.level===undefined||(skin!==null&&!owned))return;
  lock.current=true;onBusyChange?.(true);setBusy(true);setNotice('');
  try{
   const before=await supabase.auth.getSession();if(!mounted.current||before.error||before.data.session?.user.id!==owner)throw Error();
   const {data,error}=await supabase.rpc('equip_lifequest_icon_skin',{p_skin:skin,p_expected_skin:saved.skin,expected_owner:owner});
   const result=parsePlayerIconReceipt(data,owner,skin);if(error||!result)throw Error();
   const after=await supabase.auth.getSession();if(!mounted.current||after.error||after.data.session?.user.id!==owner)throw Error();
   setSaved({level:result.level,skin:result.skin,owned:result.owned});
   setNotice(result.outcome==='equipped'?'Icons saved.':result.outcome==='changed'?'Icons changed elsewhere. Choose again.':'That icon set is not owned.');
  }catch{if(mounted.current)setNotice('Could not confirm the icon change. Refresh and try again.');}
  finally{lock.current=false;if(mounted.current){setBusy(false);onChanged();onBusyChange?.(false);}}
 };
 const action=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={({pressed})=>[styles.button,pressed&&art.pressed,busy&&styles.disabled]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <View style={styles.panel} testID="player-icon-shelf">
   <Text accessibilityRole="header" style={styles.heading}>Home icons</Text>
   <Text style={styles.body}>Change your Home navigation icons. This does not replace your phone’s launcher icon.</Text>
   <View style={styles.card}><Text style={styles.title}>Original icons</Text><Text style={styles.body}>{active?'Always available':'Active'}</Text>{active&&action('Use original icons',()=>void choose(null))}</View>
   <View style={styles.card}><View style={styles.row}><PlayerStylePreview id={starlightIcons.id}/><View style={styles.info}><Text style={styles.title}>{starlightIcons.name}</Text><Text style={styles.body}>{starlightIcons.detail}</Text><Text style={styles.body}>{active?'Active':owned?'Owned':starlightIcons.cost+' Coins · Shop'}</Text></View></View>
    {owned&&!active?action('Use Starlight icons',()=>void choose(starlightIcons.id)):!owned?action('Browse icon styles',onShop):null}
   </View>
   {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
 </View>;
}
const baseStyles=StyleSheet.create({panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:14,padding:12,gap:10},heading:{color:blue.ink,fontSize:19,fontWeight:'800'},body:{color:blue.secondary,fontSize:13,lineHeight:19},card:{backgroundColor:'#fff8e9',borderColor:blue.paperBorder,borderWidth:1,padding:10,borderRadius:10,gap:7},title:{fontSize:16,fontWeight:'800',color:blue.ink},row:{flexDirection:'row',alignItems:'center',gap:10},info:{flex:1,minWidth:0,gap:4},button:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},buttonText:{...buttons.label,textAlign:'center'},disabled:{opacity:.55}});
