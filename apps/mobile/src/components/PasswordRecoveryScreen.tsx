import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {validRecoveryPassword,type RecoveryLaunch} from '@foundation/core';
import PhoneFrame from './PhoneFrame';
import XPortrait from './XPortrait';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {changeRecoveredPassword,leaveRecovery,openPasswordRecovery,scrubRecoveryLink,type PasswordRecoverySession} from '../lib/passwordRecovery';

export default function PasswordRecoveryScreen({launch}:{launch:RecoveryLaunch}){
 const [session,setSession]=useState<PasswordRecoverySession|null>(null),[loading,setLoading]=useState(launch.kind==='link');
 const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),mounted=useRef(true),opening=useRef<Promise<PasswordRecoverySession|null>|null>(null);
 useEffect(()=>{
  mounted.current=true;scrubRecoveryLink();
  if(launch.kind==='link'){
   opening.current??=openPasswordRecovery(launch.accessToken,launch.refreshToken);
   void opening.current.then(value=>{if(mounted.current){setSession(value);setLoading(false);}});
  }
  return()=>{mounted.current=false;};
 },[launch]);
 async function save(){
  if(!session||lock.current||!validRecoveryPassword(password,confirmation))return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   const ok=await changeRecoveredPassword(session,password,confirmation);
   if(!mounted.current)return;
   if(ok){setPassword('');setConfirmation('');setSession(null);setDone(true);}
   else setNotice('The password change could not be confirmed. Try signing in with your new password, or request another recovery link.');
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 const action=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={[s.action,primary&&buttons.primary,disabled&&s.disabled]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <PhoneFrame><ScrollView contentContainerStyle={s.outer} keyboardShouldPersistTaps="handled"><View style={s.panel}>
  <View style={s.identity}><XPortrait size={48}/><View style={s.identityText}><Text style={s.eyebrow}>LIFEQUEST · ACCOUNT</Text><Text accessibilityRole="header" style={s.title}>Reset your password</Text></View></View>
  {loading?<View style={s.info}><ActivityIndicator color={blue.ink}/><Text accessibilityLiveRegion="polite" style={s.body}>Verifying your private recovery link…</Text>{action('Return to LifeQuest',leaveRecovery)}</View>:done?<View style={s.info}><Text accessibilityRole="header" style={s.subtitle}>Password changed</Text><Text style={s.body}>Use your new password the next time you sign in. This recovery page does not sign you into another account.</Text>{action('Return to LifeQuest',leaveRecovery,true)}</View>:session?<><View style={s.info}><Text style={s.label}>Verified account</Text><Text selectable style={s.email}>{session.email}</Text><Text style={s.body}>This link is only for changing the password of this verified account. Your existing device session is kept separate.</Text></View>
    <Text style={s.label}>New password</Text><TextInput accessibilityLabel="New password" style={s.input} secureTextEntry autoCapitalize="none" autoComplete="new-password" autoCorrect={false} textContentType="newPassword" maxLength={128} editable={!busy} value={password} onChangeText={v=>{setPassword(v);setNotice('');}}/>
    <Text style={s.label}>Confirm new password</Text><TextInput accessibilityLabel="Confirm new password" style={s.input} secureTextEntry autoCapitalize="none" autoComplete="new-password" autoCorrect={false} textContentType="newPassword" maxLength={128} editable={!busy} value={confirmation} onChangeText={v=>{setConfirmation(v);setNotice('');}}/>
    <Text style={s.body}>At least 8 characters. Both entries must match.</Text>
    {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
    {action(busy?'Saving password…':'Save new password',()=>void save(),true,busy||!validRecoveryPassword(password,confirmation))}
    {action('Cancel recovery',leaveRecovery,false,busy)}
  </>:<View style={s.warning}><Text accessibilityRole="header" style={s.subtitle}>Recovery link unavailable</Text><Text style={s.body}>This link is missing, expired, or not configured for this LifeQuest build. Request a new link from sign-in. No password or account was changed.</Text>{action('Return to LifeQuest',leaveRecovery,true)}</View>}
 </View></ScrollView></PhoneFrame>
}
const s=StyleSheet.create({
 outer:{flexGrow:1,backgroundColor:blue.night,padding:18,justifyContent:'center'},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:14,padding:14,gap:11},
 identity:{flexDirection:'row',alignItems:'center',gap:10},identityText:{flex:1,minWidth:0},eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:blue.secondary},title:{fontSize:22,lineHeight:27,color:blue.ink,fontWeight:'800'},subtitle:{fontSize:17,fontWeight:'800',color:blue.ink},body:{fontSize:13,lineHeight:20,color:blue.secondary},email:{fontSize:15,lineHeight:21,color:semantic.care.ink,fontWeight:'800'},label:{fontSize:13,color:blue.ink,fontWeight:'700'},
 info:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:9,padding:10,gap:8},warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9,padding:10,gap:8},
 input:{minHeight:48,backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,padding:10,color:blue.ink},action:{...buttons.tile,minHeight:48,padding:10,justifyContent:'center'},disabled:{opacity:.5},notice:{fontSize:13,lineHeight:19,color:blue.ember,fontWeight:'700'}
});
