import {useEffect,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {parseXNameEncounter,xNameReplies,type XNameEncounter,type XNameReply} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {pixelRendering} from '../theme/pixelArt';
const still=require('../../assets/room-props/x-attic-idle.png'),pout=require('../../assets/room-props/x-attic-sulk.png'),angry=require('../../assets/room-props/x-attic-chair-angry.png');
export default function XNameEncounterPanel({owner,onClose}:{owner:string;onClose:()=>void}){
 const [status,setStatus]=useState<XNameEncounter|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[choice,setChoice]=useState<XNameReply|null>(null),[showName,setShowName]=useState(false);
 const alive=useRef(false),lock=useRef(false);
 const check=async(reply:XNameReply|null)=>{
  if(lock.current||!supabase)return;lock.current=true;setBusy(true);setError('');
  try{
   const before=await supabase.auth.getSession();if(!alive.current||before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
   const {data,error}=await supabase.rpc('x_name_encounter',{p_choice:reply,expected_owner:owner});const next=parseXNameEncounter(data,owner);
   if(error||!next)throw Error('Unconfirmed');
   const after=await supabase.auth.getSession();if(!alive.current||after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
   setStatus(next);setChoice(next.status==='revealed'?next.choice:null);setShowName(next.status==='revealed'&&reply===null);
  }catch{if(alive.current)setError('Couldn’t check this moment. Nothing unconfirmed will appear. Try again.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 useEffect(()=>{alive.current=true;void check(null);return()=>{alive.current=false}},[owner]);
 const reaction=xNameReplies.find(x=>x.id===choice);
 const art=choice==='fine_without'?pout:choice==='please_tell'?angry:still;
 const crop=choice==='fine_without'?styles.poutPortrait:choice==='please_tell'?styles.angryPortrait:styles.idlePortrait;
 const action=(label:string,fn:()=>void,disabled=busy)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <View style={styles.card} testID="x-name-encounter">
  <Text style={styles.heading} accessibilityRole="header">A name worth knowing</Text>
  <View style={styles.stage}><View style={styles.portrait} accessible={false}><Image source={art} resizeMode="stretch" accessible={false} style={[styles.actor,crop,pixelRendering]}/></View><View style={styles.speech}><Text style={styles.speechText}>{status?.status==='ready'?(choice?reaction?.reaction:'...i could tell you my real name. you’d be fine without knowing, right?'):status?.status==='revealed'?(showName?`it’s ${status.name}. there, happy now?`:reaction?.reaction):status?.status==='locked'?'not yet. you’ll know when the time is right.':status?.status==='unconfigured'?'...not today.':'one second.'}</Text></View></View>
  {status?.status==='locked'&&<Text style={styles.body}>Unlock with both level {status.minimumLevel} and trust {status.minimumTrust}. It cannot be purchased.</Text>}
  {status?.status==='unconfigured'&&<Text style={styles.body}>This story moment is not available in this build yet.</Text>}
  {status?.status==='ready'&&!choice&&xNameReplies.map(r=><View key={r.id}>{action(r.label,()=>void check(r.id))}</View>)}
  {status?.status==='revealed'&&!showName&&action('Let X finish',()=>setShowName(true),busy)}
  {status?.status==='revealed'&&showName&&<Text style={styles.confirmed}>A name you’ve earned. You can come back to this moment.</Text>}
  {!!error&&<><Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>{action('Check again',()=>void check(null))}</>}
  {busy&&<Text accessibilityLiveRegion="polite" style={styles.body}>Checking…</Text>}
  {action('Return to chat',onClose,false)}
 </View>;
}
const styles=StyleSheet.create({card:{backgroundColor:'#f5ecd7',borderRadius:14,borderColor:'#c5adad',borderWidth:1,padding:12,gap:10},heading:{fontSize:18,fontWeight:'800',color:'#30283e'},stage:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'#332d4c',borderRadius:10,padding:9},portrait:{width:64,height:64,borderRadius:32,overflow:'hidden',backgroundColor:'#28233d',borderWidth:1,borderColor:'#77678b'},actor:{position:'absolute'},idlePortrait:{width:120,height:168,left:-35,top:1},angryPortrait:{width:110,height:174,left:-39,top:1},poutPortrait:{width:120,height:126,left:-20,top:-18},speech:{flex:1,backgroundColor:'#4e4168',borderRadius:10,padding:9},speechText:{color:'#fff2d6',fontSize:15,lineHeight:22},body:{color:'#5f506b',fontSize:13,lineHeight:19},confirmed:{color:'#453858',fontSize:14,lineHeight:20,fontWeight:'600'},error:{color:'#8d344e',fontSize:13,lineHeight:19},button:{...buttonArt.tile,minHeight:44,justifyContent:'center',alignItems:'center',padding:9},buttonText:{...buttonArt.label,textAlign:'center'},disabled:{opacity:.55}});
