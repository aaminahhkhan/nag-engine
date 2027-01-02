import {createClient} from 'jsr:@supabase/supabase-js@2';
import {handleDeleteAccount} from './handler.ts';

Deno.serve(async req=>{
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 // Configuration failure is not a deletion receipt.
 if(!url||!anon||!service)return Response.json({error:'Server configuration error'},{status:500,
  headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'}});
 const authOptions={autoRefreshToken:false,persistSession:false,detectSessionInUrl:false};
 return handleDeleteAccount(req,{
  authenticate:async authorization=>{
   const client=createClient(url,anon,{auth:authOptions,global:{headers:{Authorization:authorization}}});
   const {data,error}=await client.auth.getUser();
   return error||!data.user?null:{id:data.user.id,email:data.user.email};
  },
  verifyPassword:async(email,password)=>{
   // Use separate non-persistent auth client. Never return/log its new session.
   const client=createClient(url,anon,{auth:authOptions});
   const {data,error}=await client.auth.signInWithPassword({email,password});
   return error||!data.user?null:{id:data.user.id,email:data.user.email};
  },
  deleteUser:async owner=>{
   const admin=createClient(url,service,{auth:authOptions});
   const {error,data}=await admin.auth.admin.deleteUser(owner,false);
   return !error&&data.user?.id===owner;
  },
 });
});
