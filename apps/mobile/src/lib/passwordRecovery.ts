import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {Platform} from 'react-native';
import {readRecoveryLaunch,recoveryRedirect,validRecoveryPassword} from '@foundation/core';

const backend=process.env.EXPO_PUBLIC_SUPABASE_URL,anon=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const passwordRecoveryRedirect=recoveryRedirect(process.env.EXPO_PUBLIC_LIFEQUEST_RECOVERY_URL,backend,anon);
export const initialRecoveryLaunch=Platform.OS==='web'&&typeof window!=='undefined'?readRecoveryLaunch(window.location.href,passwordRecoveryRedirect):null;
export function scrubRecoveryLink(){
 if(Platform.OS==='web'&&typeof window!=='undefined')window.history.replaceState(null,'',window.location.pathname+'?recover=1');
}
export function leaveRecovery(){
 if(Platform.OS==='web'&&typeof window!=='undefined')window.location.replace(window.location.origin+window.location.pathname);
}
// The normal saved session is never used, replaced, or written by a
// recovery callback. An isolated nonpersistent client verifies the token
// with Auth before the user is allowed to submit a replacement password.
export async function openPasswordRecovery(accessToken:string,refreshToken:string){
 if(!backend||!anon||!passwordRecoveryRedirect)return null;
 const client=createClient(backend,anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'lifequest-ephemeral-recovery'}});
 try{
  const verified=await client.auth.getUser(accessToken);
  if(verified.error||!verified.data.user?.id||!verified.data.user.email)return null;
  const session=await client.auth.setSession({access_token:accessToken,refresh_token:refreshToken});
  if(session.error||session.data.user?.id!==verified.data.user.id||!session.data.session){return null;}
  return {client,owner:verified.data.user.id,email:verified.data.user.email};
 }catch{return null;}
}
export type PasswordRecoverySession=NonNullable<Awaited<ReturnType<typeof openPasswordRecovery>>>;
export async function changeRecoveredPassword(session:PasswordRecoverySession,password:string,confirmation:string){
 if(!validRecoveryPassword(password,confirmation))return false;
 try{
  const verified=await session.client.auth.getUser();
  if(verified.error||verified.data.user?.id!==session.owner)return false;
  const updated=await session.client.auth.updateUser({password});
  if(updated.error||updated.data.user?.id!==session.owner)return false;
  // The ephemeral session is discarded even if logout transport fails.
  await session.client.auth.signOut({scope:'local'}).catch(()=>{});
  return true;
 }catch{return false;}
}
export async function requestPasswordRecovery(client:SupabaseClient,email:string){
 if(!passwordRecoveryRedirect)return false;
 const exact=email.trim();
 if(!/^\S+@\S+\.\S+$/.test(exact)||exact.length>254)return false;
 try{const r=await client.auth.resetPasswordForEmail(exact,{redirectTo:passwordRecoveryRedirect});return !r.error;}catch{return false;}
}
