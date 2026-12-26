import {supabase} from './supabase';

export async function requestAccountDeletion(owner:string,password:string,confirmation:string):Promise<void>{
 if(!supabase||confirmation!=='DELETE'||!password)throw Error('Enter your password and type DELETE to confirm.');
 const {data,error}=await supabase.auth.getSession();
 if(error||data.session?.user.id!==owner)throw Error('Your account changed. Nothing was deleted on this device.');
 try{
  // The authentication service checks the password again and ties the
  // destructive operation to the exact authenticated owner, not email input.
  const result=await supabase.functions.invoke('delete-account',{body:{expected_owner:owner,confirmation,password}});
  if(result.error){
   const response=(result.error as {context?:{status?:number}}).context;
   if(response?.status===401||response?.status===403)
    throw Error('Password or account confirmation failed. No device data was removed.');
   throw Error('Account deletion was not confirmed. Your device records were kept. Check your sign-in before retrying.');
  }
  if(result.data?.deleted!==true||result.data?.deleted_owner!==owner)
   throw Error('Account deletion was not confirmed. Your device records were kept.');
 }catch(error){
  if(error instanceof Error&&/confirmation failed|not confirmed/.test(error.message))throw error;
  throw Error('Account deletion was not confirmed. Your device records were kept. Check your sign-in before retrying.');
 }
}
