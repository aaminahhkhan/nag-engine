import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Modal,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {characterUnlocked,parseOwnedPlayerLooks,parsePlayerLookPurchase,raincoatTraveler} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import PlayerCharacterArt from './PlayerCharacterArt';
export default function PlayerLookShop({owner,playerState,coins,level,onWallet,onCharacters}:{owner:string;playerState:UserStateData|null;coins:number;level:number;onWallet:(coins:number)=>void;onCharacters:()=>void}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [confirmedOwned,setConfirmedOwned]=useState(false),[review,setReview]=useState<{balance:number;cost:number}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const active=useRef(true),lock=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 const owned=confirmedOwned||!!parseOwnedPlayerLooks(playerState?.player_look_owned??[])?.includes(raincoatTraveler.id);
 const unlocked=level>=5&&characterUnlocked(playerState?.title_level_reached);
 const panel=usePanelKeyboard(review?'shop-item-preview':null,()=>{if(!lock.current)setReview(null);},String(owned)+':'+String(busy)+':'+String(review?.balance));
 const buy=async()=>{
  if(!review||lock.current||!supabase||owned||!unlocked||review.balance<review.cost)return;
  const shown=review;lock.current=true;setBusy(true);setError('');
  try{
   const before=await supabase.auth.getSession();if(!active.current||before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('buy_lifequest_player_look',{p_item:raincoatTraveler.id,p_expected_coins:shown.balance,p_expected_cost:shown.cost,expected_owner:owner});
   const result=parsePlayerLookPurchase(data,owner);
   if(error||!result||(result.outcome==='purchased'&&(result.price!==shown.cost||result.coins!==shown.balance-shown.cost)))throw Error('Unconfirmed wallet');
   const after=await supabase.auth.getSession();if(!active.current||after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
   if(result.owned.includes(raincoatTraveler.id))setConfirmedOwned(true);
   onWallet(result.coins);
   if(result.outcome==='wallet_changed'){setReview({...shown,balance:result.coins});setError('Your balance changed. Review the new amount before buying.');}
   else if(result.outcome==='price_changed'){setReview(null);setError('The shop price changed. Refresh the shop before trying.');}
   else if(result.outcome==='not_enough_coins'){setReview({...shown,balance:result.coins});setError('Not enough Coins yet.');}
   else if(result.outcome==='locked')setError('The shop is still locked.');
   else setReview({...shown,balance:result.coins});
  }catch{if(active.current)setError('Couldn’t confirm this purchase. Your collection and balance have not been changed here. Try again.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 };
 const action=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[styles.button,primary&&buttons.primary,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <View style={styles.section} testID="player-look-shop">
  <Text accessibilityRole="header" style={styles.heading}>Your character’s wardrobe</Text>
  <Text style={styles.intro}>A new look for your own traveler, not X.</Text>
  <View style={styles.card}>
   <View style={styles.display}><View style={styles.floor}/><PlayerCharacterArt character={raincoatTraveler} scale={4}/></View>
   <View style={styles.description}><Text style={styles.name}>{raincoatTraveler.name}</Text><Text style={styles.body}>A golden hood and blue scarf for rainy days.</Text><Text style={styles.cost}>{owned?'In collection':raincoatTraveler.cost+' Coins'}</Text>{action('Preview Raincoat traveler',()=>{setError('');setReview({balance:coins,cost:raincoatTraveler.cost});},false,true)}</View>
  </View>
  {!review&&!!error&&<Text accessibilityRole="alert" style={styles.outsideError}>{error}</Text>}
  {review&&<Modal visible transparent animationType="none" onRequestClose={()=>{if(!lock.current)setReview(null);}}>
   <View style={styles.backdrop}><View ref={panel} style={styles.dialog} accessibilityViewIsModal role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined} accessibilityLabel="Raincoat traveler preview">
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
     <View style={styles.topRow}><Text accessibilityRole="header" style={styles.name}>{raincoatTraveler.name}</Text><Text style={styles.cost}>{review.balance} Coins</Text></View>
     <View style={styles.largeDisplay}><View style={styles.floor}/><PlayerCharacterArt character={raincoatTraveler} scale={7}/></View>
     <Text style={styles.body}>An original hooded look for your Home character. Buying never equips it automatically or changes X’s outfit.</Text>
     {owned?<><Text style={styles.body}>Owned. Wear it from Your character in Achievements.</Text>{action('View your characters',()=>{setReview(null);onCharacters();},busy,true)}{action('Close look preview',()=>setReview(null),busy)}</>:<>
      <Text style={styles.name}>Buy for {review.cost} Coins?</Text><Text style={styles.body}>{!unlocked?'Unlock the shop at level 5.':review.balance<review.cost?`You need ${review.cost-review.balance} more Coins.`:`You’ll have ${review.balance-review.cost} Coins left.`}</Text>
      {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {action('Confirm look purchase',()=>void buy(),busy||!unlocked||review.balance<review.cost,true)}{action('Cancel look purchase',()=>setReview(null),busy)}
     </>}
    </ScrollView>
   </View></View>
  </Modal>}
 </View>;
}
const styles=StyleSheet.create({section:{gap:7},heading:{fontSize:19,fontWeight:'800',color:blue.gold,marginTop:8},intro:{color:blue.cream,lineHeight:20},card:{flexDirection:'row',backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderBottomWidth:4,borderRadius:12,padding:9,gap:10,alignItems:'stretch'},display:{width:94,backgroundColor:blue.tile,borderRadius:8,overflow:'hidden',alignItems:'center',justifyContent:'center',borderColor:blue.tileBorder,borderWidth:1},largeDisplay:{height:172,backgroundColor:blue.tile,borderRadius:9,alignItems:'center',justifyContent:'center',overflow:'hidden'},floor:{position:'absolute',bottom:12,width:'80%',height:13,backgroundColor:'#7c638e',borderRadius:10},description:{flex:1,minWidth:0,gap:6},name:{fontSize:16,color:blue.ink,fontWeight:'800'},body:{fontSize:13,lineHeight:19,color:blue.secondary},cost:{fontWeight:'800',color:blue.ink},button:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},buttonText:{...buttons.label,textAlign:'center'},disabled:{opacity:.55},topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'},backdrop:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#19182bd9',padding:14},dialog:{width:'100%',maxWidth:390,maxHeight:'94%',backgroundColor:blue.paper,borderRadius:14,borderWidth:1,borderColor:blue.paperBorder},content:{padding:14,gap:9},error:{color:blue.ember},outsideError:{color:blue.cream}});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
