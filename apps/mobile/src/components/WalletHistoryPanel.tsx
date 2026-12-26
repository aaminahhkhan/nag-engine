import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {parseWalletHistory,walletHistoryLimit,type WalletHistory} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

/** Opens only on request. No task names, payment IDs, mutations or reward guessing. */
export default function WalletHistoryPanel({owner,zone,initialOpen=false,onClose}:{owner:string;zone:string;initialOpen?:boolean;onClose?:()=>void}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(initialOpen),[reload,setReload]=useState(0),[visibleCount,setVisibleCount]=useState(10),
  [result,setResult]=useState<{owner:string;history:WalletHistory}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const serial=useRef(0);
 useEffect(()=>{
  const id=++serial.current;let active=true;const current=()=>active&&id===serial.current;
  setResult(null);setError('');setVisibleCount(10);
  if(!open){setBusy(false);return()=>{active=false;};}
  setBusy(true);
  void(async()=>{
   try{
    const client=supabase;if(!client)throw Error('Unavailable');
    const before=await client.auth.getSession();if(!current())return;
    if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
    const {data,error}=await client.from('coin_ledger').select('id,user_id,delta,reason,created_at')
      .eq('user_id',owner).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(walletHistoryLimit+1);
    if(!current())return;
    const history=parseWalletHistory(data,owner);if(error||!history)throw Error('Unverified history');
    const after=await client.auth.getSession();if(!current())return;
    if(after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
    setResult({owner,history});
   }catch{if(current())setError('Couldn’t verify your wallet history. Your Coins have not changed.');}
   finally{if(current())setBusy(false);}
  })();
  return()=>{active=false;};
 },[owner,open,reload]);
 const history=result?.owner===owner?result.history:null;
 const time=(iso:string)=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));}catch{return new Date(iso).toISOString()+' (UTC)';}};
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} disabled={disabled}
  style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={styles.card} testID="wallet-history">
  <Text accessibilityRole="header" style={styles.title}>Coin history</Text>
  <Text style={styles.copy}>See where Coins came from and what you spent. This is a receipt list, not another wallet.</Text>
  {button(open?'Hide Coin history':'Open Coin history',()=>{if(open&&onClose)onClose();else setOpen(v=>!v);})}
  {open&&<>
   {busy&&<ActivityIndicator accessibilityLabel="Opening Coin history" color={blue.violet}/>}
   {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
   {history&&<>
    {history.rows.length===0&&<Text style={styles.copy}>No saved Coin receipts yet.</Text>}
    {history.rows.slice(0,visibleCount).map(row=><View key={row.id} style={[styles.receipt,row.delta<0?styles.spendReceipt:styles.earnReceipt]} testID={'wallet-receipt-'+row.id}>
     <View style={styles.receiptText}><Text style={[styles.label,row.delta<0?styles.spent:styles.earned]}>{row.label}</Text><Text style={[styles.copy,row.delta<0?styles.spent:styles.earned]}>{time(row.createdAt)}</Text></View>
     <Text style={[styles.delta,row.delta<0?styles.spent:styles.earned]}>{row.delta>0?'+':''}{row.delta} Coins</Text>
    </View>)}
    {history.rows.length>visibleCount&&button('Show 10 more Coin receipts',()=>setVisibleCount(n=>n+10))}
    {visibleCount>10&&button('Show fewer Coin receipts',()=>setVisibleCount(10))}
    {history.hasMore&&<Text style={styles.copy}>Available: latest {walletHistoryLimit} receipts. Earlier entries still count toward your balance.</Text>}
   </>}
   {button('Refresh Coin history',()=>setReload(v=>v+1),busy)}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 title:{color:blue.ink,fontSize:18,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},
 button:{...buttons.tile,minHeight:44,justifyContent:'center',alignItems:'center',padding:8},disabled:{opacity:.6},
 error:{color:blue.ember,fontWeight:'700'},receipt:{borderWidth:1,borderRadius:9,padding:9,gap:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 earnReceipt:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},spendReceipt:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},receiptText:{flex:1,minWidth:0,gap:3},label:{fontWeight:'700',color:blue.ink},delta:{fontVariant:['tabular-nums'],fontWeight:'800',fontSize:15},earned:{color:semantic.done.ink},spent:{color:semantic.deadline.ink}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
