import {useCallback,useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {parseFocusRewardArchive,parseFocusRewardHistory,validProjectDate,type FocusHistoryRow,type FocusRewardHistory} from '@foundation/core';
import {supabase} from '../lib/supabase';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as tone} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const PAGE=6;
type Mode='recent'|'archive';
type Filter='all'|FocusHistoryRow['status'];
const filters:readonly {id:Filter;label:string}[]=[{id:'all',label:'All statuses'},{id:'claimed',label:'Claimed'},{id:'cancelled',label:'Cancelled'},{id:'expired',label:'Expired'},{id:'active',label:'Saved active'}];
const utcDay=(ms:number)=>new Date(ms).toISOString().slice(0,10);
const clock=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'});
const coinText=(n:number)=>n+' '+(n===1?'Coin':'Coins');
/** Independent read-only owner history. The session shell does not check,
 * expire, claim, start or replace a retry pointer while this view is open. */
export default function FocusHistoryScreen({owner,onClose}:{owner:string;onClose:()=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [mode,setMode]=useState<Mode>('recent'),[history,setHistory]=useState<FocusRewardHistory|null>(null),[state,setState]=useState<'loading'|'ready'|'error'|'stale'>('loading');
 const [filter,setFilter]=useState<Filter>('all'),[filtersOpen,setFiltersOpen]=useState(false),[dateDraft,setDateDraft]=useState(''),[date,setDate]=useState(''),[dateError,setDateError]=useState('');
 const [page,setPage]=useState(0),[checked,setChecked]=useState<number|null>(null);
 const mounted=useRef(false),serial=useRef(0),controller=useRef<AbortController|null>(null),modeRef=useRef<Mode>('recent'),recentProof=useRef<FocusRewardHistory|null>(null),closeRef=useRef(onClose);closeRef.current=onClose;
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const invalidate=useCallback(()=>{++serial.current;controller.current?.abort();controller.current=null;setHistory(null);setState('stale');setChecked(null);},[]);
 const load=useCallback(async(which:Mode)=>{
  if(!mounted.current||!supabase)return;
  ++serial.current;controller.current?.abort();const gen=serial.current,c=new AbortController();controller.current=c;
  modeRef.current=which;setMode(which);setHistory(null);setState('loading');setChecked(null);setPage(0);
  const current=()=>mounted.current&&gen===serial.current&&!c.signal.aborted&&modeRef.current===which;
  const timer=setTimeout(()=>c.abort(),10000);
  try{
   const client=supabase,verify=async()=>{const session=await client.auth.getSession();if(!current()||session.error||session.data.session?.user.id!==owner)throw Error('Account changed');};
   await verify();
   const {data,error}=which==='archive'?await client.rpc('reviewed_focus_reward_archive',{expected_owner:owner}).abortSignal(c.signal):
    await client.rpc('reviewed_focus_reward_history',{expected_owner:owner,p_limit:20}).abortSignal(c.signal);
   await verify();
   const parsed=!error?(which==='archive'?parseFocusRewardArchive(data,owner):parseFocusRewardHistory(data,owner)):null;
   if(!parsed||!current())throw Error('Unverified history');
   if(which==='archive'&&recentProof.current){
    const ids=new Set(parsed.rows.map(row=>row.id.toLowerCase())),proof=recentProof.current;
    if(proof.hasMore&&parsed.rows.length<=proof.rows.length||proof.rows.some(r=>!ids.has(r.id.toLowerCase())))throw Error('Archive does not include the previously verified records');
   }
   if(which==='recent')recentProof.current=parsed;
   setHistory(parsed);setChecked(Date.now());setState('ready');
  }catch{if(mounted.current&&gen===serial.current)setState('error');}
  finally{clearTimeout(timer);}
 },[owner]);
 useEffect(()=>{mounted.current=true;void load('recent');return()=>{mounted.current=false;++serial.current;controller.current?.abort();};},[load]);
 useEffect(()=>{
  // Never auto-check the stateful earning session on foreground return.
  // The last snapshot is hidden and only an explicit read-only refresh
  // can restore it. A device retry-pointer change cannot leak old history.
  const sub=AppState.addEventListener('change',invalidate);
  const visibility=()=>invalidate();
  const peer=(event:StorageEvent)=>{if(event.key===null||event.key==='@lifequest/focus-reward-retry/v1/'+owner)invalidate();};
  if(Platform.OS==='web'&&typeof window!=='undefined'){document.addEventListener('visibilitychange',visibility);window.addEventListener('storage',peer);}
  return()=>{sub.remove();if(Platform.OS==='web'&&typeof window!=='undefined'){document.removeEventListener('visibilitychange',visibility);window.removeEventListener('storage',peer);}};
 },[owner,invalidate]);
 useEffect(()=>{
  if(Platform.OS==='web'){const h=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();closeRef.current();}};document.addEventListener('keydown',h);return()=>document.removeEventListener('keydown',h);}
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{closeRef.current();return true;});return()=>sub.remove();
 },[]);
 const matching=useMemo(()=>history?.rows.filter(row=>(filter==='all'||row.status===filter)&&(!date||utcDay(row.start)===date))??[],[history,filter,date]);
 const pages=Math.max(1,Math.ceil(matching.length/PAGE)),currentPage=Math.min(page,pages-1),visible=matching.slice(currentPage*PAGE,(currentPage+1)*PAGE);
 const go=(n:number)=>{setPage(n);scroll.current?.scrollTo({y:0,animated:false});};
 const applyDate=()=>{const raw=dateDraft.trim();if(raw&&!validProjectDate(raw)){setDateError('Enter a real UTC date as YYYY-MM-DD.');return;}setDate(raw);setDateError('');setFiltersOpen(false);go(0);Keyboard.dismiss();};
 const action=(label:string,fn:()=>void,primary=false,disabled=false,visibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={({pressed})=>[primary?buttons.primary:buttons.tile,s.action,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{visibleLabel}</Text></Pressable>;
 const switchMode=(which:Mode)=>{setFilter('all');setDate('');setDateDraft('');setDateError('');setFiltersOpen(false);void load(which);};
 return <View style={s.root} testID="focus-history-panel">
  <BlueHourHeader title="Focus history" focusBack back={{label:'Close focus history',visibleLabel:'Focus',onPress:onClose}} action={{label:'Refresh focus history',visibleLabel:'Refresh',onPress:()=>void load(mode),disabled:state==='loading'}}/>
  <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={s.intro}><Text accessibilityRole="header" style={s.heading}>{mode==='recent'?'Recent sessions':'All saved sessions'}</Text>
    {!!history?<Text style={s.count}>{history.rows.length} {mode==='recent'?'recent saved':'total saved'} {history.rows.length===1?'record':'records'} · UTC</Text>:<Text style={s.small}>{mode==='recent'?'Latest 20 saved records at most':'Complete owner archive'} · UTC</Text>}
    <Text style={s.copy}>Timed check-ins, not proof of work. No reward changes.</Text>
    {!!checked&&<Text style={s.small}>Checked {clock.format(checked)} UTC</Text>}
    {mode==='recent'&&history?.hasMore&&action('Browse all saved sessions',()=>switchMode('archive'),true)}
    {mode==='archive'&&action('Return to recent sessions',()=>switchMode('recent'),false,state==='loading')}
   </View>
   {state==='loading'?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking saved focus history…</Text></View>:
    state==='error'?<View style={s.paper}><Text accessibilityRole="alert" style={s.error}>Couldn’t verify your saved focus history. Nothing was changed.</Text><Text style={s.copy}>{mode==='archive'?'A complete archive is required; no partial list is shown.':'Try checking the recent saved records again.'}</Text>{action('Retry focus history',()=>void load(mode),true)}</View>:
    state==='stale'?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Check saved history again.</Text><Text style={s.copy}>The device returned or a saved session changed. No session check, expiry or reward was requested.</Text>{action('Check saved history again',()=>void load(mode),true)}</View>:
    history?<><View style={s.paper}>
      <Pressable accessibilityRole="button" accessibilityLabel="Filter focus history" accessibilityState={{expanded:filtersOpen}} onPress={()=>setFiltersOpen(x=>!x)} style={s.filterToggle}><Text style={s.filterText}>{filtersOpen?'Hide filters':'Filter history'} · {filters.find(f=>f.id===filter)?.label}{date?' · '+date:''}</Text><Text style={s.filterText}>{filtersOpen?'−':'+'}</Text></Pressable>
      {filtersOpen&&<><View accessibilityRole="radiogroup" accessibilityLabel="Focus history status" style={s.filters}>{filters.map(f=><Pressable key={f.id} accessibilityRole="radio" accessibilityLabel={f.label} accessibilityState={{checked:filter===f.id}} aria-checked={filter===f.id} onPress={()=>{setFilter(f.id);setFiltersOpen(false);go(0);}} style={[s.filter,filter===f.id&&buttons.selected]}><Text style={filter===f.id?buttons.selectedLabel:s.copy}>{f.label}</Text></Pressable>)}</View>
       <Text style={s.small}>Start date in UTC (optional)</Text>
       <TextInput accessibilityLabel="Focus history UTC date" value={dateDraft} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={blue.secondary} onChangeText={v=>{setDateDraft(v);setDateError('');}} onSubmitEditing={applyDate} style={s.input}/>
       <View style={s.filterActions}>{action('Apply date',applyDate)}{action('Clear date',()=>{setDate('');setDateDraft('');setDateError('');setFiltersOpen(false);go(0);})}</View>
       {!!dateError&&<Text accessibilityRole="alert" style={s.error}>{dateError}</Text>}
      </>}
      <Text accessibilityLiveRegion="polite" testID="focus-history-count" style={s.count}>{matching.length?('Showing '+(currentPage*PAGE+1)+'–'+(currentPage*PAGE+visible.length)+' of '+matching.length+' '+(mode==='recent'?'matching recent':'matching saved')+' sessions'):(history.rows.length?'No matching saved sessions in this view.':'No saved focus sessions yet.')}</Text>
    </View>
    {visible.map(row=><View key={row.id} testID="focus-history-row" style={[s.record,row.status==='claimed'?s.earned:row.status==='active'?s.active:s.neutral]}>
     <Text style={s.rowTitle}>{row.minutes} minutes · {row.status==='active'?'Last saved: active':row.status==='claimed'?'Claimed':row.status==='cancelled'?'Cancelled':'Expired'}</Text>
     <Text style={s.copy}>{clock.format(row.start)} UTC</Text>
     <Text style={s.copy}>{row.confirmed===null?'No halfway check-in':'Halfway check-in saved'}{row.status==='claimed'?' · +'+row.xp+' XP · +'+coinText(row.coins):' · No credited reward'}</Text>
     {row.closed!==null&&<Text style={s.small}>Closed {clock.format(row.closed)} UTC</Text>}
    </View>)}
    </>:null}
  </ScrollView>
  {state==='ready'&&!!history&&matching.length>PAGE&&<View style={s.footer} testID="focus-history-pagination"><View style={s.pages}>{action('Previous focus page',()=>go(currentPage-1),false,currentPage===0,'Previous')}<Text accessibilityLiveRegion="polite" style={s.pageLabel}>{currentPage+1} / {pages}</Text>{action('Next focus page',()=>go(currentPage+1),false,currentPage+1>=pages,'Next')}</View></View>}

 </View>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:10,gap:7,paddingBottom:12},intro:{backgroundColor:tone.plan.surface,borderColor:tone.plan.border,borderWidth:1,borderRadius:10,padding:10,gap:3},kicker:{fontSize:11,lineHeight:16,fontWeight:'800',color:tone.plan.ink},heading:{fontSize:19,lineHeight:24,fontWeight:'800',color:blue.ink},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:8,gap:3},copy:{fontSize:14,lineHeight:20,color:blue.ink},small:{fontSize:12,lineHeight:17,color:blue.secondary},filterToggle:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:7},filterText:{fontSize:14,lineHeight:19,fontWeight:'800',color:blue.ink},filters:{flexDirection:'row',flexWrap:'wrap',gap:6},filter:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,minHeight:44,paddingHorizontal:10,justifyContent:'center'},filterActions:{flexDirection:'row',flexWrap:'wrap',gap:6},input:{minHeight:48,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:10,color:blue.ink,backgroundColor:blue.paper,fontSize:15},count:{fontSize:13,lineHeight:18,fontWeight:'800',color:tone.plan.ink},record:{padding:10,gap:4,borderWidth:1,borderRadius:8,backgroundColor:blue.paper,borderColor:blue.paperBorder},earned:{backgroundColor:tone.pending.surface,borderColor:tone.pending.border},active:{backgroundColor:tone.care.surface,borderColor:tone.care.border},neutral:{backgroundColor:blue.paper,borderColor:blue.paperBorder},rowTitle:{fontSize:16,lineHeight:21,fontWeight:'800',color:blue.ink},error:{fontSize:14,lineHeight:20,fontWeight:'800',color:tone.deadline.ink},footer:{padding:8,gap:6,backgroundColor:blue.paper,borderTopWidth:1,borderColor:blue.paperBorder},pages:{flexDirection:'row',gap:6,alignItems:'center',justifyContent:'space-between'},pageLabel:{fontSize:13,fontWeight:'800',color:blue.ink},action:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:8,paddingVertical:5},disabled:{opacity:.45}});
