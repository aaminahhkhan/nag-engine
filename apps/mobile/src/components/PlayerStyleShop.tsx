import {useEffect,useRef,useState} from 'react';
import {Modal,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {playerStyles,parseOwnedPlayerStyles,parsePlayerStylePurchase,type PlayerStyleId} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import {supabase} from '../lib/supabase';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import PlayerStylePreview from './PlayerStylePreview';

type Review={item:PlayerStyleId;balance:number;cost:number};
export default function PlayerStyleShop({owner,state,coins,level,onWallet,onCollection}:{owner:string;state:UserStateData|null;coins:number;level:number;onWallet:(coins:number)=>void;onCollection:(item:PlayerStyleId)=>void}){
 const styles=usePaletteStyles(baseStyles),art=usePaletteStyles(buttons);
 const [confirmed,setConfirmed]=useState<PlayerStyleId[]>([]),[review,setReview]=useState<Review|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const active=useRef(true),lock=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 const owned=new Set([...(parseOwnedPlayerStyles(state?.player_style_owned??[])??[]),...confirmed]);
 const unlocked=typeof state?.title_level_reached==='number'&&state.title_level_reached>=5&&level>=5;
 const item=playerStyles.find(i=>i.id===review?.item);
 const panel=usePanelKeyboard(review?'shop-item-preview':null,()=>{if(!lock.current)setReview(null)},review?.item+':'+String(owned.has(review?.item as PlayerStyleId))+':'+String(review?.balance)+':'+String(busy));
 const buy=async()=>{
  if(!review||!item||lock.current||!supabase||owned.has(item.id)||!unlocked||review.balance<review.cost)return;
  const shown=review;lock.current=true;setBusy(true);setNotice('');
  try{
   const before=await supabase.auth.getSession();if(!active.current||before.error||before.data.session?.user.id!==owner)throw Error();
   const {data,error}=await supabase.rpc('buy_lifequest_player_style',{p_item:item.id,p_expected_coins:shown.balance,p_expected_cost:shown.cost,expected_owner:owner});
   const result=parsePlayerStylePurchase(data,owner,item.id);
   if(error||!result||(result.outcome==='purchased'&&(result.price!==shown.cost||result.coins!==shown.balance-shown.cost)))throw Error();
   const after=await supabase.auth.getSession();if(!active.current||after.error||after.data.session?.user.id!==owner)throw Error();
   setConfirmed(result.owned);onWallet(result.coins);
   if(result.outcome==='wallet_changed'){setReview({...shown,balance:result.coins});setNotice('Your balance changed. Review the new amount before buying.');}
   else if(result.outcome==='price_changed'){setReview(null);setNotice('The shop price changed. Refresh the shop before trying.');}
   else if(result.outcome==='not_enough_coins'){setReview({...shown,balance:result.coins});setNotice('Not enough Coins yet.');}
   else if(result.outcome==='locked')setNotice('The shop is still locked.');
   else setReview({...shown,balance:result.coins});
  }catch{if(active.current)setNotice('Couldn’t confirm this purchase. Your collection and balance have not been changed here. Try again.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 };
 const action=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[styles.button,primary&&art.primary,disabled&&styles.disabled,pressed&&art.pressed]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <View style={styles.section} testID="player-style-shop">
  <Text accessibilityRole="header" style={styles.heading}>Make it yours</Text>
  <Text style={styles.intro}>Themes and Home icons change only your app’s appearance.</Text>
  {playerStyles.map(i=><View key={i.id} style={styles.card}>
   <PlayerStylePreview id={i.id}/><View style={styles.info}><Text style={styles.name}>{i.name}</Text><Text style={styles.body}>{i.detail}</Text>
   <Text style={styles.cost}>{owned.has(i.id)?'In collection':i.cost+' Coins'}</Text>{action('Preview '+i.name,()=>{setNotice('');setReview({item:i.id,balance:coins,cost:i.cost})},false,true)}</View>
  </View>)}
  {!review&&!!notice&&<Text accessibilityRole="alert" style={styles.outsideError}>{notice}</Text>}
  {review&&item&&<Modal visible transparent animationType="none" onRequestClose={()=>{if(!lock.current)setReview(null)}}>
   <View style={styles.backdrop}><View ref={panel} style={styles.dialog} accessibilityViewIsModal role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined} accessibilityLabel={item.name+' preview'} testID="player-style-preview">
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
     <View style={styles.topRow}><Text accessibilityRole="header" style={styles.name}>{item.name}</Text><Text style={styles.cost}>{review.balance} Coins</Text></View>
     <View style={styles.large}><PlayerStylePreview id={item.id} large/></View>
     <Text style={styles.body}>{item.detail} Nothing is equipped automatically; your existing theme and room stay as they were.</Text>
     {owned.has(item.id)?<><Text style={styles.body}>Owned. Use it from Themes or Home icons in Achievements.</Text>{action('View your styles',()=>{setReview(null);onCollection(item.id)},busy,true)}{action('Close style preview',()=>setReview(null),busy)}</>:<>
      <Text style={styles.name}>Buy for {review.cost} Coins?</Text><Text style={styles.body}>{!unlocked?'Unlock the shop at level 5.':review.balance<review.cost?'You need '+(review.cost-review.balance)+' more Coins.':'You’ll have '+(review.balance-review.cost)+' Coins left.'}</Text>
      {!!notice&&<Text accessibilityRole="alert" style={styles.error}>{notice}</Text>}
      {action('Confirm style purchase',()=>void buy(),busy||!unlocked||review.balance<review.cost,true)}{action('Cancel style purchase',()=>setReview(null),busy)}
     </>}
    </ScrollView>
   </View></View>
  </Modal>}
 </View>;
}
const baseStyles=StyleSheet.create({section:{gap:8},heading:{fontSize:19,fontWeight:'800',color:blue.gold,marginTop:8},intro:{color:blue.cream,lineHeight:20},card:{flexDirection:'row',backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderBottomWidth:4,borderRadius:12,padding:10,gap:10,alignItems:'center'},info:{flex:1,minWidth:0,gap:6},name:{fontSize:16,fontWeight:'800',color:blue.ink},body:{fontSize:13,lineHeight:19,color:blue.secondary},cost:{fontWeight:'800',color:blue.ink},button:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},buttonText:{...buttons.label,textAlign:'center'},disabled:{opacity:.55},topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'},backdrop:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#19182bd9',padding:14},dialog:{width:'100%',maxWidth:390,maxHeight:'94%',backgroundColor:blue.paper,borderRadius:14,borderWidth:1,borderColor:blue.paperBorder},content:{padding:14,gap:10},large:{alignItems:'center',justifyContent:'center',padding:8,backgroundColor:'#fff8e9',borderRadius:8},error:{color:blue.ember},outsideError:{color:blue.cream}});
