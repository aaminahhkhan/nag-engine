import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {parseWalletHistory,parseDailyGiftHistory,parseTrustHistory,makeTrustHistoryScope,profileDayKey,walletHistoryLimit,walletHistoryCursor,walletHistoryFilter,type TrustHistoryScope,type WalletHistory,type WalletCursor,type WalletBoundary} from '@foundation/core';
import {supabase} from '../lib/supabase';
import QuestArtBadge from './QuestArtBadge';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

type PageRequest={page:number;boundary:WalletBoundary|null;anchor:WalletCursor|null;trail:WalletCursor[];trustScope?:TrustHistoryScope|null};
type VerifiedPage={owner:string;request:PageRequest;anchor:WalletCursor|null;history:WalletHistory};
const firstPage=():PageRequest=>({page:0,boundary:null,anchor:null,trail:[]});
/** Read one bounded page only on an explicit entry or navigation. Canonical
 * wallet is displayed by the parent; no sum, mutations or private references. */
export default function WalletHistoryPanel({owner,zone,initialOpen=false,onClose,trust,giftHistory=false}:{owner:string;zone:string;initialOpen?:boolean;onClose?:()=>void;trust?:{day:string;ready:boolean};giftHistory?:boolean}){
 const art=usePaletteStyles(buttons),s=usePaletteStyles(styles);
 const trustMode=!!trust,giftMode=giftHistory&&!trustMode,trustDay=trust?.day,trustReady=trust?.ready===true;
 const freshPage=():PageRequest=>trustMode?{...firstPage(),trustScope:trustReady&&trustDay?makeTrustHistoryScope(owner,trustDay,zone,new Date()):null}:firstPage();
 const prefix=trustMode?'trust':giftMode?'gift':'wallet',title=trustMode?'Trust history':giftMode?'Gift history':'Coin history';
 const [open,setOpen]=useState(initialOpen),[request,setRequest]=useState<PageRequest>(freshPage),
  [result,setResult]=useState<VerifiedPage|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const serial=useRef(0),scope=useRef({owner,open,zone,trustDay,trustReady});scope.current={owner,open,zone,trustDay,trustReady};
 const trustCurrent=(saved:TrustHistoryScope|null|undefined)=>!!saved&&scope.current.trustReady&&saved.owner===scope.current.owner&&saved.day===scope.current.trustDay&&saved.zone===scope.current.zone&&profileDayKey(new Date(),saved.zone)===saved.day;
 const active=useRef(false),receiptScroll=useRef<ComponentRef<typeof ScrollView>>(null);
 useEffect(()=>{
  const token=++serial.current;let mounted=true;const mountedCurrent=()=>mounted&&serial.current===token&&scope.current.owner===owner&&scope.current.open;
  const current=()=>mountedCurrent()&&(!trustMode||trustCurrent(request.trustScope));
  if(!open){setResult(null);setBusy(false);setError('');active.current=false;return()=>{mounted=false;};}
  if(trustMode&&!trustCurrent(request.trustScope)){setResult(null);active.current=false;setBusy(false);setError('Couldn’t verify your Trust history. Refresh for your current profile calendar.');return()=>{mounted=false;};}
  active.current=true;setBusy(true);setError('');if(trustMode)setResult(previous=>previous?.request.trustScope?.asOf===request.trustScope?.asOf?previous:null);
  void(async()=>{
   try{
    const client=supabase;if(!client)throw Error('Unavailable');
    const before=await client.auth.getSession();if(!current())return;
    if(before.error||before.data.session?.user.id!==owner){setResult(null);throw Error('Account changed');}
    const filter=request.boundary?walletHistoryFilter(request.boundary):null;
    if(request.boundary&&!filter)throw Error('Unverified cursor');
    let query=client.from(trustMode?'trust_ledger':'coin_ledger').select('id,user_id,delta,reason,created_at')
      .eq('user_id',owner).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(walletHistoryLimit+1);
    if(giftMode)query=query.eq('reason','x_daily_gift');
    if(trustMode&&request.trustScope)query=query.gte('created_at',request.trustScope.from).lte('created_at',request.trustScope.asOf);
    if(filter)query=query.or(filter);
    const {data,error}=await query;if(!current())return;
    const after=await client.auth.getSession();if(!current())return;
    if(after.error||after.data.session?.user.id!==owner){setResult(null);throw Error('Account changed');}
    const history=trustMode&&request.trustScope?parseTrustHistory(data,request.trustScope,request.boundary):giftMode?parseDailyGiftHistory(data,owner,request.boundary):parseWalletHistory(data,owner,request.boundary);if(error||!history)throw Error('Unverified history');
    const anchor=request.anchor??(history.rows[0]?walletHistoryCursor(history.rows[0]):null);
    setResult({owner,history,request,anchor});
   }catch{if(mountedCurrent()){if(trustMode)setResult(null);setError(trustMode?'Couldn’t verify your Trust history. Nothing was changed.':giftMode?'Couldn’t verify the saved gift receipts. Nothing was changed.':'Couldn’t verify your wallet history. Your Coins have not changed.');}}
   finally{if(mountedCurrent()){active.current=false;setBusy(false);}}
  })();
  return()=>{mounted=false;};
 },[owner,open,request,trustMode,giftMode,trustDay,trustReady,trustMode||giftMode?zone:undefined]);
 const verified=result?.owner===owner&&(!trustMode||result.request.trustScope?.asOf===request.trustScope?.asOf&&trustCurrent(result.request.trustScope))?result:null;
 const history=verified?.history??null,at=verified?.request.page??0;
 const calendarLost=trustMode&&!trustCurrent(request.trustScope),shownError=error||(calendarLost?'Couldn’t verify your Trust history. Refresh for your current profile calendar.':'');
 const pending=busy||active.current,blocked=pending||!!shownError||!verified||verified.request!==request;
 const go=(next:PageRequest)=>{if(active.current)return;active.current=true;setBusy(true);setError('');setRequest(next);receiptScroll.current?.scrollTo({y:0,animated:false});};
 const older=()=>{
  if(blocked||!verified||!history?.next||!verified.anchor)return;
  const cursor=history.next,trail=[...verified.request.trail,cursor];
  go({...verified.request,page:at+1,boundary:{cursor,inclusive:false},anchor:verified.anchor,trail});
 };
 const newer=()=>{
  if(blocked||!verified||!verified.anchor||at<1)return;
  const page=at-1,trail=verified.request.trail.slice(0,page),cursor=page===0?verified.anchor:trail[page-1];
  if(cursor)go({...verified.request,page,boundary:{cursor,inclusive:page===0},anchor:verified.anchor,trail});
 };
 const time=(iso:string)=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(iso));}catch{return new Date(iso).toISOString()+' (UTC)';}};
 const button=(label:string,action:()=>void,disabled=false,primary=false,visibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} onPress={action} disabled={disabled}
  style={({pressed})=>[primary?art.primary:art.tile,s.button,disabled&&s.disabled,pressed&&art.pressed]}><Text style={[art.label,disabled&&s.disabledLabel,s.buttonLabel]}>{visibleLabel}</Text></Pressable>;
 return <View style={s.card} testID={prefix+'-history'}>
  <View style={s.head}><QuestArtBadge id={trustMode?'promises':giftMode?'daily_gift':'coin'} tone={trustMode?semantic.care:semantic.prayer} inset/><View style={s.receiptText}><Text accessibilityRole="header" style={s.title}>{title}</Text>
  <Text style={s.copy}>{trustMode?'Applied game-meter changes · past 30 days':giftMode?'Saved gift Coin receipts · newest first':'Saved receipts · newest first'}</Text></View></View>
  {giftMode&&<Text style={s.copy}>Recorded times in {zone}. These receipts show saved Coins, not reconstructed gift steps or missed days.</Text>}
  {trustMode&&<Text style={s.copy}>A game meter, not a measure of your character. {request.trustScope?'As of '+time(request.trustScope.asOf)+' · '+zone:''}</Text>}
  {!open&&button('Open '+title,()=>{setRequest(freshPage());setOpen(true);})}
  {open&&<>
   {history&&<View style={s.pageBox}>
    <Text testID={prefix+'-page-position'} accessibilityLiveRegion="polite" style={s.pageLabel}>{'Page '+(at+1)+' · '+history.rows.length+(history.rows.length===1?' receipt':' receipts')}</Text>
    <View style={s.pager}><View style={s.cell}>{button(trustMode?'Newer Trust receipts':giftMode?'Newer gift receipts':'Newer receipts',newer,blocked||at===0,false,trustMode||giftMode?'Newer receipts':undefined)}</View><View style={s.cell}>{button(trustMode?'Older Trust receipts':giftMode?'Older gift receipts':'Older receipts',older,blocked||history.next===null,true,trustMode||giftMode?'Older receipts':undefined)}</View></View>
    {!history.next&&<Text style={s.note}>{trustMode?'End of this 30-day window.':giftMode?'End of saved gift receipts.':'End of saved receipts.'}</Text>}
   </View>}
   {pending&&<View style={s.status}><ActivityIndicator accessibilityLabel={'Opening '+title} color={blue.violet}/><Text style={s.copy}>{history?'Checking the requested page…':'Opening saved receipts…'}</Text></View>}
   {!!shownError&&<View style={s.warning}><Text accessibilityRole="alert" style={s.error}>{shownError}</Text>{history&&<Text style={s.copy}>The last verified page is still shown.</Text>}{button(trustMode?'Retry Trust receipts':giftMode?'Retry gift receipt page':'Retry receipt page',()=>go(trustMode&&!trustCurrent(request.trustScope)?freshPage():{...request}),pending,true)}</View>}
   <ScrollView ref={receiptScroll} style={s.list} contentContainerStyle={s.listContent} testID={prefix+'-list-scroll'} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
   {history&&<>
    {history.rows.length===0&&<Text style={s.copy}>{trustMode?'No saved Trust changes in this window.':at===0?(giftMode?'No saved gift receipts yet.':'No saved Coin receipts yet.'):'No saved receipts on this page.'}</Text>}
    {history.rows.map(row=><View key={row.id} style={[s.receipt,row.delta<0&&!trustMode?s.spendReceipt:row.delta>0?s.earnReceipt:s.neutralReceipt]} testID={prefix+'-receipt-'+row.id}>
     <View style={s.receiptText}><Text style={[s.label,row.delta<0&&!trustMode?s.spent:row.delta>0?s.earned:s.neutral]}>{row.label}</Text><Text style={[s.copy,row.delta<0&&!trustMode?s.spent:row.delta>0?s.earned:s.neutral]}>{time(row.createdAt)}</Text></View>
     <Text style={[s.delta,row.delta<0&&!trustMode?s.spent:row.delta>0?s.earned:s.neutral]}>{row.delta>0?'+':''}{row.delta} {trustMode?'Trust':'Coins'}</Text>
    </View>)}
   </>}
   </ScrollView>
   <View style={s.footer} testID={prefix+'-history-controls'}>
    <View style={s.footerActions}><View style={s.cell}>{button(trustMode?'Close Trust history':giftMode?'Close gift history':'Hide Coin history',()=>{if(onClose)onClose();else{active.current=false;setOpen(false);}},false,false,'Close history')}</View><View style={s.cell}>{button('Refresh '+title,()=>go(freshPage()),pending,false,'Refresh')}</View></View>
    <Text style={s.note}>{trustMode?'Refresh opens a new 30-day read.':giftMode?'Refresh opens the latest saved gift receipts.':'Refresh returns to the latest saved receipts.'}</Text>
   </View>
  </>}
 </View>;
}
const styles=StyleSheet.create({
 card:{flex:1,minHeight:0,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 head:{flexDirection:'row',gap:10,alignItems:'center'},title:{color:blue.ink,fontSize:18,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},
 buttonLabel:{textAlign:'center'},button:{minHeight:44,justifyContent:'center',alignItems:'center',padding:6},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},disabledLabel:{color:semantic.muted.ink},
 list:{flex:1,minHeight:0},listContent:{gap:8,paddingBottom:4},footer:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8,gap:4},footerActions:{flexDirection:'row',gap:7},
 pageBox:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9,padding:9,gap:7},pageLabel:{color:semantic.plan.ink,fontSize:14,fontWeight:'800'},pager:{flexDirection:'row',gap:7},cell:{flex:1,minWidth:0},note:{color:blue.secondary,fontSize:12,lineHeight:17},
 status:{flexDirection:'row',alignItems:'center',gap:8},warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9,padding:9,gap:7},error:{color:semantic.pending.ink,fontWeight:'700'},
 receipt:{borderWidth:1,borderRadius:9,padding:9,gap:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 earnReceipt:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},spendReceipt:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},neutralReceipt:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},receiptText:{flex:1,minWidth:0,gap:3},label:{fontWeight:'700',color:blue.ink},delta:{fontVariant:['tabular-nums'],fontWeight:'800',fontSize:15},earned:{color:semantic.done.ink},spent:{color:semantic.deadline.ink},neutral:{color:semantic.muted.ink}
});
