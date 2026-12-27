import {useMemo,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import type {SelectedUsageNative,UsageConsent} from '../../modules/selected-usage';
import SelectedUsageScreen from './SelectedUsageScreen';
import PhoneFrame from './PhoneFrame';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

/** Offline .invalid QA only. Real screen driven by a fictional native-shaped
 * adapter, not real Android permission, real package events or live monitoring. */
export default function SelectedUsagePreviewHarness(){
  const [owner,setOwner]=useState('A');
  const [reads,setReads]=useState(0);
  const [receiptReads,setReceiptReads]=useState(0);
  const [receiptMode,setReceiptMode]=useState<'empty'|'posted'|'many'|'foreign'>('empty');
  const [settingsOpened,setSettingsOpened]=useState(false);
  const state=useRef<{owner:string;allowed:boolean;consent:UsageConsent|null;noticeAllowed:boolean;invalidateNotice:boolean;live:boolean;receipts:'empty'|'posted'|'many'|'foreign'}>({owner:'A',allowed:false,consent:null,noticeAllowed:false,invalidateNotice:false,live:false,receipts:'empty'});
  const bridge=useMemo<SelectedUsageNative>(()=>({
    bindOwner(next){state.current.owner=next??'';state.current.consent=null;state.current.live=false;state.current.receipts='empty';setReceiptMode('empty');return true;},
    status(){return {supported:true,configured:true,permissionGranted:state.current.allowed,liveConfigured:true};},
    async getConsent(next){if(next!==state.current.owner)return null;if(!state.current.allowed){state.current.consent=null;state.current.live=false;}return state.current.consent;},
    async openUsageAccessSettings(next){if(next!==state.current.owner)return false;setSettingsOpened(true);return true;},
    async startConsent(next,packageId){
      if(next!==state.current.owner||!state.current.allowed||state.current.consent)return {ok:false,reason:'permission'};
      const enabledAtMs=Date.now();const sessionId=globalThis.crypto.randomUUID();state.current.consent={packageId,enabledAtMs,sessionId};return {ok:true,enabledAtMs,sessionId};
    },
    async revokeConsent(next,epoch){
      if(next!==state.current.owner||state.current.consent?.sessionId!==epoch)return false;
      state.current.consent=null;state.current.live=false;state.current.receipts='empty';setReceiptMode('empty');return true;
    },
    liveStatus(next,epoch){return {state:state.current.owner===next&&state.current.consent?.sessionId===epoch&&state.current.live?'active':'off'};},
    async readLiveReceipts(next,sessionId){
      const consent=state.current.consent;
      if(next!==state.current.owner||!state.current.allowed||!consent||consent.sessionId!==sessionId)return null;
      setReceiptReads(n=>n+1);
      const e=consent.enabledAtMs,m=60_000,checkedAtMs=Date.now();
      const single=state.current.receipts!=='empty'&&checkedAtMs>=e+34*m?[
        {episodeStartMs:e+1_000,stage:1,postedAtMs:e+21*m,breakResponsePostedAtMs:null},
        {episodeStartMs:e+1_000,stage:2,postedAtMs:e+31*m,breakResponsePostedAtMs:e+33*m},
      ]:[];
      const records=state.current.receipts==='many'&&checkedAtMs>=e+240*m?[...single,...[100,200].flatMap(offset=>single.map(row=>({...row,episodeStartMs:row.episodeStartMs+offset*m,postedAtMs:row.postedAtMs+offset*m,breakResponsePostedAtMs:row.breakResponsePostedAtMs===null?null:row.breakResponsePostedAtMs+offset*m})))]:single;
      return {owner:next,...consent,sessionId:state.current.receipts==='foreign'?'unrelated-fixture':sessionId,checkedAtMs,records};
    },
    async startLive(next,epoch){
      if(next!==state.current.owner||!state.current.allowed||!state.current.noticeAllowed||state.current.consent?.sessionId!==epoch)return {ok:false};
      state.current.live=true;return {ok:true};
    },
    async stopLive(next,epoch){
      if(next!==state.current.owner||state.current.consent?.sessionId!==epoch)return false;
      state.current.live=false;return true;
    },
    async readSelectedWindow(next,packageId,sessionId){
      const consent=state.current.consent;
      if(next!==state.current.owner||!state.current.allowed||consent?.packageId!==packageId||consent.sessionId!==sessionId)return null;
      setReads(n=>n+1);
      const fromMs=consent.enabledAtMs,toMs=Date.now();
      return {packageId,fromMs,toMs,permissionGranted:true,initialForeground:false,marks:toMs-fromMs>130_000?[
        {atMs:fromMs+1000,kind:'entered'},{atMs:fromMs+121_000,kind:'left'},
      ]:[]};
    },
  }),[]);
  return <PhoneFrame><View style={{flex:1,minHeight:0}}>
    <View style={{gap:4,padding:5}}>
      <Text style={{color:'#fff'}}>{'Fictional usage fixture · owner '+owner+' · reads '+reads}</Text>
      <Text style={{color:'#fff'}}>{'Fictional receipt reads '+receiptReads+' · '+receiptMode}</Text>
      {settingsOpened&&<Text style={{color:'#fff'}}>Fictional permission settings opened</Text>}
      <View style={{flexDirection:'row',gap:5,flexWrap:'wrap'}}>
        <Pressable accessibilityRole="button" accessibilityLabel="Grant fictional permission" style={buttons.tile} onPress={()=>{state.current.allowed=true;setSettingsOpened(false);}}>
          <Text style={buttons.label}>Grant QA</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Revoke fictional permission" style={buttons.tile} onPress={()=>{state.current.allowed=false;}}>
          <Text style={buttons.label}>Revoke QA</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Grant fictional notification permission" style={buttons.tile} onPress={()=>{state.current.noticeAllowed=true;}}>
          <Text style={buttons.label}>Grant notice QA</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Invalidate session during notification permission" style={buttons.tile} onPress={()=>{state.current.invalidateNotice=true;}}>
          <Text style={buttons.label}>Invalidate QA</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cycle fictional receipt evidence" style={buttons.tile} onPress={()=>{
          const next=state.current.receipts==='empty'?'posted':state.current.receipts==='posted'?'many':state.current.receipts==='many'?'foreign':'empty';state.current.receipts=next;setReceiptMode(next);
        }}><Text style={buttons.label}>Receipt QA</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Stop fictional service from tray" style={buttons.tile} onPress={()=>{state.current.live=false;}}>
          <Text style={buttons.label}>Tray stop QA</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Switch fictional owner" style={buttons.tile} onPress={()=>{
          const next=owner==='A'?'B':'A';bridge.bindOwner(next);setOwner(next);
        }}><Text style={buttons.label}>Switch owner</Text></Pressable>
      </View>
    </View>
    <SelectedUsageScreen key={owner} owner={owner} bridge={bridge} isAndroid requestNoticeAccess={async()=>{if(state.current.invalidateNotice){state.current.invalidateNotice=false;state.current.consent=null;state.current.live=false;}return state.current.noticeAllowed;}} onBack={()=>{}}/>
  </View></PhoneFrame>;
}
