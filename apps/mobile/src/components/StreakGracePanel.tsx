import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parseGraceSnapshot,parseGraceBuy,parseGraceUse,parseGraceMonthly,type GraceSnapshot} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

type Props={owner:string;day:string;zone:string;mode:'progress'|'shop';ready:boolean;refreshKey?:string;onWalletChanged?:()=>void};
type Review={kind:'buy'|'use'|'monthly';snapshot:GraceSnapshot;requestId:string;sent:boolean};
export default function StreakGracePanel({owner,day,zone,mode,ready,refreshKey,onWalletChanged}:Props){
 const styles=usePaletteStyles(base);
 const [open,setOpen]=useState(false),[snapshot,setSnapshot]=useState<GraceSnapshot|null>(null),[review,setReview]=useState<Review|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const live=useRef(true),lock=useRef(false),serial=useRef(0);
 const currentKey=JSON.stringify([owner,day,zone,ready]);const keyRef=useRef(currentKey);keyRef.current=currentKey;
 useEffect(()=>{++serial.current;live.current=true;setSnapshot(null);setReview(null);setNotice('');setBusy(false);lock.current=false;return()=>{live.current=false;++serial.current};},[owner,day,zone,ready]);
 const current=(token:number,key:string)=>live.current&&serial.current===token&&keyRef.current===key;
 const verified=ready&&snapshot?.owner===owner&&snapshot.day===day&&snapshot.zone===zone?snapshot:null;
 async function load(openPanel=true,clearNotice=true){
  if(!ready||lock.current||!supabase)return;
  const k=currentKey,token=++serial.current;lock.current=true;setBusy(true);if(clearNotice)setNotice('');setSnapshot(null);if(openPanel)setOpen(true);
  try{
   const before=await supabase.auth.getSession();if(!current(token,k))return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed.');
   const {data,error}=await supabase.rpc('get_streak_grace',{expected_owner:owner,expected_zone:zone,expected_today:day});
   const after=await supabase.auth.getSession();if(!current(token,k))return;
   const parsed=!error&&!after.error&&after.data.session?.user.id===owner&&parseGraceSnapshot(data,owner,day,zone);
   if(!parsed)throw Error('Could not verify your streak grace. Try again.');
   setSnapshot(parsed);
  }catch(e){if(current(token,k))setNotice(e instanceof Error?e.message:'Could not verify your streak grace.');}
  finally{if(current(token,k)){lock.current=false;setBusy(false);}}
 }
 // Open first, then read in the effect after the owner/day reset. A fast tap
 // during mount or a calendar transition cannot leave the open panel stuck
 // with an invalidated first request. Re-read when a canceled review closes.
 useEffect(()=>{if(ready&&open&&!review&&!lock.current)void load(false,false);},[ready,open,owner,day,zone,refreshKey,!!review]);
 async function confirm(){
  if(!ready||!review||lock.current||!supabase)return;
  const chosen=review,k=currentKey,token=++serial.current;lock.current=true;setBusy(true);setNotice('');setReview({...chosen,sent:true});
  let refresh=false;
  try{
   const before=await supabase.auth.getSession();if(!current(token,k))return;
   if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed.');
   const s=chosen.snapshot;
   if(s.owner!==owner||s.day!==day||s.zone!==zone)throw Error('Your profile calendar changed. Reopen the review.');
   const params={expected_owner:owner,expected_zone:zone,expected_today:day,request_id:chosen.requestId};
   const {data,error}=chosen.kind==='buy'?await supabase.rpc('buy_streak_grace',{...params,expected_coins:s.coins,expected_price:s.price}):
     chosen.kind==='monthly'?await supabase.rpc('claim_monthly_streak_grace',{...params,expected_month:s.monthly?.month}):
     await supabase.rpc('use_streak_grace',{...params,expected_token:s.tokenId,expected_day:s.candidate?.day,expected_good:s.candidate?.goodDays,expected_protected:s.candidate?.protectedDays});
   const after=await supabase.auth.getSession();if(!current(token,k))return;
   const parsed=!error&&!after.error&&after.data.session?.user.id===owner&&(chosen.kind==='buy'?parseGraceBuy(data,s,chosen.requestId):chosen.kind==='monthly'?parseGraceMonthly(data,s,chosen.requestId):parseGraceUse(data,s,chosen.requestId));
   if(!parsed)throw Error('Could not confirm the result. Retry the same review or refresh your saved pass.');
   setReview(null);refresh=true;
   if(parsed.outcome==='purchased'||parsed.outcome==='used'||parsed.outcome==='wallet_changed'||parsed.outcome==='not_enough_coins')onWalletChanged?.();
   setNotice(parsed.outcome==='monthly_available'?'Your free monthly pass is available. Claim it instead.':parsed.outcome==='claimed'?'Your free monthly pass is saved. No Coins or Trust changed.':parsed.outcome==='purchased'?'Streak grace pass bought. Your actual streak and Trust are unchanged.':parsed.outcome==='used'?'Grace day protected. No factual completion, Trust or reward was changed.':'Your saved wallet or available pass changed. Review again.');
   // Read fresh state without automatically retrying any mutation.
   const next=await supabase.rpc('get_streak_grace',{expected_owner:owner,expected_zone:zone,expected_today:day});
   const freshAuth=await supabase.auth.getSession();
   if(current(token,k)&&!next.error&&!freshAuth.error&&freshAuth.data.session?.user.id===owner)setSnapshot(parseGraceSnapshot(next.data,owner,day,zone));
  }catch(e){if(current(token,k))setNotice(e instanceof Error?e.message:'Could not confirm your streak grace.');}
  finally{if(current(token,k)){lock.current=false;setBusy(false);if(refresh)setReview(null);}}
 }
 const action=(label:string,fn:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" disabled={disabled||busy||!ready} onPress={fn} style={[styles.button,primary&&styles.primary,(disabled||busy||!ready)&&styles.disabled]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <View style={styles.section} testID={mode==='shop'?'streak-grace-shop':'streak-grace-progress'}>
  <View style={styles.heading}><View accessible={false} style={styles.icon}>{['0010100','0001000','1011101','0111110','1011101','0001000','0010100'].map((row,i)=><View key={i} style={{flexDirection:'row'}}>{row.split('').map((bit,j)=><View key={j} style={{width:4,height:4,backgroundColor:bit==='1'?blue.gold:'transparent'}}/>)}</View>)}</View><Text accessibilityRole="header" style={styles.title}>Streak grace</Text></View>
  {mode==='shop'&&<Text style={styles.title}>{review?.kind==='monthly'||verified?.monthly?.status==='available'?'Free monthly pass available':verified?.tokenId?'One pass at a time':'25 Coins · paid pass'}</Text>}
  <Text style={styles.copy}>A pass can protect one missed day in your separate continuity record. It never changes your actual streak, task history, Trust or achievements.</Text>
  {!ready&&<Text style={styles.copy}>Waiting for your saved profile calendar and wallet.</Text>}
  {!open?action(mode==='shop'?'View grace pass':'View streak grace',()=>setOpen(true)):ready?<>
   {!verified&&<Text style={styles.copy}>{busy?'Opening saved grace…':'Saved grace is not verified.'}</Text>}
   {verified&&<><Text style={styles.title}>{verified.tokenId?'One grace pass available':'No unused grace pass'}</Text>
    {!!verified.tokenId&&<Text style={styles.copy}>{verified.tokenSource==='gift'?'From the third daily gift.':verified.tokenSource==='monthly'?'From your level-10 monthly perk.':'Purchased with virtual Coins.'}</Text>}
    {mode==='progress'&&<><Text style={styles.copy}>Actual streak: {verified.factualStreak}</Text>
      {verified.run.known?<Text style={styles.copy}>Protected continuity: {verified.run.goodDays} good {verified.run.goodDays===1?'day':'days'} · {verified.run.protectedDays} protected {verified.run.protectedDays===1?'day':'days'}{verified.run.historyLimited?' (known history, up to 90 days).':'.'}</Text>:<Text style={styles.copy}>No closed day is available yet.</Text>}
      {!review&&verified.candidate&&action('Review grace day',()=>{setNotice('');setReview({kind:'use',snapshot:verified,requestId:Crypto.randomUUID(),sent:false});},false,true)}
      {!verified.candidate&&<Text style={styles.copy}>A pass is only used on yesterday's saved missed day when it can bridge an existing run.</Text>}
    </>}
    {verified.monthly&&!review&&<View style={styles.review}>
       <Text style={styles.title}>Monthly perk</Text>
       <Text style={styles.copy}>{verified.monthly.status==='available'?'A free pass is ready. No Coins needed.':verified.monthly.status==='locked'?'Earn a free monthly pass when you reach level 10.':verified.monthly.status==='claimed'?'Your free pass has already been claimed this month.':'Use your available pass first; one unused pass at a time.'}</Text>
       {verified.monthly.status==='available'&&action('Review free monthly pass',()=>{setNotice('');setReview({kind:'monthly',snapshot:verified,requestId:Crypto.randomUUID(),sent:false});},false,true)}
    </View>}
    {mode==='shop'&&!review&&<>{action('Review grace pass · 25 Coins',()=>{setNotice('');setReview({kind:'buy',snapshot:verified,requestId:Crypto.randomUUID(),sent:false});},!!verified.tokenId||verified.level<5||verified.coins<verified.price||verified.monthly?.status==='available',true)}
      <Text style={styles.copy}>{verified.tokenId?'Keep your available pass first.':verified.monthly?.status==='available'?'Claim your free pass first.':verified.level<5?'Shop opens at level 5.':verified.coins<verified.price?'Not enough Coins.':verified.coins+' Coins available. One pass at a time.'}</Text></>}
   </>}
   {review&&<View style={styles.review}><Text style={styles.title}>{review.kind==='buy'?'Review grace purchase':review.kind==='monthly'?'Review free monthly pass':'Review protected day'}</Text>
    <Text style={styles.copy}>{review.kind==='buy'?'25 virtual Coins. Balance after purchase: '+(review.snapshot.coins-review.snapshot.price)+'. No automatic use.':review.kind==='monthly'?'One free pass for '+formatProjectDate(review.snapshot.monthly!.month).replace(/^1 /,'')+'. It is available for future missed days only; no automatic use or wallet change.':'Protect '+formatProjectDate(review.snapshot.candidate!.day)+' in your continuity record: '+review.snapshot.candidate!.goodDays+' actual good '+(review.snapshot.candidate!.goodDays===1?'day':'days')+' and '+review.snapshot.candidate!.protectedDays+' protected '+(review.snapshot.candidate!.protectedDays===1?'day':'days')+'. Your factual streak does not change.'}</Text>
    {action(review.sent?'Retry exact grace review':review.kind==='buy'?'Confirm grace purchase':review.kind==='monthly'?'Claim free pass':'Use one grace pass',()=>void confirm(),false,true)}
    {action(review.sent?'Close recovery review':'Cancel grace review',()=>{setReview(null);setNotice(review.sent?'The previous request may have succeeded. Refresh the saved pass to check.':'Nothing was changed.');})}
   </View>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
   {!review&&action('Refresh grace',()=>void load(false))}
  </>:null}
 </View>;
}
const base=StyleSheet.create({heading:{flexDirection:'row',alignItems:'center',gap:9},icon:{padding:5,borderWidth:1,borderColor:blue.violet,borderRadius:4,backgroundColor:blue.night},section:{gap:8,padding:11,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},title:{fontWeight:'800',fontSize:16,color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},review:{borderColor:blue.paperBorder,borderWidth:1,padding:8,borderRadius:5,gap:7},button:{...buttons.tile,minHeight:44,justifyContent:'center',alignItems:'center',padding:7},primary:{...buttons.primary},buttonText:{...buttons.label,fontSize:13},disabled:{opacity:.5}});
