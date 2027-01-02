import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View,StyleSheet} from 'react-native';
import {localAIConfig,probeLocalAI} from '../lib/localPlannerAI';
import type {useLocalAISettings} from '../lib/useLocalAISettings';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';

export default function LocalAISettings({state}:{state:ReturnType<typeof useLocalAISettings>}){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(false),[origin,setOrigin]=useState(''),[model,setModel]=useState(''),[notice,setNotice]=useState(''),[probing,setProbing]=useState(false);
 const probe=useRef<AbortController|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;probe.current?.abort();}},[]);
 useEffect(()=>{probe.current?.abort();probe.current=null;setProbing(false);setOpen(false);},[state.revision]);
 const config=localAIConfig(origin.trim(),model.trim());
 const change=()=>{probe.current?.abort();probe.current=null;setProbing(false);setNotice('');};
 const action=(label:string,fn:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={fn} style={[primary?art.primary:art.tile,styles.button,disabled&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 async function test(){
  if(!config||probe.current)return;
  const controller=new AbortController();probe.current=controller;setProbing(true);setNotice('');
  const result=await probeLocalAI(config,controller.signal);
  if(!alive.current||probe.current!==controller||controller.signal.aborted)return;
  probe.current=null;setProbing(false);
  setNotice(result==='available'?'Server lists this model. A real response still needs your chat approval.':result==='model_missing'?'Server responded, but this exact model was not listed. Check the model name.':result==='cloud_model'?'That model is remote or cloud-hosted. Choose a downloaded local model.':'Could not reach this local server. Check its address, network and allowed browser origins.');
 }
 async function save(enabled:boolean){
  if(enabled&&!config)return;
  setNotice('');const ok=await state.save(enabled?config:null);if(!alive.current)return;
  if(ok){setOpen(false);setNotice(enabled?'Local AI configured. Each message still needs approval.':'Local AI turned off. Rules are still available.');}
 }
 return <View style={styles.panel}>
  <Text style={styles.title}>Optional local AI</Text>
  <Text style={styles.copy}>{!state.ready?'Checking this device’s setting…':state.config?state.preconfigured?'Build-configured local model · approval before each message':'Local model configured · approval before each message':'Off · X works without AI'}</Text>
  {state.config&&<Text style={styles.copy} selectable>{state.config.model} · {state.config.origin}</Text>}
  <Text style={styles.copy}>Free rule-based chat stays available. Optional local AI can talk, explain a topic, make a practice quiz or draft a task for review. Connect your own trusted Ollama server on this device or local network. No API keys or cloud services. Use a downloaded model and disable Ollama cloud features on the server.</Text>
  {!!state.error&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{state.error}</Text>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
  {!state.ready&&!state.saving&&!!state.error&&action('Reload local AI setting',state.reload)}
  {!open&&state.ready&&action(state.config?'Change local AI settings':'Set up local AI',()=>{setOrigin(state.config?.origin??'');setModel(state.config?.model??'');setNotice('');setOpen(true);},state.saving)}
  {open&&<>
   <Text style={styles.copy}>Only connect to a server you control or trust. HTTP is not encrypted; a local server can also log or forward what you send. LifeQuest sends no message until you approve it in chat. On a phone, localhost means the phone itself. Use your computer’s private network address if Ollama runs there; your browser or Android may require a trusted HTTPS endpoint.</Text>
   <Text style={styles.title}>Ollama server URL</Text>
   <TextInput accessibilityLabel="Local Ollama server URL" autoCapitalize="none" autoCorrect={false} keyboardType="url" value={origin} onChangeText={v=>{setOrigin(v);change();}} maxLength={150} placeholder="http://192.168.1.20:11434" editable={!state.saving} style={styles.input}/>
   <Text style={styles.title}>Exact model name</Text>
   <TextInput accessibilityLabel="Local Ollama model" autoCapitalize="none" autoCorrect={false} value={model} onChangeText={v=>{setModel(v);change();}} maxLength={100} placeholder="qwen2.5:3b" editable={!state.saving} style={styles.input}/>
   {!config&&(origin||model)?<Text style={styles.copy}>Use a loopback or private-network IP address and a local model name, with no cloud tag, username, password or URL path.</Text>:null}
   {action(probing?'Checking server…':'Test server and model',()=>void test(),!config||probing||state.saving)}
   {action(state.saving?'Saving…':'Enable local AI on this device',()=>void save(true),!config||probing||state.saving,true)}
   {action('Cancel setup',()=>{change();setOpen(false);},state.saving)}
  </>}
  {!!state.config&&state.ready&&action('Turn off local AI',()=>{change();void save(false);},state.saving)}
 </View>;
}
const styles=StyleSheet.create({panel:{padding:12,gap:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:blue.paper},title:{fontWeight:'700',fontSize:14,color:blue.ink},copy:{color:blue.ink,fontSize:13,lineHeight:19},input:{minHeight:44,color:blue.ink,borderColor:'#9995b2',borderWidth:1,borderRadius:6,paddingHorizontal:10,backgroundColor:'#F7F2FF'},button:{alignSelf:'flex-start',paddingHorizontal:10,minHeight:44,justifyContent:'center'},disabled:{opacity:.55}});

const paletteBase_art=art;
const paletteBase_styles=styles;
