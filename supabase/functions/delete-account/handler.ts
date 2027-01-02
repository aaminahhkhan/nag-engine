/** Dependency-injected irreversible request boundary. The handler never accepts
 * arbitrary IDs, logs passwords, or treats a lost result as confirmation. */
const corsHeaders={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods':'POST, OPTIONS',
};
type Actor={id:string;email?:string|null};
export type DeletionDependencies={
 authenticate:(authorization:string)=>Promise<Actor|null>;
 verifyPassword:(email:string,password:string)=>Promise<Actor|null>;
 deleteUser:(id:string)=>Promise<boolean>;
};
const reply=(body:Record<string,unknown>,status=200)=>Response.json(body,{status,headers:corsHeaders});
const ownerPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function handleDeleteAccount(req:Request,deps:DeletionDependencies):Promise<Response>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const authorization=req.headers.get('Authorization');
 if(!authorization||!/^Bearer\s+\S+$/i.test(authorization))return reply({error:'Authentication required'},401);
 let input:unknown;
 try{
  const body=await req.text();
  if(body.length>4096)return reply({error:'Invalid confirmation'},400);
  input=JSON.parse(body);
 }catch{return reply({error:'Invalid confirmation'},400);}
 if(!input||typeof input!=='object')return reply({error:'Invalid confirmation'},400);
 const {expected_owner,confirmation,password}=input as Record<string,unknown>;
 if(typeof expected_owner!=='string'||!ownerPattern.test(expected_owner)||confirmation!=='DELETE'||
    typeof password!=='string'||!password||password.length>1024)return reply({error:'Invalid confirmation'},400);
 try{
  const actor=await deps.authenticate(authorization);
  if(!actor)return reply({error:'Authentication required'},401);
  if(actor.id!==expected_owner)return reply({error:'Account changed'},403);
  if(!actor.email)return reply({error:'Password confirmation is unavailable for this sign-in method'},403);
  const verified=await deps.verifyPassword(actor.email,password);
  if(!verified||verified.id!==actor.id)return reply({error:'Password confirmation failed'},403);
  if(!await deps.deleteUser(actor.id))return reply({error:'Account deletion was not confirmed'},500);
  return reply({deleted:true,deleted_owner:actor.id});
 }catch{return reply({error:'Account deletion was not confirmed'},500);}
}
